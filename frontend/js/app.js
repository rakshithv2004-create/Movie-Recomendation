/**
 * CineAI — Main Application Controller
 * Handles SPA-like view routing, search, genre/movie rendering,
 * movie detail overlay, and user interactions.
 * Adapted for OMDB API (string IMDb IDs, multi-source ratings).
 */

(function () {
  "use strict";

  // ─── State ───
  let currentView = "hero";
  let currentGenre = null;
  let currentQuery = "";
  let liveSearchTimer = null;
  let liveSearchAbort = null;  // to cancel stale AI fetches
  let dropdownOpen = false;

  // ─── Genre SVG Icons (Heroicons 24/outline) ───
  const GENRE_ICONS = {
    Action: '<path stroke-linecap="round" stroke-linejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />',
    Comedy: '<path stroke-linecap="round" stroke-linejoin="round" d="M15.182 15.182a4.5 4.5 0 01-6.364 0M21 12a9 9 0 11-18 0 9 9 0 0118 0zM9.75 9.75c0 .414-.168.75-.375.75S9 10.164 9 9.75 9.168 9 9.375 9s.375.336.375.75zm-.375 0h.008v.015h-.008V9.75zm5.625 0c0 .414-.168.75-.375.75s-.375-.336-.375-.75.168-.75.375-.75.375.336.375.75zm-.375 0h.008v.015h-.008V9.75z" />',
    Drama: '<path stroke-linecap="round" stroke-linejoin="round" d="M3.375 19.5h17.25m-17.25 0a1.125 1.125 0 01-1.125-1.125M3.375 19.5h1.5C5.496 19.5 6 18.996 6 18.375m-3.75 0V5.625m0 12.75v-1.5c0-.621.504-1.125 1.125-1.125m18.375 2.625V5.625m0 12.75c0 .621-.504 1.125-1.125 1.125m1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125m0 3.75h-1.5A1.125 1.125 0 0118 18.375M20.625 4.5H3.375m17.25 0c.621 0 1.125.504 1.125 1.125M20.625 4.5h-1.5C18.504 4.5 18 5.004 18 5.625m3.75 0v1.5c0 .621-.504 1.125-1.125 1.125M3.375 4.5c-.621 0-1.125.504-1.125 1.125M3.375 4.5h1.5C5.496 4.5 6 5.004 6 5.625m-3.75 0v1.5c0 .621.504 1.125 1.125 1.125m0 0h1.5m-1.5 0c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125m1.5-3.75C5.496 8.25 6 7.746 6 7.125v-1.5M4.875 8.25C5.496 8.25 6 8.754 6 9.375v1.5c0 .621-.504 1.125-1.125 1.125m1.5 0h12m-12 0c-.621 0-1.125.504-1.125 1.125M18 12h1.5m-1.5 0c.621 0 1.125.504 1.125 1.125M18 12V7.125m0 4.875v1.5c0 .621.504 1.125 1.125 1.125M18 7.125C18 7.746 18.504 8.25 19.125 8.25m0 0h1.5m-1.5 0c.621 0 1.125.504 1.125 1.125v1.5c0 .621-.504 1.125-1.125 1.125m-17.25 0h1.5m14.25 0h1.5" />',
    Horror: '<path stroke-linecap="round" stroke-linejoin="round" d="M15.362 5.214A8.252 8.252 0 0112 21 8.25 8.25 0 016.038 7.048 8.287 8.287 0 009 9.6a8.983 8.983 0 013.361-6.867 8.21 8.21 0 003 2.48z" /><path stroke-linecap="round" stroke-linejoin="round" d="M12 18a3.75 3.75 0 00.495-7.467 5.99 5.99 0 00-1.925 3.546 5.974 5.974 0 01-2.133-1.001A3.75 3.75 0 0012 18z" />',
    "Sci-Fi": '<path stroke-linecap="round" stroke-linejoin="round" d="M15.59 14.37a6 6 0 01-5.84 7.38v-4.8m5.84-2.58a14.98 14.98 0 006.16-12.12A14.98 14.98 0 009.631 8.41m5.96 5.96a14.926 14.926 0 01-5.841 2.58m-.119-8.54a6 6 0 00-7.381 5.84h4.8m2.581-5.84a14.927 14.927 0 00-2.58 5.84m2.699 2.7c-.103.021-.207.041-.311.06a15.09 15.09 0 01-2.448-2.448 14.9 14.9 0 01.06-.312m-2.24 2.39a4.493 4.493 0 00-1.757 4.306 4.493 4.493 0 004.306-1.758M16.5 9a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z" />',
    Thriller: '<path stroke-linecap="round" stroke-linejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" /><path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />',
    Romance: '<path stroke-linecap="round" stroke-linejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" />',
    Animation: '<path stroke-linecap="round" stroke-linejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 00-2.455 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z" />',
    Crime: '<path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />',
    Documentary: '<path stroke-linecap="round" stroke-linejoin="round" d="m15.75 10.5 4.72-4.72a.75.75 0 0 1 1.28.53v11.38a.75.75 0 0 1-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 0 0 2.25-2.25v-9a2.25 2.25 0 0 0-2.25-2.25h-9A2.25 2.25 0 0 0 2.25 7.5v9a2.25 2.25 0 0 0 2.25 2.25z" />',
    Fantasy: '<path stroke-linecap="round" stroke-linejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.562.562 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.562.562 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />',
    Mystery: '<path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />',
    Adventure: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 21a9.004 9.004 0 008.716-6.747M12 21a9.004 9.004 0 01-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 017.843 4.582M12 3a8.997 8.997 0 00-7.843 4.582m15.686 0A11.953 11.953 0 0112 10.5c-2.998 0-5.74-1.1-7.843-2.918m15.686 0A8.959 8.959 0 0121 12c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0112 16.5c-3.162 0-6.133-.815-8.716-2.247m0 0A9.015 9.015 0 013 12c0-1.605.42-3.113 1.157-4.418" />',
    War: '<path stroke-linecap="round" stroke-linejoin="round" d="M3 3v1.5M3 21v-6m0 0l2.77-.693a9 9 0 016.208.682l.108.054a9 9 0 006.086.71l3.114-.732a48.524 48.524 0 01-.005-10.499l-3.11.732a9 9 0 01-6.085-.711l-.108-.054a9 9 0 00-6.208-.682L3 4.5M3 15V4.5" />',
    Musical: '<path stroke-linecap="round" stroke-linejoin="round" d="M9 9l10.5-3m0 6.553v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 11-.99-3.467l2.31-.66a2.25 2.25 0 001.632-2.163zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 01-.99-3.467l2.31-.66A2.25 2.25 0 009 15.553z" />',
    Western: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z" />',
    Family: '<path stroke-linecap="round" stroke-linejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />',
    Biography: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />'
  };

  function getGenreIcon(name) {
    const path = GENRE_ICONS[name] || GENRE_ICONS["Drama"];
    return `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">${path}</svg>`;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escapeAttr(value) {
    return escapeHtml(value).replace(/`/g, "&#96;");
  }

  function toSafeText(value, fallback = "") {
    const text = String(value ?? "").trim();
    return text || fallback;
  }

  function toSafeUrl(value) {
    if (!value) return null;

    try {
      const parsed = new URL(value, window.location.origin);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.href;
      }
    } catch (error) {
      return null;
    }

    return null;
  }

  function createRetryButtonHtml(label = "Retry") {
    return `<button type="button" class="js-reload-page mt-4 px-6 py-2 rounded-xl bg-gradient-to-r from-cinema-accent to-cinema-purple text-white font-semibold cursor-pointer hover:shadow-lg transition-shadow">${escapeHtml(label)}</button>`;
  }

  // ─── DOM Elements ───
  const heroSection = document.getElementById("hero-section");
  const genreSection = document.getElementById("genre-section");
  const resultsSection = document.getElementById("results-section");
  const genreGrid = document.getElementById("genre-grid");
  const movieGrid = document.getElementById("movie-grid");
  const resultsLoading = document.getElementById("results-loading");
  const resultsError = document.getElementById("results-error");
  const errorMessage = document.getElementById("error-message");

  // ─── View Navigation ───
  function showView(view) {
    const sections = { hero: heroSection, genres: genreSection, results: resultsSection };

    // Hide current
    const currentSection = sections[currentView];
    if (currentSection && currentView !== view) {
      CineAnimations.animateSectionOut(currentSection, () => {
        // Show new
        const newSection = sections[view];
        if (newSection) {
          CineAnimations.animateSectionIn(newSection);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      });
    } else {
      const newSection = sections[view];
      if (newSection) {
        newSection.classList.remove("hidden");
      }
    }

    currentView = view;
  }

  // ─── Genre Rendering ───
  async function loadGenres() {
    try {
      const genres = await fetchGenres();
      renderGenres(genres);
    } catch (error) {
      console.error("Failed to load genres:", error);
      genreGrid.innerHTML = `
        <div class="col-span-full text-center py-12">
          <p class="text-cinema-text-dim text-lg">Unable to load genres. Please try again.</p>
          ${createRetryButtonHtml()}
        </div>
      `;

      genreGrid.querySelectorAll(".js-reload-page").forEach((button) => {
        button.addEventListener("click", () => window.location.reload());
      });
    }
  }

  function renderGenres(genres) {
    genreGrid.innerHTML = genres
      .map(
        (genre) => {
          const genreId = escapeAttr(toSafeText(genre.id));
          const genreName = toSafeText(genre.name, "Unknown");

          return `
        <div class="genre-card" data-genre-id="${genreId}" data-genre-name="${escapeAttr(genreName)}">
          <div class="genre-icon">${getGenreIcon(genreName)}</div>
          <span class="genre-name">${escapeHtml(genreName)}</span>
        </div>
      `;
        }
      )
      .join("");

    // Animate cards
    CineAnimations.animateGenreCards();

    // Event listeners
    document.querySelectorAll(".genre-card").forEach((card) => {
      card.addEventListener("click", () => {
        const genreName = card.dataset.genreName;
        loadRecommendations(genreName);
      });
    });
  }

  // ─── Search ───
  async function performSearch(query) {
    if (!query || !query.trim()) return;

    currentQuery = query.trim();
    currentGenre = null;

    // Update header
    document.getElementById("results-title").textContent = `Results for "${currentQuery}"`;
    document.getElementById("results-subtitle").textContent = "Ranked by AI confidence score";

    // Show results view with loading
    showView("results");
    movieGrid.innerHTML = "";
    resultsLoading.classList.remove("hidden");
    resultsError.classList.add("hidden");

    try {
      const movies = await fetchRecommendations(null, currentQuery);
      resultsLoading.classList.add("hidden");

      if (movies.length === 0) {
        movieGrid.innerHTML = `
          <div class="col-span-full text-center py-16">
            <p class="text-cinema-text-dim text-lg">No movies found for "${escapeHtml(currentQuery)}".</p>
            <p class="text-cinema-text-dim text-sm mt-2">Try a different search term.</p>
          </div>
        `;
        return;
      }

      renderMovies(movies);
    } catch (error) {
      console.error("Search failed:", error);
      resultsLoading.classList.add("hidden");
      resultsError.classList.remove("hidden");
      errorMessage.textContent = error.message || "Unable to fetch results";
    }
  }

  // ─── Live Search (real-time dropdown with AI scores) ───

  function debounce(fn, delay) {
    return function (...args) {
      clearTimeout(liveSearchTimer);
      liveSearchTimer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  function showDropdown() {
    const dd = document.getElementById("search-dropdown");
    dd.classList.remove("hidden");
    dropdownOpen = true;
  }

  function hideDropdown() {
    const dd = document.getElementById("search-dropdown");
    dd.classList.add("hidden");
    dropdownOpen = false;
    // Cancel any in-flight AI score fetches
    if (liveSearchAbort) {
      liveSearchAbort.abort();
      liveSearchAbort = null;
    }
  }

  async function performLiveSearch(query) {
    const ddList = document.getElementById("search-dropdown-list");
    const ddEmpty = document.getElementById("search-dropdown-empty");
    const ddLoading = document.getElementById("search-dropdown-loading");

    if (!query || query.trim().length < 2) {
      hideDropdown();
      return;
    }

    query = query.trim();

    // Cancel previous AI score fetches
    if (liveSearchAbort) {
      liveSearchAbort.abort();
      liveSearchAbort = null;
    }

    // Show loading state
    ddList.innerHTML = "";
    ddEmpty.classList.add("hidden");
    ddLoading.classList.remove("hidden");
    showDropdown();

    try {
      // Step 1: Fast search — returns basic results immediately
      const data = await searchMovies(query);
      ddLoading.classList.add("hidden");

      if (!data.results || data.results.length === 0) {
        ddList.innerHTML = "";
        ddEmpty.classList.remove("hidden");
        return;
      }

      ddEmpty.classList.add("hidden");

      // Render results with loading AI score placeholders
      const results = data.results.slice(0, 8); // cap at 8 for dropdown
      ddList.innerHTML = results
        .map((m, i) => {
          const title = toSafeText(m.title, "Untitled");
          const year = toSafeText(m.year, "N/A");
          const imdbId = escapeAttr(toSafeText(m.id));
          const posterUrl = toSafeUrl(m.poster_url);
          const posterHtml = posterUrl
            ? `<img class="sr-poster" src="${escapeAttr(posterUrl)}" alt="${escapeAttr(title)}" loading="lazy" referrerpolicy="no-referrer" />`
            : `<div class="sr-poster-placeholder">
                 <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
                   <path stroke-linecap="round" stroke-linejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 21h16.5a1.5 1.5 0 001.5-1.5V5.25a1.5 1.5 0 00-1.5-1.5H3.75a1.5 1.5 0 00-1.5 1.5v14.25a1.5 1.5 0 001.5 1.5z" />
                 </svg>
               </div>`;

          return `
            ${i > 0 ? '<div class="search-result-divider"></div>' : ""}
            <div class="search-result-item" data-imdb-id="${imdbId}">
              ${posterHtml}
              <div class="sr-info">
                <div class="sr-title">${escapeHtml(title)}</div>
                <div class="sr-meta">
                  <span>${escapeHtml(year)}</span>
                </div>
              </div>
              <div class="sr-ai-score loading" id="sr-score-${imdbId}">
                <div class="sr-score-spinner"></div>
              </div>
            </div>
          `;
        })
        .join("");

      // Attach click handlers
      ddList.querySelectorAll(".search-result-item").forEach((item) => {
        item.addEventListener("click", () => {
          const imdbId = item.dataset.imdbId;
          hideDropdown();
          document.getElementById("search-input").blur();
          openMovieDetail(imdbId);
        });
      });

      // Step 2: Progressively fetch AI scores for each result
      const controller = new AbortController();
      liveSearchAbort = controller;

      results.forEach((m) => {
        if (controller.signal.aborted) return;

        const safeImdbId = escapeAttr(toSafeText(m.id));

        fetchMovieDetail(m.id)
          .then((detail) => {
            if (controller.signal.aborted) return;

            const scoreBadge = document.getElementById(`sr-score-${safeImdbId}`);
            if (!scoreBadge) return;

            const score = detail.ai_score || 0;
            const scoreClass = score >= 70 ? "high" : score >= 40 ? "medium" : "low";

            // Also update meta with IMDb rating if available
            const item = scoreBadge.closest(".search-result-item");
            if (item && detail.movie) {
              const metaEl = item.querySelector(".sr-meta");
              const imdbRating = detail.movie.vote_average;
              if (metaEl && imdbRating) {
                metaEl.innerHTML = `
                  <span>${escapeHtml(toSafeText(detail.movie.year, year))}</span>
                  <span class="sr-imdb">
                    <svg fill="currentColor" viewBox="0 0 20 20">
                      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                    </svg>
                    ${imdbRating.toFixed(1)}
                  </span>
                `;
              }
            }

            // Reveal the AI score with animation
            scoreBadge.className = `sr-ai-score ${scoreClass} revealed`;
            scoreBadge.innerHTML = `
              <svg class="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
              </svg>
              ${score.toFixed(0)}
            `;
          })
          .catch(() => {
            // Silently skip — score stays as loading spinner, no big deal
            if (controller.signal.aborted) return;
            const scoreBadge = document.getElementById(`sr-score-${safeImdbId}`);
            if (scoreBadge) {
              scoreBadge.className = "sr-ai-score low";
              scoreBadge.innerHTML = "N/A";
            }
          });
      });
    } catch (error) {
      ddLoading.classList.add("hidden");
      ddEmpty.classList.remove("hidden");
      ddEmpty.textContent = "Search failed. Try again.";
    }
  }

  const debouncedLiveSearch = debounce(performLiveSearch, 400);

  // ─── Movie Recommendations by Genre ───
  async function loadRecommendations(genreName) {
    currentGenre = genreName;
    currentQuery = "";

    // Update title
    document.getElementById("results-title").textContent = `${genreName} Movies`;
    document.getElementById("results-subtitle").textContent = "Ranked by AI confidence score";

    // Show results view with loading
    showView("results");
    movieGrid.innerHTML = "";
    resultsLoading.classList.remove("hidden");
    resultsError.classList.add("hidden");

    try {
      const movies = await fetchRecommendations(genreName);
      resultsLoading.classList.add("hidden");

      if (movies.length === 0) {
        movieGrid.innerHTML = `
          <div class="col-span-full text-center py-16">
            <p class="text-cinema-text-dim text-lg">No movies found for this genre.</p>
          </div>
        `;
        return;
      }

      renderMovies(movies);
    } catch (error) {
      console.error("Failed to load recommendations:", error);
      resultsLoading.classList.add("hidden");
      resultsError.classList.remove("hidden");
      errorMessage.textContent = error.message || "Unable to fetch recommendations";
    }
  }

  function renderMovies(movies) {
    movieGrid.innerHTML = movies
      .map((movie) => {
        const score = movie.ai_score || 0;
        const scoreClass = score >= 70 ? "high" : score >= 40 ? "medium" : "low";
        const year = toSafeText(movie.year, "N/A");
        const title = toSafeText(movie.title, "Untitled");
        const movieId = escapeAttr(toSafeText(movie.id));
        const rating = movie.vote_average ? movie.vote_average.toFixed(1) : "N/A";
        const posterUrl = toSafeUrl(movie.poster_url);

        const posterHtml = posterUrl
          ? `<img src="${escapeAttr(posterUrl)}" alt="${escapeAttr(title)}" loading="lazy" referrerpolicy="no-referrer" />`
          : `<div class="no-poster w-full h-full">
               <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
                 <path stroke-linecap="round" stroke-linejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 21h16.5a1.5 1.5 0 001.5-1.5V5.25a1.5 1.5 0 00-1.5-1.5H3.75a1.5 1.5 0 00-1.5 1.5v14.25a1.5 1.5 0 001.5 1.5z" />
               </svg>
             </div>`;

        return `
          <div class="movie-card" data-movie-id="${movieId}">
            <div class="poster-wrapper">
              ${posterHtml}
              <div class="poster-overlay"></div>
              <div class="ai-badge ${scoreClass}">
                <svg class="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                </svg>
                ${score.toFixed(0)}
              </div>
            </div>
            <div class="p-4">
              <h3 class="font-body font-semibold text-white text-sm mb-1 line-clamp-2">${escapeHtml(title)}</h3>
              <div class="flex items-center gap-3 text-xs text-cinema-text-dim">
                <span>${escapeHtml(year)}</span>
                <span class="flex items-center gap-1">
                  <svg class="w-3 h-3 text-cinema-gold" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                  </svg>
                  ${rating}
                </span>
              </div>
            </div>
          </div>
        `;
      })
      .join("");

    // Animate
    CineAnimations.animateMovieCards();
    CineAnimations.addMovieCardHovers();

    // Click handlers for detail
    document.querySelectorAll(".movie-card").forEach((card) => {
      card.addEventListener("click", () => {
        const movieId = card.dataset.movieId; // IMDb ID string
        openMovieDetail(movieId);
      });
    });
  }

  // ─── Movie Detail Overlay ───
  async function openMovieDetail(imdbId) {
    const detailContent = document.getElementById("detail-content");
    const detailLoading = document.getElementById("detail-loading");

    detailContent.innerHTML = "";
    detailLoading.classList.remove("hidden");
    CineAnimations.animateDetailOpen();

    // Prevent body scroll
    document.body.style.overflow = "hidden";

    try {
      const data = await fetchMovieDetail(imdbId);
      detailLoading.classList.add("hidden");
      renderMovieDetail(data);
    } catch (error) {
      detailLoading.classList.add("hidden");
      detailContent.innerHTML = `
        <div class="text-center py-20">
          <p class="text-cinema-text-dim text-lg">Unable to load movie details.</p>
          <p class="text-cinema-text-dim text-sm mt-2">${escapeHtml(toSafeText(error.message, "Unable to load details."))}</p>
        </div>
      `;
    }
  }

  function renderMovieDetail(data) {
    const { movie, ai_score, ratings } = data;
    const detailContent = document.getElementById("detail-content");
    const safeTitle = toSafeText(movie.title, "Untitled");
    const safeOverview = toSafeText(movie.overview, "No overview available.");
    const safeDirector = toSafeText(movie.director);
    const safeWriter = toSafeText(movie.writer);
    const safeAwards = toSafeText(movie.awards);
    const safeBoxOffice = toSafeText(movie.box_office);
    const safePosterUrl = toSafeUrl(movie.poster_url);
    const safeTrailerUrl = toSafeUrl(movie.trailer_search_url);

    // AI Score ring SVG
    const circumference = 2 * Math.PI * 34;
    const offset = circumference - (ai_score / 100) * circumference;
    const numericAiScore = Number(ai_score || 0);
    const scoreColor = numericAiScore >= 70 ? "#22c55e" : numericAiScore >= 40 ? "#d4a843" : "#6b7280";

    // Critic Ratings bars (replaces sentiment analysis)
    const ratingsHtml = ratings && ratings.breakdown && ratings.breakdown.length
      ? `
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
          ${ratings.breakdown.map((r) => `
            <div>
               <p class="text-xs text-cinema-text-dim mb-1">${escapeHtml(toSafeText(r.source))}</p>
               <div class="sentiment-bar">
                 <div class="fill" style="width: ${Number(r.normalized || 0) * 100}%; background: ${escapeAttr(toSafeText(r.color, "#6b7280"))}"></div>
               </div>
               <div class="flex justify-between mt-1">
                 <p class="text-xs" style="color: ${escapeAttr(toSafeText(r.color, "#6b7280"))}">${escapeHtml(toSafeText(r.value))}</p>
                 <p class="text-xs text-cinema-text-dim">${escapeHtml(toSafeText(r.label))}</p>
               </div>
             </div>
          `).join("")}
        </div>
      `
      : "";

    // Cast (text list — OMDB doesn't provide photos)
    const castHtml = movie.actors && movie.actors.length
      ? movie.actors
          .map(
            (actor) => `
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-full bg-cinema-surface flex items-center justify-center text-cinema-text-dim text-xs font-bold border border-white/10">
              ${escapeHtml(toSafeText(actor.name?.charAt(0), "?"))}
            </div>
            <div>
              <p class="text-sm font-medium text-white">${escapeHtml(toSafeText(actor.name, "Unknown"))}</p>
            </div>
          </div>
        `
          )
          .join("")
      : "";

    // Trailer link (YouTube search — OMDB doesn't provide direct trailer URLs)
    const trailerHtml = safeTrailerUrl
      ? `<a href="${escapeAttr(safeTrailerUrl)}" target="_blank" rel="noopener noreferrer"
            class="inline-flex items-center gap-2 mt-6 px-6 py-3 rounded-xl bg-cinema-red/80 hover:bg-cinema-red text-white font-display font-semibold transition-colors">
           <svg class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
             <path d="M6.3 2.841A1.5 1.5 0 004 4.11V15.89a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
           </svg>
           Watch Trailer on YouTube
         </a>`
      : "";

    // Additional info
    const metaItems = [];
    if (movie.year) metaItems.push(movie.year);
    if (movie.runtime) metaItems.push(`${movie.runtime} min`);
    if (movie.rated) metaItems.push(movie.rated);

    detailContent.innerHTML = `
      <!-- Gradient header (replaces backdrop since OMDB has none) -->
      <div class="relative h-48 md:h-64 -mx-4 -mt-8 md:-mt-16 mb-8 rounded-b-2xl overflow-hidden">
        <div class="absolute inset-0 bg-gradient-to-br from-cinema-accent/15 via-cinema-surface to-cinema-black"></div>
        <div class="absolute inset-0 flex items-center justify-center">
          <h2 class="font-display font-bold text-3xl md:text-5xl text-white text-center px-4 drop-shadow-lg">${escapeHtml(safeTitle)}</h2>
        </div>
        <div class="absolute inset-0 bg-gradient-to-t from-cinema-black via-transparent to-transparent"></div>
      </div>

      <div class="flex flex-col md:flex-row gap-8">
        <!-- Poster -->
        <div class="flex-shrink-0">
          ${
            safePosterUrl
              ? `<img src="${escapeAttr(safePosterUrl)}" alt="${escapeAttr(safeTitle)}" class="w-48 md:w-56 rounded-xl shadow-2xl mx-auto md:mx-0" referrerpolicy="no-referrer" />`
              : `<div class="w-48 md:w-56 aspect-[2/3] rounded-xl bg-cinema-surface flex items-center justify-center mx-auto md:mx-0">
                   <svg class="w-16 h-16 text-cinema-text-dim/30" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1">
                     <path stroke-linecap="round" stroke-linejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 21h16.5a1.5 1.5 0 001.5-1.5V5.25a1.5 1.5 0 00-1.5-1.5H3.75a1.5 1.5 0 00-1.5 1.5v14.25a1.5 1.5 0 001.5 1.5z" />
                   </svg>
                 </div>`
          }

          <!-- AI Score Ring -->
          <div class="flex justify-center mt-6">
            <div class="score-ring">
              <svg width="80" height="80">
                <circle cx="40" cy="40" r="34" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="6" />
                <circle cx="40" cy="40" r="34" fill="none" stroke="${scoreColor}" stroke-width="6"
                  stroke-dasharray="${circumference}" stroke-dashoffset="${offset}"
                  stroke-linecap="round" />
              </svg>
              <div class="score-text">
                <span class="text-lg font-display font-bold" style="color: ${scoreColor}">${escapeHtml(String(numericAiScore))}</span>
                <span class="text-[10px] text-cinema-text-dim">AI Score</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Info -->
        <div class="flex-1">
          <h2 class="font-display font-bold text-3xl md:text-4xl text-white mb-2">${escapeHtml(safeTitle)}</h2>

          <div class="flex flex-wrap items-center gap-3 mb-4 text-sm text-cinema-text-dim">
            ${metaItems.map((item) => `<span>${escapeHtml(toSafeText(item))}</span>`).join('<span class="text-cinema-text-dim/40">|</span>')}
            ${movie.vote_average ? `
              <span class="flex items-center gap-1">
                <svg class="w-4 h-4 text-cinema-gold" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                </svg>
                ${movie.vote_average.toFixed(1)}
              </span>
            ` : ""}
            ${movie.vote_count ? `<span>(${movie.vote_count.toLocaleString()} votes)</span>` : ""}
          </div>

          <!-- Director & Writer -->
          ${safeDirector ? `<p class="text-sm text-cinema-text-dim mb-1"><span class="text-cinema-gold font-medium">Director:</span> ${escapeHtml(safeDirector)}</p>` : ""}
          ${safeWriter ? `<p class="text-sm text-cinema-text-dim mb-4"><span class="text-cinema-gold font-medium">Writer:</span> ${escapeHtml(safeWriter)}</p>` : ""}

          <!-- Genres -->
          <div class="flex flex-wrap gap-2 mb-6">
            ${(movie.genres || []).map((g) => `<span class="px-3 py-1 rounded-full bg-cinema-surface border border-white/10 text-xs text-cinema-text-dim">${escapeHtml(toSafeText(g.name, "Unknown"))}</span>`).join("")}
          </div>

          <!-- Overview -->
          <p class="text-cinema-text leading-relaxed mb-6">${escapeHtml(safeOverview)}</p>

          <!-- Awards -->
          ${safeAwards ? `
            <div class="flex items-center gap-2 mb-6 px-4 py-3 rounded-lg bg-cinema-gold/10 border border-cinema-gold/20">
              <svg class="w-5 h-5 text-cinema-gold flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M10 1l2.928 6.856L20 8.828l-5.072 4.668L16.18 20 10 16.428 3.82 20l1.252-6.504L0 8.828l7.072-.972L10 1z" clip-rule="evenodd" />
              </svg>
              <p class="text-sm text-cinema-gold">${escapeHtml(safeAwards)}</p>
            </div>
          ` : ""}

          <!-- Box Office -->
          ${safeBoxOffice ? `
            <p class="text-sm text-cinema-text-dim mb-6"><span class="text-cinema-gold font-medium">Box Office:</span> ${escapeHtml(safeBoxOffice)}</p>
          ` : ""}

          <!-- Critic Ratings -->
          ${ratings && ratings.breakdown && ratings.breakdown.length ? `
            <div class="glass-card p-5 mb-6">
              <h3 class="font-body font-bold text-white mb-1 flex items-center gap-2">
                <svg class="w-4 h-4 text-cinema-gold" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.562.562 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.562.562 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
                </svg>
                Critic Ratings
              </h3>
              <p class="text-xs text-cinema-text-dim mb-3">${escapeHtml(toSafeText(ratings.consensus_label))} (${escapeHtml(String(ratings.sources_count ?? 0))} sources)</p>
              ${ratingsHtml}
            </div>
          ` : ""}

          <!-- Cast -->
          ${castHtml ? `
            <div class="mb-6">
              <h3 class="font-body font-bold text-white mb-4">Cast</h3>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${castHtml}</div>
            </div>
          ` : ""}

          <!-- Trailer -->
          ${trailerHtml}
        </div>
      </div>
    `;
  }

  function closeMovieDetail() {
    CineAnimations.animateDetailClose(() => {
      document.body.style.overflow = "";
    });
  }

  // ─── Event Listeners ───
  function init() {
    // Search form
    const searchForm = document.getElementById("search-form");
    const searchInput = document.getElementById("search-input");
    if (searchForm) {
      searchForm.addEventListener("submit", (e) => {
        e.preventDefault();
        hideDropdown();
        performSearch(searchInput.value);
      });
    }

    // Live search on keystrokes
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        debouncedLiveSearch(e.target.value);
      });

      // Re-show dropdown when focusing back into a populated input
      searchInput.addEventListener("focus", () => {
        if (searchInput.value.trim().length >= 2) {
          const ddList = document.getElementById("search-dropdown-list");
          if (ddList && ddList.children.length > 0) {
            showDropdown();
          }
        }
      });
    }

    // Click outside closes dropdown
    document.addEventListener("click", (e) => {
      if (!dropdownOpen) return;
      const searchWrapper = document.getElementById("hero-search");
      if (searchWrapper && !searchWrapper.contains(e.target)) {
        hideDropdown();
      }
    });

    // Navigation
    document.getElementById("btn-explore").addEventListener("click", () => {
      showView("genres");
      loadGenres();
    });

    document.getElementById("btn-trending").addEventListener("click", async () => {
      showView("results");
      document.getElementById("results-title").textContent = "Trending Now";
      document.getElementById("results-subtitle").textContent = "Most popular movies, ranked by AI";
      movieGrid.innerHTML = "";
      resultsLoading.classList.remove("hidden");
      resultsError.classList.add("hidden");

      try {
        const movies = await fetchTrending();
        resultsLoading.classList.add("hidden");
        renderMovies(movies);
      } catch (error) {
        resultsLoading.classList.add("hidden");
        resultsError.classList.remove("hidden");
        errorMessage.textContent = error.message;
      }
    });

    // Nav links
    document.getElementById("nav-logo").addEventListener("click", () => showView("hero"));
    document.getElementById("nav-home").addEventListener("click", () => showView("hero"));
    document.getElementById("nav-genres").addEventListener("click", () => {
      showView("genres");
      loadGenres();
    });
    document.getElementById("nav-trending").addEventListener("click", () => {
      document.getElementById("btn-trending").click();
    });

    // Back buttons
    document.getElementById("btn-back-home").addEventListener("click", () => showView("hero"));
    document.getElementById("btn-back-genres").addEventListener("click", () => {
      showView("genres");
      loadGenres();
    });

    // Detail overlay close
    document.getElementById("btn-close-detail").addEventListener("click", closeMovieDetail);
    document.getElementById("detail-backdrop").addEventListener("click", closeMovieDetail);

    // Retry button
    document.getElementById("btn-retry").addEventListener("click", () => {
      if (currentGenre) {
        loadRecommendations(currentGenre);
      } else if (currentQuery) {
        performSearch(currentQuery);
      }
    });

    // Escape key closes detail or dropdown
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (dropdownOpen) {
          hideDropdown();
        } else {
          closeMovieDetail();
        }
      }
    });

    // Mobile menu
    const mobileBtn = document.getElementById("mobile-menu-btn");
    let mobileNav = document.querySelector(".mobile-nav");
    if (!mobileNav) {
      mobileNav = document.createElement("div");
      mobileNav.className = "mobile-nav";
      mobileNav.innerHTML = `
        <button class="text-white font-display text-lg block mb-6 cursor-pointer hover:text-cinema-accent" data-action="home">Home</button>
        <button class="text-white font-display text-lg block mb-6 cursor-pointer hover:text-cinema-accent" data-action="genres">Genres</button>
        <button class="text-white font-display text-lg block mb-6 cursor-pointer hover:text-cinema-accent" data-action="trending">Trending</button>
      `;
      document.body.appendChild(mobileNav);

      mobileNav.querySelectorAll("button").forEach((btn) => {
        btn.addEventListener("click", () => {
          mobileNav.classList.remove("active");
          const action = btn.dataset.action;
          if (action === "home") showView("hero");
          else if (action === "genres") { showView("genres"); loadGenres(); }
          else if (action === "trending") document.getElementById("btn-trending").click();
        });
      });
    }

    mobileBtn.addEventListener("click", () => {
      mobileNav.classList.toggle("active");
    });

    // Setup navbar scroll effect
    CineAnimations.setupNavbarScroll();

    // Dismiss loading and start hero animation
    CineAnimations.dismissLoading();
  }

  // ─── Start ───
  document.addEventListener("DOMContentLoaded", init);
})();
