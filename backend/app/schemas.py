from datetime import datetime
from enum import Enum
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, model_validator


class PostStatus(str, Enum):
    draft = "draft"
    published = "published"
    archived = "archived"


class BlockType(str, Enum):
    text = "text"
    heading = "heading"
    image = "image"
    quote = "quote"


class BlockInput(BaseModel):
    position: int = Field(ge=0)
    type: BlockType
    content: dict[str, Any]


def validate_block_positions(blocks: list[BlockInput]) -> list[BlockInput]:
    positions = [block.position for block in blocks]
    if len(positions) != len(set(positions)):
        raise ValueError("Cada bloco deve ter uma posição única.")
    return blocks


class BlockRead(BlockInput):
    id: int
    model_config = ConfigDict(from_attributes=True)


class PostCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    slug: str = Field(min_length=1, max_length=220, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    excerpt: str = Field(default="", max_length=500)
    status: PostStatus = PostStatus.draft
    published_at: datetime | None = None
    blocks: list[BlockInput] = Field(default_factory=list)

    @model_validator(mode="after")
    def positions_are_unique(self) -> "PostCreate":
        validate_block_positions(self.blocks)
        return self


class PostUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    slug: str | None = Field(
        default=None, min_length=1, max_length=220, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$"
    )
    excerpt: str | None = Field(default=None, max_length=500)
    published_at: datetime | None = None
    blocks: list[BlockInput] | None = None

    @model_validator(mode="after")
    def positions_are_unique(self) -> "PostUpdate":
        if self.blocks is not None:
            validate_block_positions(self.blocks)
        return self


class PostStatusUpdate(BaseModel):
    status: PostStatus


class PostRead(BaseModel):
    id: int
    title: str
    slug: str
    excerpt: str
    status: PostStatus
    published_at: datetime | None
    created_at: datetime
    updated_at: datetime
    blocks: list[BlockRead]
    model_config = ConfigDict(from_attributes=True)


class LoginInput(BaseModel):
    username: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=1, max_length=1024)


class TokenRead(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UploadRead(BaseModel):
    url: str
    content_type: str
    size: int
