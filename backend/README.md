# Tasks API Backend (Django REST Framework + MySQL)

Simple container-ready DRF backend for storing and managing tasks in MySQL, designed to sit beside a React frontend.

## Structure

- `backend/config/` — Django project settings, URLs, WSGI/ASGI, and PyMySQL registration
- `backend/tasks/` — `Task` model, serializer, viewset, router URLs, admin, and tests
- `backend/Dockerfile` — Production image using Gunicorn on port `8000`
- `backend/.env.example` — Environment variable template

## API Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health/` | Health check (verifies DB connectivity) |
| `GET` | `/api/tasks/` | List all tasks |
| `POST` | `/api/tasks/` | Create a task |
| `GET` | `/api/tasks/{id}/` | Retrieve a single task |
| `PUT` / `PATCH` | `/api/tasks/{id}/` | Update a task |
| `DELETE` | `/api/tasks/{id}/` | Delete a task |
| `GET` | `/admin/` | Django admin interface |

### Task Payload Example

```json
{
  "title": "Set up MySQL container",
  "description": "Run MySQL 8 on the shared Docker network",
  "completed": false
}
```

## Local Setup (Without Docker)

```bash
cd backend
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Edit `.env` with your MySQL credentials (or set `DB_ENGINE=sqlite` for a quick test without MySQL), then run:

```bash
python manage.py migrate
python manage.py runserver
```

## Docker Build & Run

```bash
docker build -t tasks-backend ./backend
docker run --rm -p 8000:8000 --env-file ./backend/.env tasks-backend
```

When connecting to a MySQL container on the same Docker network, set `MYSQL_HOST` to the MySQL container/service name (default is `db`), and run migrations once the database is ready:

```bash
docker exec <backend-container> python manage.py migrate
```
