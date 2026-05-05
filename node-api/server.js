/**
 * CineAI — Node.js API Gateway
 * Serves the frontend, proxies API requests to the Python ML service,
 * and provides in-memory caching + rate limiting.
 */

require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const ML_SERVICE_URL = process.env.ML_SERVICE_URL || "http://127.0.0.1:8000";
const ADMIN_API_KEY = process.env.ADMIN_API_KEY || "";
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || `http://localhost:${PORT},http://127.0.0.1:${PORT}`)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const CACHE_TTL = 5 * 60 * 1000;
const MAX_STALE_TTL = 30 * 60 * 1000;
const MAX_CACHE_SIZE = 200;

function logInfo(message, context = {}) {
  console.log(`[Info] ${message}`, context);
}

function logError(message, context = {}) {
  console.error(`[Error] ${message}`, context);
}

function hashKey(prefix, value) {
  return `${prefix}_${crypto.createHash("sha256").update(String(value)).digest("hex").slice(0, 16)}`;
}

function isValidImdbId(value) {
  return /^tt\d{7,}$/.test(String(value || ""));
}

function normalizeGenre(value) {
  return String(value || "").trim();
}

function sanitizeOrigin(origin) {
  return ALLOWED_ORIGINS.includes(origin) ? origin : null;
}

// ─── Middleware ───────────────────────────────────────────────
app.disable("x-powered-by");
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "https://cdn.jsdelivr.net", "https://cdnjs.cloudflare.com"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      imgSrc: ["'self'", "data:", "blob:", "https:"],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      upgradeInsecureRequests: [],
    },
  },
  crossOriginEmbedderPolicy: false,
  hsts: false,
}));
app.use(cors({
  origin(origin, callback) {
    if (!origin) {
      callback(null, true);
      return;
    }

    const allowedOrigin = sanitizeOrigin(origin);
    if (allowedOrigin) {
      callback(null, allowedOrigin);
      return;
    }

    callback(new Error("Origin not allowed by CORS"));
  },
  credentials: false,
  methods: ["GET", "POST"],
  allowedHeaders: ["Content-Type", "X-Admin-Key"],
}));
app.use(express.json());

// Rate limiting: 100 requests per 15 minutes per IP
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests", code: 429 },
});
app.use("/api/", limiter);

// Serve static frontend files
app.use(express.static(path.join(__dirname, "../frontend")));

// ─── In-Memory Cache ─────────────────────────────────────────
const cache = new Map();

function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

function getStaleCached(key) {
  const entry = cache.get(key);
  if (!entry) return null;

  const age = Date.now() - entry.timestamp;
  if (age > MAX_STALE_TTL) {
    cache.delete(key);
    return null;
  }

  return entry;
}

function setCache(key, data) {
  // Evict oldest if at capacity
  if (cache.size >= MAX_CACHE_SIZE) {
    const oldest = cache.keys().next().value;
    cache.delete(oldest);
  }
  cache.set(key, { data, timestamp: Date.now() });
}

// ─── Proxy Helper ────────────────────────────────────────────
async function proxyToML(endpoint, res, cacheKey) {
  // Check cache first
  if (cacheKey) {
    const cached = getCached(cacheKey);
    if (cached) {
      return res.json(cached);
    }
  }

  try {
    const url = `${ML_SERVICE_URL}${endpoint}`;
    const response = await fetch(url);

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return res.status(response.status).json({
        error: errorData.detail || "ML service error",
        code: response.status,
      });
    }

    const data = await response.json();

    // Cache successful responses
    if (cacheKey) {
      setCache(cacheKey, data);
    }

    return res.json(data);
  } catch (error) {
    // Check if we have stale cache to serve as fallback
    if (cacheKey) {
      const entry = getStaleCached(cacheKey);
      if (entry) {
        return res.json({ ...entry.data, _cached: true, _stale: true });
      }
    }

    logError("Proxy request failed", { endpoint, message: error.message });
    return res.status(503).json({
      error: "ML service unavailable. Please try again later.",
      code: 503,
    });
  }
}

// ─── API Routes ──────────────────────────────────────────────

// Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", service: "CineAI API Gateway", api: "OMDB" });
});

// Get all genres
app.get("/api/genres", (req, res) => {
  proxyToML("/ml/genres", res, "genres");
});

// Search movies by title
app.get("/api/search", (req, res) => {
  const { q, page } = req.query;
  if (!q) {
    return res.status(400).json({ error: "Search query 'q' is required", code: 400 });
  }
  const query = String(q).trim();
  const p = Number.parseInt(page || 1, 10);
  if (!query) {
    return res.status(400).json({ error: "Search query 'q' is required", code: 400 });
  }
  if (!Number.isInteger(p) || p < 1 || p > 100) {
    return res.status(400).json({ error: "Invalid page value", code: 400 });
  }

  proxyToML(
    `/ml/search?q=${encodeURIComponent(query)}&page=${p}`,
    res,
    hashKey("search", `${query}_${p}`)
  );
});

// Movies by genre (genre is a string name like "Action")
app.get("/api/movies/:genre", (req, res) => {
  const genre = normalizeGenre(req.params.genre);
  if (!genre) {
    return res.status(400).json({ error: "Invalid genre", code: 400 });
  }

  proxyToML(
    `/ml/movies/${encodeURIComponent(genre)}`,
    res,
    hashKey("movies", genre)
  );
});

// AI Recommendations (by genre or search query)
app.get("/api/recommend", (req, res) => {
  const { genre, q } = req.query;
  if (!genre && !q) {
    return res.status(400).json({
      error: "Either 'genre' or 'q' parameter is required",
      code: 400,
    });
  }

  let endpoint = "/ml/recommend?";
  let cacheKey = "recommend_";

  if (genre) {
    const safeGenre = normalizeGenre(genre);
    if (!safeGenre) {
      return res.status(400).json({ error: "Invalid genre", code: 400 });
    }
    endpoint += `genre=${encodeURIComponent(safeGenre)}`;
    cacheKey += hashKey("genre", safeGenre);
  } else {
    const query = String(q).trim();
    if (!query) {
      return res.status(400).json({ error: "Invalid query", code: 400 });
    }
    endpoint += `q=${encodeURIComponent(query)}`;
    cacheKey += hashKey("q", query);
  }

  proxyToML(endpoint, res, cacheKey);
});

// Movie detail with AI analysis (IMDb ID like "tt0468569")
app.get("/api/movie/:imdbId", (req, res) => {
  const { imdbId } = req.params;
  if (!isValidImdbId(imdbId)) {
    return res.status(400).json({ error: "Invalid IMDb ID format", code: 400 });
  }

  proxyToML(`/ml/movie/${encodeURIComponent(imdbId)}`, res, `movie_${imdbId}`);
});

// Trending
app.get("/api/trending", (req, res) => {
  proxyToML("/ml/trending", res, "trending");
});

// Clear cache (admin)
app.post("/api/cache/clear", (req, res) => {
  if (!ADMIN_API_KEY || req.get("x-admin-key") !== ADMIN_API_KEY) {
    return res.status(401).json({ error: "Unauthorized", code: 401 });
  }

  cache.clear();
  res.json({ message: "Cache cleared", timestamp: new Date().toISOString() });
});

// ─── Fallback: serve frontend for non-API routes ─────────────
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/index.html"));
});

// ─── Error Handler ───────────────────────────────────────────
app.use((err, req, res, next) => {
  logError("Unhandled application error", { message: err.message, path: req.path });
  res.status(500).json({
    error: "Internal server error",
    code: 500,
  });
});

// ─── Start Server ────────────────────────────────────────────
app.listen(PORT, () => {
  logInfo(`
  ======================================
    CineAI API Gateway
    Running on http://localhost:${PORT}
    ML Service: ${ML_SERVICE_URL}
    Data Source: OMDB API
  ======================================
  `, { allowedOrigins: ALLOWED_ORIGINS });
});
