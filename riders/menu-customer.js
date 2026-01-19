// ============================================
// CUSTOMER MENU VIEW
// ============================================

// Get riderId from URL parameter
const urlParams = new URLSearchParams(window.location.search);
const riderId = urlParams.get("riderId");

// Get rider data dari localStorage atau hardcoded
function getRiderData(rid) {
  try {
    const store = localStorage.getItem("ksj_rider_locations_v1");
    if (store) {
      const riders = JSON.parse(store);
      return riders[rid] || null;
    }
  } catch {
    // ignore
  }
  return null;
}

// Mock menu data - dalam real app, ini akan dari rider dashboard
function getMenuForRider(rid) {
  const menuStore = localStorage.getItem(`rider_menu_${rid}`);
  if (menuStore) {
    try {
      return JSON.parse(menuStore);
    } catch {
      return [];
    }
  }

  // Default menu jika tidak ada
  return [
    {
      id: "menu_1",
      name: "Kopi Espresso",
      category: "coffee",
      description: "Kopi espresso premium dengan rasa yang kuat dan nikmat",
      price: 15000,
      available: true,
      image: null,
    },
    {
      id: "menu_2",
      name: "Kopi Cappuccino",
      category: "coffee",
      description: "Espresso dengan susu dan foam yang creamy",
      price: 18000,
      available: true,
      image: null,
    },
    {
      id: "menu_3",
      name: "Teh Botol",
      category: "noncoffee",
      description: "Minuman teh tradisional yang menyegarkan",
      price: 8000,
      available: false,
      image: null,
    },
  ];
}

// Render rider info
function renderRiderInfo() {
  if (!riderId) {
    document.querySelector(".menu-view-customer").innerHTML =
      '<p style="text-align: center; padding: 40px;">Rider tidak ditemukan</p>';
    return;
  }

  const rider = getRiderData(riderId);

  if (!rider) {
    // Tampilkan nama default
    document.getElementById("riderName").textContent = "Kopling Kopi";
    document.getElementById("riderCompany").textContent = "Kopling";
    document.getElementById("riderStatus").textContent = "Ngetem";
  } else {
    document.getElementById("riderName").textContent =
      rider.name || "Kopling Kopi";
    document.getElementById("riderCompany").textContent =
      rider.company || "Kopling";
    document.getElementById("riderStatus").textContent =
      (rider.status || "Ngetem") +
      " • " +
      (rider.location || "Lokasi dibagikan");
  }

  feather.replace();
}

// Render menu items
function renderMenuItems() {
  const menu = getMenuForRider(riderId);
  const container = document.getElementById("menuGridCustomer");

  if (!menu || menu.length === 0) {
    container.innerHTML = `
      <div class="empty-menu" style="grid-column: 1/-1;">
        <div class="empty-menu-icon">☕</div>
        <h3>Belum Ada Menu</h3>
        <p>Rider ini belum menambahkan menu hari ini</p>
      </div>
    `;
    return;
  }

  container.innerHTML = menu
    .map(
      (item) => `
    <div class="menu-item-card">
      <div class="menu-item-image">
        ${item.image ? `<img src="${item.image}" alt="${item.name}" />` : "🍵"}
        <div class="menu-item-badge ${item.available ? "badge-available" : "badge-habis"}">
          ${item.available ? "Tersedia" : "Habis"}
        </div>
      </div>
      <div class="menu-item-content">
        <div class="menu-item-name">${item.name}</div>
        <div class="menu-item-category">
          ${item.category === "coffee" ? "Kopi" : "Non-Kopi"}
        </div>
        <p class="menu-item-desc">${item.description}</p>
        <div class="menu-item-footer">
          <div class="menu-item-price">Rp ${item.price.toLocaleString("id-ID")}</div>
        </div>
      </div>
    </div>
  `,
    )
    .join("");
}

// Init
document.addEventListener("DOMContentLoaded", () => {
  renderRiderInfo();
  renderMenuItems();
});
