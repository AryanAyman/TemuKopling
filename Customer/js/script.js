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

// ===== MENU FILTER =====
(function menuFilter() {
  const filterBtns = document.querySelectorAll(".filter-btn");
  const menuItems = document.querySelectorAll(".menu-item");

  if (!filterBtns.length || !menuItems.length) return;

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const filter = btn.dataset.filter;

      filterBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");

      menuItems.forEach((item) => {
        const cat = item.dataset.category;
        if (filter === "all" || cat === filter) {
          item.classList.remove("hide");
        } else {
          item.classList.add("hide");
        }
      });
    });
  });
})();
