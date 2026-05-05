"""
Recommender Engine — ML-based movie recommendation using
TF-IDF content filtering + multi-source rating aggregation + weighted scoring.
"""

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
import numpy as np
from datetime import datetime

from ratings_analyzer import aggregate_ratings

# Scoring weights
W_IMDB = 0.30        # IMDb user rating
W_CRITICS = 0.25     # Rotten Tomatoes + Metacritic consensus
W_RECENCY = 0.20     # How recent the movie is
W_SIMILARITY = 0.15  # Content similarity bonus (TF-IDF)
W_POPULARITY = 0.10  # IMDb vote count as popularity proxy


def _normalize(values: list[float], min_val: float = 0.0, max_val: float = 10.0) -> list[float]:
    """Min-max normalize a list of values to [0, 1]."""
    if max_val == min_val:
        return [0.5] * len(values)
    return [max(0.0, min(1.0, (v - min_val) / (max_val - min_val))) for v in values]


def _recency_score(year_str: str | None) -> float:
    """Score a movie's recency from 0 (very old) to 1 (brand new)."""
    if not year_str:
        return 0.3
    try:
        # Handle ranges like "2019-2020"
        year = int(year_str[:4])
        current_year = datetime.now().year
        years_old = current_year - year
        if years_old < 0:
            return 1.0  # Upcoming movie
        # Exponential decay: half-life of ~3 years
        return float(np.exp(-years_old / 6.0))
    except (ValueError, TypeError):
        return 0.3


def compute_content_similarity(movies: list[dict]) -> np.ndarray:
    """
    Compute pairwise content similarity between movies
    using TF-IDF on their plot overviews + genre names.
    """
    texts = []
    for movie in movies:
        overview = movie.get("overview", "") or ""
        # Enrich with genre names for better similarity
        genres = " ".join(g.get("name", "") for g in movie.get("genres", []))
        director = movie.get("director", "") or ""
        texts.append(f"{overview} {genres} {director}")

    if not texts or all(not t.strip() for t in texts):
        return np.eye(len(movies))

    vectorizer = TfidfVectorizer(
        stop_words="english",
        max_features=5000,
        ngram_range=(1, 2),
    )
    try:
        tfidf_matrix = vectorizer.fit_transform(texts)
        return cosine_similarity(tfidf_matrix)
    except ValueError:
        return np.eye(len(movies))


async def score_movies(movies: list[dict]) -> list[dict]:
    """
    Score and rank movies using the weighted recommendation formula:
    ai_score = W_IMDB*imdb + W_CRITICS*critics + W_RECENCY*recency
             + W_SIMILARITY*similarity + W_POPULARITY*popularity

    Movies should be pre-fetched full detail objects from OMDB.
    """
    if not movies:
        return []

    # Extract raw values
    imdb_ratings = [m.get("vote_average", 0) or 0 for m in movies]
    vote_counts = [m.get("vote_count", 0) or 0 for m in movies]

    # Normalize IMDb ratings (0-10 scale)
    norm_imdb = _normalize(imdb_ratings, 0, 10)

    # Normalize popularity (vote count)
    max_votes = max(vote_counts) if vote_counts else 1
    norm_popularity = _normalize(vote_counts, 0, max_votes)

    # Compute content similarity matrix
    sim_matrix = compute_content_similarity(movies)

    # Compute average similarity for each movie (how "central" it is)
    avg_similarities = []
    for i in range(len(movies)):
        row = sim_matrix[i]
        # Average similarity to all other movies (exclude self)
        others = [row[j] for j in range(len(movies)) if j != i]
        avg_sim = np.mean(others) if others else 0.5
        avg_similarities.append(float(avg_sim))

    # Normalize similarity scores
    max_sim = max(avg_similarities) if avg_similarities else 1
    min_sim = min(avg_similarities) if avg_similarities else 0
    norm_similarity = _normalize(avg_similarities, min_sim, max_sim)

    scored = []
    for i, movie in enumerate(movies):
        recency = _recency_score(movie.get("year"))

        # Aggregate critic ratings (RT + Metacritic)
        ratings_data = aggregate_ratings(movie)
        critic_score = ratings_data["critic_consensus"]  # Already 0-1

        # Weighted AI score
        ai_score = (
            W_IMDB * norm_imdb[i]
            + W_CRITICS * critic_score
            + W_RECENCY * recency
            + W_SIMILARITY * norm_similarity[i]
            + W_POPULARITY * norm_popularity[i]
        )

        # Find most similar movies (top 3)
        similar_indices = np.argsort(sim_matrix[i])[::-1][1:4]
        similar_titles = [
            movies[j].get("title", "")
            for j in similar_indices
            if j < len(movies)
        ]

        scored.append({
            **movie,
            "ai_score": round(ai_score * 100, 1),  # 0-100 scale
            "recency_score": round(recency, 4),
            "critic_consensus": round(critic_score, 4),
            "ratings_breakdown": ratings_data,
            "similar_movies": similar_titles,
        })

    # Sort by AI score descending
    scored.sort(key=lambda x: x["ai_score"], reverse=True)
    return scored


def score_single_movie(movie: dict) -> dict:
    """
    Compute AI score for a single movie (used in detail view).
    Without batch context, similarity defaults to 0.5.
    """
    imdb_val = (movie.get("vote_average", 0) or 0) / 10.0
    recency = _recency_score(movie.get("year"))
    ratings_data = aggregate_ratings(movie)
    critic_score = ratings_data["critic_consensus"]

    # For single movie, popularity and similarity use neutral defaults
    ai_score = (
        W_IMDB * imdb_val
        + W_CRITICS * critic_score
        + W_RECENCY * recency
        + W_SIMILARITY * 0.5
        + W_POPULARITY * 0.5
    )

    return {
        "ai_score": round(ai_score * 100, 1),
        "recency_score": round(recency, 4),
        "critic_consensus": round(critic_score, 4),
        "ratings_breakdown": ratings_data,
    }
