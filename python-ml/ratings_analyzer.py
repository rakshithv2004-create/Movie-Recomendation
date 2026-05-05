"""
Ratings Analyzer — Multi-source rating aggregation for OMDB data.
Parses IMDb, Rotten Tomatoes, and Metacritic ratings into a unified
critic consensus score used by the recommendation engine.

Replaces the old sentiment.py (VADER on user reviews) since OMDB
doesn't provide user review text — but it provides multi-source ratings
which are actually a stronger quality signal.
"""


def aggregate_ratings(movie: dict) -> dict:
    """
    Aggregate ratings from multiple sources into a unified analysis.

    Takes a normalized OMDB movie dict and returns:
    {
        imdb_score: float (0-1),
        rt_score: float (0-1),
        metacritic_score: float (0-1),
        critic_consensus: float (0-1),  # weighted average
        sources_count: int,
        breakdown: [{ source, value, normalized, label }],
    }
    """
    breakdown = []
    scores = []

    # IMDb Rating (0-10 scale → normalize to 0-1)
    imdb = movie.get("imdb_rating") or movie.get("ratings", {}).get("imdb")
    imdb_norm = None
    if imdb and isinstance(imdb, (int, float)) and imdb > 0:
        imdb_norm = imdb / 10.0
        scores.append(("imdb", imdb_norm, 0.40))  # (source, score, weight)
        breakdown.append({
            "source": "IMDb",
            "value": f"{imdb}/10",
            "normalized": round(imdb_norm, 4),
            "label": _score_label(imdb_norm),
            "color": _score_color(imdb_norm),
        })

    # Rotten Tomatoes (0-100% → normalize to 0-1)
    rt = movie.get("rotten_tomatoes") or movie.get("ratings", {}).get("rotten_tomatoes")
    rt_norm = None
    if rt and isinstance(rt, (int, float)) and rt > 0:
        rt_norm = rt / 100.0
        scores.append(("rt", rt_norm, 0.35))
        breakdown.append({
            "source": "Rotten Tomatoes",
            "value": f"{rt}%",
            "normalized": round(rt_norm, 4),
            "label": _rt_label(rt),
            "color": _score_color(rt_norm),
        })

    # Metacritic (0-100 → normalize to 0-1)
    mc = movie.get("metacritic") or movie.get("ratings", {}).get("metacritic")
    mc_norm = None
    if mc and isinstance(mc, (int, float)) and mc > 0:
        mc_norm = mc / 100.0
        scores.append(("mc", mc_norm, 0.25))
        breakdown.append({
            "source": "Metacritic",
            "value": f"{mc}/100",
            "normalized": round(mc_norm, 4),
            "label": _mc_label(mc),
            "color": _score_color(mc_norm),
        })

    # Compute weighted critic consensus
    if scores:
        total_weight = sum(w for _, _, w in scores)
        consensus = sum(s * w for _, s, w in scores) / total_weight
    else:
        consensus = 0.5  # Default neutral when no ratings available

    return {
        "imdb_score": round(imdb_norm, 4) if imdb_norm is not None else None,
        "rt_score": round(rt_norm, 4) if rt_norm is not None else None,
        "metacritic_score": round(mc_norm, 4) if mc_norm is not None else None,
        "critic_consensus": round(consensus, 4),
        "consensus_label": _score_label(consensus),
        "sources_count": len(scores),
        "breakdown": breakdown,
    }


def _score_label(normalized: float) -> str:
    """Convert 0-1 score to a label."""
    if normalized >= 0.8:
        return "Excellent"
    elif normalized >= 0.65:
        return "Good"
    elif normalized >= 0.5:
        return "Mixed"
    elif normalized >= 0.35:
        return "Below Average"
    else:
        return "Poor"


def _rt_label(score: int) -> str:
    """Rotten Tomatoes specific labels."""
    if score >= 75:
        return "Certified Fresh"
    elif score >= 60:
        return "Fresh"
    else:
        return "Rotten"


def _mc_label(score: int) -> str:
    """Metacritic specific labels."""
    if score >= 75:
        return "Universal Acclaim"
    elif score >= 50:
        return "Mixed or Average"
    else:
        return "Generally Unfavorable"


def _score_color(normalized: float) -> str:
    """Return a hex color for a 0-1 score."""
    if normalized >= 0.75:
        return "#22c55e"  # Green
    elif normalized >= 0.5:
        return "#d4a843"  # Gold
    else:
        return "#ef4444"  # Red
