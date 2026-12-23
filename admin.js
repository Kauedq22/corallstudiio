(() => {
  const apiBase = (
    window.PORTFOLIO_API_URL ||
    (["localhost", "127.0.0.1"].includes(window.location.hostname)
      ? "http://127.0.0.1:8000"
      : window.location.origin)
  ).replace(/\/$/, "");
  const tokenKey = "portfolio_admin_token";
  const tokenStore = window.sessionStorage;
  const loginPanel = document.getElementById("login-panel");
  const dashboard = document.getElementById("dashboard");
  const loginForm = document.getElementById("login-form");
  const postForm = document.getElementById("post-form");
  const postList = document.getElementById("post-list");
  const blockList = document.getElementById("block-list");
  const loginMessage = document.getElementById("login-message");
  const dashboardMessage = document.getElementById("dashboard-message");
  const editorMessage = document.getElementById("editor-message");
  const previewStage = document.getElementById("preview-stage");
  const allPostsDialog = document.getElementById("all-posts-dialog");
  const allPostList = document.getElementById("all-post-list");
  const showAllPostsButton = document.getElementById("show-all-posts-button");
  const formatter = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" });

  if (!loginPanel || !dashboard || !loginForm || !postForm || !postList || !blockList) return;

  let token = tokenStore.getItem(tokenKey);
  let posts = [];
  let editingPostId = null;
  let blocks = [];
  let slugWasEdited = false;

  const byId = (id) => document.getElementById(id);

  function setMessage(element, message, kind = "") {
    element.textContent = message;
    if (kind) element.dataset.kind = kind;
    else delete element.dataset.kind;
  }

  function showLogin() {
    loginPanel.hidden = false;
    dashboard.hidden = true;
    token = null;
    tokenStore.removeItem(tokenKey);
  }

  function showDashboard() {
    loginPanel.hidden = true;
    dashboard.hidden = false;
  }

  function displayError(error) {
    if (Array.isArray(error?.detail)) {
      return error.detail.map((item) => item.msg).join(" ");
    }
    return error?.detail || error?.message || "Ocorreu um erro ao comunicar com a API.";
  }

  async function request(path, options = {}) {
    const headers = new Headers(options.headers || {});
    if (token) headers.set("Authorization", `Bearer ${token}`);
    if (options.body && !(options.body instanceof FormData)) {
      headers.set("Content-Type", "application/json");
    }

    let response;
    try {
      response = await fetch(`${apiBase}${path}`, { ...options, headers });
    } catch (error) {
      throw new Error(
        `Não foi possível conectar à API em ${apiBase}. Inicie o backend e confira o CORS.`
      );
    }

    if (!response.ok) {
      let details;
      try {
        details = await response.json();
      } catch {
        details = { detail: response.statusText };
      }
      if (response.status === 401 && token) {
        showLogin();
        setMessage(loginMessage, "Sua sessão expirou. Entre novamente.", "error");
      }
      const failure = new Error(displayError(details));
      failure.status = response.status;
      throw failure;
    }
    if (response.status === 204) return null;
    return response.json();
  }

  function slugify(value) {
    return value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function displayDate(value) {
    if (!value) return "Sem data de publicação";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Sem data de publicação" : formatter.format(date);
  }

  function statusLabel(status) {
    return { draft: "Rascunho", published: "Publicado", archived: "Arquivado" }[status] || status;
  }

  function formattedDate(value) {
    if (!value) return "Prévia · ainda não publicado";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Prévia · ainda não publicado" : formatter.format(date);
  }

  function readableBlocks() {
    return blocks.map((block, position) => ({
      position,
      type: block.type,
      content: block.content,
    }));
  }

  function wordCount() {
    const body = [
      byId("post-excerpt").value,
      ...blocks
        .filter((block) => block.type !== "image")
        .map((block) => block.content.text || ""),
    ].join(" ");
    return body.trim().split(/\s+/).filter(Boolean).length;
  }

  function readingTime() {
    return Math.max(1, Math.ceil(wordCount() / 200));
  }

  function resolveImageUrl(url) {
    if (typeof url !== "string" || !url) return "";
    return url.startsWith("/media/") ? `${apiBase}${url}` : url;
  }

  function createReaderBlocks(container, items) {
    for (const block of items) {
      const data = block.content || {};
      if (block.type === "image") {
        if (!data.url) continue;
        const figure = document.createElement("figure");
        const image = document.createElement("img");
        const align = ["left", "center", "right"].includes(data.align) ? data.align : "center";
        const width = ["small", "medium", "large", "full"].includes(data.width)
          ? data.width
          : "large";
        image.src = resolveImageUrl(data.url);
        image.alt = data.alt || "";
        figure.className = `blog-block-image align-${align} width-${width}`;
        figure.append(image);
        container.append(figure);
      } else if (block.type === "heading") {
        const level = [2, 3, 4].includes(Number(data.level)) ? Number(data.level) : 2;
        const heading = document.createElement(`h${level}`);
        heading.textContent = data.text || "";
        container.append(heading);
      } else if (block.type === "quote") {
        const quote = document.createElement("blockquote");
        quote.className = "blog-block-quote";
        quote.textContent = data.text || "";
        container.append(quote);
      } else if (block.type === "text") {
        const paragraph = document.createElement("p");
        paragraph.className = "blog-block-text";
        paragraph.textContent = data.text || "";
        container.append(paragraph);
      }
    }
  }

  function createReaderByline(date) {
    const byline = document.createElement("div");
    byline.className = "admin-reader-byline";
    const avatar = document.createElement("img");
    avatar.src = "/src/assets/coral-logo.png";
    avatar.alt = "";
    const details = document.createElement("span");
    const author = document.createElement("strong");
    author.textContent = "Coral";
    const metadata = document.createElement("small");
    metadata.textContent = `${date} · ${readingTime()} min de leitura`;
    details.append(author, metadata);
    byline.append(avatar, details);
    return byline;
  }

  function renderArticlePreview() {
    const article = document.createElement("article");
    article.className = "admin-reader-preview";

    const body = document.createElement("div");
    body.className = "admin-reader-content";
    const post = posts.find((item) => item.id === editingPostId);
    const date = formattedDate(post?.published_at);
    body.append(createReaderByline(date));

    const title = document.createElement("h1");
    title.className = "admin-reader-title";
    title.textContent = byId("post-title").value.trim() || "O título da sua publicação";
    body.append(title);

    const updated = document.createElement("p");
    updated.className = "admin-reader-updated";
    updated.textContent = post?.updated_at ? `Atualizado: ${formattedDate(post.updated_at)}` : "A atualização aparece depois que o rascunho for salvo.";
    body.append(updated);

    const excerptText = byId("post-excerpt").value.trim();
    if (excerptText) {
      const excerpt = document.createElement("p");
      excerpt.className = "admin-reader-excerpt";
      excerpt.textContent = excerptText;
      body.append(excerpt);
    }

    const content = document.createElement("div");
    content.className = "admin-reader-blocks";
    createReaderBlocks(content, readableBlocks());
    if (!content.childElementCount && !excerptText) {
      const empty = document.createElement("p");
      empty.className = "admin-preview-empty";
      empty.textContent = "Adicione texto, títulos, citações ou imagens para ver o artigo completo.";
      content.append(empty);
    }
    body.append(content);
    article.append(body);
    return article;
  }

  function renderPreview() {
    if (!previewStage) return;
    previewStage.replaceChildren(renderArticlePreview());
  }

  function collectPostPayload() {
    return {
      title: byId("post-title").value.trim(),
      slug: byId("post-slug").value.trim(),
      excerpt: byId("post-excerpt").value.trim(),
      blocks: readableBlocks(),
    };
  }

  function normalizedBlock(block) {
    const content = block.content && typeof block.content === "object" ? block.content : {};
    return {
      type: block.type,
      content: { ...content },
    };
  }

  function updateStatusBadge(status) {
    const badge = byId("editor-status");
    badge.textContent = statusLabel(status).toUpperCase();
    badge.dataset.status = status || "draft";
    byId("publish-post-button").textContent =
      status === "published" ? "Publicado" : "Publicar";
    byId("publish-post-button").disabled = !editingPostId || status === "published";
    byId("archive-post-button").textContent =
      status === "archived" ? "Restaurar rascunho" : "Arquivar";
  }

  function resetEditor() {
    editingPostId = null;
    blocks = [];
    slugWasEdited = false;
    postForm.reset();
    byId("editor-eyebrow").textContent = "NOVA HISTÓRIA";
    byId("editor-heading").textContent = "Escreva uma publicação";
    byId("save-post-button").textContent = "Salvar rascunho";
    byId("archive-post-button").hidden = true;
    byId("delete-post-button").hidden = true;
    updateStatusBadge("draft");
    setMessage(editorMessage, "");
    renderBlocks();
    renderPostList();
    renderPreview();
  }

  function openPost(post) {
    editingPostId = post.id;
    slugWasEdited = true;
    byId("post-title").value = post.title || "";
    byId("post-slug").value = post.slug || "";
    byId("post-excerpt").value = post.excerpt || "";
    blocks = (post.blocks || []).map(normalizedBlock);
    byId("editor-eyebrow").textContent = "EDITANDO HISTÓRIA";
    byId("editor-heading").textContent = post.title || "Editar publicação";
    byId("save-post-button").textContent = "Salvar alterações";
    byId("archive-post-button").hidden = false;
    byId("delete-post-button").hidden = false;
    updateStatusBadge(post.status);
    setMessage(editorMessage, "");
    renderBlocks();
    renderPostList();
    renderPreview();
    if (window.matchMedia("(max-width: 760px)").matches) {
      byId("post-form").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function sortPostsByNewest(items) {
    return [...items].sort((left, right) => {
      const leftDate = new Date(left.created_at || left.updated_at || 0).getTime();
      const rightDate = new Date(right.created_at || right.updated_at || 0).getTime();
      return rightDate - leftDate || Number(right.id) - Number(left.id);
    });
  }

  function createPostListItem(post) {
    const button = document.createElement("button");
    button.className = "admin-post-item";
    button.type = "button";
    button.setAttribute("aria-current", String(post.id === editingPostId));
    const title = document.createElement("strong");
    title.textContent = post.title;
    const metadata = document.createElement("span");
    metadata.textContent = `${statusLabel(post.status)} · ${displayDate(post.published_at)}`;
    button.append(title, metadata);
    button.addEventListener("click", () => {
      if (allPostsDialog.open) allPostsDialog.close();
      openPost(post);
    });
    return button;
  }

  function renderPostList() {
    const newestPosts = sortPostsByNewest(posts);
    const visiblePosts = newestPosts.slice(0, 5);
    postList.replaceChildren(...visiblePosts.map(createPostListItem));
    allPostList.replaceChildren(...newestPosts.map(createPostListItem));
    byId("post-count").textContent = String(posts.length);
    byId("empty-post-list").hidden = posts.length !== 0;
    showAllPostsButton.hidden = posts.length <= 5;
  }

  function createLabel(text, control) {
    const label = document.createElement("label");
    label.append(document.createTextNode(text), control);
    return label;
  }

  function createInput(value, placeholder, onInput, attributes = {}) {
    const input = document.createElement("input");
    input.value = value || "";
    input.placeholder = placeholder || "";
    for (const [name, attributeValue] of Object.entries(attributes)) {
      input.setAttribute(name, attributeValue);
    }
    input.addEventListener("input", () => onInput(input.value));
    return input;
  }

  function createTextarea(value, placeholder, onInput) {
    const textarea = document.createElement("textarea");
    textarea.rows = 4;
    textarea.value = value || "";
    textarea.placeholder = placeholder;
    textarea.addEventListener("input", () => onInput(textarea.value));
    return textarea;
  }

  function createSelect(options, selected, onChange) {
    const select = document.createElement("select");
    for (const [value, label] of options) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      option.selected = value === String(selected);
      select.append(option);
    }
    select.addEventListener("change", () => onChange(select.value));
    return select;
  }

  function setBlockContent(index, key, value) {
    blocks[index].content[key] = value;
    renderPreview();
  }

  async function uploadImage(index, file, preview) {
    if (!file) return;
    const supportedTypes = new Map([
      ["jpg", "image/jpeg"],
      ["jpeg", "image/jpeg"],
      ["png", "image/png"],
      ["webp", "image/webp"],
      ["gif", "image/gif"],
    ]);
    const extension = file.name.split(".").pop()?.toLowerCase() || "";
    const expectedType = supportedTypes.get(extension);
    const contentType = file.type || expectedType || "";
    if (!expectedType || contentType !== expectedType) {
      setMessage(editorMessage, "Formato não aceito. Escolha uma imagem JPG, PNG, WebP ou GIF.", "error");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setMessage(editorMessage, "A imagem excede o limite de 10 MB.", "error");
      return;
    }
    const uploadFile = file.type === contentType ? file : new File([file], file.name, { type: contentType });
    setMessage(editorMessage, "Enviando imagem...");
    try {
      const form = new FormData();
      form.append("file", uploadFile);
      const result = await request("/api/admin/media", { method: "POST", body: form });
      setBlockContent(index, "url", result.url);
      preview.src = result.url.startsWith("/media/") ? `${apiBase}${result.url}` : result.url;
      preview.hidden = false;
      renderPreview();
      setMessage(editorMessage, `${file.name} enviada. Salve ou publique para guardar as alterações.`, "success");
    } catch (error) {
      setMessage(editorMessage, displayError(error), "error");
    }
  }

  function renderBlocks() {
    const cards = blocks.map((block, index) => {
      const card = document.createElement("section");
      card.className = "admin-block-card";
      const head = document.createElement("div");
      head.className = "admin-block-card-head";
      const kind = document.createElement("span");
      kind.className = "admin-block-kind";
      kind.textContent = { text: "Texto", heading: "Título", image: "Imagem", quote: "Citação" }[block.type];
      const controls = document.createElement("div");
      controls.className = "admin-block-controls";

      for (const [action, label, disabled] of [
        ["up", "↑", index === 0],
        ["down", "↓", index === blocks.length - 1],
        ["remove", "×", false],
      ]) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "admin-icon-button";
        button.dataset.action = action;
        button.textContent = label;
        button.setAttribute("aria-label", {
          up: "Mover bloco para cima",
          down: "Mover bloco para baixo",
          remove: "Remover bloco",
        }[action]);
        button.disabled = disabled;
        button.addEventListener("click", () => {
          if (action === "remove") blocks.splice(index, 1);
          else {
            const destination = action === "up" ? index - 1 : index + 1;
            [blocks[index], blocks[destination]] = [blocks[destination], blocks[index]];
          }
          renderBlocks();
        });
        controls.append(button);
      }
      head.append(kind, controls);
      card.append(head);

      const fields = document.createElement("div");
      fields.className = "admin-block-fields";
      if (block.type === "text") {
        fields.append(
          createLabel("Parágrafo", createTextarea(block.content.text, "Escreva seu texto...", (value) => setBlockContent(index, "text", value)))
        );
      } else if (block.type === "heading") {
        const row = document.createElement("div");
        row.className = "admin-two-columns";
        row.append(
          createLabel("Título", createInput(block.content.text, "Título da seção", (value) => setBlockContent(index, "text", value))),
          createLabel("Nível", createSelect([["2", "Título grande"], ["3", "Título médio"], ["4", "Título pequeno"]], block.content.level || 2, (value) => setBlockContent(index, "level", Number(value))))
        );
        fields.append(row);
      } else if (block.type === "quote") {
        fields.append(
          createLabel("Citação", createTextarea(block.content.text, "Escreva uma frase para destacar...", (value) => setBlockContent(index, "text", value)))
        );
      } else if (block.type === "image") {
        fields.append(
          createLabel("Texto alternativo", createInput(block.content.alt, "Descreva a imagem", (value) => setBlockContent(index, "alt", value), { maxlength: "300" }))
        );
        const row = document.createElement("div");
        row.className = "admin-two-columns";
        row.append(
          createLabel("Alinhamento", createSelect([["left", "Esquerda"], ["center", "Centro"], ["right", "Direita"]], block.content.align || "center", (value) => setBlockContent(index, "align", value))),
          createLabel("Largura", createSelect([["small", "Pequena"], ["medium", "Média"], ["large", "Grande"], ["full", "Total"]], block.content.width || "large", (value) => setBlockContent(index, "width", value)))
        );
        fields.append(row);

        const uploadControl = document.createElement("div");
        uploadControl.className = "admin-upload-control";
        const uploadButton = document.createElement("button");
        uploadButton.type = "button";
        uploadButton.className = "admin-upload-button";
        uploadButton.textContent = "Escolher imagem";
        const fileInput = document.createElement("input");
        fileInput.type = "file";
        fileInput.accept = "image/jpeg,image/png,image/webp,image/gif";
        fileInput.id = `admin-image-upload-${index}`;
        fileInput.setAttribute("aria-label", "Escolher imagem do computador");
        fileInput.hidden = true;
        uploadButton.addEventListener("click", () => fileInput.click());
        const uploadHint = document.createElement("small");
        uploadHint.className = "admin-upload-hint";
        uploadHint.textContent = "JPG, PNG, WebP ou GIF · até 10 MB";
        const preview = document.createElement("img");
        preview.className = "admin-image-preview";
        preview.alt = "Prévia da imagem";
        preview.hidden = true;
        if (block.content.url) {
          preview.src = block.content.url.startsWith("/media/")
            ? `${apiBase}${block.content.url}`
            : block.content.url;
          preview.hidden = false;
        }
        fileInput.addEventListener("change", () => {
          const file = fileInput.files?.[0];
          fileInput.value = "";
          uploadImage(index, file, preview);
        });
        uploadControl.append(uploadButton, fileInput, uploadHint);
        fields.append(uploadControl, preview);
      }

      card.append(fields);
      return card;
    });
    blockList.replaceChildren(...cards);
    if (blocks.length === 0) {
      const empty = document.createElement("p");
      empty.className = "admin-empty-list";
      empty.textContent = "Adicione um bloco para começar a montar sua publicação.";
      blockList.append(empty);
    }
    renderPreview();
  }

  async function refreshPosts(selectId = editingPostId) {
    posts = await request("/api/admin/posts");
    renderPostList();
    if (selectId !== null) {
      const selected = posts.find((post) => post.id === selectId);
      if (selected) openPost(selected);
    }
  }

  async function enterDashboard() {
    showDashboard();
    setMessage(dashboardMessage, "Carregando suas publicações...");
    try {
      await refreshPosts(null);
      setMessage(dashboardMessage, "");
      resetEditor();
    } catch (error) {
      if (error.status !== 401) setMessage(dashboardMessage, displayError(error), "error");
    }
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = loginForm.querySelector("button[type='submit']");
    button.disabled = true;
    setMessage(loginMessage, "Verificando acesso...");
    try {
      const result = await request("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          username: byId("login-username").value.trim(),
          password: byId("login-password").value,
        }),
      });
      token = result.access_token;
      tokenStore.setItem(tokenKey, token);
      byId("login-password").value = "";
      setMessage(loginMessage, "");
      await enterDashboard();
    } catch (error) {
      setMessage(loginMessage, displayError(error), "error");
    } finally {
      button.disabled = false;
    }
  });

  byId("new-post-button").addEventListener("click", resetEditor);
  byId("logout-button").addEventListener("click", () => {
    showLogin();
    setMessage(loginMessage, "Você saiu do painel.", "success");
  });

  byId("post-title").addEventListener("input", (event) => {
    if (!slugWasEdited) byId("post-slug").value = slugify(event.target.value);
    if (!editingPostId) byId("editor-heading").textContent = event.target.value || "Escreva uma publicação";
    renderPreview();
  });
  byId("post-excerpt").addEventListener("input", renderPreview);
  byId("post-slug").addEventListener("input", () => {
    slugWasEdited = true;
  });

  showAllPostsButton.addEventListener("click", () => allPostsDialog.showModal());
  byId("close-all-posts-button").addEventListener("click", () => allPostsDialog.close());
  allPostsDialog.addEventListener("click", (event) => {
    if (event.target === allPostsDialog) allPostsDialog.close();
  });

  document.querySelectorAll("[data-add-block]").forEach((button) => {
    button.addEventListener("click", () => {
      const type = button.dataset.addBlock;
      const content = type === "heading"
        ? { text: "", level: 2 }
        : type === "image"
          ? { url: "", alt: "", align: "center", width: "large" }
          : { text: "" };
      blocks.push({ type, content });
      renderBlocks();
      blockList.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  });

  postForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const saveButton = byId("save-post-button");
    saveButton.disabled = true;
    setMessage(editorMessage, "Salvando...");
    const payload = collectPostPayload();
    try {
      const result = await request(
        editingPostId ? `/api/admin/posts/${editingPostId}` : "/api/admin/posts",
        {
          method: editingPostId ? "PUT" : "POST",
          body: JSON.stringify(payload),
        }
      );
      editingPostId = result.id;
      await refreshPosts(result.id);
      setMessage(editorMessage, "Publicação salva.", "success");
    } catch (error) {
      setMessage(editorMessage, displayError(error), "error");
    } finally {
      saveButton.disabled = false;
    }
  });

  byId("publish-post-button").addEventListener("click", async () => {
    if (!editingPostId) return;
    if (!postForm.reportValidity()) return;
    const publishButton = byId("publish-post-button");
    publishButton.disabled = true;
    setMessage(editorMessage, "Salvando alterações e publicando...");
    try {
      const saved = await request(`/api/admin/posts/${editingPostId}`, {
        method: "PUT",
        body: JSON.stringify(collectPostPayload()),
      });
      const result = await request(`/api/admin/posts/${saved.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "published" }),
      });
      await refreshPosts(result.id);
      setMessage(editorMessage, "Publicação publicada no blog.", "success");
    } catch (error) {
      setMessage(editorMessage, displayError(error), "error");
    } finally {
      const currentPost = posts.find((post) => post.id === editingPostId);
      publishButton.disabled = !editingPostId || currentPost?.status === "published";
    }
  });

  byId("archive-post-button").addEventListener("click", async () => {
    if (!editingPostId) return;
    const currentPost = posts.find((post) => post.id === editingPostId);
    const status = currentPost?.status === "archived" ? "draft" : "archived";
    try {
      const result = await request(`/api/admin/posts/${editingPostId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await refreshPosts(result.id);
      setMessage(editorMessage, status === "archived" ? "Publicação arquivada." : "Publicação restaurada como rascunho.", "success");
    } catch (error) {
      setMessage(editorMessage, displayError(error), "error");
    }
  });

  byId("delete-post-button").addEventListener("click", async () => {
    const post = posts.find((item) => item.id === editingPostId);
    if (!post || !window.confirm(`Excluir definitivamente “${post.title}”?`)) return;
    try {
      await request(`/api/admin/posts/${editingPostId}`, { method: "DELETE" });
      setMessage(dashboardMessage, "Publicação excluída.", "success");
      resetEditor();
      await refreshPosts(null);
    } catch (error) {
      setMessage(editorMessage, displayError(error), "error");
    }
  });

  if (token) {
    enterDashboard();
  }
})();
