// ========================================
// RIDERS KSJ - JAVASCRIPT
// Version: 1.0
// ========================================

// ========================================
// CONFIGURATION
// ========================================
const CONFIG = {
  MAPBOX_TOKEN:
    "pk.eyJ1IjoicmxkeW5uIiwiYSI6ImNtajZuOG81ejBlOWQzbG93ZWUwNTA4dTkifQ.UKKEHFjpu1-aGPB27TIAKw",
  DEFAULT_LOCATION: [106.8456, -6.2088], // Jakarta [lng, lat]
  MAP_ZOOM: 13,
  NOTIFICATION_DURATION: 3000,
};

// ========================================
// STATE MANAGEMENT
// ========================================
const state = {
  user: {
    username: "",
    fullName: "",
  },
  ngetem: {
    isActive: false,
    startTime: null,
    location: null,
    lastLocation: null,
    duration: 0,
  },
  gpsEnabled: false,
  map: null,
  marker: null,
  durationInterval: null,
  currentPage: "ngetem",
};

// ========================================
// MENU DATA
// ========================================
const menuData = [
  {
    id: 1,
    name: "Espresso",
    category: "coffee",
    price: 15000,
    icon: "☕",
    available: true,
  },
  {
    id: 2,
    name: "Americano",
    category: "coffee",
    price: 18000,
    icon: "☕",
    available: true,
  },
  {
    id: 3,
    name: "Cappuccino",
    category: "coffee",
    price: 22000,
    icon: "☕",
    available: true,
  },
  {
    id: 4,
    name: "Latte",
    category: "coffee",
    price: 25000,
    icon: "☕",
    available: true,
  },
  {
    id: 5,
    name: "Mocha",
    category: "coffee",
    price: 28000,
    icon: "☕",
    available: true,
  },
  {
    id: 6,
    name: "V60",
    category: "coffee",
    price: 20000,
    icon: "☕",
    available: true,
  },
  {
    id: 7,
    name: "Kopi Susu",
    category: "coffee",
    price: 18000,
    icon: "☕",
    available: true,
  },
  {
    id: 8,
    name: "Kopi Tubruk",
    category: "coffee",
    price: 12000,
    icon: "☕",
    available: true,
  },
  {
    id: 9,
    name: "Teh Manis",
    category: "noncoffee",
    price: 8000,
    icon: "🍵",
    available: true,
  },
  {
    id: 10,
    name: "Teh Tawar",
    category: "noncoffee",
    price: 5000,
    icon: "🍵",
    available: true,
  },
  {
    id: 11,
    name: "Jeruk Hangat",
    category: "noncoffee",
    price: 12000,
    icon: "🍊",
    available: true,
  },
  {
    id: 12,
    name: "Coklat Panas",
    category: "noncoffee",
    price: 18000,
    icon: "🍫",
    available: true,
  },
];

// ========================================
// INITIALIZATION
// ========================================
document.addEventListener("DOMContentLoaded", function () {
  console.log("🚀 Initializing Riders KSJ App...");
  initializeApp();
});

function initializeApp() {
  loadUserData();
  setupEventListeners();
  setupNavigation();
  loadMenuItems();
  loadHistory();
  initializeMap();
  checkExistingNgetemSession();
  console.log("✅ App initialized successfully");
}

// ========================================
// USER DATA MANAGEMENT
// ========================================
function loadUserData() {
  const savedUser = localStorage.getItem("ridersUser");

  if (savedUser) {
    try {
      state.user = JSON.parse(savedUser);
    } catch (e) {
      console.error("Error parsing user data:", e);
      createDefaultUser();
    }
  } else {
    createDefaultUser();
  }

  updateUserUI();
}

function createDefaultUser() {
  state.user = {
    username: "rider_" + Math.floor(Math.random() * 10000),
    fullName: "Riders KSJ",
  };
  saveUserData();
}

function saveUserData() {
  localStorage.setItem("ridersUser", JSON.stringify(state.user));
}

function updateUserUI() {
  const elements = {
    riderName: document.getElementById("riderName"),
    profileName: document.getElementById("profileName"),
    profileUsername: document.getElementById("profileUsername"),
    infoUsername: document.getElementById("infoUsername"),
    infoName: document.getElementById("infoName"),
  };

  if (elements.riderName) elements.riderName.textContent = state.user.fullName;
  if (elements.profileName)
    elements.profileName.textContent = state.user.fullName;
  if (elements.profileUsername)
    elements.profileUsername.textContent = "@" + state.user.username;
  if (elements.infoUsername)
    elements.infoUsername.textContent = state.user.username;
  if (elements.infoName) elements.infoName.textContent = state.user.fullName;
}

// ========================================
// EVENT LISTENERS
// ========================================
function setupEventListeners() {
  // Ngetem button
  const btnNgetem = document.getElementById("btnNgetem");
  if (btnNgetem) {
    btnNgetem.addEventListener("click", toggleNgetem);
  }

  // GPS Modal buttons
  const btnAllowGPS = document.getElementById("btnAllowGPS");
  const btnCancelGPS = document.getElementById("btnCancelGPS");

  if (btnAllowGPS) btnAllowGPS.addEventListener("click", requestGPSPermission);
  if (btnCancelGPS) btnCancelGPS.addEventListener("click", closeGPSModal);

  // Location buttons
  const btnRefreshLocation = document.getElementById("btnRefreshLocation");
  const btnShareLocation = document.getElementById("btnShareLocation");

  if (btnRefreshLocation)
    btnRefreshLocation.addEventListener("click", updateLocation);
  if (btnShareLocation)
    btnShareLocation.addEventListener("click", shareLocation);

  // Logout
  const logoutBtn = document.getElementById("logoutBtn");
  if (logoutBtn) logoutBtn.addEventListener("click", handleLogout);

  // Menu toggle (mobile)
  const menuToggle = document.getElementById("menuToggle");
  if (menuToggle) menuToggle.addEventListener("click", toggleSidebar);

  // Menu filters
  document.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.addEventListener("click", function () {
      filterMenu(this.dataset.filter);
      document
        .querySelectorAll(".filter-btn")
        .forEach((b) => b.classList.remove("active"));
      this.classList.add("active");
    });
  });

  // Close modal when clicking outside
  const gpsModal = document.getElementById("gpsModal");
  if (gpsModal) {
    gpsModal.addEventListener("click", function (e) {
      if (e.target === this) {
        closeGPSModal();
      }
    });
  }
}

// ========================================
// NAVIGATION
// ========================================
function setupNavigation() {
  document.querySelectorAll(".nav-item").forEach((item) => {
    item.addEventListener("click", function (e) {
      e.preventDefault();
      const page = this.dataset.page;
      navigateToPage(page);
    });
  });
}

function navigateToPage(page) {
  state.currentPage = page;

  // Update active nav
  document.querySelectorAll(".nav-item").forEach((item) => {
    item.classList.remove("active");
  });

  const activeNav = document.querySelector(`[data-page="${page}"]`);
  if (activeNav) activeNav.classList.add("active");

  // Update page title
  const titles = {
    ngetem: "Ngetem",
    menu: "Menu Kopi",
    history: "Riwayat",
    profile: "Profil",
  };

  const pageTitle = document.getElementById("pageTitle");
  if (pageTitle) pageTitle.textContent = titles[page] || "Dashboard";

  // Show page
  document.querySelectorAll(".page-content").forEach((content) => {
    content.classList.remove("active");
  });

  const activePage = document.getElementById(`page-${page}`);
  if (activePage) activePage.classList.add("active");

  // Close sidebar on mobile
  if (window.innerWidth <= 768) {
    toggleSidebar(false);
  }
}

function toggleSidebar(force) {
  const sidebar = document.querySelector(".sidebar");
  if (sidebar) {
    if (typeof force === "boolean") {
      sidebar.classList.toggle("active", force);
    } else {
      sidebar.classList.toggle("active");
    }
  }
}

// ========================================
// NGETEM FUNCTIONS
// ========================================
function checkExistingNgetemSession() {
  const savedNgetem = localStorage.getItem("ridersNgetem");

  if (savedNgetem) {
    try {
      const ngetemData = JSON.parse(savedNgetem);

      if (ngetemData.isActive && ngetemData.startTime) {
        state.ngetem = ngetemData;
        updateNgetemUI(true);
        startDurationCounter();

        // Wait for map to load then update
        setTimeout(() => {
          if (state.map && ngetemData.location) {
            updateMap();
          }
        }, 2000);
      } else if (ngetemData.lastLocation) {
        // Show last location if not active
        state.ngetem.lastLocation = ngetemData.lastLocation;
        setTimeout(() => {
          if (state.map) {
            updateMarkerInactive(ngetemData.lastLocation);
          }
        }, 2000);
      }
    } catch (e) {
      console.error("Error loading ngetem session:", e);
    }
  }
}

function toggleNgetem() {
  if (!state.ngetem.isActive) {
    startNgetem();
  } else {
    stopNgetem();
  }
}

function startNgetem() {
  if (!state.gpsEnabled) {
    showGPSModal();
    return;
  }

  showNotification("🔄 Memulai ngetem...", "info");

  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        state.ngetem.isActive = true;
        state.ngetem.startTime = new Date().toISOString();
        state.ngetem.duration = 0;
        state.ngetem.location = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          address: formatCoordinates(
            position.coords.latitude,
            position.coords.longitude
          ),
        };

        // Try to get address from reverse geocoding
        reverseGeocode(position.coords.latitude, position.coords.longitude);

        saveNgetemState();
        updateNgetemUI(true);
        startDurationCounter();
        updateMap();

        showNotification("✅ Berhasil mulai ngetem!", "success");
      },
      (error) => {
        console.error("Error getting location:", error);
        handleLocationError(error);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  } else {
    showNotification("❌ Browser tidak support GPS", "error");
  }
}

function stopNgetem() {
  if (confirm("Yakin mau berhenti ngetem?")) {
    // Save to history
    saveToHistory();

    // Save last location before reset
    const lastLocation = state.ngetem.location;
    const wasDuration = state.ngetem.duration;

    // Reset state
    state.ngetem.isActive = false;
    state.ngetem.startTime = null;
    state.ngetem.duration = 0;
    state.ngetem.lastLocation = lastLocation; // Simpan sebagai last location
    state.ngetem.location = null;

    stopDurationCounter();
    saveNgetemState();
    updateNgetemUI(false);

    // Update marker ke inactive state (pin tetap ada dengan warna berbeda)
    updateMarkerInactive(lastLocation);

    const durationText = formatDuration(wasDuration);
    showNotification(`👋 Selesai ngetem (${durationText})`, "success");

    // Reload history
    loadHistory();
  }
}

function updateNgetemUI(isActive) {
  const btn = document.getElementById("btnNgetem");
  const statusBadge = document.getElementById("statusBadge");
  const statusMessage = document.getElementById("statusMessage");
  const statusDetails = document.getElementById("statusDetails");
  const btnRefresh = document.getElementById("btnRefreshLocation");
  const btnShare = document.getElementById("btnShareLocation");

  if (isActive) {
    if (btn) {
      btn.textContent = "🛑 Berhenti Ngetem";
      btn.classList.add("active");
    }

    if (statusBadge) {
      statusBadge.classList.add("active");
      const statusText = statusBadge.querySelector("span:last-child");
      if (statusText) statusText.textContent = "Sedang Ngetem";
    }

    if (statusMessage) {
      statusMessage.textContent = "Kamu sedang ngetem! Tetap semangat! 💪";
    }

    if (statusDetails) {
      statusDetails.style.display = "block";

      if (state.ngetem.location) {
        const locationEl = document.getElementById("currentLocation");
        if (locationEl) locationEl.textContent = state.ngetem.location.address;
      }

      if (state.ngetem.startTime) {
        const startTimeEl = document.getElementById("startTime");
        if (startTimeEl)
          startTimeEl.textContent = formatTime(
            new Date(state.ngetem.startTime)
          );
      }
    }

    if (btnRefresh) btnRefresh.disabled = false;
    if (btnShare) btnShare.disabled = false;
  } else {
    if (btn) {
      btn.textContent = "🚴‍♂️ Mulai Ngetem";
      btn.classList.remove("active");
    }

    if (statusBadge) {
      statusBadge.classList.remove("active");
      const statusText = statusBadge.querySelector("span:last-child");
      if (statusText) statusText.textContent = "Tidak Ngetem";
    }

    if (statusMessage) {
      statusMessage.textContent = "Kamu belum mulai ngetem hari ini";
    }

    if (statusDetails) {
      statusDetails.style.display = "none";
    }

    if (btnRefresh) btnRefresh.disabled = true;
    if (btnShare) btnShare.disabled = true;
  }
}

function saveNgetemState() {
  localStorage.setItem("ridersNgetem", JSON.stringify(state.ngetem));
}

// ========================================
// DURATION COUNTER
// ========================================
function startDurationCounter() {
  stopDurationCounter();

  updateDurationDisplay();

  state.durationInterval = setInterval(() => {
    if (state.ngetem.startTime) {
      const start = new Date(state.ngetem.startTime);
      const now = new Date();
      state.ngetem.duration = Math.floor((now - start) / 1000);
      updateDurationDisplay();
    }
  }, 1000);
}

function stopDurationCounter() {
  if (state.durationInterval) {
    clearInterval(state.durationInterval);
    state.durationInterval = null;
  }
}

function updateDurationDisplay() {
  const durationEl = document.getElementById("duration");
  if (durationEl) {
    durationEl.textContent = formatDuration(state.ngetem.duration);
  }
}

// ========================================
// GPS FUNCTIONS
// ========================================
function showGPSModal() {
  const modal = document.getElementById("gpsModal");
  if (modal) modal.classList.add("active");
}

function closeGPSModal() {
  const modal = document.getElementById("gpsModal");
  if (modal) modal.classList.remove("active");
}

function requestGPSPermission() {
  if (!navigator.geolocation) {
    showNotification("❌ Browser tidak support GPS", "error");
    closeGPSModal();
    return;
  }

  navigator.geolocation.getCurrentPosition(
    (position) => {
      state.gpsEnabled = true;
      closeGPSModal();
      showNotification("✅ GPS berhasil diaktifkan", "success");

      // Initialize map if not already
      if (!state.map) {
        initializeMap();
      }
    },
    (error) => {
      console.error("GPS permission error:", error);
      handleLocationError(error);
      closeGPSModal();
    },
    {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0,
    }
  );
}

function handleLocationError(error) {
  let message = "Gagal mengaktifkan GPS";

  switch (error.code) {
    case error.PERMISSION_DENIED:
      message = "Izin GPS ditolak. Aktifkan di pengaturan browser.";
      break;
    case error.POSITION_UNAVAILABLE:
      message = "Lokasi tidak tersedia. Coba lagi.";
      break;
    case error.TIMEOUT:
      message = "Request GPS timeout. Coba lagi.";
      break;
  }

  showNotification("⚠️ " + message, "warning");
}

// ========================================
// MAP FUNCTIONS
// ========================================
function initializeMap() {
  try {
    if (typeof mapboxgl === "undefined") {
      console.error("Mapbox GL JS not loaded");
      showMapError("Library Mapbox belum dimuat");
      return;
    }

    mapboxgl.accessToken = CONFIG.MAPBOX_TOKEN;

    state.map = new mapboxgl.Map({
      container: "map",
      style: "mapbox://styles/mapbox/streets-v12",
      center: CONFIG.DEFAULT_LOCATION,
      zoom: CONFIG.MAP_ZOOM,
    });

    // Add navigation control
    state.map.addControl(new mapboxgl.NavigationControl(), "top-right");

    // Add geolocate control
    const geolocate = new mapboxgl.GeolocateControl({
      positionOptions: {
        enableHighAccuracy: true,
      },
      trackUserLocation: true,
      showUserHeading: true,
    });

    state.map.addControl(geolocate, "top-right");

    // Map loaded event
    state.map.on("load", function () {
      console.log("✅ Mapbox loaded successfully");
      state.gpsEnabled = true;

      // Update map if already ngetem or show last location
      setTimeout(() => {
        if (state.ngetem.isActive && state.ngetem.location) {
          updateMap();
        } else if (state.ngetem.lastLocation) {
          updateMarkerInactive(state.ngetem.lastLocation);
        }
      }, 500);
    });

    // Error handling
    state.map.on("error", function (e) {
      console.error("Mapbox error:", e);
      showMapError(e.error?.message || "Error loading map");
    });
  } catch (error) {
    console.error("Error initializing Mapbox:", error);
    showMapError("Gagal menginisialisasi peta");
  }
}

function updateMap() {
  if (!state.map || !state.ngetem.location) return;

  const { lat, lng } = state.ngetem.location;

  // Remove old marker
  if (state.marker) {
    state.marker.remove();
  }

  // Add new marker (active - warna coklat)
  state.marker = new mapboxgl.Marker({
    color: "#6f4e37", // Warna coklat untuk active
    scale: 1.2,
  })
    .setLngLat([lng, lat])
    .setPopup(
      new mapboxgl.Popup({
        offset: 25,
        closeButton: false,
      }).setHTML(`
          <div style="padding: 0.75rem; min-width: 200px;">
            <p style="margin: 0; font-weight: 700; color: #6f4e37; font-size: 1rem;">📍 Lokasi Ngetem Sekarang</p>
            <p style="margin: 0.5rem 0 0 0; font-size: 0.875rem; color: #6b7280; line-height: 1.4;">${state.ngetem.location.address}</p>
            <p style="margin: 0.5rem 0 0 0; font-size: 0.75rem; color: #10b981; font-weight: 600;">🟢 Sedang Aktif</p>
          </div>
        `)
    )
    .addTo(state.map);

  // Fly to location
  state.map.flyTo({
    center: [lng, lat],
    zoom: 16,
    duration: 1500,
    essential: true,
  });

  // Show popup
  setTimeout(() => {
    if (state.marker) {
      state.marker.togglePopup();
    }
  }, 1600);
}

function updateMarkerInactive(lastLocation) {
  if (!state.map || !lastLocation) return;

  const { lat, lng } = lastLocation;

  // Remove old marker
  if (state.marker) {
    state.marker.remove();
  }

  // Add new marker (inactive - warna abu-abu)
  state.marker = new mapboxgl.Marker({
    color: "#9ca3af", // Warna abu-abu untuk inactive
    scale: 1.0,
  })
    .setLngLat([lng, lat])
    .setPopup(
      new mapboxgl.Popup({
        offset: 25,
        closeButton: false,
      }).setHTML(`
          <div style="padding: 0.75rem; min-width: 200px;">
            <p style="margin: 0; font-weight: 700; color: #6b7280; font-size: 1rem;">📍 Lokasi Ngetem Terakhir</p>
            <p style="margin: 0.5rem 0 0 0; font-size: 0.875rem; color: #6b7280; line-height: 1.4;">${lastLocation.address}</p>
            <p style="margin: 0.5rem 0 0 0; font-size: 0.75rem; color: #ef4444; font-weight: 600;">🔴 Tidak Aktif</p>
          </div>
        `)
    )
    .addTo(state.map);

  // Keep the same zoom level, don't fly too much
  state.map.easeTo({
    center: [lng, lat],
    duration: 1000,
  });
}

function updateLocation() {
  if (!navigator.geolocation) {
    showNotification("❌ Browser tidak support GPS", "error");
    return;
  }

  showNotification("🔄 Memperbarui lokasi...", "info");

  navigator.geolocation.getCurrentPosition(
    (position) => {
      state.ngetem.location = {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        address: formatCoordinates(
          position.coords.latitude,
          position.coords.longitude
        ),
      };

      // Try reverse geocoding
      reverseGeocode(position.coords.latitude, position.coords.longitude);

      const locationEl = document.getElementById("currentLocation");
      if (locationEl) {
        locationEl.textContent = state.ngetem.location.address;
      }

      saveNgetemState();
      updateMap();

      showNotification("✅ Lokasi berhasil diperbarui", "success");
    },
    (error) => {
      console.error("Location update error:", error);
      handleLocationError(error);
    },
    {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0,
    }
  );
}

function shareLocation() {
  const locationToShare = state.ngetem.location || state.ngetem.lastLocation;

  if (!locationToShare) {
    showNotification("⚠️ Lokasi belum tersedia", "warning");
    return;
  }

  const { lat, lng } = locationToShare;
  const shareUrl = `https://www.google.com/maps?q=${lat},${lng}`;
  const shareText = `📍 Saya ${
    state.ngetem.isActive ? "sedang" : "terakhir"
  } ngetem di sini!\n${locationToShare.address}\n\n`;

  if (navigator.share) {
    navigator
      .share({
        title: "Lokasi Ngetem Riders KSJ",
        text: shareText,
        url: shareUrl,
      })
      .then(() => {
        showNotification("✅ Lokasi berhasil dibagikan", "success");
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          copyToClipboard(shareUrl);
        }
      });
  } else {
    copyToClipboard(shareUrl);
  }
}

function reverseGeocode(lat, lng) {
  fetch(
    `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?access_token=${CONFIG.MAPBOX_TOKEN}`
  )
    .then((response) => response.json())
    .then((data) => {
      if (data.features && data.features.length > 0) {
        const address = data.features[0].place_name;

        if (state.ngetem.location) {
          state.ngetem.location.address = address;
        }

        const locationEl = document.getElementById("currentLocation");
        if (locationEl && state.ngetem.isActive) {
          locationEl.textContent = address;
        }

        saveNgetemState();
      }
    })
    .catch((err) => {
      console.log("Reverse geocoding failed:", err);
    });
}

function showMapError(message) {
  const mapContainer = document.getElementById("map");
  if (mapContainer) {
    mapContainer.innerHTML = `
      <div style="display: flex; align-items: center; justify-content: center; height: 100%; text-align: center; padding: 2rem;">
        <div>
          <p style="color: #ef4444; font-size: 1.125rem; margin-bottom: 0.5rem;">⚠️ ${message}</p>
          <p style="color: #6b7280; font-size: 0.875rem;">Coba refresh halaman atau cek koneksi internet</p>
        </div>
      </div>
    `;
  }
}

function clearLastLocation() {
  if (state.marker) {
    state.marker.remove();
    state.marker = null;
  }

  state.ngetem.lastLocation = null;
  saveNgetemState();

  // Reset map ke default location
  if (state.map) {
    state.map.flyTo({
      center: CONFIG.DEFAULT_LOCATION,
      zoom: CONFIG.MAP_ZOOM,
      duration: 1500,
    });
  }

  showNotification("🗑️ Lokasi terakhir dihapus", "info");
}

// ========================================
// MENU FUNCTIONS
// ========================================
function loadMenuItems() {
  const menuGrid = document.getElementById("menuGrid");
  if (!menuGrid) return;

  // Load saved menu state
  const savedMenu = localStorage.getItem("ridersMenu");
  let currentMenu = menuData;

  if (savedMenu) {
    try {
      currentMenu = JSON.parse(savedMenu);
    } catch (e) {
      console.error("Error loading menu:", e);
    }
  }

  menuGrid.innerHTML = "";

  currentMenu.forEach((item) => {
    const menuItem = createMenuItemElement(item);
    menuGrid.appendChild(menuItem);
  });
}

function createMenuItemElement(item) {
  const div = document.createElement("div");
  div.className = "menu-item";
  div.dataset.category = item.category;

  div.innerHTML = `
    <div class="menu-item-header">
      <div class="menu-item-icon">${item.icon}</div>
    </div>
    <div class="menu-item-info">
      <h4>${item.name}</h4>
      <p>${item.category === "coffee" ? "☕ Kopi" : "🍵 Non-Kopi"}</p>
    </div>
    <div class="menu-item-price">Rp ${item.price.toLocaleString("id-ID")}</div>
    <div class="toggle-switch">
      <label>Tersedia</label>
      <label class="switch">
        <input type="checkbox" ${item.available ? "checked" : ""} data-id="${
    item.id
  }">
        <span class="slider"></span>
      </label>
    </div>
  `;

  const toggle = div.querySelector('input[type="checkbox"]');
  toggle.addEventListener("change", function () {
    toggleMenuAvailability(item.id, this.checked);
  });

  return div;
}

function filterMenu(category) {
  const items = document.querySelectorAll(".menu-item");

  items.forEach((item) => {
    if (category === "all" || item.dataset.category === category) {
      item.style.display = "block";
    } else {
      item.style.display = "none";
    }
  });
}

function toggleMenuAvailability(id, available) {
  const item = menuData.find((m) => m.id === id);

  if (item) {
    item.available = available;
    localStorage.setItem("ridersMenu", JSON.stringify(menuData));

    const status = available ? "tersedia" : "tidak tersedia";
    const icon = available ? "✅" : "❌";
    showNotification(`${icon} ${item.name} ${status}`, "info");
  }
}

// ========================================
// HISTORY FUNCTIONS
// ========================================
function saveToHistory() {
  const history = getHistory();

  const record = {
    id: Date.now(),
    date: new Date().toISOString(),
    startTime: state.ngetem.startTime,
    endTime: new Date().toISOString(),
    duration: state.ngetem.duration,
    location: state.ngetem.location,
  };

  history.unshift(record);

  // Keep only last 100 records
  if (history.length > 100) {
    history.length = 100;
  }

  localStorage.setItem("ridersHistory", JSON.stringify(history));
}

function getHistory() {
  try {
    const history = localStorage.getItem("ridersHistory");
    return history ? JSON.parse(history) : [];
  } catch (e) {
    console.error("Error loading history:", e);
    return [];
  }
}

function loadHistory() {
  const history = getHistory();
  const historyList = document.getElementById("historyList");

  if (!historyList) return;

  if (history.length === 0) {
    historyList.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📊</div>
        <h3>Belum Ada Riwayat</h3>
        <p>Mulai ngetem untuk melihat riwayat aktivitas</p>
      </div>
    `;
    return;
  }

  historyList.innerHTML = "";

  history.forEach((record) => {
    const item = createHistoryItemElement(record);
    historyList.appendChild(item);
  });

  updateProfileStats(history);
}

function createHistoryItemElement(record) {
  const div = document.createElement("div");
  div.className = "history-item";

  const date = new Date(record.date);
  const duration = formatDuration(record.duration);
  const startTime = formatTime(new Date(record.startTime));
  const endTime = formatTime(new Date(record.endTime));
  const dateStr = formatDate(date);
  const locationStr = record.location?.address || "Lokasi tidak diketahui";

  div.innerHTML = `
    <div class="history-info">
      <h4>📍 ${locationStr}</h4>
      <p>${dateStr} • ${startTime} - ${endTime}</p>
    </div>
    <div class="history-duration">
      <div class="duration">${duration}</div>
      <div class="time">Durasi</div>
    </div>
  `;

  return div;
}

function updateProfileStats(history) {
  const totalSessions = history.length;
  const totalDuration = history.reduce(
    (sum, record) => sum + (record.duration || 0),
    0
  );
  const hours = Math.floor(totalDuration / 3600);
  const minutes = Math.floor((totalDuration % 3600) / 60);

  const sessionStat = document.querySelector(
    ".stat-item:nth-child(1) .stat-value"
  );
  const durationStat = document.querySelector(
    ".stat-item:nth-child(2) .stat-value"
  );

  if (sessionStat) sessionStat.textContent = totalSessions;
  if (durationStat) {
    if (hours > 0) {
      durationStat.textContent = `${hours}j ${minutes}m`;
    } else {
      durationStat.textContent = `${minutes} menit`;
    }
  }
}

// ========================================
// UTILITY FUNCTIONS
// ========================================
function formatTime(date) {
  return date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDate(date) {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === today.toDateString()) {
    return "Hari ini";
  } else if (date.toDateString() === yesterday.toDateString()) {
    return "Kemarin";
  } else {
    return date.toLocaleDateString("id-ID", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  }
}

function formatDuration(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(
    2,
    "0"
  )}:${String(secs).padStart(2, "0")}`;
}

function formatCoordinates(lat, lng) {
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

function copyToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        showNotification("📋 Link disalin ke clipboard", "success");
      })
      .catch((err) => {
        console.error("Copy failed:", err);
        fallbackCopyToClipboard(text);
      });
  } else {
    fallbackCopyToClipboard(text);
  }
}

function fallbackCopyToClipboard(text) {
  const textArea = document.createElement("textarea");
  textArea.value = text;
  textArea.style.position = "fixed";
  textArea.style.left = "-999999px";
  document.body.appendChild(textArea);
  textArea.focus();
  textArea.select();

  try {
    document.execCommand("copy");
    showNotification("📋 Link disalin", "success");
  } catch (err) {
    console.error("Fallback copy failed:", err);
    showNotification("❌ Gagal menyalin link", "error");
  }

  document.body.removeChild(textArea);
}

// ========================================
// NOTIFICATION SYSTEM
// ========================================
function showNotification(message, type = "info") {
  // Remove existing notification
  const existing = document.querySelector(".notification");
  if (existing) {
    existing.remove();
  }

  const notification = document.createElement("div");
  notification.className = `notification notification-${type}`;

  const colors = {
    success: "#10b981",
    error: "#ef4444",
    warning: "#f59e0b",
    info: "#3b82f6",
  };

  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    background: white;
    color: #1f2937;
    padding: 1rem 1.5rem;
    border-radius: 12px;
    box-shadow: 0 10px 25px rgba(0, 0, 0, 0.15);
    z-index: 9999;
    font-weight: 500;
    border-left: 4px solid ${colors[type]};
    animation: slideIn 0.3s ease;
    max-width: 400px;
  `;

  notification.textContent = message;
  document.body.appendChild(notification);

  // Auto remove
  setTimeout(() => {
    notification.style.animation = "slideOut 0.3s ease";
    setTimeout(() => {
      notification.remove();
    }, 300);
  }, CONFIG.NOTIFICATION_DURATION);
}

// Add CSS animation
if (!document.getElementById("notification-styles")) {
  const style = document.createElement("style");
  style.id = "notification-styles";
  style.textContent = `
    @keyframes slideIn {
      from {
        transform: translateX(400px);
        opacity: 0;
      }
      to {
        transform: translateX(0);
        opacity: 1;
      }
    }
    
    @keyframes slideOut {
      from {
        transform: translateX(0);
        opacity: 1;
      }
      to {
        transform: translateX(400px);
        opacity: 0;
      }
    }
  `;
  document.head.appendChild(style);
}

// ========================================
// LOGOUT FUNCTION
// ========================================
function handleLogout() {
  if (confirm("Yakin mau keluar dari aplikasi?")) {
    if (state.ngetem.isActive) {
      if (confirm("Kamu masih ngetem. Tetap keluar dan berhenti ngetem?")) {
        saveToHistory();
        state.ngetem.isActive = false;
        saveNgetemState();
      } else {
        return;
      }
    }

    showNotification("👋 Sampai jumpa!", "info");

    // Optional: Clear session
    // localStorage.clear();

    // Redirect ke halaman login jika ada
    setTimeout(() => {
      window.location.reload();
    }, 1000);
  }
}

// ========================================
// WINDOW EVENT HANDLERS
// ========================================
window.addEventListener("beforeunload", function (e) {
  if (state.ngetem.isActive) {
    e.preventDefault();
    e.returnValue = "Kamu masih ngetem. Yakin mau keluar?";
    return e.returnValue;
  }
});

// Handle visibility change
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState === "visible" && state.ngetem.isActive) {
    // Update duration when tab becomes visible
    updateDurationDisplay();
  }
});

// Handle window resize
window.addEventListener("resize", function () {
  if (window.innerWidth > 768) {
    toggleSidebar(false);
  }
});

console.log("✅ Riders KSJ JavaScript loaded successfully");
