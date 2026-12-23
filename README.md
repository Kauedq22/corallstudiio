# Portfólio e blog

## Stack recomendada

- **Backend:** FastAPI + SQLAlchemy 2 + PyMySQL. FastAPI fornece validação dos contratos, documentação OpenAPI automática e uma estrutura direta para separar as rotas públicas das rotas administrativas.
- **Banco:** MySQL/MariaDB. Importe `database/schema.sql` pelo HeidiSQL; as senhas são armazenadas como hash Argon2, nunca em texto puro.
- **Frontend:** Next.js com React é a melhor opção para um portfólio que precisa de páginas públicas indexáveis, rotas por slug e layouts responsivos. Para máxima flexibilidade no editor, use blocos ordenáveis com TipTap ou Editor.js e renderize cada tipo de bloco em um componente React. O HTML/CSS existente continua utilizável e já consome a listagem pública da API.
- **Runtime:** Python 3.11 ou superior.

## Estrutura

```text
.
├── backend/
│   ├── app/
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── dependencies.py
│   │   ├── main.py
│   │   ├── models.py
│   │   ├── schemas.py
│   │   └── security.py
│   ├── scripts/
│   │   └── create_admin.py
│   ├── .env.example
│   └── requirements.txt
├── database/
│   └── schema.sql
├── public-blog.js
├── public/
│   └── (assets públicos)
├── index.html
└── src/
    └── index.css
```

## Inicialização do backend

1. No HeidiSQL, execute `database/schema.sql`.
2. Abra o terminal dentro de `backend/`, crie/ative um ambiente virtual Python e instale `requirements.txt`.
3. Copie `.env.example` para `.env`; configure a URL do banco, uma `SECRET_KEY` aleatória com pelo menos 32 caracteres e a origem do frontend. Não versione o `.env`.
4. Crie o primeiro administrador:

   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   python -m scripts.create_admin
   ```

5. Inicie a API:

   ```powershell
   uvicorn app.main:app --reload --reload-exclude media
   ```

   A documentação interativa fica em `http://127.0.0.1:8000/docs`. Configure `CORS_ORIGINS` com o endereço onde o frontend realmente roda.

## Rotas

- `POST /api/auth/login` recebe `{"username":"...","password":"..."}` e retorna um token Bearer.
- `GET /api/posts` e `GET /api/posts/{slug}` retornam apenas publicações publicadas.
- `GET /api/admin/posts`, `POST /api/admin/posts`, `PUT /api/admin/posts/{id}`, `PATCH /api/admin/posts/{id}/status` e `DELETE /api/admin/posts/{id}` exigem o token de acesso retornado pelo login no cabeçalho HTTP com esquema Bearer. O `PATCH` aceita status `draft`, `published` ou `archived`; `DELETE` remove definitivamente.
- `POST /api/admin/media` exige autenticação e recebe multipart `file`. Imagens ficam no diretório `MEDIA_DIR` e são servidas em `/media/`. Use um caminho fora da pasta do frontend (o padrão `~/.coral/media` faz isso) para que o Live Server não recarregue o painel a cada upload.

Os blocos usam `position`, `type` (`text`, `heading`, `image` ou `quote`) e `content` JSON. Exemplos: `{"text":"Parágrafo"}`, `{"text":"Título","level":2}`, `{"url":"/media/arquivo.jpg","alt":"Descrição","align":"left","width":"medium"}`. A posição e as propriedades do bloco permitem ordenar e variar alinhamento/largura sem alterar o modelo de post.

## Frontend atual

`public-blog.js` busca `GET /api/posts` no endereço padrão `http://127.0.0.1:8000`. Para apontar a outro host, defina `window.PORTFOLIO_API_URL` antes do script. A página independente do blog fica em `blog/index.html`, servida em `/blog/`; o link Blog da página inicial abre essa página em uma nova aba. Os cartões e artigos são montados usando APIs DOM seguras.

## Painel administrativo

O editor fornece uma prévia ao vivo do artigo completo com os mesmos blocos, ordem, imagens e resumo da publicação. A lista “Suas histórias” mostra as cinco publicações mais recentes; quando existem mais, o botão “Ver mais” abre um modal com a lista completa, e selecionar uma história no modal carrega seu conteúdo no editor.

Depois de criar um administrador com `python -m scripts.create_admin` e iniciar a API, sirva a pasta raiz do projeto em outra janela do terminal, dentro de `backend/`:

```powershell
python -m http.server 5173 --directory ..
```

Abra `http://127.0.0.1:5173/admin.html` para entrar e gerenciar publicações. A página usa a API em `http://127.0.0.1:8000` por padrão e o token fica somente na sessão atual do navegador. Para parar cada servidor, use `Ctrl+C` no terminal correspondente.

Se alterar `MEDIA_DIR` em `backend/.env`, reinicie a API para carregar o novo caminho. O diretório padrão `~/.coral/media` fica fora da pasta servida pelo frontend, evitando que um upload acione a atualização automática do Live Server.

Para adicionar uma imagem, crie/abra um bloco **Imagem**, clique em **Escolher imagem** e selecione JPG, PNG, WebP ou GIF de até 10 MB. A prévia aparece após o upload; salve ou publique o post para persistir a referência ao arquivo.

## Publicação em hospedagem

O projeto já possui `requirements.txt` na raiz e um `Procfile` para iniciar o FastAPI:

```text
uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port $PORT
```

Configure estas variáveis de ambiente no provedor de hospedagem:

- `DATABASE_URL`: URL completa do banco MySQL/MariaDB remoto.
- `SECRET_KEY`: valor aleatório com pelo menos 32 caracteres.
- `ACCESS_TOKEN_EXPIRE_MINUTES`: opcional; padrão `60`.
- `CORS_ORIGINS`: origem do site, por exemplo `https://seudominio.com`.
- `MEDIA_DIR`: diretório persistente para uploads.
- `MAX_UPLOAD_SIZE_MB`: opcional; padrão `10`.

Importe `database/schema.sql` no banco remoto antes da primeira execução e crie o administrador com `python -m scripts.create_admin` executado dentro da pasta `backend`.

Como o backend serve também os arquivos estáticos da raiz do projeto, em produção o frontend pode acessar a API pela mesma origem. Em ambiente local, ele continua usando `http://127.0.0.1:8000`.
