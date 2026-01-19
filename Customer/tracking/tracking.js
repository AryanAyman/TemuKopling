// ============================================
// KOPLING KOPI - CUSTOMER TRACKING
// ============================================

// ⚠️ GANTI TOKEN MAPBOX DENGAN PUNYA KAMU!
mapboxgl.accessToken =
  "pk.eyJ1IjoicmxkeW5uIiwiYSI6ImNtajZuOG81ejBlOWQzbG93ZWUwNTA4dTkifQ.UKKEHFjpu1-aGPB27TIAKw";

function isCustomerLoggedIn() {
  return (
    localStorage.getItem("customerLoggedIn") === "true" &&
    Boolean(localStorage.getItem("customerSession"))
  );
}

// Real-time riders (populated from Riders dashboard via localStorage share)
let ridersData = [];

function getCompanyLabel(company) {
  const raw = String(company || "").trim();
  if (!raw) return "Kopling";
  const words = raw
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "Kopling";
  const acronym = words
    .slice(0, 3)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return acronym || raw.slice(0, 3).toUpperCase();
}

// Shared state from Riders dashboard (no-backend demo)
const SHARED_RIDER_LOCATION_KEY = "sharedRiderLocation";
const RIDER_LOCATIONS_KEY = "ksj_rider_locations_v1";

function getLiveAvatar(name) {
  return `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
    String(name || "Live"),
  )}`;
}

function formatNgetemSince(startedAt) {
  const ts = Number(startedAt);
  if (!Number.isFinite(ts) || ts <= 0) return "-";
  return new Date(ts).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function syncLiveRidersFromShare() {
  const byId = new Map();

  const upsert = (shared, fallbackId) => {
    const coordsOk =
      shared &&
      Array.isArray(shared.coordinates) &&
      shared.coordinates.length === 2 &&
      Number.isFinite(shared.coordinates[0]) &&
      Number.isFinite(shared.coordinates[1]);

    const isNgetem = Boolean(shared?.isNgetem);
    const riderId = String(shared?.riderId || fallbackId || "").trim();
    if (!riderId) return;
    if (!coordsOk || !isNgetem) return;

    // Filter out specific user "Arik" as requested
    if (shared.name && shared.name.toLowerCase().includes("arik")) return;

    const brands = [
      "Kopi Sejuta Jiwa",
      "Calf Coffee",
      "Kopi Marching",
      "Espresso Keliling",
      "Kopi Kolong",
    ];
    const randomBrand = brands[Math.abs(riderId.charCodeAt(0)) % brands.length];

    byId.set(riderId, {
      id: riderId,
      name: String(shared.name || "Riders"),
      company: String(shared.company || randomBrand),
      brand: String(shared.brand || "").toLowerCase(), // Store brand code
      coffee: String(shared.coffee || shared.menu || ""),
      avatar: getLiveAvatar(shared.name),
      rating: 5.0,
      status: "Ngetem",
      location: String(shared.address || "Lokasi dibagikan"),
      coordinates: shared.coordinates,
      landmark: String(shared.landmark || ""),
      startedAt: shared?.startedAt ?? null,
      menuAvailability: shared?.menuAvailability || null, // Shared from riders/script.js
      recommendedItems: shared?.recommendedItems || [], // Shared from riders/script.js
      distance: 0,
    });
  };

  // 1) Multi-rider store (preferred)
  try {
    const raw = localStorage.getItem(RIDER_LOCATIONS_KEY);
    const store = raw ? JSON.parse(raw) : null;
    if (store && typeof store === "object") {
      Object.entries(store).forEach(([key, shared]) => {
        upsert(shared, key);
      });
    }
  } catch {
    // ignore
  }

  // 2) Legacy single-rider key fallback
  try {
    const raw = localStorage.getItem(SHARED_RIDER_LOCATION_KEY);
    const shared = raw ? JSON.parse(raw) : null;
    upsert(shared, shared?.riderId || "live-rider");
  } catch {
    // ignore
  }

  // Rebuild list: live only (no dummy)
  ridersData = Array.from(byId.values());
}

// State Management
let map;
let markers = [];
let userMarker = null;
let userLocation = [106.8229, -6.2088]; // Default Jakarta
let selectedRider = null;
let currentFilter = "all";
let currentRoute = null;

// ============================================
// INISIALISASI PETA
// ============================================

function initializeMap() {
  console.log("🗺️ Initializing Kopi Keliling Sejuta Jiwa map...");

  try {
    map = new mapboxgl.Map({
      container: "map",
      style: "mapbox://styles/mapbox/streets-v12",
      center: userLocation,
      zoom: 13,
      pitch: 45,
      bearing: 0,
    });

    // map.addControl(new mapboxgl.NavigationControl(), "bottom-right");
    // map.addControl(new mapboxgl.ScaleControl(), "bottom-left");

    map.on("load", () => {
      console.log("✅ Map loaded successfully!");

      // Tambahkan layer untuk rute
      map.addSource("route", {
        type: "geojson",
        data: {
          type: "Feature",
          properties: {},
          geometry: {
            type: "LineString",
            coordinates: [],
          },
        },
      });

      map.addLayer({
        id: "route",
        type: "line",
        source: "route",
        layout: {
          "line-join": "round",
          "line-cap": "round",
        },
        paint: {
          "line-color": "#f05253",
          "line-width": 5,
          "line-opacity": 0.8,
        },
      });

      addUserMarker();
      renderRiders();
      getUserLocation();

      showNotification(
        "✅ Peta berhasil dimuat! Temukan Kopling Kopi terdekat 🚴‍♂️☕",
        "success",
      );
    });

    map.on("error", (e) => {
      console.error("🔴 Map error:", e);
      showNotification("❌ Error loading map. Cek token Mapbox kamu!", "error");
    });
  } catch (error) {
    console.error("🔴 Error initializing map:", error);
    showNotification("❌ Failed to initialize map", "error");
  }
}

// ============================================
// MARKERS
// ============================================

function addUserMarker() {
  if (userMarker) {
    userMarker.remove();
  }

  const el = document.createElement("div");
  el.className = "user-marker";

  userMarker = new mapboxgl.Marker(el)
    .setLngLat(userLocation)
    .setPopup(
      new mapboxgl.Popup({ offset: 25 }).setHTML(`
        <div class="popup-content">
          <h3 style="margin: 0; font-size: 14px; color: #1f2937;">📍 Lokasi Anda</h3>
        </div>
      `),
    )
    .addTo(map);
}

function createRiderMarker(rider) {
  const el = document.createElement("div");
  el.className = "custom-marker";

  // Brand logo mapping
  const brandLogos = {
    calf: "../img/Calf logo.png",
    sejutajiwa: "../img/sejuta jiwa logo.png",
    jago: "../img/jago logo.png"
  };

  // Determine logo URL: Brand logo > Avatar > Default
  let logoUrl;
  if (rider.brand && brandLogos[rider.brand]) {
    logoUrl = brandLogos[rider.brand];
  } else {
    logoUrl = rider.avatar || '../img/Calf logo.png';
  }

  // Update class name to use the rider app's style
  el.className = "ngetem-marker";

  // Use exact structure from Riders app
  el.innerHTML = `
    <div class="ngetem-pin">
      <img src="${logoUrl}" alt="${rider.company}" class="marker-logo">
    </div>
    <div class="ngetem-pin-dot" aria-hidden="true"></div>
  `;

  el.addEventListener("click", () => {
    selectRider(rider.id);
  });

  const popup = new mapboxgl.Popup({ offset: 30, closeButton: true }).setHTML(
    createPopupContent(rider),
  );

  popup.on("open", () => {
    if (window.feather && typeof window.feather.replace === "function") {
      window.feather.replace();
    }

    // Scale popup berdasarkan zoom level
    const zoom = map.getZoom();
    const popupEl = document.querySelector(".mapboxgl-popup-content");
    if (popupEl) {
      let scale = 1;
      if (zoom < 10) scale = 0.7;
      else if (zoom < 12) scale = 0.85;
      else if (zoom < 14) scale = 0.95;
      popupEl.style.transform = `scale(${scale})`;
    }
  });

  const marker = new mapboxgl.Marker(el)
    .setLngLat(rider.coordinates)
    .setPopup(popup)
    .addTo(map);

  return marker;
}

function createPopupContent(rider) {
  const landmarkRow = rider.landmark
    ? `
        <div class="popup-row">
          <i data-feather="flag" class="feather-icon"></i>
          <span><strong>Patokan:</strong> ${rider.landmark}</span>
        </div>
      `
    : "";

  // Brand logo mapping
  const brandLogos = {
    calf: "../img/Calf logo.png",
    sejutajiwa: "../img/sejuta jiwa logo.png",
    jago: "../img/jago logo.png"
  };

  const popupAvatar = (rider.brand && brandLogos[rider.brand])
    ? `<img class="popup-avatar" src="${brandLogos[rider.brand]}" alt="${rider.company}" style="object-fit:contain;background:#fff;padding:2px;" />`
    : `<img class="popup-avatar" src="${rider.avatar || '../img/Calf logo.png'}" alt="${String(
      rider.name || "Rider",
    ).replace(/"/g, "&quot;")}" onerror="this.style.display='none'" />`;

  const coffeeRow = rider.coffee
    ? `
        <div class="popup-row">
          <i data-feather="coffee" class="feather-icon"></i>
          <span><strong>Kopi:</strong> ${String(rider.coffee)}</span>
        </div>
      `
    : "";

  return `
    <div class="popup-content">
      <div class="popup-header">
        ${popupAvatar}
        <div class="popup-info">
          <h3>${rider.name}</h3>
          <div class="popup-company">${String(
    rider.company || "KSJ Coffee",
  )}</div>
          <div class="popup-status">
            <span class="status-dot"></span>
            ${rider.status}
          </div>
        </div>
      </div>
      
      <div class="popup-details">
        ${coffeeRow}
        <div class="popup-row">
          <i data-feather="map-pin" class="feather-icon"></i>
          <span>${rider.location.split(" • ")[0]}</span>
        </div>

        <div class="popup-row">
          <i data-feather="clock" class="feather-icon"></i>
          <span><strong>Ngetem sejak:</strong> ${formatNgetemSince(
    rider.startedAt,
  )}</span>
        </div>
        
        <div class="popup-row">
          <i data-feather="navigation" class="feather-icon"></i>
          <span>${rider.distance.toFixed(1)} km</span>
        </div>

        ${landmarkRow}
      </div>
      
      <div class="popup-footer">
        <div class="popup-footer-row">
          <button class="popup-btn primary" onclick="chatWithRider('${rider.id}')">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
            Chat
          </button>
          <button class="popup-btn menu" onclick="viewRiderMenu('${rider.id}')">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>
            Menu
          </button>
        </div>
        <button class="popup-btn secondary popup-btn-full" onclick="openGoogleMapsRoute('${rider.id}')">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
          Lihat Rute
        </button>
      </div>
    </div>
  `;
}

const markerStore = new Map(); // Store markers by Rider ID for smart updates

function renderRiders(autoSync = false) {
  syncLiveRidersFromShare();

  let filteredRiders = ridersData;

  // Respect current search term if any
  const searchInput = document.getElementById("searchInput");
  const searchTerm = searchInput ? searchInput.value.toLowerCase() : "";
  if (searchTerm) {
    filteredRiders = filteredRiders.filter(
      (rider) =>
        rider.name.toLowerCase().includes(searchTerm) ||
        rider.location.toLowerCase().includes(searchTerm),
    );
  }

  if (currentFilter === "nearest") {
    filteredRiders = [...filteredRiders]
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 3);
  }

  // Update Sidebar List 
  // We only re-render the list if it's not a background sync or if search changed
  if (!autoSync || searchTerm) {
    renderRidersList(filteredRiders);
  }

  // Smart Marker Update
  const currentRiderIds = new Set(filteredRiders.map(r => r.id));

  // 1. Remove markers for riders no longer in the list
  for (const [id, marker] of markerStore.entries()) {
    if (!currentRiderIds.has(id)) {
      marker.remove();
      markerStore.delete(id);
    }
  }

  // 2. Add or update markers
  filteredRiders.forEach((rider) => {
    if (markerStore.has(rider.id)) {
      // Update position only if changed
      const marker = markerStore.get(rider.id);
      const currentPos = marker.getLngLat();
      if (currentPos.lng !== rider.coordinates[0] || currentPos.lat !== rider.coordinates[1]) {
        marker.setLngLat(rider.coordinates);
      }
    } else {
      // Create new marker
      const marker = createRiderMarker(rider);
      markerStore.set(rider.id, marker);
      markers.push(marker); // Keep for legacy compatibility if needed
    }
  });

  // Only auto-zoom on initial manual load or filter change
  if (!autoSync && filteredRiders.length > 0) {
    const bounds = new mapboxgl.LngLatBounds();
    bounds.extend(userLocation);
    filteredRiders.forEach((rider) => bounds.extend(rider.coordinates));
    map.fitBounds(bounds, { padding: 100, maxZoom: 14 });
  }
}

// ============================================
// SIDEBAR - RENDER RIDERS LIST
// ============================================

function renderRidersList(riders) {
  const container = document.getElementById("ridersContainer");

  if (riders.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div style="font-size: 60px; margin-bottom: 16px;">☕</div>
        <h3>Tidak Ada Kopling Kopi</h3>
        <p>Belum ada riders yang tersedia saat ini.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = riders
    .map(
      (rider) => `
    <div class="rider-card ${selectedRider === rider.id ? "selected" : ""}" 
         data-rider-id="${rider.id}">
      <div class="rider-header">
        <div class="rider-avatar">
          <div class="ksj-avatar-logo">☕</div>
        </div>
        <div class="rider-info">
          <div class="rider-status">
            <span class="status-dot"></span>
            ${rider.status}
          </div>
          <div class="rider-name">${rider.name}</div>
          <div class="rider-company">${String(
        rider.company || "KSJ Coffee",
      )}</div>
          ${rider.coffee
          ? `<div class="rider-coffee">Kopi: ${String(rider.coffee)}</div>`
          : ""
        }
          <div class="rider-vehicle">
            <i data-feather="clock" style="width:14px;height:14px;"></i>
            Ngetem sejak ${formatNgetemSince(rider.startedAt)}
          </div>
        </div>
      </div>
      
      <div class="rider-details">
        <div class="rider-location">
          <i data-feather="map-pin" style="width:14px;height:14px;"></i>
          <span>${rider.location.split(" • ")[0]}${rider.landmark
          ? ` <br/><small style="opacity:.85;font-weight:600;">Patokan: ${rider.landmark}</small>`
          : ""
        }</span>
        </div>
        
        <div class="rider-distance">
          <div class="distance-badge">
            <i data-feather="navigation" style="width:14px;height:14px;"></i>
            ${rider.distance} km
          </div>
          <div class="view-detail">
            Lihat Detail
            <i data-feather="chevron-right" style="width:14px;height:14px;"></i>
          </div>
        </div>
      </div>
    </div>
  `,
    )
    .join("");

  // Re-run feather icons
  if (window.feather) feather.replace();

  // Bind detail buttons to open popup; optionally close sidebar on small screens
  container.querySelectorAll(".view-detail").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const card = btn.closest(".rider-card");
      const riderId = card?.dataset.riderId;
      if (!riderId) return;
      selectRider(riderId);

      // Tutup sidebar agar fokus ke popup (terutama mobile)
      const sidebarEl = document.getElementById("sidebar");
      if (
        sidebarEl &&
        window.innerWidth <= 768 &&
        sidebarEl.classList.contains("active")
      ) {
        sidebarEl.classList.remove("active");
      }
    });
  });
}

// ============================================
// INTERAKSI CUSTOMER
// ============================================

function selectRider(riderId) {
  selectedRider = riderId;
  const rider = ridersData.find((r) => r.id === riderId);

  if (!rider) return;

  document.querySelectorAll(".rider-card").forEach((card) => {
    card.classList.remove("selected");
  });
  document
    .querySelector(`[data-rider-id="${riderId}"]`)
    ?.classList.add("selected");

  map.flyTo({
    center: rider.coordinates,
    zoom: 15,
    pitch: 45,
    duration: 1500,
  });

  if (markerStore.has(riderId)) {
    const marker = markerStore.get(riderId);
    const popup = marker.getPopup?.();
    if (popup && typeof popup.isOpen === "function") {
      if (!popup.isOpen()) {
        marker.togglePopup();
      }
    } else {
      marker.togglePopup();
    }
  }

  if (currentRoute) {
    clearRoute();
  }

  // Draw visual route on map
  drawRoute(userLocation, rider.coordinates);
}

function drawRoute(start, end) {
  if (!map || !map.getSource('route')) return;

  const geojson = {
    'type': 'Feature',
    'properties': {},
    'geometry': {
      'type': 'LineString',
      'coordinates': [start, end]
    }
  };

  map.getSource('route').setData(geojson);
  currentRoute = 'route';
}

function clearRoute() {
  if (map && map.getSource('route')) {
    map.getSource('route').setData({
      'type': 'Feature',
      'properties': {},
      'geometry': {
        'type': 'LineString',
        'coordinates': []
      }
    });
  }
  currentRoute = null;
}

// ============================================
// FITUR CHAT - NAVIGASI KE CHAT.HTML
// ============================================

function chatWithRider(riderId) {
  const rider = ridersData.find((r) => r.id === riderId);
  if (!rider) return;

  showNotification(`💬 Membuka chat dengan ${rider.name}...`, "info");

  // Navigasi ke chat.html dengan query parameter
  window.location.href = `../chat/chat.html?rider=${rider.id}`;
}

// ============================================
// FITUR RUTE - BUKA GOOGLE MAPS
// ============================================

function openGoogleMapsRoute(riderId) {
  const rider = ridersData.find((r) => r.id === riderId);
  if (!rider) return;

  // Format: Google Maps dengan directions
  const origin = `${userLocation[1]},${userLocation[0]}`;
  const destination = `${rider.coordinates[1]},${rider.coordinates[0]}`;
  const gmapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}&travelmode=driving`;

  showNotification(
    `🗺️ Membuka rute ke ${rider.name} di Google Maps...`,
    "info",
  );

  // Buka di tab baru
  window.open(gmapsUrl, "_blank");
}

// ============================================
// FITUR MENU - BUKA MENU RIDERS
// ============================================

// Consolidated real-time menu data
function getMenuForRider(riderId) {
  const rider = ridersData.find((r) => r.id === riderId);
  if (!rider) return [];
  const brand = rider.brand || "other";

  let menu = [];

  if (brand === "calf") {
    menu = [
      { id: "calf_1", name: "Americano", price: 16000, available: true, image: "../img/menu/calf/americano.png", description: "Americano klasik yang segar dan membangkitkan semangat.", category: "coffee" },
      { id: "calf_2", name: "Mocha-Jeff", price: 23000, available: true, image: "../img/menu/calf/mocha-jeff.png", description: "Paduan kopi dan cokelat premium ala Mocha Jeff.", category: "coffee" },
      { id: "calf_3", name: "Eskopi-Reg", price: 25000, available: true, image: "../img/menu/calf/eskopi-reg.png", description: "Es Kopi Susu Reguler dengan rasa yang konsisten enak.", category: "coffee" },
      { id: "calf_4", name: "Liquid-Jeff", price: 25000, available: true, image: "../img/menu/calf/liquid-jeff.png", description: "Racikan rahasia Liquid Jeff yang unik dan wajib dicoba.", category: "non-coffee" },
      { id: "calf_5", name: "Caramel-Jeff", price: 27000, available: true, image: "../img/menu/calf/caramel-jeff.png", description: "Manisnya karamel berpadu sempurna dalam Caramel Jeff.", category: "coffee" },
    ];
  } else if (brand === "jago") {
    menu = [
      { id: "jago_1", name: "Jago Latte", price: 20000, available: true, image: "../img/menu/jago/kopi susu jago.png", description: "Kopi susu signature Jago dengan cita rasa yang khas.", category: "coffee" },
      { id: "jago_2", name: "Jago Black", price: 18000, available: true, image: "../img/menu/jago/Citrus Cold Brew.png", description: "Kopi hitam kuat untuk para Jagoan.", category: "coffee" },
      { id: "jago_3", name: "Citrus Cold Brew", price: 24000, available: true, image: "../img/menu/jago/Citrus Cold Brew.png", description: "Kopi seduh dingin dengan sentuhan kesegaran buah jeruk.", category: "coffee" },
      { id: "jago_4", name: "Salted Caramel Latte", price: 23000, available: true, image: "../img/menu/jago/Salted Caramel Latte.png", description: "Latte creamy dengan perpaduan garam dan karamel yang seimbang.", category: "coffee" },
      { id: "jago_5", name: "Matcha", price: 25000, available: true, image: "../img/menu/jago/matcha.png", description: "Bubuk matcha premium yang dipadukan dengan susu segar.", category: "non-coffee" },
      { id: "jago_6", name: "Chocolate", price: 21000, available: true, image: "../img/menu/jago/chocolate.png", description: "Cokelat pekat yang manis dan memanjakan lidah.", category: "non-coffee" },
    ];
  } else if (brand === "sejutajiwa") {
    menu = [
      { id: "sj_1", name: "Kopi Hitam", price: 15000, available: true, image: "../img/menu/sejuta-jiwa/kopi-hitam.png", description: "Kopi Hitam murni dari biji pilihan Sejuta Jiwa.", category: "coffee" },
      { id: "sj_2", name: "Kopi Susu", price: 18000, available: true, image: "../img/menu/sejuta-jiwa/kopi-susu.png", description: "Kopi Susu klasik dengan sentuhan rasa Sejuta Jiwa.", category: "coffee" },
      { id: "sj_3", name: "Jiwa Toast", price: 25000, available: true, image: "../img/menu/sejuta-jiwa/jiwa-toast.png", description: "Roti bakar spesial Jiwa Toast sebagai pendamping kopi.", category: "food" },
    ];
  }

  // Apply live availability status from rider payload
  if (rider.menuAvailability) {
    menu = menu.map((item) => ({
      ...item,
      available:
        rider.menuAvailability[item.id] !== undefined
          ? rider.menuAvailability[item.id]
          : item.available,
      recommended: (rider.recommendedItems || []).includes(item.id),
    }));
  }

  return menu;
}

let currentMenuFilter = "all";
let currentMenuItems = [];

function viewRiderMenu(riderId) {
  const rider = ridersData.find((r) => r.id === riderId);
  if (!rider) return;

  const menu = getMenuForRider(riderId);
  currentMenuItems = menu;
  currentMenuFilter = "all";

  const modal = document.getElementById("menuModal");
  const modalTitle = document.getElementById("menuModalTitle");
  const modalSubtitle = document.getElementById("menuModalSubtitle");

  modalTitle.textContent = `Menu ${rider.name}`;
  modalSubtitle.textContent = `Brand: ${rider.company || "Kopling Kopi"} • ${rider.name}`;

  renderMenuItems(menu);
  // setupMenuFilters() removed from here, called only once in DOMContentLoaded

  modal.classList.add("active");
}

function renderMenuItems(items) {
  const modalBody = document.getElementById("menuModalBody");

  if (!items || items.length === 0) {
    modalBody.innerHTML = `
      <div class="menu-modal-empty">
        <div class="menu-modal-empty-icon">☕</div>
        <h3>Belum Ada Menu</h3>
        <p>Rider ini belum menambahkan menu hari ini</p>
      </div>
    `;
    return;
  }

  modalBody.innerHTML = `
    <div class="menu-grid-modal">
      ${items
      .map(
        (item) => `
        <div class="menu-card-modal" data-category="${item.category || "kopi"}">
          <div class="menu-card-image">
            ${item.image ? `<img src="${item.image}" alt="${item.name}" />` : `<div class="menu-card-placeholder">☕</div>`}
            ${item.recommended ? '<div class="menu-recommend-badge"><i data-feather="star"></i> Rekomendasi</div>' : ""}
          </div>
            <div class="menu-card-content">
              <div>
                <div class="menu-card-name">${item.name}</div>
                ${item.description ? `<div class="menu-card-desc">${item.description}</div>` : ""}
              </div>
              <div class="menu-card-footer">
                <div class="menu-card-price">Rp ${item.price.toLocaleString("id-ID")}</div>
                <div class="menu-card-status ${item.available ? "available" : "habis"}">
                   ${item.available ? "Tersedia" : "Habis"}
                </div>
              </div>
          </div>
        </div>
      `,
      )
      .join("")}
    </div>
  `;

  if (typeof feather !== "undefined") {
    feather.replace();
  }
}

// Storage event listener for live sync
window.addEventListener("storage", (e) => {
  if (e.key === "ksj_rider_locations_v1" && selectedRider) {
    // Refresh current menu if it's open and data changed
    const menuModal = document.getElementById("menuModal");
    if (menuModal && menuModal.classList.contains("active")) {
      const menu = getMenuForRider(selectedRider);
      renderMenuItems(menu);
    }
  }
});

function setupMenuFilters() {
  const filterButtons = document.querySelectorAll(".menu-chip");

  filterButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      // Update active state
      filterButtons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");

      // Filter menu
      const category = btn.dataset.category;
      currentMenuFilter = category;

      let filteredMenu = currentMenuItems;
      if (category !== "all") {
        filteredMenu = currentMenuItems.filter(
          (item) => (item.category || "coffee") === category,
        );
      }

      renderMenuItems(filteredMenu);
    });
  });
}

function closeMenuModal() {
  const modal = document.getElementById("menuModal");
  modal.classList.remove("active");
}

// ============================================
// GEOLOCATION
// ============================================

function getUserLocation() {
  if ("geolocation" in navigator) {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        userLocation = [position.coords.longitude, position.coords.latitude];
        addUserMarker();
        updateRidersDistance();

        map.flyTo({
          center: userLocation,
          zoom: 14,
          duration: 1500,
        });

        showNotification("📍 Lokasi Anda berhasil dideteksi!", "success");
      },
      (error) => {
        console.log("Geolocation error:", error);
        showNotification(
          "⚠️ Tidak dapat mendeteksi lokasi. Menggunakan lokasi default.",
          "info",
        );
      },
    );
  }
}

function updateRidersDistance() {
  ridersData.forEach((rider) => {
    const distance = calculateDistance(
      userLocation[1],
      userLocation[0],
      rider.coordinates[1],
      rider.coordinates[0],
    );
    rider.distance = distance;
  });

  ridersData.sort((a, b) => a.distance - b.distance);
  renderRiders();
}

function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLon / 2) *
    Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function clearRoute() {
  if (map.getSource("route")) {
    map.getSource("route").setData({
      type: "Feature",
      properties: {},
      geometry: {
        type: "LineString",
        coordinates: [],
      },
    });
  }
  currentRoute = null;
}

// ============================================
// NOTIFICATION SYSTEM
// ============================================

function showNotification(message, type = "info") {
  const existing = document.querySelector(".notification");
  if (existing) {
    existing.remove();
  }

  const notification = document.createElement("div");
  notification.className = `notification notification-${type}`;
  notification.textContent = message;

  document.body.appendChild(notification);

  setTimeout(() => {
    notification.classList.add("fade-out");
    setTimeout(() => notification.remove(), 300);
  }, 3000);
}

const style = document.createElement("style");
style.textContent = `
  .notification {
    position: fixed;
    top: 20px;
    left: 50%;
    transform: translateX(-50%);
    background: white;
    padding: 14px 24px;
    border-radius: 12px;
    box-shadow: 0 10px 40px rgba(0,0,0,0.2);
    z-index: 10000;
    font-size: 14px;
    font-weight: 600;
    animation: slideDown 0.3s ease;
    max-width: 90%;
  }
  
  .notification-success {
    background: linear-gradient(135deg, #10b981, #059669);
    color: white;
  }
  
  .notification-error {
    background: linear-gradient(135deg, #ef4444, #dc2626);
    color: white;
  }
  
  .notification-info {
    background: linear-gradient(135deg, #3b82f6, #2563eb);
    color: white;
  }
  
  .notification.fade-out {
    animation: slideUp 0.3s ease;
  }
  
  @keyframes slideDown {
    from {
      opacity: 0;
      transform: translate(-50%, -20px);
    }
    to {
      opacity: 1;
      transform: translate(-50%, 0);
    }
  }
  
  @keyframes slideUp {
    from {
      opacity: 1;
      transform: translate(-50%, 0);
    }
    to {
      opacity: 0;
      transform: translate(-50%, -20px);
    }
  }
  
  /* KSJ Logo Styles */
  .ksj-logo, .ksj-avatar-logo, .popup-ksj-logo {
    font-size: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  
  .ksj-avatar-logo {
    width: 64px;
    height: 64px;
    border-radius: 12px;
    background: linear-gradient(135deg, #42164c, #5b2b6b);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  }
  
  .popup-ksj-logo {
    width: 56px;
    height: 56px;
    border-radius: 12px;
    background: linear-gradient(135deg, #42164c, #5b2b6b);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
    flex-shrink: 0;
  }
  
  @media (max-width: 768px) {
    .notification {
      top: 10px;
      font-size: 13px;
      padding: 12px 20px;
    }
  }
`;
document.head.appendChild(style);

// ============================================
// EVENT LISTENERS
// ============================================

document.addEventListener("DOMContentLoaded", () => {
  console.log("🚀 Kopi Keliling Sejuta Jiwa - Customer App Starting...");

  if (!isCustomerLoggedIn()) {
    const next = encodeURIComponent("../tracking/tracking.html");
    window.location.href = `../account/login.html?next=${next}`;
    return;
  }

  initializeMap();

  document.getElementById("backHomeBtn")?.addEventListener("click", () => {
    window.location.href = "../index.html#heroes-section";
  });

  // Live updates from Riders page (no-backend demo): when rider starts ngetem,
  // customer tab will update automatically via the storage event.
  window.addEventListener("storage", (e) => {
    if (e.key !== SHARED_RIDER_LOCATION_KEY && e.key !== RIDER_LOCATIONS_KEY)
      return;
    if (!map) return;
    clearRoute();
    updateRidersDistance();
  });

  const toggleSidebarBtn = document.getElementById("toggleSidebar");
  const sidebar = document.getElementById("sidebar");
  const closeSidebarBtn = document.getElementById("closeSidebar");

  toggleSidebarBtn?.addEventListener("click", () => {
    sidebar.classList.add("active");
  });

  closeSidebarBtn?.addEventListener("click", () => {
    sidebar.classList.remove("active");
  });

  document.getElementById("locateBtn").addEventListener("click", () => {
    getUserLocation();
  });

  const searchInput = document.getElementById("searchInput");
  searchInput.addEventListener("input", (e) => {
    const searchTerm = e.target.value.toLowerCase();
    const filteredRiders = ridersData.filter(
      (rider) =>
        rider.name.toLowerCase().includes(searchTerm) ||
        rider.location.toLowerCase().includes(searchTerm),
    );
    renderRidersList(filteredRiders);
  });

  document.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", (e) => {
      document
        .querySelectorAll(".chip")
        .forEach((c) => c.classList.remove("active"));
      e.target.classList.add("active");

      currentFilter = e.target.dataset.filter;
      clearRoute();
      renderRiders();
    });
  });

  document.getElementById("closeInfo")?.addEventListener("click", () => {
    document.getElementById("infoCard").classList.add("hidden");
  });

  setupMenuFilters(); // Initialize once

  document.addEventListener("click", (e) => {
    if (
      window.innerWidth <= 768 &&
      !sidebar.contains(e.target) &&
      !toggleSidebarBtn.contains(e.target) &&
      sidebar.classList.contains("active")
    ) {
      sidebar.classList.remove("active");
    }
  });
});

// Make functions global for onclick handlers
window.chatWithRider = chatWithRider;
window.openGoogleMapsRoute = openGoogleMapsRoute;
window.selectRider = selectRider;
window.viewRiderMenu = viewRiderMenu;
window.closeMenuModal = closeMenuModal;

// Close menu modal saat klik di luar
document.getElementById("menuModal")?.addEventListener("click", (e) => {
  if (e.target.id === "menuModal") {
    closeMenuModal();
  }
});

// ============================================
// REAL-TIME UPDATE (OPTIONAL)
// ============================================

// Real-time data sync from storage
setInterval(() => {
  syncLiveRidersFromShare();
  renderRiders(true); // Call with true for autoSync

  // Update route if a rider is selected
  if (selectedRider) {
    const rider = ridersData.find(r => r.id === selectedRider);
    if (rider && currentRoute === 'route') {
      drawRoute(userLocation, rider.coordinates);
    }
  }
}, 3000);
