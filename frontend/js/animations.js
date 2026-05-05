/**
 * CineAI — GSAP Animations Module
 * All animations powered by GSAP + ScrollTrigger.
 * Respects prefers-reduced-motion.
 */

const CineAnimations = (() => {
  // Check reduced motion preference
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /**
   * Animate the hero section entrance.
   */
  function animateHero() {
    if (prefersReducedMotion) {
      gsap.set(["#hero-badge", "#hero-title", "#hero-subtitle", "#hero-search", "#hero-cta"], { opacity: 1 });
      return;
    }

    const tl = gsap.timeline({ delay: 0.3 });

    tl.to("#hero-badge", {
      opacity: 1,
      y: 0,
      duration: 0.6,
      ease: "power2.out",
    })
    .to("#hero-title", {
      opacity: 1,
      y: 0,
      duration: 0.8,
      ease: "power3.out",
    }, "-=0.3")
    .to("#hero-subtitle", {
      opacity: 1,
      y: 0,
      duration: 0.6,
      ease: "power2.out",
    }, "-=0.4")
    .to("#hero-search", {
      opacity: 1,
      y: 0,
      duration: 0.6,
      ease: "power2.out",
    }, "-=0.3")
    .to("#hero-cta", {
      opacity: 1,
      y: 0,
      duration: 0.6,
      ease: "power2.out",
    }, "-=0.3");

    // Set initial positions
    gsap.set(["#hero-badge", "#hero-title", "#hero-subtitle", "#hero-search", "#hero-cta"], {
      y: 30,
    });

    // Floating particles animation
    createParticles();
  }

  /**
   * Create floating particle effects in the hero.
   */
  function createParticles() {
    const container = document.getElementById("hero-particles");
    if (!container || prefersReducedMotion) return;

    for (let i = 0; i < 20; i++) {
      const particle = document.createElement("div");
      particle.className = "absolute rounded-full";
      const size = Math.random() * 3 + 1;
      particle.style.width = `${size}px`;
      particle.style.height = `${size}px`;
      particle.style.background = `rgba(99, 102, 241, ${Math.random() * 0.3 + 0.1})`;
      particle.style.left = `${Math.random() * 100}%`;
      particle.style.top = `${Math.random() * 100}%`;
      container.appendChild(particle);

      gsap.to(particle, {
        y: -(Math.random() * 100 + 50),
        x: (Math.random() - 0.5) * 60,
        opacity: 0,
        duration: Math.random() * 4 + 3,
        repeat: -1,
        delay: Math.random() * 3,
        ease: "power1.inOut",
      });
    }
  }

  /**
   * Animate genre cards with stagger.
   */
  function animateGenreCards() {
    if (prefersReducedMotion) return;

    gsap.from(".genre-card", {
      opacity: 0,
      y: 40,
      scale: 0.95,
      duration: 0.5,
      stagger: 0.06,
      ease: "power2.out",
      clearProps: "transform",
    });
  }

  /**
   * Animate movie cards with ScrollTrigger.
   */
  function animateMovieCards() {
    if (prefersReducedMotion) return;

    gsap.from(".movie-card", {
      opacity: 0,
      y: 50,
      duration: 0.6,
      stagger: 0.08,
      ease: "power2.out",
      clearProps: "transform",
    });
  }

  /**
   * Animate section transition (fade view in).
   * @param {HTMLElement} section - Section element to show
   */
  function animateSectionIn(section) {
    if (prefersReducedMotion) {
      section.classList.remove("hidden");
      return;
    }

    section.classList.remove("hidden");
    gsap.from(section, {
      opacity: 0,
      y: 20,
      duration: 0.4,
      ease: "power2.out",
    });
  }

  /**
   * Animate section out (fade view out).
   * @param {HTMLElement} section - Section element to hide
   * @param {Function} onComplete - Callback after animation
   */
  function animateSectionOut(section, onComplete) {
    if (prefersReducedMotion) {
      section.classList.add("hidden");
      if (onComplete) onComplete();
      return;
    }

    gsap.to(section, {
      opacity: 0,
      y: -10,
      duration: 0.25,
      ease: "power2.in",
      onComplete: () => {
        section.classList.add("hidden");
        gsap.set(section, { opacity: 1, y: 0 });
        if (onComplete) onComplete();
      },
    });
  }

  /**
   * Animate movie detail overlay open.
   */
  function animateDetailOpen() {
    const overlay = document.getElementById("movie-detail-overlay");
    overlay.classList.remove("hidden");

    if (prefersReducedMotion) return;

    const tl = gsap.timeline();
    tl.from("#detail-backdrop", {
      opacity: 0,
      duration: 0.3,
    })
    .from("#detail-content, #detail-loading", {
      opacity: 0,
      y: 40,
      duration: 0.4,
      ease: "power2.out",
    }, "-=0.1");
  }

  /**
   * Animate movie detail overlay close.
   * @param {Function} onComplete
   */
  function animateDetailClose(onComplete) {
    if (prefersReducedMotion) {
      document.getElementById("movie-detail-overlay").classList.add("hidden");
      if (onComplete) onComplete();
      return;
    }

    gsap.to("#movie-detail-overlay", {
      opacity: 0,
      duration: 0.25,
      ease: "power2.in",
      onComplete: () => {
        const overlay = document.getElementById("movie-detail-overlay");
        overlay.classList.add("hidden");
        gsap.set(overlay, { opacity: 1 });
        if (onComplete) onComplete();
      },
    });
  }

  /**
   * Setup navbar scroll effect.
   */
  function setupNavbarScroll() {
    const navbar = document.getElementById("navbar");

    window.addEventListener("scroll", () => {
      if (window.scrollY > 50) {
        navbar.classList.add("nav-scrolled");
      } else {
        navbar.classList.remove("nav-scrolled");
      }
    });
  }

  /**
   * Dismiss loading screen.
   */
  function dismissLoading() {
    const screen = document.getElementById("loading-screen");

    gsap.to(screen, {
      opacity: 0,
      duration: 0.5,
      delay: 0.3,
      ease: "power2.out",
      onComplete: () => {
        screen.style.display = "none";
        animateHero();
      },
    });
  }

  /**
   * Add hover effect to movie cards (GSAP-powered).
   */
  function addMovieCardHovers() {
    if (prefersReducedMotion) return;

    document.querySelectorAll(".movie-card").forEach((card) => {
      card.addEventListener("mouseenter", () => {
        gsap.to(card, {
          scale: 1.02,
          duration: 0.3,
          ease: "power2.out",
        });
      });
      card.addEventListener("mouseleave", () => {
        gsap.to(card, {
          scale: 1,
          duration: 0.3,
          ease: "power2.out",
        });
      });
    });
  }

  return {
    animateHero,
    animateGenreCards,
    animateMovieCards,
    animateSectionIn,
    animateSectionOut,
    animateDetailOpen,
    animateDetailClose,
    setupNavbarScroll,
    dismissLoading,
    addMovieCardHovers,
  };
})();
