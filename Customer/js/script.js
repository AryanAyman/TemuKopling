// ===== HAMBURGER MENU FUNCTIONALITY =====

// Get elements
const hamburgerMenu = document.getElementById("hamburger-menu");
const mobileMenu = document.getElementById("mobile-menu");
const navbar = document.querySelector(".navbar");

// Toggle mobile menu saat hamburger diklik
hamburgerMenu.addEventListener("click", (e) => {
  e.preventDefault();
  mobileMenu.classList.toggle("active");
});

// Close menu saat salah satu link di menu mobile diklik
const mobileMenuLinks = mobileMenu.querySelectorAll("a");
mobileMenuLinks.forEach((link) => {
  link.addEventListener("click", () => {
    mobileMenu.classList.remove("active");
  });
});

// Close menu saat klik di luar menu
document.addEventListener("click", (e) => {
  if (!hamburgerMenu.contains(e.target) && !mobileMenu.contains(e.target)) {
    mobileMenu.classList.remove("active");
  }
});

// ===== NAVBAR SCROLL EFFECT =====
window.addEventListener("scroll", () => {
  const scrolled = window.scrollY > 50;

  if (scrolled) {
    navbar.classList.add("scrolled");
  } else {
    navbar.classList.remove("scrolled");
  }
});

// ===== ANCHOR SCROLL (OFFSET NAVBAR) =====
// Ensures #menu lands exactly at the Menu heading on mobile/desktop,
// accounting for fixed navbar height and its scrolled state.
(function anchorScrollWithNavbarOffset() {
  const getNavbarOffset = () => {
    if (!navbar) return 0;
    const rect = navbar.getBoundingClientRect();
    // bottom includes any margin/transform when navbar becomes "scrolled"
    return Math.max(0, Math.round(rect.bottom));
  };

  const scrollToHash = (hash, behavior = "smooth") => {
    if (!hash || !hash.startsWith("#")) return false;
    const target = document.querySelector(hash);
    if (!target) return false;

    // Tambah jarak ekstra di mobile supaya scroll ke menu tidak mepet
    let extraGap = 12;
    if (window.innerWidth <= 768) extraGap = 28;
    const targetTop = target.getBoundingClientRect().top + window.scrollY;
    const top = Math.max(
      0,
      Math.round(targetTop - getNavbarOffset() - extraGap),
    );
    window.scrollTo({ top, behavior });
    return true;
  };

  // Intercept in-page anchor clicks (navbar + mobile menu)
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.('a[href^="#"]');
    if (!a) return;

    const href = a.getAttribute("href") || "";
    // only handle our main sections
    if (!/^(#heroes-section|#menu|#about|#contact)$/.test(href)) return;

    e.preventDefault();
    if (href !== window.location.hash) history.replaceState(null, "", href);

    // If mobile menu is open, close first then scroll (prevents mis-measure on iOS)
    const shouldDelay = mobileMenu?.classList.contains("active");
    if (shouldDelay) mobileMenu.classList.remove("active");

    setTimeout(() => scrollToHash(href), shouldDelay ? 180 : 0);
  });

  // Handle direct load with hash (e.g., index.html#menu)
  window.addEventListener("load", () => {
    const hash = window.location.hash;
    if (/^(#heroes-section|#menu|#about|#contact)$/.test(hash)) {
      setTimeout(() => scrollToHash(hash, "auto"), 0);
    }
  });
})();

// ===== MENU FILTER =====
(function menuFilter() {
  const filterBtns = document.querySelectorAll(".filter-btn, .brand-tile");
  const menuItems = document.querySelectorAll(".menu-item");

  if (!filterBtns.length || !menuItems.length) return;

  const state = {
    category: "all",
    brand: "all",
  };

  const apply = () => {
    menuItems.forEach((item) => {
      const cat = String(item.dataset.category || "");
      const brand = String(item.dataset.brand || "");
      const okCat = state.category === "all" || cat === state.category;
      const okBrand = state.brand === "all" || brand === state.brand;
      item.classList.toggle("hide", !(okCat && okBrand));
    });
  };

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const type = btn.dataset.filterType || "category";
      const value = btn.dataset.filter || "all";

      if (type === "brand") {
        state.brand = state.brand === value ? "all" : value;
      } else {
        state.category = value;
      }

      // Toggle active only within the same filter group
      document
        .querySelectorAll(`[data-filter-type="${type}"]`)
        .forEach((b) => b.classList.remove("active"));
      if (!(type === "brand" && state.brand === "all"))
        btn.classList.add("active");

      apply();
    });
  });

  apply();
})();

// ===== CUSTOMER AUTH UI (LOGIN/LOGOUT) =====
(function customerAuthUi() {
  const isLoggedIn =
    localStorage.getItem("customerLoggedIn") === "true" &&
    Boolean(localStorage.getItem("customerSession"));

  const clearSession = () => {
    localStorage.removeItem("customerSession");
    localStorage.removeItem("customerLoggedIn");
  };

  const safeJsonParse = (raw, fallback) => {
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  };

  const session = safeJsonParse(localStorage.getItem("customerSession"), null);

  const bindProfileLink = (el) => {
    if (!el) return;
    el.textContent = "Edit Profile";
    el.setAttribute("href", "account/profile/profile.html");
  };

  const bindProfileIcon = (el) => {
    if (!el) return;

    el.classList.add("profile-trigger");
    el.setAttribute("href", "account/profile/profile.html");
    el.innerHTML = `
      <span class="profile-trigger-inner">
        <i data-feather="user"></i>
      </span>
    `;

    if (window.feather && typeof window.feather.replace === "function") {
      window.feather.replace();
    }
  };

  const bindLogin = (el) => {
    if (!el) return;
    el.textContent = "Login";
    el.setAttribute("href", "account/login.html");
  };

  const bindProfileDropdown = (triggerEl) => {
    if (!triggerEl) return;

    const parent = triggerEl.parentElement;
    if (!parent) return;

    // Create wrapper
    const wrapper = document.createElement("div");
    wrapper.className = "profile-menu";
    wrapper.id = "profile-menu";

    // Place wrapper where trigger was
    parent.insertBefore(wrapper, triggerEl);
    wrapper.appendChild(triggerEl);

    // Turn trigger into a dropdown toggle
    triggerEl.classList.add("profile-trigger");
    triggerEl.setAttribute("href", "#");
    triggerEl.setAttribute("role", "button");
    triggerEl.setAttribute("aria-haspopup", "menu");
    triggerEl.setAttribute("aria-expanded", "false");
    triggerEl.innerHTML = `
      <span class="profile-trigger-inner">
        <i data-feather="user"></i>
        <i data-feather="chevron-down"></i>
      </span>
    `;

    const dropdown = document.createElement("div");
    dropdown.className = "profile-dropdown";
    dropdown.id = "profile-dropdown";
    dropdown.setAttribute("role", "menu");

    dropdown.innerHTML = `
      <a href="account/profile/profile.html" role="menuitem">Edit Profile</a>
      <button type="button" class="profile-logout" role="menuitem">Logout</button>
    `;
    wrapper.appendChild(dropdown);

    const close = () => {
      wrapper.classList.remove("open");
      triggerEl.setAttribute("aria-expanded", "false");
    };

    const toggle = () => {
      const isOpen = wrapper.classList.toggle("open");
      triggerEl.setAttribute("aria-expanded", isOpen ? "true" : "false");
    };

    triggerEl.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggle();
    });

    dropdown.addEventListener("click", (e) => {
      const t = e.target;
      if (t && t instanceof HTMLElement && t.closest(".profile-logout")) {
        e.preventDefault();
        clearSession();
        window.location.href = "index.html";
        return;
      }
      close();
    });

    document.addEventListener("click", (e) => {
      if (!wrapper.contains(e.target)) close();
    });

    // Replace Feather icons after injecting markup
    if (window.feather && typeof window.feather.replace === "function") {
      window.feather.replace();
    }
  };

  const desktop = document.getElementById("login-button");
  const mobile = document.getElementById("login-button-mobile");

  if (isLoggedIn) {
    // Desktop: icon bulat profil
    bindProfileIcon(desktop);
    // Mobile: Edit Profile link + Logout (tetap teks)
    bindProfileLink(mobile);

    if (
      mobile &&
      mobile.parentElement &&
      !document.getElementById("logout-button-mobile")
    ) {
      const logoutLink = document.createElement("a");
      logoutLink.id = "logout-button-mobile";
      logoutLink.href = "#";
      logoutLink.textContent = "Logout";
      logoutLink.addEventListener("click", (e) => {
        e.preventDefault();
        clearSession();
        window.location.href = "index.html";
      });
      mobile.parentElement.appendChild(logoutLink);
    }
  } else {
    bindLogin(desktop);
    bindLogin(mobile);
  }
})();
