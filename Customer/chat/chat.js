(() => {
  const isLoggedIn =
    localStorage.getItem("customerLoggedIn") === "true" &&
    Boolean(localStorage.getItem("customerSession"));
  if (!isLoggedIn) {
    const next = encodeURIComponent("../chat/chat.html");
    window.location.href = `../account/login.html?next=${next}`;
    return;
  }

  const DOM = {
    riders: document.getElementById("riders"),
    messages: document.getElementById("messages"),
    chatName: document.getElementById("chatName"),
    chatStatus: document.getElementById("chatStatus"),
    chatAvatar: document.getElementById("chatAvatar"),
    composer: document.getElementById("composer"),
    messageInput: document.getElementById("messageInput"),
    sendBtn: document.getElementById("sendBtn"),
    backBtn: document.getElementById("backBtn"),
    riderListEl: document.getElementById("riderList"),
    chatPanel: document.getElementById("chatPanel"),
    search: document.getElementById("search"),
    searchIconBtn: document.getElementById("searchIconBtn"),
  };

  let current = null;
  const STORAGE_KEY = "ksj_chats_v1";
  const RIDER_LOCATIONS_KEY = "ksj_rider_locations_v1";
  const SHARED_RIDER_LOCATION_KEY = "sharedRiderLocation";

  function safeJsonParse(raw, fallback) {
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function coordsOk(coords) {
    return (
      Array.isArray(coords) &&
      coords.length === 2 &&
      Number.isFinite(coords[0]) &&
      Number.isFinite(coords[1])
    );
  }

  function defaultRiderName(id) {
    const clean = String(id || "").trim();
    if (!clean) return "Raiders";
    return `Raiders ${clean}`;
  }

  function normalizeChatsStore(parsed) {
    // Canonical schema:
    // { [riderId]: Array<{from:"customer"|"rider", text:string, ts:number}> }
    if (!parsed || typeof parsed !== "object") return {};

    // Legacy Riders schema: {conversations:{...}}
    if (parsed.conversations && typeof parsed.conversations === "object") {
      // Cannot safely map multiple conversations to rider IDs here.
      return {};
    }

    const out = {};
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
                : fromRaw === "customer" || fromRaw === "rider"
                  ? fromRaw
                  : "customer";
          const text = String(m?.text || "");
          const ts = Number(m?.ts || Date.now());
          return { from, text, ts };
        })
        .filter((m) => m.text.trim());
    });
    return out;
  }

  function loadChats() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      return normalizeChatsStore(parsed);
    } catch {
      return {};
    }
  }

  function saveChats(chats) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(chats || {}));
  }

  function getRidersIndex() {
    const index = new Map();

    // 1) Live riders (currently ngetem)
    try {
      const raw = localStorage.getItem(RIDER_LOCATIONS_KEY);
      const store = raw ? safeJsonParse(raw, null) : null;
      if (store && typeof store === "object") {
        Object.entries(store).forEach(([key, shared]) => {
          const isNgetem = Boolean(shared?.isNgetem);
          const id = String(shared?.riderId || key || "").trim();
          if (!id || !isNgetem) return;

          const name =
            String(shared?.name || "").trim() || defaultRiderName(id);
          const coords = shared?.coordinates;

          index.set(id, {
            id,
            name,
            status: "Online",
            last: "Sedang ngetem",
            coords: coordsOk(coords) ? coords : null,
          });
        });
      }
    } catch {
      // ignore
    }

    // 2) Legacy single rider share (fallback)
    try {
      const raw = localStorage.getItem(SHARED_RIDER_LOCATION_KEY);
      const shared = raw ? safeJsonParse(raw, null) : null;
      const isNgetem = Boolean(shared?.isNgetem);
      const id = String(shared?.riderId || "").trim();
      if (id && isNgetem && !index.has(id)) {
        const name = String(shared?.name || "").trim() || defaultRiderName(id);
        const coords = shared?.coordinates;
        index.set(id, {
          id,
          name,
          status: "Online",
          last: "Sedang ngetem",
          coords: coordsOk(coords) ? coords : null,
        });
      }
    } catch {
      // ignore
    }

    // 3) Riders with existing chat history (even if offline)
    const chats = loadChats();
    Object.keys(chats).forEach((id) => {
      if (!index.has(id)) {
        index.set(id, {
          id,
          name: defaultRiderName(id),
          status: "Offline",
          last: "Mulai chat...",
          coords: null,
        });
      }
    });

    return Array.from(index.values()).sort((a, b) =>
      String(a.name).localeCompare(String(b.name), "id"),
    );
  }

  function initials(name) {
    return name
      .split(" ")
      .map((s) => s[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  }

  function renderRiderList(filter = "") {
    DOM.riders.innerHTML = "";
    const q = filter.trim().toLowerCase();
    const chats = loadChats();
    const riders = getRidersIndex().filter((r) =>
      r.name.toLowerCase().includes(q),
    );

    if (!riders.length) {
      DOM.riders.innerHTML =
        '<li class="rider-item" style="opacity:.75;cursor:default;">Belum ada riders yang ngetem.</li>';
      return;
    }

    riders.forEach((r) => {
      const li = document.createElement("li");
      li.className = "rider-item";
      li.tabIndex = 0;
      li.dataset.id = r.id;
      let lastMsg = r.last;
      if (chats[r.id] && chats[r.id].length) {
        const lm = chats[r.id].slice(-1)[0];
        lastMsg = (lm.from === "customer" ? "Anda: " : "") + lm.text;
      }
      li.innerHTML = `
          <div class="avatar">${initials(r.name)}</div>
          <div class="rider-meta">
            <div class="rider-name">${r.name}</div>
            <div class="rider-last">${lastMsg}</div>
          </div>
        `;
      li.addEventListener("click", () => openChat(r.id));
      li.addEventListener("keypress", (e) => {
        if (e.key === "Enter") openChat(r.id);
      });
      if (current && current.id === r.id) li.classList.add("selected");
      DOM.riders.appendChild(li);
    });
  }

  function setChatStatus(status) {
    const normalized = String(status || "Offline").trim();
    const isOnline = normalized.toLowerCase() === "online";
    DOM.chatStatus.classList.toggle("Online", isOnline);
    DOM.chatStatus.classList.toggle("Offline", !isOnline);
    const span = DOM.chatStatus.querySelector("span");
    if (span) span.textContent = isOnline ? "Online" : "Offline";
  }

  function openChat(id) {
    const riders = getRidersIndex();
    current = riders.find((r) => r.id === id) || {
      id,
      name: defaultRiderName(id),
      status: "Offline",
      last: "Mulai chat...",
      coords: null,
    };

    const chats = loadChats();
    const msgs = chats[id] || [];
    DOM.chatName.textContent = current.name;
    setChatStatus(current.status);
    DOM.chatAvatar.textContent = initials(current.name);

    // highlight selection
    document
      .querySelectorAll(".rider-item")
      .forEach((el) => el.classList.remove("selected"));
    const node = document.querySelector(`.rider-item[data-id="${id}"]`);
    if (node) node.classList.add("selected");

    renderMessages(msgs);

    // enable composer
    DOM.messageInput.disabled = false;
    DOM.sendBtn.disabled = !DOM.messageInput.value.trim();
    DOM.messageInput.placeholder = "Ketik pesan untuk " + current.name + "...";
    DOM.messageInput.focus();

    // Mobile behaviour
    if (window.innerWidth <= 800) {
      DOM.chatPanel.classList.add("open");
      DOM.riderListEl.classList.add("hidden");
    }
  }

  function renderMessages(msgs) {
    DOM.messages.innerHTML = "";
    if (!msgs.length) {
      DOM.messages.innerHTML = `
        <div class="empty">
          <i data-feather="message-square"></i>
          <p>Belum ada pesan. Kirim pesan pertama!</p>
        </div>
      `;
      return;
    }
    msgs.forEach((m) => {
      const div = document.createElement("div");
      div.className = "message " + (m.from === "customer" ? "me" : "them");
      const txt = document.createElement("div");
      txt.className = "text";
      txt.textContent = m.text;
      const ts = document.createElement("span");
      ts.className = "timestamp";
      ts.textContent = new Date(m.ts).toLocaleTimeString();
      div.appendChild(txt);
      div.appendChild(ts);
      DOM.messages.appendChild(div);
    });
    // Wait a tick so sticky composer/paddings are accounted for
    setTimeout(() => {
      DOM.messages.scrollTop = DOM.messages.scrollHeight;
    }, 40);
  }

  function sendMessage(text) {
    if (!current || !text.trim()) return;
    const chats = loadChats();
    chats[current.id] = chats[current.id] || [];
    const msg = { from: "customer", text: text.trim(), ts: Date.now() };
    chats[current.id].push(msg);
    saveChats(chats);
    renderMessages(chats[current.id]);
  }

  DOM.composer.addEventListener("submit", (e) => {
    e.preventDefault();
    sendMessage(DOM.messageInput.value);
    DOM.messageInput.value = "";
    DOM.sendBtn.disabled = true;
    DOM.messageInput.focus();
  });

  // enable/disable send button based on input
  DOM.messageInput.addEventListener("input", (e) => {
    DOM.sendBtn.disabled = !e.target.value.trim();
  });

  // back on mobile
  DOM.backBtn.addEventListener("click", () => {
    DOM.chatPanel.classList.remove("open");
    DOM.riderListEl.classList.remove("hidden");
  });

  // allow escape to close mobile chat
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && DOM.chatPanel.classList.contains("open")) {
      DOM.chatPanel.classList.remove("open");
      DOM.riderListEl.classList.remove("hidden");
    }
  });

  DOM.search.addEventListener("input", (e) => renderRiderList(e.target.value));

  // Search icon -> focus input
  DOM.searchIconBtn?.addEventListener("click", () => DOM.search?.focus());

  // Initialize
  renderRiderList();

  // Live sync with Riders chat via localStorage
  window.addEventListener("storage", (e) => {
    if (
      e.key !== STORAGE_KEY &&
      e.key !== RIDER_LOCATIONS_KEY &&
      e.key !== SHARED_RIDER_LOCATION_KEY
    )
      return;
    renderRiderList(DOM.search?.value || "");
    if (current?.id) {
      const chats = loadChats();
      renderMessages(chats[current.id] || []);
    }
  });

  // Auto-open based on query param: ?rider=r1
  try {
    const qp = new URLSearchParams(window.location.search);
    const openId = qp.get("rider");
    if (openId) setTimeout(() => openChat(openId), 120);
  } catch (e) {
    // ignore
  }

  // Focus search on small devices
  if (window.innerWidth <= 800) DOM.search.focus();

  // Expose for debug
  window.__ksj_chat = { openChat, renderRiderList };
})();
