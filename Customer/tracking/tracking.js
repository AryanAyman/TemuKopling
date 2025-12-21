// ============================================
// KOPI KELILING SEJUTA JIWA - CUSTOMER TRACKING
// ============================================

// ⚠️ GANTI TOKEN MAPBOX DENGAN PUNYA KAMU!
mapboxgl.accessToken =
  "pk.eyJ1IjoicmxkeW5uIiwiYSI6ImNtajZuOG81ejBlOWQzbG93ZWUwNTA4dTkifQ.UKKEHFjpu1-aGPB27TIAKw";

// Data riders KSJ (nanti diganti dengan real-time data dari backend)
const ridersData = [
  {
    id: "r1",
    name: "Riders KSJ - Budi",
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Budi",
    rating: 4.9,
    status: "Tersedia",
    vehicle: "Sepeda Listrik KSJ",
    location: "Jl. Sudirman, Jakarta Pusat",
    coordinates: [106.8229, -6.2088],
    distance: 1.2,
  },
  {
    id: "r2",
    name: "Riders KSJ - Andi",
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Andi",
    rating: 4.8,
    status: "Tersedia",
    vehicle: "Sepeda Listrik KSJ",
    location: "Jl. Thamrin, Jakarta Pusat",
    coordinates: [106.8211, -6.1944],
    distance: 2.5,
  },
  {
    id: "r3",
    name: "Riders KSJ - Dewi",
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Dewi",
    rating: 5.0,
    status: "Tersedia",
    vehicle: "Sepeda Listrik KSJ",
    location: "Jl. Gatot Subroto, Jakarta Selatan",
    coordinates: [106.8317, -6.2297],
    distance: 3.8,
  },
  {
    id: "r4",
    name: "Riders KSJ - Rudi",
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Rudi",
    rating: 4.7,
    status: "Tersedia",
    vehicle: "Sepeda Listrik KSJ",
    location: "Jl. Rasuna Said, Jakarta Selatan",
    coordinates: [106.8304, -6.2241],
    distance: 4.2,
  },
  {
    id: "r5",
    name: "Riders KSJ - Siti",
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Siti",
    rating: 4.9,
    status: "Tersedia",
    vehicle: "Sepeda Listrik KSJ",
    location: "Jl. HR Rasuna Said, Kuningan",
    coordinates: [106.8282, -6.2181],
    distance: 5.1,
  },
];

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

    map.addControl(new mapboxgl.NavigationControl(), "bottom-right");
    map.addControl(new mapboxgl.ScaleControl(), "bottom-left");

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
        "✅ Peta berhasil dimuat! Temukan Riders KSJ terdekat 🚴‍♂️☕",
        "success"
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
      `)
    )
    .addTo(map);
}

function createRiderMarker(rider) {
  const el = document.createElement("div");
  el.className = "custom-marker";

  // Logo Riders KSJ (bisa ganti dengan logo asli)
  el.innerHTML = `
    <div class="marker-pin">
      <div class="marker-avatar">
        <div class="ksj-logo">☕</div>
      </div>
    </div>
    <div class="marker-badge">⭐ ${rider.rating}</div>
  `;

  el.addEventListener("click", () => {
    selectRider(rider.id);
  });

  const popup = new mapboxgl.Popup({ offset: 30, closeButton: true }).setHTML(
    createPopupContent(rider)
  );

  const marker = new mapboxgl.Marker(el)
    .setLngLat(rider.coordinates)
    .setPopup(popup)
    .addTo(map);

  return marker;
}

function createPopupContent(rider) {
  return `
    <div class="popup-content">
      <div class="popup-header">
        <div class="popup-ksj-logo">☕</div>
        <div class="popup-info">
          <h3>${rider.name}</h3>
          <div class="popup-status">
            <span class="status-dot"></span>
            ${rider.status}
          </div>
        </div>
      </div>
      
      <div class="popup-details">
        <div class="popup-row">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path d="M12 21C15.5 17.4 19 14.1764 19 10.2C19 6.22355 15.866 3 12 3C8.13401 3 5 6.22355 5 10.2C5 14.1764 8.5 17.4 12 21Z" stroke="currentColor" stroke-width="2"/>
            <circle cx="12" cy="10" r="3" stroke="currentColor" stroke-width="2"/>
          </svg>
          <span>${rider.location}</span>
        </div>
        
        <div class="popup-row">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path d="M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z" stroke="currentColor" stroke-width="2"/>
          </svg>
          <span>${rider.vehicle}</span>
        </div>
        
        <div class="popup-row">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2"/>
            <path d="M12 6v6l4 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
          </svg>
          <span>~${Math.round(rider.distance * 5)} menit (${
    rider.distance
  } km)</span>
        </div>
      </div>
      
      <div class="popup-footer">
        <button class="popup-btn secondary" onclick="openGoogleMapsRoute('${
          rider.id
        }')">
          📍 Lihat Rute
        </button>
        <button class="popup-btn primary" onclick="chatWithRider('${
          rider.id
        }')">
          💬 Chat
        </button>
      </div>
    </div>
  `;
}

function renderRiders() {
  markers.forEach((marker) => marker.remove());
  markers = [];

  let filteredRiders = ridersData;

  if (currentFilter === "nearest") {
    filteredRiders = [...ridersData]
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 3);
  } else if (currentFilter === "available") {
    filteredRiders = ridersData.filter((r) => r.status === "Tersedia");
  }

  renderRidersList(filteredRiders);

  filteredRiders.forEach((rider) => {
    const marker = createRiderMarker(rider);
    markers.push(marker);
  });

  if (filteredRiders.length > 0) {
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
        <h3>Tidak Ada Riders KSJ</h3>
        <p>Belum ada riders yang tersedia saat ini.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = riders
    .map(
      (rider) => `
    <div class="rider-card ${selectedRider === rider.id ? "selected" : ""}" 
         onclick="selectRider('${rider.id}')" 
         data-rider-id="${rider.id}">
      <div class="rider-header">
        <div class="rider-avatar">
          <div class="ksj-avatar-logo">☕</div>
          <div class="rider-rating">⭐ ${rider.rating}</div>
        </div>
        <div class="rider-info">
          <div class="rider-status">
            <span class="status-dot"></span>
            ${rider.status}
          </div>
          <div class="rider-name">${rider.name}</div>
          <div class="rider-vehicle">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path d="M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z" stroke="currentColor" stroke-width="2"/>
            </svg>
            ${rider.vehicle}
          </div>
        </div>
      </div>
      
      <div class="rider-details">
        <div class="rider-location">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path d="M12 21C15.5 17.4 19 14.1764 19 10.2C19 6.22355 15.866 3 12 3C8.13401 3 5 6.22355 5 10.2C5 14.1764 8.5 17.4 12 21Z" stroke="currentColor" stroke-width="2"/>
            <circle cx="12" cy="10" r="3" stroke="currentColor" stroke-width="2"/>
          </svg>
          <span>${rider.location}</span>
        </div>
        
        <div class="rider-distance">
          <div class="distance-badge">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path d="M9 11L12 14L22 4M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            </svg>
            ${rider.distance} km
          </div>
          <div class="view-detail">
            Lihat Detail
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
              <path d="M9 18l6-6-6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            </svg>
          </div>
        </div>
      </div>
    </div>
  `
    )
    .join("");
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

  const marker = markers.find((m) => {
    const lngLat = m.getLngLat();
    return (
      lngLat.lng === rider.coordinates[0] && lngLat.lat === rider.coordinates[1]
    );
  });

  if (marker) {
    marker.togglePopup();
  }

  if (currentRoute) {
    clearRoute();
  }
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
    "info"
  );

  // Buka di tab baru
  window.open(gmapsUrl, "_blank");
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
          "info"
        );
      }
    );
  }
}

function updateRidersDistance() {
  ridersData.forEach((rider) => {
    const distance = calculateDistance(
      userLocation[1],
      userLocation[0],
      rider.coordinates[1],
      rider.coordinates[0]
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
  initializeMap();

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

  document.getElementById("refreshBtn").addEventListener("click", () => {
    clearRoute();
    getUserLocation();
    updateRidersDistance();
    showNotification("🔄 Lokasi diperbarui!", "success");
  });

  const searchInput = document.getElementById("searchInput");
  searchInput.addEventListener("input", (e) => {
    const searchTerm = e.target.value.toLowerCase();
    const filteredRiders = ridersData.filter(
      (rider) =>
        rider.name.toLowerCase().includes(searchTerm) ||
        rider.location.toLowerCase().includes(searchTerm)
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

// ============================================
// REAL-TIME UPDATE (OPTIONAL)
// ============================================

// Uncomment untuk simulate real-time movement riders
/*
setInterval(() => {
  ridersData.forEach((rider) => {
    const delta = 0.0005;
    rider.coordinates[0] += (Math.random() - 0.5) * delta;
    rider.coordinates[1] += (Math.random() - 0.5) * delta;
  });

  markers.forEach((marker, index) => {
    if (ridersData[index]) {
      marker.setLngLat(ridersData[index].coordinates);
    }
  });

  updateRidersDistance();
}, 5000); // Update setiap 5 detik
*/
