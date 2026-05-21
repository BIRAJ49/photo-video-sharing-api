# Photo Video Sharing API

This is a FastAPI backend for a simple photo and video sharing app. It supports user registration, JWT login, authenticated media uploads, a feed endpoint, and deleting your own posts. Uploaded files are stored in ImageKit, and local development uses SQLite.

The repo also includes a React/Vite frontend in the `frontend/` folder.

## Tech Stack

- FastAPI
- SQLAlchemy async
- fastapi-users
- SQLite
- ImageKit
- React and Vite

## Setup

Create a `.env` file:

```bash
cp .env.example .env
```

Fill in these values:

```env
DATABASE_URL=sqlite+aiosqlite:///./test.db
JWT_SECRET=replace-with-a-long-random-secret
IMAGEKIT_PRIVATE_KEY=your-imagekit-private-key
IMAGEKIT_PUBLIC_KEY=your-imagekit-public-key
IMAGEKIT_URL=your-imagekit-url-endpoint
```

Install backend dependencies:

```bash
uv sync
```

Run the API:

```bash
uv run python main.py
```

API base URL:

```text
http://localhost:8000
```

Swagger docs:

```text
http://localhost:8000/docs
```

## Authentication

Most app routes require a JWT token.

First register a user:

```bash
curl -X POST http://localhost:8000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","password":"Password123"}'
```

Then log in:

```bash
curl -X POST http://localhost:8000/auth/jwt/login \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "username=user@example.com&password=Password123"
```

The login response includes an `access_token`. Use it like this:

```bash
Authorization: Bearer YOUR_ACCESS_TOKEN
```

## API Endpoints

### Health Check

```http
GET /
```

Returns a simple message confirming the API is running.

### Register User

```http
POST /auth/register
```

Request body:

```json
{
  "email": "user@example.com",
  "password": "Password123"
}
```

### Login

```http
POST /auth/jwt/login
```

Form fields:

```text
username=user@example.com
password=Password123
```

Returns:

```json
{
  "access_token": "jwt-token",
  "token_type": "bearer"
}
```

### Current User

```http
GET /users/me
```

Requires JWT authentication.

### Upload Media

```http
POST /upload
```

Requires JWT authentication.

Form data:

- `file`: image or video file
- `caption`: optional text caption

Example:

```bash
curl -X POST http://localhost:8000/upload \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -F "caption=My first post" \
  -F "file=@/path/to/image.jpg"
```

Returns the uploaded post:

```json
{
  "id": "post-id",
  "user_id": "user-id",
  "caption": "My first post",
  "url": "https://imagekit.io/...",
  "file_type": "image",
  "file_name": "image.jpg",
  "created_at": "2026-05-21T13:04:26",
  "is_owner": true,
  "email": "user@example.com"
}
```

### Feed

```http
GET /feed
```

Requires JWT authentication.

Returns:

```json
{
  "posts": [
    {
      "id": "post-id",
      "user_id": "user-id",
      "caption": "My first post",
      "url": "https://imagekit.io/...",
      "file_type": "image",
      "file_name": "image.jpg",
      "created_at": "2026-05-21T13:04:26",
      "is_owner": true,
      "email": "user@example.com"
    }
  ]
}
```

### Delete Post

```http
DELETE /posts/{post_id}
```

Requires JWT authentication. A user can only delete their own post.

Example:

```bash
curl -X DELETE http://localhost:8000/posts/POST_ID \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

## Frontend

Install frontend dependencies:

```bash
cd frontend
npm install
```

Run the frontend:

```bash
npm run dev
```

Frontend URL:

```text
http://localhost:5173
```

## Checks

Compile backend:

```bash
uv run python -m compileall backend.py main.py backend_api.py app
```

Build frontend:

```bash
cd frontend
npm run build
```

## Notes

Do not commit `.env`, `.venv`, `test.db`, `frontend/node_modules`, or `frontend/dist`. These are already ignored in `.gitignore`.
