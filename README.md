# Local Testing, GitHub Publishing & Azure VM Deployment Guide

This guide covers running the stack (`mysql`, `backend`, `frontend`) locally, publishing it to GitHub, and deploying it as Docker containers inside an **Azure Linux VM** using the same repository files.

---

## 1. Architecture (Default Setup)

Only one port (`FRONTEND_PORT`, default `80`) is exposed to the host/internet. `backend` and `db` stay private on the Docker bridge network.

```text
Browser ──► :80 [ frontend (Nginx) ]
                    ├── /      ──► React static build (/usr/share/nginx/html)
                    └── /api/  ──► http://backend:8000/api/ [ DRF + Gunicorn ]
                                          └── :3306 [ db (MySQL 8.4) ]
```

Because Nginx proxies `/api/` to the backend container, the browser only talks to one origin — no CORS headaches locally or on the VM, and only port `80` needs to be opened in Azure.

---

## 2. What Was Already Fixed in the Repo

- **[backend/requirements.txt](backend/requirements.txt)** & **[backend/pyproject.toml](backend/pyproject.toml)**: Added `cryptography>=42.0,<47.0` (required by `PyMySQL` for MySQL 8.0/8.4 `caching_sha2_password` auth) and aligned `requires-python` to `>=3.12` to match `python:3.12-slim`.
- **[backend/entrypoint.sh](backend/entrypoint.sh)** & **[backend/Dockerfile](backend/Dockerfile)**: Waits for MySQL to accept connections (skipped for SQLite), automatically runs `python manage.py migrate --noinput` (controlled by `RUN_MIGRATIONS`), strips CRLF if checked out on Windows, and then starts Gunicorn.
- **[backend/config/settings.py](backend/config/settings.py)** & **[backend/.env.example](backend/.env.example)**: Added env-driven `CSRF_TRUSTED_ORIGINS` (needed if using `/admin/` over a public IP or HTTPS).
- **[frontend/nginx.conf](frontend/nginx.conf)**: Enabled the `/api/` reverse proxy using Docker's embedded DNS resolver (`127.0.0.11`) so Nginx starts cleanly even standalone and re-resolves if `backend` restarts.
- **[frontend/Dockerfile](frontend/Dockerfile)**: Switched `npm install` to `npm ci` for reproducible builds from `package-lock.json`.
- **[docker-compose.yml](docker-compose.yml)** & **[.env.example](.env.example)**: Added full orchestration (`db`, `backend`, `frontend`), persistent `mysql_data` volume, healthchecks, `depends_on` ordering, restart policies, and environment-driven config.
- **[.gitattributes](.gitattributes)** & **[.gitignore](.gitignore)**: Enforced LF line endings for scripts/Dockerfiles/configs across Windows → GitHub → Linux VM, and ensured `.env` / `.env.*` stay ignored while `!.env.example` stays tracked.

---

## 3. Changes You Must Make Later on the Azure VM (and Optional Upgrades)

These items cannot be hardcoded in the repo because they depend on your VM, secrets, or practice goals:

### Required on the VM
1. **Create `.env` from `.env.example`** on the VM with real values:
   - `DJANGO_SECRET_KEY`: generate a unique random key on the VM.
   - `DJANGO_DEBUG=False`.
   - `DJANGO_ALLOWED_HOSTS=<VM_PUBLIC_IP>,localhost,127.0.0.1,backend` (keep `localhost,127.0.0.1` so the backend Docker healthcheck keeps passing!).
   - `MYSQL_PASSWORD` and `MYSQL_ROOT_PASSWORD`: replace defaults **before** the first `docker compose up` (MySQL only reads these when initializing an empty `mysql_data` volume).
   - `CSRF_TRUSTED_ORIGINS=http://<VM_PUBLIC_IP>` (needed if logging into `/admin/`).
2. **Azure NSG firewall rules**: open inbound TCP `80` (and keep `22` restricted to your IP if desired). **Do not** open `3306` publicly.
3. **If using a public IP that changes** (e.g., if you didn't keep a static IP and deallocated the VM): update `DJANGO_ALLOWED_HOSTS` and `CSRF_TRUSTED_ORIGINS` in `.env`, then run `docker compose up -d`. Because `VITE_API_BASE_URL=/api` is relative, you do **not** need to rebuild the frontend when the IP changes!

### Optional (Depending on What You Want to Practice)
- **Using Django Admin (`/admin/`) with `DJANGO_DEBUG=False`:**
  - Gunicorn does not serve static files, so `/admin/` will render unstyled unless you add `whitenoise` (and run `collectstatic`) or share a `staticfiles` volume with Nginx.
  - Also add a `location /admin/` proxy block to `frontend/nginx.conf` (and `/static/` if Nginx serves static files).
- **HTTPS / custom domain:**
  - Put Caddy or Certbot + Nginx in front (or inside the `frontend` container), open port `443` in the NSG, and add `https://<your-domain>` to `CSRF_TRUSTED_ORIGINS` and `<your-domain>` to `DJANGO_ALLOWED_HOSTS`.
- **Small VM memory (`Standard_B1s` / 1 GB RAM):**
  - Building React/Vite (`npm run build`) inside Docker can OOM on 1 GB RAM. Either use `Standard_B2s` (recommended) or add a 2 GB swap file on the VM.
- **Direct backend port exposure (instead of Nginx proxy):**
  - Only if you specifically want to practice CORS and multi-port NSG rules: expose `"8000:8000"` under `backend.ports` in Compose, open port `8000` in the NSG, set `VITE_API_BASE_URL=http://<VM_PUBLIC_IP>:8000/api` and `CORS_ALLOWED_ORIGINS=http://<VM_PUBLIC_IP>`, then run `docker compose up -d --build`.
- **Lockfile sync if you use `uv` locally:**
  - `backend/uv.lock` was not regenerated. If you use `uv` instead of `pip`, run `cd backend && uv lock` after updating `pyproject.toml`.

---

## 4. Local Testing Workflows

### 4A. Local Full Stack with Docker Compose (Recommended — mirrors Azure VM)

From the repo root:

```powershell
# Windows PowerShell
Copy-Item .env.example .env
# (Linux/macOS: cp .env.example .env)
```

*(If port `80` is already in use locally, edit `.env` and set `FRONTEND_PORT=3000`.)*

```bash
docker compose up -d --build
docker compose ps
```

Verify:
- Open `http://localhost` (or `http://localhost:3000` if you changed `FRONTEND_PORT`).
- Check health: `curl http://localhost/api/health/` → `{"status":"ok","database":"connected"}`.
- Check logs: `docker compose logs -f`.
- Stop (keeping MySQL data): `docker compose down`.
- Stop and wipe MySQL data (clean slate): `docker compose down -v`.

### 4B. Fast Local Dev Without Docker (Unchanged)

Your existing local files (`backend/.env` with `DB_ENGINE=sqlite` and `frontend/.env` with `VITE_API_BASE_URL=http://localhost:8000/api`) continue to work untouched:

```bash
# Terminal 1 (backend)
cd backend
python manage.py runserver

# Terminal 2 (frontend)
cd frontend
npm run dev
```

*(Backend runs at `http://127.0.0.1:8000`, frontend at `http://localhost:5173`.)*

---

## 5. Publish to GitHub

From the repository root:

```bash
git init -b main
git add .
git status
```

**Before committing, double-check `git status`:**
- `.env`, `backend/.env`, `frontend/.env`, and `backend/db.sqlite3` must **NOT** be listed.
- `.env.example`, `backend/.env.example`, `frontend/.env.example`, `docker-compose.yml`, `.gitattributes`, and `backend/entrypoint.sh` **should** be listed.

Commit and push to a new empty GitHub repository:

```bash
git commit -m "Prepare Docker Compose setup for local and Azure VM deployment"
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

---

## 6. Provision & Deploy on the Azure VM (via GitHub)

### 6.1 Create the Azure VM & Open Port 80

```bash
RG="rg-tasks-practice"
LOCATION="westeurope"      # pick a nearby region
VM_NAME="vm-tasks-docker"
ADMIN_USER="azureuser"

az group create --name "$RG" --location "$LOCATION"

az vm create \
  --resource-group "$RG" \
  --name "$VM_NAME" \
  --image Ubuntu2404 \
  --size Standard_B2s \
  --admin-username "$ADMIN_USER" \
  --generate-ssh-keys \
  --public-ip-sku Standard

az vm open-port --resource-group "$RG" --name "$VM_NAME" --port 80 --priority 1001

# Print public IP
az vm show -d -g "$RG" -n "$VM_NAME" --query publicIps -o tsv
```

### 6.2 Install Docker on the VM

```bash
ssh azureuser@<VM_PUBLIC_IP>

curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
```

Log out and SSH back in so the `docker` group applies, then verify:

```bash
docker --version
docker compose version
```

### 6.3 Clone from GitHub & Configure `.env`

```bash
# Public repo
git clone https://github.com/<your-username>/<your-repo>.git ~/azure-drf-proj
cd ~/azure-drf-proj
```

*(If the repo is **private**, create a read-only GitHub Deploy Key on the VM with `ssh-keygen -t ed25519`, add `~/.ssh/id_ed25519.pub` under GitHub Repo → Settings → Deploy keys, and clone via `git@github.com:<your-username>/<your-repo>.git`.)*

Create your VM environment file:

```bash
cp .env.example .env
python3 -c "import secrets; print(secrets.token_urlsafe(50))"
nano .env
```

Set at minimum in `.env`:

```env
FRONTEND_PORT=80
VITE_API_BASE_URL=/api

DJANGO_SECRET_KEY=<paste-generated-secret>
DJANGO_DEBUG=False
DJANGO_ALLOWED_HOSTS=<VM_PUBLIC_IP>,localhost,127.0.0.1,backend
RUN_MIGRATIONS=true
CSRF_TRUSTED_ORIGINS=http://<VM_PUBLIC_IP>

DB_ENGINE=mysql
MYSQL_DATABASE=tasks_db
MYSQL_USER=tasks_user
MYSQL_PASSWORD=<strong-unique-password>
MYSQL_ROOT_PASSWORD=<strong-unique-root-password>
MYSQL_HOST=db
MYSQL_PORT=3306
```

### 6.4 Start the Stack

```bash
docker compose up -d --build
docker compose ps
```

Migrations run automatically on startup via `backend/entrypoint.sh`. Check logs to confirm:

```bash
docker compose logs backend
```

### 6.5 Verify

```bash
curl http://<VM_PUBLIC_IP>/api/health/
# Expected: {"status":"ok","database":"connected"}
```

Open `http://<VM_PUBLIC_IP>` in your browser, confirm the green API badge, add/edit/toggle/delete a task, then test persistence:

```bash
docker compose restart
```

---

## 7. Updating the VM After Future GitHub Pushes

Whenever you push changes to `main`:

```bash
ssh azureuser@<VM_PUBLIC_IP>
cd ~/azure-drf-proj
git pull
docker compose up -d --build
```

Your MySQL data stays intact in the `mysql_data` Docker volume, and any new Django migrations are applied automatically when `backend` restarts.

---

## 8. Troubleshooting

| Symptom | Likely Cause | Fix |
| --- | --- | --- |
| `backend` healthcheck fails / `400 Bad Request` | `localhost,127.0.0.1` or `<VM_PUBLIC_IP>` missing from `DJANGO_ALLOWED_HOSTS` | Add them to `.env` and run `docker compose up -d backend` |
| `Access denied for user` on MySQL | Password changed in `.env` *after* `mysql_data` volume was already initialized | Either revert `.env` password or reset volume (**deletes data**): `docker compose down -v && docker compose up -d` |
| Site times out from browser | Azure NSG port `80` blocked or wrong `FRONTEND_PORT` | Check NSG inbound rules and confirm `FRONTEND_PORT=80` in `.env` |
| `frontend` still calls `localhost:8000` | Built with wrong `VITE_API_BASE_URL` | Set `VITE_API_BASE_URL=/api` in `.env` and run `docker compose up -d --build frontend` |
| `exec /app/entrypoint.sh: no such file or directory` | Script had CRLF endings | Already handled by `.gitattributes` and `sed` in `backend/Dockerfile`; rebuild with `--no-cache` |
| Build killed / hangs on VM | Out of memory on small VM size | Use `Standard_B2s` or add a swap file |

---

## 9. Cleanup (Stop Billing)

Delete the entire resource group when finished practicing:

```bash
az group delete --name rg-tasks-practice --yes --no-wait
```
