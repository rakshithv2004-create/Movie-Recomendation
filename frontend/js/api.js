/**
 * CineAI — API Client Module
 * Handles all communication with the Node.js API Gateway.
 * Supports OMDB-backed endpoints: search, genres, recommendations, detail.
 */

const API_BASE = "/api";

/**
 * Generic fetch wrapper with error handling.
 * @param {string} endpoint - API endpoint path
 * @returns {Promise<object>} Parsed JSON response
 */
async function apiFetch(endpoint) {
  try {
    const response = await fetch(`${API_BASE}${endpoint}`);

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `HTTP ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    if (error.name === "TypeError" && error.message.includes("fetch")) {
      throw new Error("Unable to connect to the server. Please check your connection.");
    }
    throw error;
  }
}

/**
 * Fetch all movie genres.
 * @returns {Promise<Array>} List of genre objects { id, name, icon, color }
 */
async function fetchGenres() {
  const data = await apiFetch("/genres");
  return data.genres || [];
}

/**
 * Search movies by title.
 * @param {string} query - Search keyword
 * @param {number} page - Page number (default: 1)
 * @returns {Promise<object>} { results, total_results, query, page }
 */
async function searchMovies(query, page = 1) {
  const data = await apiFetch(`/search?q=${encodeURIComponent(query)}&page=${page}`);
  return data;
}

/**
 * Fetch AI-powered movie recommendations.
 * @param {string} genre - Genre name (e.g., "Action")
 * @param {string} query - Or search query for recommendations
 * @returns {Promise<Array>} List of scored movie objects with ai_score
 */
async function fetchRecommendations(genre = null, query = null) {
  let endpoint = "/recommend?";
  if (genre) {
    endpoint += `genre=${encodeURIComponent(genre)}`;
  } else if (query) {
    endpoint += `q=${encodeURIComponent(query)}`;
  }
  const data = await apiFetch(endpoint);
  return data.recommendations || [];
}

/**
 * Fetch detailed movie info with AI analysis.
 * @param {string} imdbId - IMDb ID (e.g., "tt0468569")
 * @returns {Promise<object>} { movie, ai_score, ratings }
 */
async function fetchMovieDetail(imdbId) {
  return await apiFetch(`/movie/${imdbId}`);
}

/**
 * Fetch trending movies.
 * @returns {Promise<Array>} List of trending movie objects with ai_score
 */
async function fetchTrending() {
  const data = await apiFetch("/trending");
  return data.trending || [];
}
