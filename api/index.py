"""
CineAI Vercel API.

This serverless entrypoint reuses the shared Python ML and OMDB modules
from `python-ml/` so the frontend can be deployed on Vercel without the
local Node gateway.
"""

from __future__ import annotations

import logging
import re
import sys
from pathlib import Path
from urllib.parse import quote_plus

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import JSONResponse

PROJECT_ROOT = Path(__file__).resolve().parent.parent
PYTHON_ML_DIR = PROJECT_ROOT / "python-ml"

if str(PYTHON_ML_DIR) not in sys.path:
    sys.path.insert(0, str(PYTHON_ML_DIR))

from omdb_client import (  # noqa: E402
    VALID_GENRES,
    fetch_movie_by_id,
    fetch_movies_by_ids,
    get_genre_list,
    get_genre_movie_ids,
    get_trending_ids,
    search_movies,
)
from recommender import score_movies, score_single_movie  # noqa: E402

logger = logging.getLogger(__name__)
IMDB_ID_PATTERN = re.compile(r"^tt\d{7,}$")

app = FastAPI(
    title="CineAI Vercel API",
    description="Serverless OMDB-powered API for the CineAI frontend",
    version="1.0.0",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)


def _server_error(message: str, exc: Exception, status_code: int = 500) -> None:
    logger.exception(message)
    if status_code == 503:
        raise HTTPException(status_code=503, detail="External service unavailable")
    raise HTTPException(status_code=status_code, detail="Internal server error")


def _validate_genre(genre: str) -> str:
    normalized = genre.strip()
    if normalized not in VALID_GENRES:
        raise HTTPException(status_code=400, detail="Invalid genre")
    return normalized


def _validate_imdb_id(imdb_id: str) -> str:
    normalized = imdb_id.strip()
    if not IMDB_ID_PATTERN.match(normalized):
        raise HTTPException(status_code=400, detail="Invalid IMDb ID format")
    return normalized


def _build_trailer_search(title: str) -> str:
    return f"https://www.youtube.com/results?search_query={quote_plus(f'{title} trailer')}"


@app.exception_handler(HTTPException)
async def handle_http_exception(_, exc: HTTPException):
    detail = exc.detail if isinstance(exc.detail, str) else "Request failed"
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": detail, "code": exc.status_code},
    )


@app.exception_handler(Exception)
async def handle_unexpected_exception(_, exc: Exception):
    logger.exception("Unhandled Vercel API error")
    return JSONResponse(
        status_code=500,
        content={"error": "Internal server error", "code": 500},
    )


@app.get("/")
@app.get("/health")
@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "CineAI Vercel API", "api": "OMDB"}


@app.get("/genres")
@app.get("/api/genres")
async def get_genres():
    try:
        return {"genres": get_genre_list()}
    except Exception as exc:  # pragma: no cover - runtime guard
        _server_error("Failed to load genres", exc)


@app.get("/search")
@app.get("/api/search")
async def search(
    q: str = Query(..., min_length=1, description="Search query"),
    page: int = Query(1, ge=1, le=100),
):
    try:
        data = await search_movies(q, page)
        return {
            "results": data["results"],
            "total_results": data["total_results"],
            "query": q,
            "page": page,
        }
    except ValueError as exc:
        _server_error("Search request failed", exc)
    except ConnectionError as exc:
        _server_error("Search upstream connection failed", exc, status_code=503)


@app.get("/movies/{genre}")
@app.get("/api/movies/{genre}")
async def get_movies_by_genre(genre: str):
    try:
        genre = _validate_genre(genre)
        imdb_ids = get_genre_movie_ids(genre)
        movies = await fetch_movies_by_ids(imdb_ids)
        return {"movies": movies, "genre": genre, "total": len(movies)}
    except HTTPException:
        raise
    except ValueError as exc:
        _server_error("Genre movie lookup failed", exc)
    except ConnectionError as exc:
        _server_error("Genre movie upstream connection failed", exc, status_code=503)


@app.get("/recommend")
@app.get("/api/recommend")
async def get_recommendations(
    genre: str | None = Query(None, description="Genre name"),
    q: str | None = Query(None, description="Search query"),
):
    try:
        movies = []

        if genre:
            genre = _validate_genre(genre)
            imdb_ids = get_genre_movie_ids(genre)
            movies = await fetch_movies_by_ids(imdb_ids)
        elif q:
            search_data = await search_movies(q)
            imdb_ids = [movie["id"] for movie in search_data["results"]]
            movies = await fetch_movies_by_ids(imdb_ids)
        else:
            raise HTTPException(
                status_code=400,
                detail="Either 'genre' or 'q' parameter is required",
            )

        if not movies:
            return {"recommendations": [], "genre": genre, "query": q, "total": 0}

        scored = await score_movies(movies)
        return {
            "recommendations": scored,
            "genre": genre,
            "query": q,
            "total": len(scored),
        }
    except HTTPException:
        raise
    except ValueError as exc:
        _server_error("Recommendation request failed", exc)
    except ConnectionError as exc:
        _server_error("Recommendation upstream connection failed", exc, status_code=503)


@app.get("/movie/{imdb_id}")
@app.get("/api/movie/{imdb_id}")
async def get_movie_detail(imdb_id: str):
    try:
        imdb_id = _validate_imdb_id(imdb_id)
        details = await fetch_movie_by_id(imdb_id)
        if not details:
            raise HTTPException(status_code=404, detail="Movie not found")

        score_data = score_single_movie(details)

        return {
            "movie": {
                **details,
                "trailer_search_url": _build_trailer_search(details.get("title", "")),
            },
            "ai_score": score_data["ai_score"],
            "ratings": score_data["ratings_breakdown"],
        }
    except HTTPException:
        raise
    except ValueError as exc:
        _server_error("Movie detail lookup failed", exc)
    except ConnectionError as exc:
        _server_error("Movie detail upstream connection failed", exc, status_code=503)


@app.get("/trending")
@app.get("/api/trending")
async def get_trending():
    try:
        movies = await fetch_movies_by_ids(get_trending_ids())
        if not movies:
            return {"trending": []}

        return {"trending": await score_movies(movies)}
    except ValueError as exc:
        _server_error("Trending lookup failed", exc)
    except ConnectionError as exc:
        _server_error("Trending upstream connection failed", exc, status_code=503)


@app.post("/cache/clear")
@app.post("/api/cache/clear")
async def clear_cache():
    raise HTTPException(
        status_code=501,
        detail="Cache clear is not supported in the Vercel deployment",
    )
