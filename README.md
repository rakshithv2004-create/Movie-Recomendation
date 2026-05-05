# CineAI

Your next favorite movie, found by AI.

CineAI is a movie recommendation web app with a cinematic frontend, OMDB-powered data fetching, and AI-style ranking built from TF-IDF similarity plus aggregated IMDb, Rotten Tomatoes, and Metacritic signals.

## Stack

| Layer | Local Development | Vercel Deployment |
| --- | --- | --- |
| Frontend | `frontend/` static HTML, CSS, JS, GSAP | served as static assets |
| API Layer | `node-api/server.js` Express gateway | `api/index.py` serverless FastAPI wrapper |
| ML / Ranking | `python-ml/` shared Python modules | reused directly by `api/index.py` |
| Data Source | OMDB API | OMDB API |

## Project Structure

```text
frontend/      Static website assets
node-api/      Local Express gateway for development
python-ml/     Shared OMDB + recommendation logic
api/           Vercel serverless API entrypoint
vercel.json    Vercel routing configuration
```

## Features

- AI-ranked movie recommendations with TF-IDF + weighted scoring
- OMDB search, trending titles, genre browsing, and movie detail views
- Cinematic responsive UI with GSAP motion
- Security hardening: validation, CSP headers, SRI, safer rendering
- Local dev mode and Vercel deployment support

## Local Usage

### 1. Configure environment files

Python ML service:

```bash
copy python-ml\.env.example python-ml\.env
```

Node gateway:

```bash
copy node-api\.env.example node-api\.env
```

Then set a real OMDB key in `python-ml/.env`.

### 2. Start the Python ML service

```bash
cd python-ml
pip install -r requirements.txt
python main.py
```

Runs on `http://127.0.0.1:8000`.

### 3. Start the local Node gateway

```bash
cd node-api
npm install
node server.js
```

Runs on `http://localhost:3000`.

### 4. Open the app

Visit `http://localhost:3000`.

## Vercel Deployment

This repo is configured so Vercel serves:

- the static site from `frontend/`
- the serverless API from `api/index.py`

The local `node-api/` server is not used in Vercel production.

### 1. Push the repo to GitHub

Commit your changes and push the project to a GitHub repository.

### 2. Import the project into Vercel

- Open Vercel
- Create a new project from the GitHub repo
- Keep the root directory as the repository root

### 3. Add Vercel environment variables

Add this required variable in the Vercel project settings:

| Name | Required | Purpose |
| --- | --- | --- |
| `OMDB_API_KEY` | Yes | OMDB API access for all movie data |

Optional local-only envs like `ADMIN_API_KEY`, `ALLOWED_ORIGINS`, and `DEBUG` are not required for the Vercel deployment path.

### 4. Deploy

Vercel will use:

- `vercel.json` for routing
- `api/requirements.txt` for Python dependencies
- `api/index.py` for serverless API endpoints

### 5. Verify production

After deployment, check:

- `/api/health`
- search from the homepage
- genre browsing
- movie detail opening

## API Endpoints

These routes are available to the frontend:

- `GET /api/health`
- `GET /api/genres`
- `GET /api/search?q=batman&page=1`
- `GET /api/movies/:genre`
- `GET /api/recommend?genre=Action`
- `GET /api/recommend?q=batman`
- `GET /api/movie/:imdbId`
- `GET /api/trending`

## Deployment Notes

- `frontend/js/api.js` already uses relative `/api` routes, so no frontend API base change is needed for Vercel.
- `vercel.json` rewrites `/css`, `/js`, and `/assets` to `frontend/` so the static site works without changing existing paths.
- `api/index.py` reuses the Python logic from `python-ml/` to avoid duplicating recommendation code.

## Security Notes

- Do not commit real secrets; use `.env.example` for templates.
- Rotate the current OMDB key if it was exposed previously.
- On Vercel, configure secrets in Project Settings -> Environment Variables.
