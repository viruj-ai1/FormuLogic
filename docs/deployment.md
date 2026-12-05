# Deployment Guide (Render + Vercel)

## Architecture
- **Backend:** FastAPI + `scientific_engine` deployed on Render (`render.yaml`, `backend/Dockerfile`), backed by Render PostgreSQL.
- **Frontend:** Vite + React SPA deployed on Vercel (`frontend/vercel.json`), communicating via `Authorization: Bearer <token>` headers.

## Environment Variables
### Backend (Render)
- `ENVIRONMENT`: `production` (disables `/docs` and `/redoc`, enforces `sslmode=require` on PostgreSQL).
- `DATABASE_URL`: PostgreSQL connection string (`postgres://` is automatically normalized to `postgresql://`).
- `JWT_SECRET_KEY`: Strong random secret for signing JWT access/refresh tokens.
- `ALLOWED_ORIGINS`: Comma-separated list of allowed frontend origins (e.g., `https://your-app.vercel.app`).
- `S3_BUCKET`, `S3_ENDPOINT_URL`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`: Object storage for uploaded files and PDF reports in production.

### Frontend (Vercel)
- `VITE_API_URL`: Base URL of the Render backend (e.g., `https://qbd-backend.onrender.com`).

## First-Deploy Checklist
1. Create the Render blueprint from `render.yaml` (provisions `qbd-postgres` and `qbd-backend`).
2. Set `ALLOWED_ORIGINS` on Render to your Vercel domain.
3. Verify `preDeployCommand` (`cd backend && alembic upgrade head`) completes and `/health` returns `{"status": "ok", "database": "ok"}`.
4. Deploy `frontend/` on Vercel with `VITE_API_URL` set to the Render URL.
5. Register the initial admin user via `POST /api/auth/register`.

## Backup & Rollback
- **Backup:** `DATABASE_URL=... ./deployment/scripts/backup_db.sh`
- **Restore:** `DATABASE_URL=... ./deployment/scripts/restore_db.sh <backup_file.sql>`
- **Rollback:** Revert the Render deploy to the previous Docker image/commit and run `alembic downgrade -1` if a schema migration must be reverted.

---

## Readiness Report & Remaining Gaps
- **Ready:**
  - `scientific_engine` isolated as an installable package with typed Pydantic models and 36 passing tests (including characterization & golden-dataset validation).
  - JWT + Argon2 auth, role-based access control, login rate limiting, and `audit_logs`.
  - Render (`render.yaml`, `Dockerfile`, `/health` DB check, `alembic upgrade head`) and Vercel (`vercel.json`, SPA rewrites, security headers) configured.
  - GitHub Actions CI running `pytest` and `npm run build` on every PR.
- **Remaining Gaps:**
  - `projects.py`, `qbd.py`, and `doe.py` still use `sqlite3` `get_connection` for some endpoints; full PostgreSQL production parity requires completing their migration to SQLAlchemy `Session` repositories (currently `products.py` and `audit_logs`/`users`/`process_edges`/`doe_study_versions` use SQLAlchemy ORM).
  - Background `/jobs` currently uses in-memory `BackgroundTasks`; for multi-worker production scale, wire Celery + Redis.
