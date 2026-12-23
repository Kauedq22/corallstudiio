from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.config import get_settings
from app.database import get_db
from app.dependencies import AdminUser
from app.models import Post, PostBlock, User
from app.schemas import (
    BlockInput,
    LoginInput,
    PostCreate,
    PostRead,
    PostStatus,
    PostStatusUpdate,
    PostUpdate,
    TokenRead,
    UploadRead,
)
from app.security import create_access_token, verify_password

settings = get_settings()
media_path = Path(settings.media_dir).expanduser().resolve()
media_path.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="Portfolio API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)
app.mount("/media", StaticFiles(directory=media_path), name="media")


def load_post(db: Session, post_id: int) -> Post | None:
    return db.scalar(
        select(Post).options(selectinload(Post.blocks)).where(Post.id == post_id)
    )


def save_post(db: Session, post: Post) -> Post:
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(status_code=409, detail="O slug já está em uso.") from error
    return load_post(db, post.id) or post


def replace_blocks(db: Session, post: Post, blocks: list[BlockInput]) -> None:
    post.blocks.clear()
    if post.id is not None:
        db.flush()
    post.blocks.extend(
        PostBlock(position=block.position, type=block.type.value, content=block.content)
        for block in blocks
    )


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/auth/login", response_model=TokenRead)
def login(payload: LoginInput, db: Session = Depends(get_db)) -> TokenRead:
    user = db.scalar(select(User).where(User.username == payload.username))
    if user is None or user.role != "admin" or not verify_password(
        payload.password, user.password_hash
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuário ou senha inválidos.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return TokenRead(access_token=create_access_token(user.username))


@app.get("/api/posts", response_model=list[PostRead])
def list_public_posts(db: Session = Depends(get_db)) -> list[Post]:
    statement = (
        select(Post)
        .options(selectinload(Post.blocks))
        .where(Post.status == PostStatus.published.value)
        .order_by(Post.published_at.desc(), Post.id.desc())
    )
    return list(db.scalars(statement).all())


@app.get("/api/posts/{slug}", response_model=PostRead)
def get_public_post(slug: str, db: Session = Depends(get_db)) -> Post:
    post = db.scalar(
        select(Post)
        .options(selectinload(Post.blocks))
        .where(Post.slug == slug, Post.status == PostStatus.published.value)
    )
    if post is None:
        raise HTTPException(status_code=404, detail="Publicação não encontrada.")
    return post


@app.get("/api/admin/posts", response_model=list[PostRead])
def list_admin_posts(_: AdminUser, db: Session = Depends(get_db)) -> list[Post]:
    statement = select(Post).options(selectinload(Post.blocks)).order_by(Post.updated_at.desc())
    return list(db.scalars(statement).all())


@app.post("/api/admin/posts", response_model=PostRead, status_code=status.HTTP_201_CREATED)
def create_post(
    payload: PostCreate, admin: AdminUser, db: Session = Depends(get_db)
) -> Post:
    post = Post(
        author_id=admin.id,
        title=payload.title,
        slug=payload.slug,
        excerpt=payload.excerpt,
        status=payload.status.value,
        published_at=(
            payload.published_at
            or (datetime.now(UTC) if payload.status == PostStatus.published else None)
        ),
    )
    replace_blocks(db, post, payload.blocks)
    db.add(post)
    return save_post(db, post)


@app.put("/api/admin/posts/{post_id}", response_model=PostRead)
def update_post(
    post_id: int, payload: PostUpdate, _: AdminUser, db: Session = Depends(get_db)
) -> Post:
    post = load_post(db, post_id)
    if post is None:
        raise HTTPException(status_code=404, detail="Publicação não encontrada.")

    changes = payload.model_dump(exclude_unset=True)
    blocks = changes.pop("blocks", None)
    for field, value in changes.items():
        setattr(post, field, value)
    if blocks is not None:
        replace_blocks(db, post, payload.blocks or [])
    return save_post(db, post)


@app.patch("/api/admin/posts/{post_id}/status", response_model=PostRead)
def update_post_status(
    post_id: int,
    payload: PostStatusUpdate,
    _: AdminUser,
    db: Session = Depends(get_db),
) -> Post:
    post = load_post(db, post_id)
    if post is None:
        raise HTTPException(status_code=404, detail="Publicação não encontrada.")
    post.status = payload.status.value
    if payload.status == PostStatus.published and post.published_at is None:
        post.published_at = datetime.now(UTC)
    return save_post(db, post)


@app.delete("/api/admin/posts/{post_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_post(post_id: int, _: AdminUser, db: Session = Depends(get_db)) -> None:
    post = db.get(Post, post_id)
    if post is None:
        raise HTTPException(status_code=404, detail="Publicação não encontrada.")
    db.delete(post)
    db.commit()


@app.post("/api/admin/media", response_model=UploadRead, status_code=status.HTTP_201_CREATED)
async def upload_media(
    _: AdminUser, file: UploadFile = File(...)
) -> UploadRead:
    allowed_types = {
        "image/jpeg": ".jpg",
        "image/png": ".png",
        "image/webp": ".webp",
        "image/gif": ".gif",
    }
    content_type = file.content_type or ""
    extension = allowed_types.get(content_type)
    if extension is None:
        raise HTTPException(status_code=415, detail="Formato não permitido.")

    max_size = settings.max_upload_size_mb * 1024 * 1024
    content = await file.read(max_size + 1)
    if len(content) > max_size:
        raise HTTPException(status_code=413, detail="A imagem excede o limite de tamanho.")
    if not content:
        raise HTTPException(status_code=400, detail="O arquivo está vazio.")
    signatures = {
        "image/jpeg": lambda data: data.startswith(b"\xff\xd8\xff"),
        "image/png": lambda data: data.startswith(b"\x89PNG\r\n\x1a\n"),
        "image/webp": lambda data: data.startswith(b"RIFF") and data[8:12] == b"WEBP",
        "image/gif": lambda data: data.startswith((b"GIF87a", b"GIF89a")),
    }
    if not signatures[content_type](content):
        raise HTTPException(status_code=415, detail="O conteúdo não corresponde ao formato enviado.")

    filename = f"{uuid4().hex}{extension}"
    destination = media_path / filename
    with destination.open("wb") as media_file:
        media_file.write(content)

    return UploadRead(
        url=f"/media/{filename}",
        content_type=content_type,
        size=len(content),
    )


frontend_path = Path(__file__).resolve().parents[2]
app.mount("/", StaticFiles(directory=frontend_path, html=True), name="frontend")
