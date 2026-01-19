// ===== CHECK LOGIN STATUS =====
function checkLoginStatus() {
  const session =
    localStorage.getItem("riderSession") ||
    sessionStorage.getItem("riderSession");
  const isLoggedIn =
    localStorage.getItem("riderLoggedIn") ||
    sessionStorage.getItem("riderLoggedIn");
  if (!session || isLoggedIn !== "true") {
    window.location.href = "../riders/login/login.html";
  }
}

// Check on page load
checkLoginStatus();

// ===== MAPBOX CONFIGURATION =====
mapboxgl.accessToken =
  "pk.eyJ1IjoicmxkeW5uIiwiYSI6ImNtajZuOG81ejBlOWQzbG93ZWUwNTA4dTkifQ.UKKEHFjpu1-aGPB27TIAKw";

let map = null;
let marker = null;
let userLocation = null;
let geoWatchId = null;
let lastGpsAccuracy = Infinity;
const LANDMARK_STORAGE_KEY = "ngetemLandmark";
const SHARED_RIDER_LOCATION_KEY = "sharedRiderLocation";
const RIDER_LOCATIONS_KEY = "ksj_rider_locations_v1";
let lastSharedPublishAt = 0;
let lastResolvedAddress = "";

function getRiderStableId() {
  // Prefer explicit session username/id when available
  try {
    const raw =
      localStorage.getItem("riderSession") ||
      sessionStorage.getItem("riderSession");
    if (raw) {
      const session = JSON.parse(raw);
      const username = String(session?.username || "").trim();
      const idRaw = session?.id;

      // Keep IDs compatible with Customer demo list (r1, r2, ...)
      const fromUsername = (() => {
        const m = username.match(/^rider(\d+)$/i);
        return m ? `r${m[1]}` : "";
      })();
      if (fromUsername) return fromUsername;

      const fromId = (() => {
        const n = Number(idRaw);
        if (Number.isFinite(n) && n > 0) return `r${Math.trunc(n)}`;
        const s = String(idRaw ?? "").trim();
        if (/^\d+$/.test(s)) return `r${s}`;
        return "";
      })();
      if (fromId) return fromId;

      const fallback = username;
      if (fallback) return fallback;
    }
  } catch {
    // ignore
  }

  // Persist a generated id
  const key = "riderStableId";
  const existing = String(localStorage.getItem(key) || "").trim();
  if (existing) return existing;

  const generated =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `rider-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  localStorage.setItem(key, generated);
  return generated;
}

function formatCoordText(coords) {
  if (!Array.isArray(coords) || coords.length !== 2)
    return "Koordinat tidak tersedia";
  const [lng, lat] = coords;
  if (!Number.isFinite(lng) || !Number.isFinite(lat))
    return "Koordinat tidak tersedia";
  return `Koordinat: ${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

function setLocationDisplay(coords, address = "") {
  const el = document.getElementById("currentLocation");
  if (!el) return;

  const coordText = formatCoordText(coords);
  const cleanAddress = String(address || "").trim();
  el.textContent = cleanAddress ? `${cleanAddress} • ${coordText}` : coordText;
}

const GEOLOCATION_OPTIONS = {
  enableHighAccuracy: true,
  timeout: 15000,
  maximumAge: 0,
};

function stopLocationWatch() {
  if (geoWatchId !== null && navigator.geolocation) {
    navigator.geolocation.clearWatch(geoWatchId);
  }
  geoWatchId = null;
}

function startLocationWatch() {
  if (!navigator.geolocation) return;
  if (geoWatchId !== null) return;

  geoWatchId = navigator.geolocation.watchPosition(
    async (position) => {
      const accuracy = Number(position.coords.accuracy || Infinity);
      const coords = [position.coords.longitude, position.coords.latitude];
      userLocation = coords;

      // Only keep updating the pin while actively ngetem
      if (!isNgetem || !map) return;

      // Avoid "lola" feel and pin drift: ignore significantly worse readings.
      if (Number.isFinite(accuracy) && accuracy > lastGpsAccuracy + 10) return;
      if (Number.isFinite(accuracy) && accuracy < lastGpsAccuracy) {
        lastGpsAccuracy = accuracy;
      }

      if (marker) {
        marker.setLngLat(coords);
      } else {
        addMarkerToMap(coords);
      }

      // Keep the detail panel informative while moving
      setLocationDisplay(coords, lastResolvedAddress);

      // Keep customer tracking updated while moving (no backend demo)
      publishSharedRiderLocationThrottled();
    },
    (error) => {
      console.log("Geolocation watch error:", error.message);
      stopLocationWatch();
    },
    GEOLOCATION_OPTIONS,
  );
}

// Get a more accurate GPS reading by sampling for a short time and picking the best accuracy.
function getAccurateLocation({
  desiredAccuracyM = 25,
  maxWaitMs = 6500,
  quickTimeoutMs = 2500,
  quickMaximumAgeMs = 5000,
} = {}) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation tidak tersedia di browser ini"));
      return;
    }

    const startedAt = Date.now();
    let best = null; // { coords, accuracy }
    let settled = false;
    let watchId = null;
    let timer = null;

    const cleanup = () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const errorToMessage = (error) => {
      switch (error.code) {
        case error.PERMISSION_DENIED:
          return "Izin akses lokasi ditolak";
        case error.POSITION_UNAVAILABLE:
          return "Lokasi tidak tersedia";
        case error.TIMEOUT:
          return "Request timeout";
        default:
          return "Error tidak diketahui";
      }
    };

    const resolveOnce = (coords) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(coords);
    };

    const rejectOnce = (error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };

    const considerPosition = (position) => {
      const coords = [position.coords.longitude, position.coords.latitude];
      const accuracy = Number(position.coords.accuracy || Infinity);

      if (!best || accuracy < best.accuracy) {
        best = { coords, accuracy };
      }

      // Good enough? Return immediately.
      if (accuracy <= desiredAccuracyM) {
        resolveOnce(best.coords);
      }
    };

    const startSampling = () => {
      if (settled) return;

      const elapsed = Date.now() - startedAt;
      const remaining = Math.max(1500, maxWaitMs - elapsed);

      watchId = navigator.geolocation.watchPosition(
        (position) => {
          considerPosition(position);
        },
        (error) => {
          // If we already have something, prefer returning it (faster UX).
          if (best) {
            resolveOnce(best.coords);
            return;
          }
          rejectOnce(new Error(errorToMessage(error)));
        },
        {
          enableHighAccuracy: true,
          timeout: remaining,
          maximumAge: 0,
        },
      );

      timer = setTimeout(() => {
        if (best) {
          resolveOnce(best.coords);
        } else {
          rejectOnce(new Error("Gagal mendapatkan lokasi"));
        }
      }, remaining);
    };

    // Fast-first: try a quick single fix (often returns instantly from cache),
    // then sample briefly for better accuracy if needed.
    navigator.geolocation.getCurrentPosition(
      (position) => {
        considerPosition(position);
        if (!settled) startSampling();
      },
      (error) => {
        // If permission denied, stop early.
        if (error.code === error.PERMISSION_DENIED) {
          rejectOnce(new Error(errorToMessage(error)));
          return;
        }
        startSampling();
      },
      {
        enableHighAccuracy: true,
        timeout: quickTimeoutMs,
        maximumAge: quickMaximumAgeMs,
      },
    );
  });
}

// ===== BRAND MENU DATA =====
const BRAND_MENUS = {
  calf: [
    { id: "calf_1", name: "Americano", price: 16000, available: true, image: "../Customer/img/menu/calf/americano.png", description: "Americano klasik yang segar dan membangkitkan semangat.", category: "coffee" },
    { id: "calf_2", name: "Mocha-Jeff", price: 23000, available: true, image: "../Customer/img/menu/calf/mocha-jeff.png", description: "Paduan kopi dan cokelat premium ala Mocha Jeff.", category: "coffee" },
    { id: "calf_3", name: "Eskopi-Reg", price: 25000, available: true, image: "../Customer/img/menu/calf/eskopi-reg.png", description: "Es Kopi Susu Reguler dengan rasa yang konsisten enak.", category: "coffee" },
    { id: "calf_4", name: "Liquid-Jeff", price: 25000, available: true, image: "../Customer/img/menu/calf/liquid-jeff.png", description: "Racikan rahasia Liquid Jeff yang unik dan wajib dicoba.", category: "non-coffee" },
    { id: "calf_5", name: "Caramel-Jeff", price: 27000, available: true, image: "../Customer/img/menu/calf/caramel-jeff.png", description: "Manisnya karamel berpadu sempurna dalam Caramel Jeff.", category: "coffee" },
  ],
  jago: [
    { id: "jago_1", name: "Jago Latte", price: 20000, available: true, image: "../Customer/img/menu/jago/kopi%20susu%20jago.png", description: "Kopi susu signature Jago dengan cita rasa yang khas.", category: "coffee" },
    { id: "jago_2", name: "Jago Black", price: 18000, available: true, image: "../Customer/img/menu/jago/Citrus%20Cold%20Brew.png", description: "Kopi hitam kuat untuk para Jagoan.", category: "coffee" },
    { id: "jago_3", name: "Citrus Cold Brew", price: 24000, available: true, image: "../Customer/img/menu/jago/Citrus%20Cold%20Brew.png", description: "Kopi seduh dingin dengan sentuhan kesegaran buah jeruk.", category: "coffee" },
    { id: "jago_4", name: "Salted Caramel Latte", price: 23000, available: true, image: "../Customer/img/menu/jago/Salted%20Caramel%20Latte.png", description: "Latte creamy dengan perpaduan garam dan karamel yang seimbang.", category: "coffee" },
    { id: "jago_5", name: "Matcha", price: 25000, available: true, image: "../Customer/img/menu/jago/matcha.png", description: "Bubuk matcha premium yang dipadukan dengan susu segar.", category: "non-coffee" },
    { id: "jago_6", name: "Chocolate", price: 21000, available: true, image: "../Customer/img/menu/jago/chocolate.png", description: "Cokelat pekat yang manis dan memanjakan lidah.", category: "non-coffee" },
  ],
  sejutajiwa: [
    { id: "sj_1", name: "Kopi Hitam", price: 15000, available: true, image: "../Customer/img/menu/sejuta-jiwa/kopi-hitam.png", description: "Kopi Hitam murni dari biji pilihan Sejuta Jiwa.", category: "coffee" },
    { id: "sj_2", name: "Kopi Susu", price: 18000, available: true, image: "../Customer/img/menu/sejuta-jiwa/kopi-susu.png", description: "Kopi Susu klasik dengan sentuhan rasa Sejuta Jiwa.", category: "coffee" },
    { id: "sj_3", name: "Jiwa Toast", price: 25000, available: true, image: "../Customer/img/menu/sejuta-jiwa/jiwa-toast.png", description: "Roti bakar spesial Jiwa Toast sebagai pendamping kopi.", category: "food" },
  ]
};

// ===== SAMPLE DATA =====
function getInitialMenuItems() {
  const saved = localStorage.getItem("menuItems");
  if (saved) return JSON.parse(saved);

  // Fallback to current brand menu if nothing saved
  const brand = localStorage.getItem("riderBrand") || "calf";
  return BRAND_MENUS[brand] || BRAND_MENUS.calf;
}

let menuItems = getInitialMenuItems();

// ===== SYNC MENU WITH BRAND =====
function syncMenuWithBrand(brand) {
  const brandMenu = BRAND_MENUS[brand] || BRAND_MENUS.calf;

  // Create a map of existing availability
  const availabilityMap = {};
  menuItems.forEach(item => {
    availabilityMap[item.name] = item.available;
  });

  // Re-populate based on brand defaults, preserving availability if names match
  menuItems = brandMenu.map(item => ({
    ...item,
    available: availabilityMap[item.name] !== undefined ? availabilityMap[item.name] : item.available,
    recommended: false
  }));

  localStorage.setItem("menuItems", JSON.stringify(menuItems));
  renderMenuItems(currentFilter);
}

// ===== DOM ELEMENTS =====
const menuToggle = document.getElementById("menuToggle");
const sidebarOverlay = document.getElementById("sidebarOverlay");
const sidebar = document.querySelector(".sidebar");
const navItems = document.querySelectorAll(".nav-item");
const pageContents = document.querySelectorAll(".page-content");
const pageTitle = document.getElementById("pageTitle");
const menuGrid = document.getElementById("menuGrid");
const filterBtns = document.querySelectorAll(".menu-filters .filter-btn");
const btnNgetem = document.getElementById("btnNgetem");
const statusBadge = document.getElementById("statusBadge");
const statusMessage = document.getElementById("statusMessage");
const statusDetails = document.getElementById("statusDetails");
const btnRefreshLocation = document.getElementById("btnRefreshLocation");
const gpsModal = document.getElementById("gpsModal");
const btnCancelGPS = document.getElementById("btnCancelGPS");
const btnAllowGPS = document.getElementById("btnAllowGPS");
const currentLandmark = document.getElementById("currentLandmark");
const landmarkModalInput = document.getElementById("landmarkModalInput");
const logoutBtn = document.getElementById("logoutBtn");
const btnAddMenu = document.getElementById("btnAddMenu");
const addMenuModal = document.getElementById("addMenuModal");
const btnCloseAddMenu = document.getElementById("btnCloseAddMenu");
const btnCancelAddMenu = document.getElementById("btnCancelAddMenu");
const formAddMenu = document.getElementById("formAddMenu");
const menuImage = document.getElementById("menuImage");
const imagePreview = document.getElementById("imagePreview");
const btnEditProfile = document.getElementById("btnEditProfile");
const editProfileModal = document.getElementById("editProfileModal");
const btnCloseEditProfile = document.getElementById("btnCloseEditProfile");
const btnCancelEditProfile = document.getElementById("btnCancelEditProfile");
const formEditProfile = document.getElementById("formEditProfile");

// Chat elements (Customer-style markup in riders/rider.html)
const CHAT_STORAGE_KEY = "ksj_chats_v1";
const chatRiderListPanelEl = document.getElementById("riderList");
const chatRidersEl = document.getElementById("riders");
const chatSearchEl = document.getElementById("search");
const chatPanelEl = document.getElementById("chatPanel");
const chatBackBtnEl = document.getElementById("backBtn");
const chatMessagesEl = document.getElementById("messages");
const chatComposerEl = document.getElementById("composer");
const chatMessageInputEl = document.getElementById("messageInput");
const chatSendBtnEl = document.getElementById("sendBtn");
const chatNameEl = document.getElementById("chatName");
const chatStatusEl = document.getElementById("chatStatus");
const chatAvatarEl = document.getElementById("chatAvatar");

// ===== STATE =====
let isNgetem = false;
let currentFilter = "all";
let ngetemsStartTime = localStorage.getItem("ngetemStartTime")
  ? new Date(localStorage.getItem("ngetemStartTime"))
  : null;
let durationInterval = null;
let selectedMenuImage = null;
const HISTORY_STORAGE_KEY = "ksj_ngetem_history_v1";
let ngetemHistory = JSON.parse(localStorage.getItem(HISTORY_STORAGE_KEY)) || [];

// ===== INITIALIZE =====
document.addEventListener("DOMContentLoaded", () => {
  // Initialize Map
  initializeMap();

  // Sync menu with current brand on load
  const currentBrand = localStorage.getItem("riderBrand") || "calf";
  syncMenuWithBrand(currentBrand);

  // Load menu items
  renderMenuItems();

  // Init chat (new UI)
  initChat();

  // Set rider name (from localStorage or default)
  const riderName = localStorage.getItem("riderName") || "Rider #123";
  const riderPhone = localStorage.getItem("riderPhone") || "-";
  const riderBrand = localStorage.getItem("riderBrand") || "calf";

  // Brand logo mapping
  const brandLogos = {
    calf: "../Customer/img/Calf logo.png",
    sejutajiwa: "../Customer/img/sejuta jiwa logo.png",
    jago: "../Customer/img/jago logo.png"
  };

  const brandNames = {
    calf: "Calf Coffee",
    sejutajiwa: "Sejuta Jiwa",
    jago: "Jago"
  };

  document.getElementById("riderName").textContent = riderName;
  document.getElementById("profileName").textContent = riderName;
  document.getElementById("profileUsername").textContent =
    "@" + riderName.toLowerCase().replace(/ /g, "");
  document.getElementById("infoUsername").textContent = riderName
    .toLowerCase()
    .replace(/ /g, "");
  document.getElementById("infoName").textContent = riderName;
  document.getElementById("infoPhone").textContent = riderPhone;
  document.getElementById("infoBrand").textContent = brandNames[riderBrand] || "Calf Coffee";

  // Update profile avatar with brand logo
  const profileAvatarImg = document.getElementById("profileAvatarImg");
  const profileAvatarIcon = document.querySelector(".profile-avatar i");
  if (profileAvatarImg && brandLogos[riderBrand]) {
    profileAvatarImg.src = brandLogos[riderBrand];
    profileAvatarImg.style.display = "block";
    if (profileAvatarIcon) profileAvatarIcon.style.display = "none";
  }

  // Set form edit profile values
  document.getElementById("editName").value = riderName;
  document.getElementById("editPhone").value =
    riderPhone !== "-" ? riderPhone : "";
  const editBrandSelect = document.getElementById("editBrand");
  if (editBrandSelect) {
    editBrandSelect.value = riderBrand;
  }

  // Load history
  renderHistoryList();

  // Resume duration timer if ngetem was active
  if (localStorage.getItem("ngetemStartTime")) {
    isNgetem = true;
    updateDuration();
    durationInterval = setInterval(updateDuration, 1000);

    // Update UI to reflect ngetem state
    btnNgetem.innerHTML = '<i data-feather="square"></i><span>Stop Ngetem</span>';
    btnNgetem.classList.add("stop");
    statusDetails.style.display = "block";
    statusBadge.classList.add("active");
    statusBadge.innerHTML = '<span class="status-dot"></span><span>Sedang Ngetem</span>';
    statusMessage.textContent = "Kamu sedang ngetem sekarang!";
    document.getElementById("startTime").textContent = ngetemsStartTime.toLocaleTimeString("id-ID");

    // Resume watch
    startLocationWatch();
  }

  // Initialize Feather Icons
  if (typeof feather !== "undefined") {
    feather.replace();
  }
});

// ===== CHAT (Customer-style) =====
let activeChatId = null;
let activePeerName = null;
const SELF_RIDER_ID = getRiderStableId();

function isMobileChat() {
  return window.matchMedia("(max-width: 800px)").matches;
}

function ensureFeather() {
  if (typeof feather !== "undefined") feather.replace();
}

function openMobileChat() {
  if (!isMobileChat()) return;
  chatPanelEl?.classList.add("open");
  chatRiderListPanelEl?.classList.add("hidden");
}

function closeMobileChat() {
  if (!isMobileChat()) return;
  chatPanelEl?.classList.remove("open");
  chatRiderListPanelEl?.classList.remove("hidden");
}

function loadChatsV2() {
  // Canonical schema (shared with Customer):
  // { [riderId]: Array<{from:"customer"|"rider", text:string, ts:number}> }
  let parsed = null;
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    parsed = raw ? JSON.parse(raw) : null;
  } catch {
    parsed = null;
  }

  // Migrate legacy Riders schema: {conversations:{...}}
  if (parsed && typeof parsed === "object" && parsed.conversations) {
    const out = {};
    try {
      const convos = parsed.conversations || {};
      const all = [];
      Object.values(convos).forEach((c) => {
        const messages = Array.isArray(c?.messages) ? c.messages : [];
        messages.forEach((m) => {
          const fromRaw = String(m?.from || "");
          const from = fromRaw === "rider" ? "rider" : "customer";
          const text = String(m?.text || "");
          const ts = Number(m?.ts || Date.now());
          if (text.trim()) all.push({ from, text, ts });
        });
      });
      all.sort((a, b) => a.ts - b.ts);
      if (all.length) out[SELF_RIDER_ID] = all;
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(out));
      return out;
    } catch {
      // fall through
    }
  }

  // Customer legacy schema: { [id]: [{from:"me"|"them", ...}] }
  if (parsed && typeof parsed === "object") {
    const out = {};
    try {
      Object.entries(parsed).forEach(([id, msgs]) => {
        if (!Array.isArray(msgs)) return;
        out[id] = msgs
          .map((m) => {
            const fromRaw = String(m?.from || "");
            const from =
              fromRaw === "me"
                ? "customer"
                : fromRaw === "them"
                  ? "rider"
                  : fromRaw === "rider" || fromRaw === "customer"
                    ? fromRaw
                    : "customer";
            const text = String(m?.text || "");
            const ts = Number(m?.ts || Date.now());
            return { from, text, ts };
          })
          .filter((m) => m.text.trim());
      });
    } catch {
      // ignore
    }
    return out;
  }

  return {};
}

function saveChatsV2(chats) {
  localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(chats || {}));
}

function formatTime(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

function getLastPreview(msgs) {
  const last = Array.isArray(msgs) ? msgs[msgs.length - 1] : null;
  if (!last) return { text: "Mulai percakapan...", time: "" };
  return {
    text: String(last.text || ""),
    time: last.ts ? formatTime(Number(last.ts)) : "",
  };
}

function setChatHeader(peerName, online) {
  if (chatNameEl) chatNameEl.textContent = peerName;
  if (chatStatusEl) {
    const label = online ? "Online" : "Offline";
    chatStatusEl.innerHTML = `<i data-feather="circle" class="status-icon"></i><span>${label}</span>`;
  }
  if (chatAvatarEl) {
    chatAvatarEl.innerHTML = `<i data-feather="user"></i>`;
  }
  ensureFeather();
}

function setComposerEnabled(enabled) {
  if (chatMessageInputEl) chatMessageInputEl.disabled = !enabled;
  if (chatSendBtnEl) chatSendBtnEl.disabled = !enabled;
}

function renderChatList(filterText = "") {
  if (!chatRidersEl) return;

  const q = String(filterText || "")
    .toLowerCase()
    .trim();
  const peerName = "Customer";
  if (q && !peerName.toLowerCase().includes(q)) {
    chatRidersEl.innerHTML = "";
    return;
  }

  const chats = loadChatsV2();
  const msgs = chats[SELF_RIDER_ID] || [];
  const preview = getLastPreview(msgs);

  chatRidersEl.innerHTML = "";

  const li = document.createElement("li");
  li.className = `rider-item ${SELF_RIDER_ID === activeChatId ? "active" : ""}`;
  li.innerHTML = `
      <div class="rider-avatar"><i data-feather="user"></i></div>
      <div class="rider-meta">
        <div class="rider-name">Customer</div>
        <div class="rider-last">${preview.text}</div>
      </div>
      <div class="rider-time">${preview.time}</div>
    `;
  li.addEventListener("click", () => openChat());
  chatRidersEl.appendChild(li);

  ensureFeather();
}

function renderMessages(msgs) {
  if (!chatMessagesEl) return;

  chatMessagesEl.innerHTML = "";

  if (!Array.isArray(msgs) || msgs.length === 0) {
    chatMessagesEl.innerHTML = `
      <div class="empty">
        <i data-feather="message-square"></i>
        <p>Belum ada pesan. Kirim pesan untuk memulai.</p>
      </div>
    `;
    ensureFeather();
    return;
  }

  msgs.forEach((msg) => {
    const row = document.createElement("div");
    const isMe = String(msg.from) === "rider";
    row.className = `bubble-row ${isMe ? "me" : ""}`;
    row.innerHTML = `
      <div class="bubble ${isMe ? "me" : "them"}">
        <div>${String(msg.text || "")}</div>
        <div class="bubble-time">${formatTime(
      Number(msg.ts || Date.now()),
    )}</div>
      </div>
    `;
    chatMessagesEl.appendChild(row);
  });

  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
}

function openChat() {
  activeChatId = SELF_RIDER_ID;
  activePeerName = "Customer";

  const chats = loadChatsV2();
  const msgs = chats[SELF_RIDER_ID] || [];

  setChatHeader("Customer", false);
  renderMessages(msgs);
  setComposerEnabled(true);
  renderChatList(chatSearchEl?.value || "");
  openMobileChat();
}

function appendMessage(riderId, from, text) {
  const chats = loadChatsV2();
  const now = Date.now();
  chats[riderId] = Array.isArray(chats[riderId]) ? chats[riderId] : [];
  chats[riderId].push({ from, text, ts: now });
  saveChatsV2(chats);
  return chats[riderId];
}

function initChat() {
  // If chat markup isn't present (defensive), skip.
  if (!chatRidersEl || !chatPanelEl || !chatMessagesEl) return;

  setComposerEnabled(false);
  setChatHeader("Pilih percakapan untuk mulai chat", false);
  renderChatList("");

  chatSearchEl?.addEventListener("input", () => {
    renderChatList(chatSearchEl.value || "");
  });

  chatBackBtnEl?.addEventListener("click", () => {
    closeMobileChat();
  });

  chatComposerEl?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!activeChatId || !activePeerName) return;
    const text = String(chatMessageInputEl?.value || "").trim();
    if (!text) return;
    if (chatMessageInputEl) chatMessageInputEl.value = "";

    const msgs = appendMessage(activeChatId, "rider", text);
    renderMessages(msgs);
    renderChatList(chatSearchEl?.value || "");
  });

  // Live sync with Customer chat via localStorage
  window.addEventListener("storage", (e) => {
    if (e.key !== CHAT_STORAGE_KEY) return;
    renderChatList(chatSearchEl?.value || "");
    if (activeChatId === SELF_RIDER_ID) {
      const chats = loadChatsV2();
      renderMessages(chats[SELF_RIDER_ID] || []);
    }
  });

  window.addEventListener("resize", () => {
    if (!isMobileChat()) {
      // Reset mobile-only classes on desktop
      chatPanelEl.classList.remove("open");
      chatRiderListPanelEl?.classList.remove("hidden");
    }
  });
}

// ===== MAPBOX INITIALIZATION =====
function initializeMap() {
  // Default location (Jakarta - Monas)
  const defaultLocation = [106.8456, -6.2088]; // [longitude, latitude]

  try {
    map = new mapboxgl.Map({
      container: "map",
      style: "mapbox://styles/mapbox/streets-v12",
      center: defaultLocation,
      zoom: 13,
      attributionControl: false,
    });

    // Add navigation controls (zoom in/out)
    map.addControl(new mapboxgl.NavigationControl(), "top-right");

    // Add custom attribution
    map.addControl(
      new mapboxgl.AttributionControl({
        compact: true,
        customAttribution: "© Temu KSJ",
      }),
    );

    // Wait for map to load
    map.on("load", () => {
      console.log("Map loaded successfully");
    });

    // Try to get user's current location (high accuracy)
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const coords = [position.coords.longitude, position.coords.latitude];
          userLocation = coords;
          map.setCenter(coords);
          console.log("User location:", coords);
        },
        (error) => {
          console.log("Geolocation error:", error.message);
          // Use default location if geolocation fails
        },
        GEOLOCATION_OPTIONS,
      );
    }
  } catch (error) {
    console.error("Map initialization error:", error);
    document.getElementById("map").innerHTML =
      '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#666;font-weight:600;">⚠️ Error loading map. Check your Mapbox token!</div>';
  }
}

// ===== ADD MARKER TO MAP =====
function addMarkerToMap(coordinates) {
  // Remove existing marker if any
  if (marker) {
    marker.remove();
  }

  // Get brand from localStorage
  const riderBrand = localStorage.getItem("riderBrand") || "calf";
  const brandLogos = {
    calf: "../Customer/img/Calf logo.png",
    sejutajiwa: "../Customer/img/sejuta jiwa logo.png",
    jago: "../Customer/img/jago logo.png"
  };

  // Create custom marker element with brand logo
  const el = document.createElement("div");
  el.className = "ngetem-marker";
  el.innerHTML = `
    <div class="ngetem-pin">
      <img src="${brandLogos[riderBrand]}" alt="Brand Logo" class="marker-logo">
    </div>
    <div class="ngetem-pin-dot" aria-hidden="true"></div>
  `;

  // Create popup content
  const popupHTML = `
    <div style="padding:0.5rem;">
      <strong style="color:#f05253;font-size:1.1rem;">📍 Lokasi Ngetem</strong>
      <p style="margin:0.5rem 0 0;color:#666;font-size:0.9rem;">Raiders sedang ngetem di sini!</p>
    </div>
  `;

  // Create marker with popup (non-draggable)
  marker = new mapboxgl.Marker(el)
    .setLngLat(coordinates)
    .setPopup(new mapboxgl.Popup({ offset: 25 }).setHTML(popupHTML))
    .addTo(map);

  // Show popup automatically
  marker.getPopup().addTo(map);

  // Fly to marker location with animation
  map.flyTo({
    center: coordinates,
    zoom: 15,
    duration: 1500,
    essential: true,
  });
}

// ===== GET CURRENT LOCATION =====
async function getCurrentLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation tidak tersedia di browser ini"));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords = [position.coords.longitude, position.coords.latitude];
        resolve(coords);
      },
      (error) => {
        let errorMsg = "";
        switch (error.code) {
          case error.PERMISSION_DENIED:
            errorMsg = "Izin akses lokasi ditolak";
            break;
          case error.POSITION_UNAVAILABLE:
            errorMsg = "Lokasi tidak tersedia";
            break;
          case error.TIMEOUT:
            errorMsg = "Request timeout";
            break;
          default:
            errorMsg = "Error tidak diketahui";
        }
        reject(new Error(errorMsg));
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      },
    );
  });
}

// ===== REVERSE GEOCODING (Get address from coordinates) =====
async function getAddressFromCoordinates(coordinates) {
  try {
    const [lng, lat] = coordinates;
    const coordFallback = formatCoordText(coordinates);

    const response = await fetch(
      `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?access_token=${mapboxgl.accessToken}&language=id&types=address,poi,place,locality,neighborhood`,
    );

    if (!response.ok) {
      return coordFallback;
    }

    const data = await response.json();
    const placeName = data?.features?.[0]?.place_name;
    if (placeName) return placeName;

    return "";
  } catch (error) {
    console.error("Geocoding error:", error);
    return "";
  }
}

// ===== SIDEBAR TOGGLE (MOBILE) =====
menuToggle?.addEventListener("click", () => {
  sidebar.classList.add("active");
  sidebarOverlay.classList.add("active");
});

sidebarOverlay?.addEventListener("click", () => {
  sidebar.classList.remove("active");
  sidebarOverlay.classList.remove("active");
});

// ===== NAVIGATION =====
navItems.forEach((item) => {
  item.addEventListener("click", (e) => {
    e.preventDefault();
    const page = item.getAttribute("data-page");

    // Update active nav item
    navItems.forEach((nav) => nav.classList.remove("active"));
    item.classList.add("active");

    // Show corresponding page
    pageContents.forEach((content) => content.classList.remove("active"));
    const activePage = document.getElementById(`page-${page}`);
    if (activePage) activePage.classList.add("active");

    // Update page title
    const titles = {
      ngetem: "Ngetem",
      menu: "Menu Kopi",
      chat: "Chat",
      history: "Riwayat",
      profile: "Profil",
    };
    pageTitle.textContent = item.querySelector("span").textContent;

    // Close sidebar on mobile
    if (window.innerWidth <= 768) {
      sidebar.classList.remove("active");
      sidebarOverlay?.classList.remove("active");
    }

    // Re-initialize Feather Icons
    if (typeof feather !== "undefined") {
      feather.replace();
    }

    // Chat mobile state: keep list visible unless a chat is open
    if (page === "chat") {
      if (activeChatId) openMobileChat();
      else closeMobileChat();
    } else {
      closeMobileChat();
    }

    // Resize map when switching to ngetem page
    if (page === "ngetem" && map) {
      setTimeout(() => map.resize(), 100);
    }
  });
});

// ===== RENDER MENU ITEMS =====
function renderMenuItems(filter = "all") {
  if (!menuGrid) return;

  menuGrid.innerHTML = "";

  const filteredItems =
    filter === "all"
      ? menuItems
      : menuItems.filter((item) => item.category === filter);

  if (filteredItems.length === 0) {
    menuGrid.innerHTML = `
      <div class="empty-state-menu">
        <i data-feather="package" class="empty-icon"></i>
        <h3>Belum Ada Menu</h3>
        <p>Menu otomatis akan muncul sesuai brand kamu</p>
      </div>
    `;
    if (typeof feather !== "undefined") {
      feather.replace();
    }
    return;
  }

  filteredItems.forEach((item) => {
    const menuItemEl = document.createElement("div");
    menuItemEl.className = "menu-item";
    menuItemEl.innerHTML = `
      <div class="menu-item-badge ${item.available ? "available" : "unavailable"
      }">
        <i data-feather="${item.available ? "check-circle" : "x-circle"}"></i>
        ${item.available ? "Tersedia" : "Habis"}
      </div>
      <div class="menu-item-image">
        <img src="${item.image}" alt="${item.name}">
      </div>
      <div class="menu-item-content">
        <div class="menu-item-header">
          <h3 class="menu-item-title">${item.name}</h3>
          <div class="menu-item-price">Rp ${item.price.toLocaleString(
        "id-ID",
      )}</div>
        </div>
        ${item.description
        ? `<p class="menu-item-description">${item.description}</p>`
        : ""
      }
        <div class="menu-item-category">
          <i data-feather="${item.category === "coffee" ? "coffee" : "droplet"
      }"></i>
          ${item.category === "coffee" ? "Kopi" : "Non-Kopi"}
        </div>
        <div class="menu-item-actions">
          <button class="toggle-availability ${item.available ? "available" : "unavailable"
      }" data-id="${item.id}">
            <i data-feather="${item.available ? "check" : "x"}"></i>
            <span>${item.available ? "Tersedia" : "Habis"}</span>
          </button>
          <button class="btn-recommend-menu ${item.recommended ? "on" : "off"
      }" data-id="${item.id}">
            <i data-feather="thumbs-up"></i>
          </button>
        </div>
      </div>
    `;

    menuGrid.appendChild(menuItemEl);
  });

  // Add event listeners to toggle buttons
  document.querySelectorAll(".toggle-availability").forEach((btn) => {
    btn.addEventListener("click", () => {
      const itemId = btn.getAttribute("data-id");
      toggleMenuAvailability(itemId);
    });
  });

  // Add event listeners to recommend buttons
  document.querySelectorAll(".btn-recommend-menu").forEach((btn) => {
    btn.addEventListener("click", () => {
      const itemId = btn.getAttribute("data-id");
      toggleMenuRecommended(itemId);
    });
  });

  // Re-initialize Feather Icons
  if (typeof feather !== "undefined") {
    feather.replace();
  }
}

// ===== TOGGLE MENU AVAILABILITY =====
function toggleMenuAvailability(itemId) {
  const item = menuItems.find((i) => i.id === itemId);
  if (item) {
    item.available = !item.available;
    localStorage.setItem("menuItems", JSON.stringify(menuItems));
    renderMenuItems(currentFilter);

    // Sync to customer immediately
    if (isNgetem) {
      publishSharedRiderLocation();
    }

    // Show notification
    showNotification(
      `${item.name} sekarang ${item.available ? "tersedia" : "habis"}`,
      item.available ? "success" : "info",
    );
  }
}

// ===== DELETE MENU ITEM (DISABLED) =====
function deleteMenuItem(itemId) {
  // Manual delete is disabled for automated brand menus
}

// ===== TOGGLE MENU RECOMMENDED =====
function toggleMenuRecommended(itemId) {
  const item = menuItems.find((i) => i.id === itemId);
  if (item) {
    item.recommended = !item.recommended;
    localStorage.setItem("menuItems", JSON.stringify(menuItems));
    renderMenuItems(currentFilter);

    // Sync to customer immediately
    if (isNgetem) {
      publishSharedRiderLocation();
    }

    showNotification(
      `${item.name} sekarang ${item.recommended ? "jadi menu rekomendasi" : "bukan rekomendasi"}`,
      item.recommended ? "success" : "info",
    );
  }
}

// ===== MENU FILTERS =====
filterBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    filterBtns.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");

    currentFilter = btn.getAttribute("data-filter");
    renderMenuItems(currentFilter);
  });
});

// ===== ADD MENU MODAL =====
btnAddMenu?.addEventListener("click", () => {
  addMenuModal.classList.add("active");
  formAddMenu.reset();
  imagePreview.innerHTML =
    '<i data-feather="image"></i><p>Klik untuk upload gambar</p>';
  selectedMenuImage = null;
  if (typeof feather !== "undefined") {
    feather.replace();
  }
});

btnCloseAddMenu?.addEventListener("click", () => {
  addMenuModal.classList.remove("active");
});

btnCancelAddMenu?.addEventListener("click", () => {
  addMenuModal.classList.remove("active");
});

// Image upload preview
menuImage?.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      selectedMenuImage = e.target.result;
      imagePreview.innerHTML = `<img src="${e.target.result}" alt="Preview">`;
    };
    reader.readAsDataURL(file);
  }
});

// Submit add menu form
formAddMenu?.addEventListener("submit", (e) => {
  e.preventDefault();

  const name = document.getElementById("menuName").value;
  const description = document.getElementById("menuDescription").value;
  const price = parseInt(document.getElementById("menuPrice").value);
  const category = document.getElementById("menuCategory").value;

  if (!selectedMenuImage) {
    showNotification("Pilih gambar menu terlebih dahulu!", "error");
    return;
  }

  const newItem = {
    id: Date.now(),
    name: name,
    description: description,
    price: price,
    category: category,
    image: selectedMenuImage,
    available: true,
    recommended: false,
  };

  menuItems.push(newItem);
  localStorage.setItem("menuItems", JSON.stringify(menuItems));
  renderMenuItems(currentFilter);
  addMenuModal.classList.remove("active");
  showNotification("Menu berhasil ditambahkan!", "success");
});

// ===== EDIT PROFILE MODAL =====
btnEditProfile?.addEventListener("click", () => {
  editProfileModal.classList.add("active");
});

btnCloseEditProfile?.addEventListener("click", () => {
  editProfileModal.classList.remove("active");
});

btnCancelEditProfile?.addEventListener("click", () => {
  editProfileModal.classList.remove("active");
});

// Submit edit profile form
formEditProfile?.addEventListener("submit", (e) => {
  e.preventDefault();

  const name = document.getElementById("editName").value;
  const phone = document.getElementById("editPhone").value;
  const password = document.getElementById("editPassword").value;
  const brand = document.getElementById("editBrand")?.value || "calf";

  // Brand logo mapping
  const brandLogos = {
    calf: "../Customer/img/Calf logo.png",
    sejutajiwa: "../Customer/img/sejuta jiwa logo.png",
    jago: "../Customer/img/jago logo.png"
  };

  const brandNames = {
    calf: "Calf Coffee",
    sejutajiwa: "Sejuta Jiwa",
    jago: "Jago"
  };

  // Save to localStorage
  localStorage.setItem("riderName", name);
  localStorage.setItem("riderPhone", phone);
  localStorage.setItem("riderBrand", brand);

  if (password) {
    localStorage.setItem("riderPassword", password);
  }

  // Update UI
  document.getElementById("riderName").textContent = name;
  document.getElementById("profileName").textContent = name;
  document.getElementById("profileUsername").textContent =
    "@" + name.toLowerCase().replace(/ /g, "");
  document.getElementById("infoUsername").textContent = name
    .toLowerCase()
    .replace(/ /g, "");
  document.getElementById("infoName").textContent = name;
  document.getElementById("infoPhone").textContent = phone;
  document.getElementById("infoBrand").textContent = brandNames[brand] || "Calf Coffee";

  // Update profile avatar with brand logo
  const profileAvatarImg = document.getElementById("profileAvatarImg");
  const profileAvatarIcon = document.querySelector(".profile-avatar i");
  if (profileAvatarImg && brandLogos[brand]) {
    profileAvatarImg.src = brandLogos[brand];
    profileAvatarImg.style.display = "block";
    if (profileAvatarIcon) profileAvatarIcon.style.display = "none";
  }

  // Sync menu with new brand
  syncMenuWithBrand(brand);

  editProfileModal.classList.remove("active");
  showNotification("Profil berhasil diperbarui!", "success");
});

// ===== CHAT FUNCTIONS =====
// (Legacy chat functions removed; Riders uses Customer-style chat UI now)

// ===== NGETEM FUNCTIONALITY =====
btnNgetem?.addEventListener("click", () => {
  if (!isNgetem) {
    // Show GPS modal
    gpsModal.classList.add("active");
  } else {
    // Stop ngetem
    stopNgetem();
  }
});

btnCancelGPS?.addEventListener("click", () => {
  gpsModal.classList.remove("active");
});

btnAllowGPS?.addEventListener("click", async () => {
  gpsModal.classList.remove("active");

  try {
    // Get current location
    showNotification("Mendapatkan lokasi GPS (lebih akurat)...", "info");

    const landmarkValue = String(landmarkModalInput?.value || "").trim();
    if (landmarkValue) {
      localStorage.setItem(LANDMARK_STORAGE_KEY, landmarkValue);
    } else {
      localStorage.removeItem(LANDMARK_STORAGE_KEY);
    }

    const coords = await getAccurateLocation();
    userLocation = coords;

    // Start ngetem with location
    await startNgetem();
  } catch (error) {
    showNotification(`Error: ${error.message}`, "error");
    console.error("Location error:", error);
  }
});

landmarkModalInput?.addEventListener("input", () => {
  const value = String(landmarkModalInput.value || "").trim();
  if (value) {
    localStorage.setItem(LANDMARK_STORAGE_KEY, value);
  } else {
    localStorage.removeItem(LANDMARK_STORAGE_KEY);
  }
});

function getRiderDisplayNameForShare() {
  const fromProfile = String(localStorage.getItem("riderName") || "").trim();
  if (fromProfile) return fromProfile;

  try {
    const raw =
      localStorage.getItem("riderSession") ||
      sessionStorage.getItem("riderSession");
    if (!raw) return "Raiders";
    const session = JSON.parse(raw);
    return String(session?.name || "Raiders");
  } catch {
    return "Raiders";
  }
}

function publishSharedRiderLocation() {
  if (!userLocation) return;

  const address =
    document.getElementById("currentLocation")?.textContent?.trim() || "";
  const landmark = String(
    localStorage.getItem(LANDMARK_STORAGE_KEY) || "",
  ).trim();

  const riderId = getRiderStableId();

  // Optional metadata (won't break if absent)
  // const company = String(localStorage.getItem("riderCompany") || "").trim(); // Legacy
  const coffee = String(localStorage.getItem("riderCoffee") || "").trim();
  const brand = localStorage.getItem("riderBrand") || "calf";

  const brandNames = {
    calf: "Calf Coffee",
    sejutajiwa: "Ref. Sejuta Jiwa", // "Ref." added to verify update on customer side if needed, or just keep it clean
    jago: "Jago"
  };

  // Use brand name as company if available
  const company = brandNames[brand] || "Calf Coffee";

  // Get menu availability map
  const currentMenu = JSON.parse(localStorage.getItem("menuItems") || "[]");
  const menuAvailability = {};
  const recommendedItems = [];
  currentMenu.forEach((m) => {
    menuAvailability[m.id] = m.available;
    if (m.recommended) recommendedItems.push(m.id);
  });

  const payload = {
    riderId,
    name: getRiderDisplayNameForShare(),
    company,
    brand, // Share the brand code
    coffee,
    coordinates: userLocation,
    address,
    landmark,
    menuAvailability, // Real-time menu status
    recommendedItems, // Real-time recommendations
    isNgetem: Boolean(isNgetem),
    startedAt: ngetemsStartTime ? ngetemsStartTime.getTime() : null,
    updatedAt: Date.now(),
  };

  // Legacy single-rider key (kept for backward compatibility)
  localStorage.setItem(SHARED_RIDER_LOCATION_KEY, JSON.stringify(payload));

  // Multi-rider store
  try {
    const raw = localStorage.getItem(RIDER_LOCATIONS_KEY);
    const store = raw ? JSON.parse(raw) : {};
    if (store && typeof store === "object") {
      store[riderId] = payload;
      localStorage.setItem(RIDER_LOCATIONS_KEY, JSON.stringify(store));
    }
  } catch {
    // ignore
  }
}

function publishSharedRiderLocationThrottled(force = false) {
  if (!isNgetem) return;

  const now = Date.now();
  if (!force && now - lastSharedPublishAt < 4000) return;
  lastSharedPublishAt = now;
  publishSharedRiderLocation();
}

async function startNgetem() {
  isNgetem = true;
  ngetemsStartTime = new Date();
  localStorage.setItem("ngetemStartTime", ngetemsStartTime.toISOString());

  const landmark = localStorage.getItem(LANDMARK_STORAGE_KEY) || "";
  if (currentLandmark) currentLandmark.textContent = landmark || "-";
  if (landmarkModalInput) landmarkModalInput.value = landmark;

  // Start high-accuracy tracking while ngetem is active
  lastGpsAccuracy = Infinity;
  stopLocationWatch();
  startLocationWatch();

  // Update UI
  btnNgetem.innerHTML = '<i data-feather="square"></i><span>Stop Ngetem</span>';
  btnNgetem.classList.add("stop");
  statusBadge.classList.add("active");
  statusBadge.innerHTML =
    '<span class="status-dot"></span><span>Sedang Ngetem</span>';
  statusMessage.textContent = "Kamu sedang ngetem sekarang!";
  statusDetails.style.display = "block";

  // Enable location buttons
  btnRefreshLocation.disabled = false;

  // Add marker to map
  if (userLocation && map) {
    addMarkerToMap(userLocation);

    // Show something detailed immediately
    setLocationDisplay(userLocation, "");

    // Auto-signal customer immediately when ngetem starts
    publishSharedRiderLocationThrottled(true);

    // Get address from coordinates
    const address = await getAddressFromCoordinates(userLocation);
    lastResolvedAddress = String(address || "").trim();
    setLocationDisplay(userLocation, lastResolvedAddress);

    // Re-publish with address filled in
    publishSharedRiderLocationThrottled(true);
  } else {
    // No map available: still show detailed coordinates
    setLocationDisplay(userLocation, "");

    publishSharedRiderLocationThrottled(true);
  }

  // Start duration counter
  updateDuration();
  durationInterval = setInterval(updateDuration, 1000);

  // Set start time
  document.getElementById("startTime").textContent =
    ngetemsStartTime.toLocaleTimeString("id-ID");

  // Re-initialize Feather Icons
  if (typeof feather !== "undefined") {
    feather.replace();
  }

  showNotification(
    "Kamu sudah mulai ngetem! Lokasi otomatis tampil di customer.",
    "success",
  );
}

function stopNgetem() {
  isNgetem = false;

  if (currentLandmark) currentLandmark.textContent = "-";
  if (landmarkModalInput) landmarkModalInput.value = "";
  localStorage.removeItem(LANDMARK_STORAGE_KEY);
  localStorage.removeItem(SHARED_RIDER_LOCATION_KEY);
  localStorage.removeItem("ngetemStartTime");

  // Remove this rider from multi-rider store
  try {
    const riderId = getRiderStableId();
    const raw = localStorage.getItem(RIDER_LOCATIONS_KEY);
    const store = raw ? JSON.parse(raw) : null;
    if (store && typeof store === "object") {
      delete store[riderId];
      localStorage.setItem(RIDER_LOCATIONS_KEY, JSON.stringify(store));
    }
  } catch {
    // ignore
  }

  lastGpsAccuracy = Infinity;

  // Stop tracking when not ngetem
  stopLocationWatch();

  // Clear interval
  if (durationInterval) {
    clearInterval(durationInterval);
    durationInterval = null;
  }

  // Update UI
  btnNgetem.innerHTML =
    '<i data-feather="navigation"></i><span>Mulai Ngetem</span>';
  btnNgetem.classList.remove("stop");
  statusBadge.classList.remove("active");
  statusBadge.innerHTML =
    '<span class="status-dot"></span><span>Tidak Ngetem</span>';
  statusMessage.textContent = "Kamu belum mulai ngetem hari ini";
  statusDetails.style.display = "none";

  // Disable location buttons
  btnRefreshLocation.disabled = true;

  // Remove marker from map
  if (marker) {
    marker.remove();
    marker = null;
  }

  // Re-initialize Feather Icons
  if (typeof feather !== "undefined") {
    feather.replace();
  }

  // Save to history
  saveToHistory();

  showNotification("Ngetem selesai! Semangat besok lagi! 💪", "info");
}

function saveToHistory() {
  if (!ngetemsStartTime) return;

  const endTime = new Date();
  const durationText = document.getElementById("duration").textContent;
  const locationText = document.getElementById("currentLocation").textContent;
  const landmarkText = document.getElementById("currentLandmark").textContent;

  const session = {
    id: "hist_" + Date.now(),
    date: ngetemsStartTime.toLocaleDateString("id-ID", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    }),
    startTime: ngetemsStartTime.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    }),
    endTime: endTime.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    }),
    duration: durationText,
    location: locationText.split(" • ")[0], // Get only address
    landmark: landmarkText !== "-" ? landmarkText : "Tidak ada patokan",
    timestamp: Date.now(),
  };

  ngetemHistory.unshift(session); // Add to beginning
  localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(ngetemHistory));
  renderHistoryList();
}

function renderHistoryList() {
  const historyListEl = document.getElementById("historyList");
  if (!historyListEl) return;

  if (ngetemHistory.length === 0) {
    historyListEl.innerHTML = `
      <div class="empty-state">
        <i data-feather="inbox" class="empty-icon"></i>
        <h3>Belum Ada Riwayat</h3>
        <p>Mulai ngetem untuk melihat riwayat aktivitas kamu di sini</p>
      </div>
    `;
    if (typeof feather !== "undefined") feather.replace();
    return;
  }

  historyListEl.innerHTML = ngetemHistory
    .map(
      (item) => `
    <div class="history-item">
      <div class="history-icon">
        <i data-feather="map-pin"></i>
      </div>
      <div class="history-content">
        <div class="history-title">${item.date}</div>
        <div class="history-meta">
          <span><i data-feather="clock"></i> ${item.startTime} - ${item.endTime}</span>
          <span><i data-feather="map-pin"></i> ${item.location}</span>
          ${item.landmark ? `<span><i data-feather="flag"></i> ${item.landmark}</span>` : ""}
        </div>
      </div>
      <div class="history-duration">${item.duration}</div>
    </div>
  `,
    )
    .join("");

  if (typeof feather !== "undefined") feather.replace();
}

function updateDuration() {
  if (!ngetemsStartTime) return;

  const now = new Date();
  const diff = now - ngetemsStartTime;

  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((diff % (1000 * 60)) / 1000);

  const duration = `${String(hours).padStart(2, "0")}:${String(
    minutes,
  ).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  document.getElementById("duration").textContent = duration;
}

// ===== LOCATION FUNCTIONS =====
btnRefreshLocation?.addEventListener("click", async () => {
  try {
    showNotification("Memperbarui lokasi...", "info");
    const coords = await getCurrentLocation();
    userLocation = coords;

    if (map) {
      addMarkerToMap(coords);
      const address = await getAddressFromCoordinates(coords);
      document.getElementById("currentLocation").textContent = address;
    }

    showNotification("Lokasi diperbarui!", "success");
  } catch (error) {
    showNotification(`Error: ${error.message}`, "error");
  }
});

// NOTE: Location is now auto-published when ngetem starts/moves.

// ===== LOGOUT =====
logoutBtn?.addEventListener("click", () => {
  // Create custom confirmation modal
  const confirmLogout = createConfirmModal(
    "Konfirmasi Keluar",
    "Yakin mau keluar dari akun?",
    "Keluar",
    "Batal",
  );

  confirmLogout.then((confirmed) => {
    if (confirmed) {
      // Show loading notification
      showNotification("Logging out...", "info");

      // Clear all stored data
      localStorage.removeItem("riderLoggedIn");
      localStorage.removeItem("riderSession");
      sessionStorage.removeItem("riderLoggedIn");
      sessionStorage.removeItem("riderSession");

      // Wait a bit for smooth transition
      setTimeout(() => {
        // Redirect to login page
        window.location.href = "login/login.html";
      }, 500);
    }
  });
});

// ===== CREATE CONFIRM MODAL =====
function createConfirmModal(title, message, confirmText, cancelText) {
  return new Promise((resolve) => {
    // Check if modal already exists
    let existingModal = document.getElementById("confirmModal");
    if (existingModal) {
      existingModal.remove();
    }

    // Create modal
    const modal = document.createElement("div");
    modal.id = "confirmModal";
    modal.className = "modal active";
    modal.innerHTML = `
      <div class="modal-content">
        <div class="modal-icon">
          <i data-feather="log-out"></i>
        </div>
        <h3>${title}</h3>
        <p>${message}</p>
        <div class="modal-actions">
          <button class="btn-cancel" id="btnModalCancel">
            <i data-feather="x"></i>
            <span>${cancelText}</span>
          </button>
          <button class="btn-allow" id="btnModalConfirm">
            <i data-feather="check"></i>
            <span>${confirmText}</span>
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    // Re-initialize Feather Icons
    if (typeof feather !== "undefined") {
      feather.replace();
    }

    // Add event listeners
    const btnCancel = document.getElementById("btnModalCancel");
    const btnConfirm = document.getElementById("btnModalConfirm");

    btnCancel.addEventListener("click", () => {
      modal.remove();
      resolve(false);
    });

    btnConfirm.addEventListener("click", () => {
      modal.remove();
      resolve(true);
    });

    // Close on outside click
    modal.addEventListener("click", (e) => {
      if (e.target === modal) {
        modal.remove();
        resolve(false);
      }
    });
  });
}

// ===== NOTIFICATION =====
function showNotification(message, type = "info") {
  // Create notification element
  const notification = document.createElement("div");
  notification.className = `notification notification-${type}`;
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    background: ${type === "success"
      ? "#48c78e"
      : type === "info"
        ? "#3498db"
        : type === "error"
          ? "#ff4757"
          : "#f05253"
    };
    color: white;
    padding: 1rem 1.5rem;
    border-radius: 12px;
    box-shadow: 0 8px 25px rgba(0,0,0,0.2);
    z-index: 10000;
    animation: slideInRight 0.3s ease;
    font-weight: 600;
    max-width: 350px;
  `;
  notification.textContent = message;

  document.body.appendChild(notification);

  // Remove after 3 seconds
  setTimeout(() => {
    notification.style.animation = "slideOutRight 0.3s ease";
    setTimeout(() => notification.remove(), 300);
  }, 3000);
}

// Add animation styles
const style = document.createElement("style");
style.textContent = `
  @keyframes slideInRight {
    from {
      transform: translateX(100%);
      opacity: 0;
    }
    to {
      transform: translateX(0);
      opacity: 1;
    }
  }
  @keyframes slideOutRight {
    from {
      transform: translateX(0);
      opacity: 1;
    }
    to {
      transform: translateX(100%);
      opacity: 0;
    }
  }
`;
