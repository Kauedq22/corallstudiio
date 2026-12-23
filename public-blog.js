(() => {
  const apiBase = (
    window.PORTFOLIO_API_URL ||
    (["localhost", "127.0.0.1"].includes(window.location.hostname)
      ? "http://127.0.0.1:8000"
      : window.location.origin)
  ).replace(/\/$/, "");
  const grid = document.getElementById("blog-grid");
  const feedback = document.getElementById("blog-feedback");
  const dialog = document.getElementById("blog-dialog");
  const closeButton = document.getElementById("blog-dialog-close");
  const formatter = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long" });
  const shortFormatter = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" });

  if (!grid || !feedback || !dialog || !closeButton) return;

  const formatDate = (value) => {
    if (!value) return "";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : formatter.format(date);
  };

  const blockText = (block) => {
    if (typeof block.content === "string") return block.content;
    return typeof block.content?.text === "string" ? block.content.text : "";
  };

  const postExcerpt = (post) => {
    if (post.excerpt?.trim()) return post.excerpt.trim();
    return (post.blocks || [])
      .filter((block) => block.type === "text")
      .map(blockText)
      .find((text) => text.trim()) || "";
  };

  const mediaUrl = (url) => {
    if (typeof url !== "string") return "";
    return url.startsWith("/media/") ? `${apiBase}${url}` : url;
  };

  const openPost = (post) => {
    document.getElementById("blog-dialog-title").textContent = post.title;
    document.getElementById("blog-dialog-meta").textContent = formatDate(post.published_at);
    document.getElementById("blog-dialog-updated").textContent = post.updated_at
      ? `Atualizado: ${shortFormatter.format(new Date(post.updated_at))}`
      : "";
    document.getElementById("blog-dialog-excerpt").textContent = post.excerpt || "";

    const content = document.getElementById("blog-article-content");
    content.replaceChildren();
    for (const block of post.blocks || []) {
      const data = block.content || {};
      if (block.type === "image") {
        if (!data.url) continue;
        const figure = document.createElement("figure");
        const image = document.createElement("img");
        const align = ["left", "center", "right"].includes(data.align) ? data.align : "center";
        const width = ["small", "medium", "large", "full"].includes(data.width)
          ? data.width
          : "large";
        image.src = mediaUrl(data.url);
        image.alt = data.alt || "";
        figure.className = `blog-block-image align-${align} width-${width}`;
        figure.append(image);
        content.append(figure);
      } else if (block.type === "heading") {
        const level = [2, 3, 4].includes(Number(data.level)) ? Number(data.level) : 2;
        const heading = document.createElement(`h${level}`);
        heading.textContent = blockText(block);
        content.append(heading);
      } else if (block.type === "quote") {
        const quote = document.createElement("blockquote");
        quote.className = "blog-block-quote";
        quote.textContent = blockText(block);
        content.append(quote);
      } else if (block.type === "text") {
        const paragraph = document.createElement("p");
        paragraph.className = "blog-block-text";
        paragraph.textContent = blockText(block);
        content.append(paragraph);
      }
    }
    dialog.showModal();
  };

  const createCard = (post) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "blog-card";
    card.setAttribute("aria-label", `Ler ${post.title}`);

    const cover = document.createElement("span");
    cover.className = "blog-card-cover";
    const firstImage = (post.blocks || []).find(
      (block) =>
        block.type === "image" &&
        typeof block.content?.url === "string" &&
        block.content.url.trim(),
    );
    if (firstImage) {
      const background = document.createElement("img");
      background.className = "blog-card-cover-background";
      background.src = mediaUrl(firstImage.content.url);
      background.alt = "";
      background.setAttribute("aria-hidden", "true");
      cover.append(background);
    }

    const logo = document.createElement("img");
    logo.className = "blog-card-logo";
    logo.src = "/src/assets/coral-logo.png";
    logo.alt = "";
    cover.append(logo);

    const body = document.createElement("span");
    body.className = "blog-card-body";
    const title = document.createElement("strong");
    title.textContent = post.title;
    const excerpt = document.createElement("span");
    excerpt.className = "blog-card-excerpt";
    excerpt.textContent = postExcerpt(post);
    const date = document.createElement("span");
    date.className = "blog-card-date";
    date.textContent = formatDate(post.published_at);
    const link = document.createElement("span");
    link.className = "blog-card-link";
    link.textContent = "Ler publicação →";
    body.append(title, excerpt, date, link);
    card.append(cover, body);
    card.addEventListener("click", () => openPost(post));
    return card;
  };

  closeButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });

  fetch(`${apiBase}/api/posts`)
    .then((response) => {
      if (!response.ok) throw new Error(`A API respondeu com status ${response.status}.`);
      return response.json();
    })
    .then((posts) => {
      grid.replaceChildren(...posts.map(createCard));
      feedback.hidden = true;
      if (posts.length === 0) {
        feedback.hidden = false;
        feedback.textContent = "Ainda não há publicações.";
      }
    })
    .catch((error) => {
      feedback.textContent = "Não foi possível carregar as publicações. Tente novamente mais tarde.";
      console.error("Falha ao carregar o blog:", error);
    });
})();
