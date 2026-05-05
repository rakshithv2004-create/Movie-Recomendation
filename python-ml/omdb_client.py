"""
OMDB API Client — Async HTTP client for the Open Movie Database API.
Handles search, detail fetching, curated genre lists, and retry logic.
"""

import os
import asyncio
import httpx
from dotenv import load_dotenv

load_dotenv()

OMDB_API_KEY = os.getenv("OMDB_API_KEY", "")
OMDB_BASE_URL = "https://www.omdbapi.com/"

# Retry config
MAX_RETRIES = 3
BACKOFF_FACTOR = 1.5

# ─── Curated IMDb IDs per Genre ─────────────────────────────────
# Since OMDB has no genre-based discovery, we maintain popular movies per genre.
GENRE_MOVIES = {
    "Action": [
        "tt0468569", "tt1375666", "tt2015381", "tt0133093", "tt0816692",
        "tt4154796", "tt0848228", "tt1345836", "tt0372784", "tt2911666",
        "tt4154756", "tt1631867", "tt0167260", "tt0076759", "tt10872600",
    ],
    "Adventure": [
        "tt0120737", "tt0167260", "tt0167261", "tt2380307", "tt0903624",
        "tt0360717", "tt1300854", "tt1136608", "tt0082971", "tt0097576",
        "tt2267998", "tt0317705", "tt0449088", "tt4633694", "tt9362722",
    ],
    "Animation": [
        "tt2948356", "tt0910970", "tt0435761", "tt0266543", "tt2096673",
        "tt0198781", "tt0114709", "tt0126029", "tt0892769", "tt1049413",
        "tt0382932", "tt0110357", "tt4633694", "tt9362722", "tt5311514",
    ],
    "Comedy": [
        "tt0770828", "tt0337741", "tt1119646", "tt0118715", "tt0211915",
        "tt1130884", "tt0482571", "tt0477347", "tt0100405", "tt0095016",
        "tt2278388", "tt0109830", "tt1490017", "tt1853728", "tt8946378",
    ],
    "Crime": [
        "tt0068646", "tt0071562", "tt0110912", "tt0108052", "tt0407887",
        "tt0209144", "tt0317248", "tt0169547", "tt0364569", "tt0099685",
        "tt0075314", "tt0114814", "tt0993846", "tt1130884", "tt6751668",
    ],
    "Drama": [
        "tt0111161", "tt0068646", "tt0108052", "tt0137523", "tt0109830",
        "tt0073486", "tt0114369", "tt0120689", "tt0407887", "tt0167260",
        "tt0099685", "tt0082971", "tt0120815", "tt0993846", "tt15398776",
    ],
    "Fantasy": [
        "tt0120737", "tt0167260", "tt0167261", "tt0241527", "tt0295297",
        "tt0304141", "tt0330373", "tt0926084", "tt1201607", "tt0360717",
        "tt0903624", "tt2267998", "tt0325980", "tt0449088", "tt4633694",
    ],
    "Horror": [
        "tt1457767", "tt0078748", "tt0081505", "tt7784604", "tt5052448",
        "tt1396484", "tt0054215", "tt0070047", "tt6857112", "tt0099253",
        "tt2802144", "tt0175880", "tt1591095", "tt3235888", "tt2560474",
    ],
    "Mystery": [
        "tt0482571", "tt0114814", "tt7991608", "tt0209144", "tt1375666",
        "tt0364569", "tt0169547", "tt0338013", "tt0180093", "tt0086879",
        "tt0107207", "tt6263850", "tt0114369", "tt0137523", "tt1130884",
    ],
    "Romance": [
        "tt0109830", "tt0332280", "tt0338013", "tt0211915", "tt0100405",
        "tt0095016", "tt0386676", "tt0120338", "tt1748122", "tt1853728",
        "tt0993846", "tt3783958", "tt0099685", "tt2582802", "tt0118799",
    ],
    "Sci-Fi": [
        "tt0133093", "tt0816692", "tt0076759", "tt0080684", "tt0083658",
        "tt0088763", "tt0062622", "tt1375666", "tt0118799", "tt3659388",
        "tt1677720", "tt0470752", "tt1160419", "tt0103064", "tt2543164",
    ],
    "Thriller": [
        "tt0110912", "tt0137523", "tt0114369", "tt0102926", "tt0482571",
        "tt0114814", "tt7991608", "tt0245429", "tt1345836", "tt0407887",
        "tt0180093", "tt6751668", "tt8613070", "tt6263850", "tt0117951",
    ],
    "War": [
        "tt0120815", "tt2119532", "tt0217869", "tt5013056", "tt0093058",
        "tt0253474", "tt0091763", "tt0078788", "tt0317248", "tt0338564",
        "tt0057012", "tt0361748", "tt0116209", "tt2084970", "tt0086197",
    ],
    "Western": [
        "tt0060196", "tt0361748", "tt1210166", "tt0056172", "tt0064116",
        "tt0087843", "tt3460252", "tt1403865", "tt0042876", "tt0065214",
        "tt2404435", "tt1853728", "tt0112573", "tt0082971", "tt0169547",
    ],
    "Family": [
        "tt0114709", "tt0266543", "tt0110357", "tt2380307", "tt0435761",
        "tt0382932", "tt0198781", "tt0126029", "tt0910970", "tt1049413",
        "tt0892769", "tt2096673", "tt5311514", "tt0120363", "tt0317219",
    ],
    "History": [
        "tt0108052", "tt0120815", "tt0217869", "tt2278388", "tt2119532",
        "tt5013056", "tt0253474", "tt1853728", "tt0057012", "tt0112573",
        "tt15398776", "tt0116209", "tt0947798", "tt1392190", "tt0118689",
    ],
    "Music": [
        "tt1596363", "tt3783958", "tt1877832", "tt0240772", "tt0086190",
        "tt0246578", "tt0082096", "tt0831387", "tt5580390", "tt6966692",
        "tt0091763", "tt4123430", "tt8613070", "tt0098724", "tt0103639",
    ],
    "Documentary": [
        "tt1049413", "tt4846340", "tt5491994", "tt7131622", "tt2395427",
        "tt1895587", "tt5232758", "tt3742378", "tt9351980", "tt7286456",
        "tt1860213", "tt4044364", "tt2125608", "tt3674140", "tt5275828",
    ],
}

VALID_GENRES = frozenset(GENRE_MOVIES.keys())

# ─── Trending / Recent Popular Movies ───────────────────────────
TRENDING_MOVIES = [
    "tt15398776",  # Oppenheimer
    "tt1517268",   # Barbie
    "tt9362722",   # Spider-Verse 2
    "tt8613070",   # Everything Everywhere
    "tt1745960",   # Top Gun: Maverick
    "tt10872600",  # Spider-Man: No Way Home
    "tt1160419",   # Dune
    "tt6263850",   # Knives Out
    "tt7286456",   # Joker
    "tt4154796",   # Avengers: Endgame
    "tt6751668",   # Parasite
    "tt4633694",   # Spider-Verse 1
    "tt5580390",   # Bohemian Rhapsody
    "tt2382320",   # No Time to Die
    "tt4154756",   # Avengers: Infinity War
]

# ─── Genre metadata ─────────────────────────────────────────────
GENRE_META = {
    "Action":      {"icon": "🎬", "color": "#ef4444"},
    "Adventure":   {"icon": "🧭", "color": "#f97316"},
    "Animation":   {"icon": "🎨", "color": "#a855f7"},
    "Comedy":      {"icon": "😂", "color": "#eab308"},
    "Crime":       {"icon": "🔍", "color": "#6b7280"},
    "Documentary": {"icon": "📹", "color": "#14b8a6"},
    "Drama":       {"icon": "🎭", "color": "#3b82f6"},
    "Family":      {"icon": "👨‍👩‍👧‍👦", "color": "#f472b6"},
    "Fantasy":     {"icon": "🧙", "color": "#8b5cf6"},
    "History":     {"icon": "📜", "color": "#78716c"},
    "Horror":      {"icon": "👻", "color": "#dc2626"},
    "Music":       {"icon": "🎵", "color": "#06b6d4"},
    "Mystery":     {"icon": "🕵️", "color": "#4f46e5"},
    "Romance":     {"icon": "❤️", "color": "#ec4899"},
    "Sci-Fi":      {"icon": "🚀", "color": "#22d3ee"},
    "Thriller":    {"icon": "😰", "color": "#b91c1c"},
    "War":         {"icon": "⚔️", "color": "#854d0e"},
    "Western":     {"icon": "🤠", "color": "#d97706"},
}


# ─── Core API Functions ─────────────────────────────────────────

async def _request(params: dict) -> dict:
    """Make an OMDB API request with retry + backoff."""
    if not OMDB_API_KEY:
        raise ValueError(
            "OMDB API key not configured. "
            "Set OMDB_API_KEY in python-ml/.env"
        )

    all_params = {"apikey": OMDB_API_KEY}
    all_params.update(params)

    last_error = None
    for attempt in range(MAX_RETRIES):
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                response = await client.get(OMDB_BASE_URL, params=all_params)
                response.raise_for_status()
                data = response.json()
                if data.get("Response") == "False":
                    return {"_error": data.get("Error", "Unknown error")}
                return data
        except (httpx.HTTPStatusError, httpx.RequestError) as e:
            last_error = e
            if attempt < MAX_RETRIES - 1:
                wait = BACKOFF_FACTOR ** attempt
                await asyncio.sleep(wait)

    raise ConnectionError(
        f"OMDB API request failed after {MAX_RETRIES} attempts: {last_error}"
    )


async def search_movies(query: str, page: int = 1) -> dict:
    """
    Search for movies by title keyword.
    Returns { results: [...], total_results: int }
    """
    data = await _request({"s": query, "type": "movie", "page": str(page)})
    if "_error" in data:
        return {"results": [], "total_results": 0}

    results = data.get("Search", [])
    total = int(data.get("totalResults", 0))

    # Normalize search results to a consistent format
    normalized = []
    for m in results:
        normalized.append({
            "id": m.get("imdbID", ""),
            "title": m.get("Title", ""),
            "year": m.get("Year", ""),
            "poster_url": _clean_poster(m.get("Poster")),
            "type": m.get("Type", "movie"),
        })

    return {"results": normalized, "total_results": total}


async def fetch_movie_by_id(imdb_id: str) -> dict:
    """Fetch full movie details by IMDb ID. Returns normalized dict."""
    data = await _request({"i": imdb_id, "plot": "full"})
    if "_error" in data or not data.get("Title"):
        return {}
    return _normalize_movie(data)


async def fetch_movie_by_title(title: str, year: str | None = None) -> dict:
    """Fetch full movie details by exact title match."""
    params = {"t": title, "type": "movie", "plot": "full"}
    if year:
        params["y"] = year
    data = await _request(params)
    if "_error" in data or not data.get("Title"):
        return {}
    return _normalize_movie(data)


async def fetch_movies_by_ids(imdb_ids: list[str]) -> list[dict]:
    """Fetch full details for multiple movies concurrently."""
    semaphore = asyncio.Semaphore(5)  # Limit concurrent requests

    async def _fetch(mid):
        async with semaphore:
            return await fetch_movie_by_id(mid)

    tasks = [_fetch(mid) for mid in imdb_ids]
    results = await asyncio.gather(*tasks, return_exceptions=True)

    movies = []
    for r in results:
        if isinstance(r, dict) and r.get("title"):
            movies.append(r)
    return movies


# ─── Genre & Trending Helpers ───────────────────────────────────

def get_genre_list() -> list[dict]:
    """Return all available genres with metadata."""
    return [
        {
            "id": name,
            "name": name,
            "icon": meta["icon"],
            "color": meta["color"],
        }
        for name, meta in GENRE_META.items()
    ]


def get_genre_movie_ids(genre: str) -> list[str]:
    """Get curated IMDb IDs for a genre."""
    return GENRE_MOVIES.get(genre, [])


def get_trending_ids() -> list[str]:
    """Get curated trending movie IMDb IDs."""
    return TRENDING_MOVIES


# ─── Normalization Helpers ──────────────────────────────────────

def _clean_poster(url: str | None) -> str | None:
    """Return poster URL or None if it's OMDB's N/A placeholder."""
    if not url or url == "N/A":
        return None
    return url


def _safe_float(value: str | None, default: float = 0.0) -> float:
    """Safely parse a float from OMDB's potentially 'N/A' fields."""
    if not value or value == "N/A":
        return default
    try:
        return float(value.replace(",", ""))
    except (ValueError, TypeError):
        return default


def _safe_int(value: str | None, default: int = 0) -> int:
    """Safely parse an int from OMDB's potentially 'N/A' fields."""
    if not value or value == "N/A":
        return default
    try:
        return int(value.replace(",", ""))
    except (ValueError, TypeError):
        return default


def _parse_runtime(runtime_str: str | None) -> int | None:
    """Parse '152 min' to integer minutes."""
    if not runtime_str or runtime_str == "N/A":
        return None
    try:
        return int(runtime_str.replace(" min", "").strip())
    except (ValueError, TypeError):
        return None


def _parse_ratings(ratings: list[dict]) -> dict:
    """
    Parse OMDB Ratings array into normalized scores.
    Returns { imdb: float|None, rotten_tomatoes: int|None, metacritic: int|None }
    """
    parsed: dict[str, float | int | None] = {
        "imdb": None, "rotten_tomatoes": None, "metacritic": None
    }

    for r in (ratings or []):
        source = r.get("Source", "")
        value = r.get("Value", "")

        if "Internet Movie Database" in source:
            try:
                parsed["imdb"] = float(value.split("/")[0])
            except (ValueError, IndexError):
                pass
        elif "Rotten Tomatoes" in source:
            try:
                parsed["rotten_tomatoes"] = int(value.replace("%", ""))
            except (ValueError, TypeError):
                pass
        elif "Metacritic" in source:
            try:
                parsed["metacritic"] = int(value.split("/")[0])
            except (ValueError, IndexError):
                pass

    return parsed


def _parse_genres(genre_str: str | None) -> list[dict]:
    """Parse 'Action, Crime, Drama' into [{'name': 'Action'}, ...]."""
    if not genre_str or genre_str == "N/A":
        return []
    return [{"name": g.strip()} for g in genre_str.split(",")]


def _parse_actors(actors_str: str | None) -> list[dict]:
    """Parse 'Actor A, Actor B' into [{'name': 'Actor A'}, ...]."""
    if not actors_str or actors_str == "N/A":
        return []
    return [{"name": a.strip()} for a in actors_str.split(",")]


def _normalize_movie(data: dict) -> dict:
    """Normalize raw OMDB response to a consistent movie object."""
    ratings = _parse_ratings(data.get("Ratings", []))

    return {
        "id": data.get("imdbID", ""),
        "title": data.get("Title", ""),
        "overview": data.get("Plot", "") if data.get("Plot") != "N/A" else "",
        "year": data.get("Year", ""),
        "release_date": data.get("Released", ""),
        "runtime": _parse_runtime(data.get("Runtime")),
        "rated": data.get("Rated", "") if data.get("Rated") != "N/A" else "",
        "vote_average": _safe_float(data.get("imdbRating")),
        "vote_count": _safe_int(data.get("imdbVotes")),
        "poster_url": _clean_poster(data.get("Poster")),
        "backdrop_url": None,  # OMDB doesn't provide backdrops
        "genres": _parse_genres(data.get("Genre")),
        "director": data.get("Director", "") if data.get("Director") != "N/A" else "",
        "writer": data.get("Writer", "") if data.get("Writer") != "N/A" else "",
        "actors": _parse_actors(data.get("Actors")),
        "awards": data.get("Awards", "") if data.get("Awards") != "N/A" else "",
        "box_office": data.get("BoxOffice", "") if data.get("BoxOffice") != "N/A" else "",
        "country": data.get("Country", "") if data.get("Country") != "N/A" else "",
        "language": data.get("Language", "") if data.get("Language") != "N/A" else "",
        "ratings": ratings,
        "imdb_rating": ratings.get("imdb"),
        "rotten_tomatoes": ratings.get("rotten_tomatoes"),
        "metacritic": ratings.get("metacritic"),
    }
