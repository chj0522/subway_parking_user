# 작업자 : 최현준
# 작업일 : 2026-12-29

"""Support API input validation."""
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator


class StrictInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class InquiryCreate(StrictInput):
    category: str = Field(min_length=1, max_length=100)
    subject: str = Field(min_length=1, max_length=100)
    message: str = Field(min_length=1, max_length=2000)
    reply_email: str = Field(min_length=3, max_length=254)

    @field_validator("reply_email")
    @classmethod
    def email_format(cls, value):
        if not value.count("@") == 1 or not all(value.split("@")) or any(c.isspace() for c in value):
            raise ValueError("이메일 형식이 올바르지 않습니다.")
        return value


class BugCreate(StrictInput):
    area: str = Field(min_length=1, max_length=100)
    subject: str = Field(min_length=1, max_length=100)
    description: str = Field(min_length=1, max_length=2000)
    steps: str = Field(default="", max_length=2000)
    environment: str = Field(default="", max_length=200)
    reply_email: str = Field(min_length=3, max_length=254)

    _email_format = field_validator("reply_email")(InquiryCreate.email_format.__func__)


class TicketUpdate(StrictInput):
    status: Literal["received", "in_progress", "resolved"]
    reply: str = Field(max_length=5000)


class NoticeCreate(StrictInput):
    category: str = Field(min_length=1, max_length=100)
    title: str = Field(min_length=1, max_length=100)
    content: str = Field(min_length=1, max_length=5000)
    published: bool = True
