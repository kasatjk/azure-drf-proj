# Tasks Frontend (React + Vite)

Minimal React frontend built with Vite and plain CSS for the Tasks DRF backend in `../backend/`.

## Structure

- `frontend/src/api.js` — Fetch wrapper for `/api/health/` and `/api/tasks/`
- `frontend/src/App.jsx` — Tasks page with API status badge, create form, filter tabs (`All`, `Active`, `Completed`), inline editing, toggle complete, and delete
- `frontend/src/index.css` — Plain responsive CSS
- `frontend/Dockerfile` — Multi-stage build (`node:22-alpine` → `nginx:alpine`) on port `80`
- `frontend/nginx.conf` — SPA fallback config (with a commented `/api/` proxy example for container networking)
- `frontend/.env.example` — Environment variable template

## Local Setup (Without Docker)

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

The dev server runs on `http://localhost:5173`, which is already allowed in `backend/config/settings.py` CORS defaults.

## Docker Build & Run

Because Vite embeds `VITE_*` variables at build time, pass your backend API URL as a build argument:

```bash
docker build -t tasks-frontend --build-arg VITE_API_BASE_URL=http://localhost:8000/api ./frontend
docker run --rm -p 3000:80 tasks-frontend
```

On an Azure VM, either pass `--build-arg VITE_API_BASE_URL=http://<vm-public-ip>:8000/api` (and add `http://<vm-public-ip>:3000` to `CORS_ALLOWED_ORIGINS` on the backend), or uncomment the `/api/` proxy block in `nginx.conf` and build with `VITE_API_BASE_URL=/api`.
