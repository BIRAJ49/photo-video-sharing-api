import os
import shutil
import tempfile
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import IMAGEKIT_PUBLIC_KEY
from app.db import Post, User, create_db_and_tables, get_async_session
from app.images import imagekit
from app.schemas import UserCreate, UserRead, UserUpdate
from app.users import auth_backend, current_active_user, fastapi_users


@asynccontextmanager
async def lifespan(app: FastAPI):
    await create_db_and_tables()
    yield


app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(fastapi_users.get_auth_router(auth_backend), prefix="/auth/jwt", tags=["auth"])
app.include_router(fastapi_users.get_register_router(UserRead, UserCreate), prefix="/auth", tags=["auth"])
app.include_router(fastapi_users.get_reset_password_router(), prefix="/auth", tags=["auth"])
app.include_router(fastapi_users.get_verify_router(UserRead), prefix="/auth", tags=["auth"])
app.include_router(fastapi_users.get_users_router(UserRead, UserUpdate), prefix="/users", tags=["users"])


@app.get("/")
async def root():
    return {"message": "Photo and video sharing API is running"}


def serialize_post(post: Post, email: str, current_user_id: str):
    return {
        "id": str(post.id),
        "user_id": str(post.user_id),
        "caption": post.caption,
        "url": post.url,
        "file_type": post.file_type,
        "file_name": post.file_name,
        "created_at": post.created_at.isoformat(),
        "is_owner": post.user_id.replace("-", "") == current_user_id.replace("-", ""),
        "email": email,
    }


@app.post("/upload")
async def upload_file(
    file: UploadFile = File(...),
    caption: str = Form(""),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    if not file.filename:
        raise HTTPException(status_code=400, detail="File name is required")

    if not file.content_type or not file.content_type.startswith(("image/", "video/")):
        raise HTTPException(status_code=400, detail="Only image and video uploads are supported")

    if not IMAGEKIT_PUBLIC_KEY:
        raise HTTPException(status_code=500, detail="ImageKit public key is not configured")

    temp_file_path = None

    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=os.path.splitext(file.filename)[1]) as temp_file:
            temp_file_path = temp_file.name
            shutil.copyfileobj(file.file, temp_file)

        with open(temp_file_path, "rb") as upload_file_data:
            upload_result = imagekit.files.upload(
                file=upload_file_data,
                file_name=file.filename,
                public_key=IMAGEKIT_PUBLIC_KEY,
                use_unique_file_name=True,
                tags=["backend-upload"],
            )

        if not upload_result.url:
            raise HTTPException(status_code=500, detail="ImageKit did not return a file URL")

        post = Post(
            user_id=str(user.id),
            caption=caption,
            url=upload_result.url,
            file_type="video" if file.content_type.startswith("video/") else "image",
            file_name=upload_result.name,
        )
        session.add(post)
        await session.commit()
        await session.refresh(post)
        return serialize_post(post, user.email, str(user.id))

    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    finally:
        if temp_file_path and os.path.exists(temp_file_path):
            os.unlink(temp_file_path)
        file.file.close()


@app.get("/feed")
async def get_feed(
    session: AsyncSession = Depends(get_async_session),
    user: User = Depends(current_active_user),
):
    result = await session.execute(
        select(Post, User.email)
        .join(User, func.replace(Post.user_id, "-", "") == func.replace(User.id, "-", ""))
        .order_by(Post.created_at.desc())
    )

    posts_data = [serialize_post(post, email, str(user.id)) for post, email in result.all()]
    return {"posts": posts_data}


@app.delete("/posts/{post_id}")
async def delete_post(
    post_id: str,
    session: AsyncSession = Depends(get_async_session),
    user: User = Depends(current_active_user),
):
    normalized_post_id = post_id.replace("-", "")

    result = await session.execute(select(Post).where(func.replace(Post.id, "-", "") == normalized_post_id))
    post = result.scalars().first()

    if not post:
        raise HTTPException(status_code=404, detail="Post not found")

    if post.user_id.replace("-", "") != str(user.id).replace("-", ""):
        raise HTTPException(status_code=403, detail="You don't have permission to delete this post")

    await session.delete(post)
    await session.commit()

    return {"success": True, "message": "Post deleted successfully"}
