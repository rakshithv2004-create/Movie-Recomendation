"""
CineAI — Python ML Service
FastAPI application serving movie recommendations powered by OMDB data,
content-based filtering (TF-IDF), and multi-source rating aggregation.
"""

import logging
import os
import re

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from omdb_client import (
    search_movies,
    fetch_movie_by_id,
    fetch_movies_by_ids,
    get_genre_list,
    get_genre_movie_ids,
    get_trending_ids,
    VALID_GENRES,
)
from recommender import score_movies, score_single_movie

logger = logging.getLogger(__name__)

DEBUG = os.getenv("DEBUG", "false").lower() == "true"
ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
    if origin.strip()
]
IMDB_ID_PATTERN = re.compile(r"^tt\d{7,}$")

app = FastAPI(
    title="CineAI ML Service",
    description="AI-powered movie recommendation engine using OMDB",
    version="2.0.0",
    docs_url="/docs" if DEBUG else None,
    redoc_url="/redoc" if DEBUG else None,
    openapi_url="/openapi.json" if DEBUG else None,
)

# CORS — allow the Node.js gateway and local development
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["Content-Type"],
)


def _server_error(message: str, exc: Exception, status_code: int = 500) -> HTTPException:
    logger.exception(message)
    if status_code == 503:
        return HTTPException(status_code=503, detail="External service unavailable")
    return HTTPException(status_code=status_code, detail="Internal server error")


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


@app.get("/")
async def health():
    """Health check endpoint."""
    return {"status": "ok", "service": "CineAI ML Service", "api": "OMDB"}


# ─── Genres ──────────────────────────────────────────────────────

@app.get("/ml/genres")
async def get_genres():
    """Return list of available genres with metadata."""
    try:
        genres = get_genre_list()
        return {"genres": genres}
    except Exception as e:
        raise _server_error("Failed to load genres", e)


# ─── Search ──────────────────────────────────────────────────────

@app.get("/ml/search")
async def search(
    q: str = Query(..., min_length=1, description="Search query"),
    page: int = Query(1, ge=1, le=100),
):
    """
    Search for movies by title.
    Returns basic info (title, year, poster, IMDb ID).
    """
    try:
        data = await search_movies(q, page)
        return {
            "results": data["results"],
            "total_results": data["total_results"],
            "query": q,
            "page": page,
        }
    except ValueError as e:
        raise _server_error("Search request failed", e)
    except ConnectionError as e:
        raise _server_error("Search upstream connection failed", e, status_code=503)


# ─── Movies by Genre ─────────────────────────────────────────────

@app.get("/ml/movies/{genre}")
async def get_movies_by_genre(genre: str):
    """
    Fetch curated movies for a given genre.
    Returns full movie details fetched from OMDB.
    """
    try:
        genre = _validate_genre(genre)
        imdb_ids = get_genre_movie_ids(genre)
        if not imdb_ids:
            raise HTTPException(
                status_code=404,
                detail=f"Genre '{genre}' not found"
            )

        movies = await fetch_movies_by_ids(imdb_ids)
        return {"movies": movies, "genre": genre, "total": len(movies)}
    except HTTPException:
        raise
    except ValueError as e:
        raise _server_error("Genre movie lookup failed", e)
    except ConnectionError as e:
        raise _server_error("Genre movie upstream connection failed", e, status_code=503)


# ─── AI Recommendations ──────────────────────────────────────────

@app.get("/ml/recommend")
async def get_recommendations(
    genre: str = Query(None, description="Genre name to get recommendations for"),
    q: str = Query(None, description="Search query for recommendations"),
):
    """
    Get AI-powered movie recommendations.
    Either browse by genre or search by query.
    Fetches movies, runs ML scoring (TF-IDF + multi-source ratings),
    and returns ranked results.
    """
    try:
        movies = []

        if genre:
            genre = _validate_genre(genre)
            # Genre-based: fetch curated movies
            imdb_ids = get_genre_movie_ids(genre)
            if not imdb_ids:
                return {"recommendations": [], "genre": genre}
            movies = await fetch_movies_by_ids(imdb_ids)

        elif q:
            # Search-based: search then fetch full details
            search_data = await search_movies(q)
            if not search_data["results"]:
                return {"recommendations": [], "query": q}

            imdb_ids = [m["id"] for m in search_data["results"]]
            movies = await fetch_movies_by_ids(imdb_ids)

        else:
            raise HTTPException(
                status_code=400,
                detail="Either 'genre' or 'q' parameter is required"
            )

        if not movies:
            return {"recommendations": [], "genre": genre, "query": q}

        # Run ML scoring pipeline
        scored = await score_movies(movies)

        return {
            "recommendations": scored,
            "genre": genre,
            "query": q,
            "total": len(scored),
        }
    except HTTPException:
        raise
    except ValueError as e:
        raise _server_error("Recommendation request failed", e)
    except ConnectionError as e:
        raise _server_error("Recommendation upstream connection failed", e, status_code=503)


# ─── Movie Detail ─────────────────────────────────────────────────

@app.get("/ml/movie/{imdb_id}")
async def get_movie_detail(imdb_id: str):
    """
    Get detailed movie info with AI analysis:
    - Full movie details from OMDB
    - Multi-source rating breakdown (IMDb, RT, Metacritic)
    - AI recommendation score
    """
    try:
        imdb_id = _validate_imdb_id(imdb_id)
        details = await fetch_movie_by_id(imdb_id)
        if not details:
            raise HTTPException(status_code=404, detail="Movie not found")

        # Compute AI score for this movie
        score_data = score_single_movie(details)

        # Build YouTube search link for trailer
        trailer_search = (
            f"https://www.youtube.com/results?search_query="
            f"{details.get('title', '').replace(' ', '+')}+trailer"
        )

        return {
            "movie": {
                **details,
                "trailer_search_url": trailer_search,
            },
            "ai_score": score_data["ai_score"],
            "ratings": score_data["ratings_breakdown"],
        }
    except HTTPException:
        raise
    except ValueError as e:
        raise _server_error("Movie detail lookup failed", e)
    except ConnectionError as e:
        raise _server_error("Movie detail upstream connection failed", e, status_code=503)


# ─── Trending ─────────────────────────────────────────────────────

@app.get("/ml/trending")
async def get_trending():
    """Get trending/popular movies with AI scoring."""
    try:
        imdb_ids = get_trending_ids()
        movies = await fetch_movies_by_ids(imdb_ids)

        if not movies:
            return {"trending": []}

        scored = await score_movies(movies)
        return {"trending": scored}
    except ValueError as e:
        raise _server_error("Trending lookup failed", e)
    except ConnectionError as e:
        raise _server_error("Trending upstream connection failed", e, status_code=503)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=DEBUG)
