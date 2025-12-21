(() => {
  // Data riders yang sama dengan tracking.html
  const riders = [
    {
      id: "r1",
      name: "Riders KSJ - Budi",
      status: "Online",
      last: "Siap antar kopi!",
      coords: [106.8229, -6.2088],
    },
    {
      id: "r2",
      name: "Riders KSJ - Andi",
      status: "Online",
      last: "Tersedia untuk pesanan",
      coords: [106.8211, -6.1944],
    },
    {
      id: "r3",
      name: "Riders KSJ - Dewi",
      status: "Online",
      last: "Ready untuk antar",
      coords: [106.8317, -6.2297],
    },
    {
      id: "r4",
      name: "Riders KSJ - Rudi",
      status: "Online",
      last: "Menunggu pesanan",
      coords: [106.8304, -6.2241],
    },
    {
      id: "r5",
      name: "Riders KSJ - Siti",
      status: "Online",
      last: "Siap melayani",
      coords: [106.8282, -6.2181],
    },
  ];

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
  };

  let current = null;
  const STORAGE_KEY = "ksj_chats_v1";

  function loadChats() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    } catch (e) {
      return {};
    }
  }

  function saveChats(chats) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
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
    riders
      .filter((r) => r.name.toLowerCase().includes(q))
      .forEach((r) => {
        const li = document.createElement("li");
        li.className = "rider-item";
        li.tabIndex = 0;
        li.dataset.id = r.id;
        let lastMsg = r.last;
        if (chats[r.id] && chats[r.id].length) {
          const lm = chats[r.id].slice(-1)[0];
          lastMsg = (lm.from === "me" ? "Anda: " : "") + lm.text;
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

  function openChat(id) {
    current = riders.find((r) => r.id === id);
    if (!current) return;

    const chats = loadChats();
    const msgs = chats[id] || [];
    DOM.chatName.textContent = current.name;
    DOM.chatStatus.textContent = current.status;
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
      DOM.messages.innerHTML =
        '<div class="empty">Belum ada pesan. Kirim pesan pertama!</div>';
      return;
    }
    msgs.forEach((m) => {
      const div = document.createElement("div");
      div.className = "message " + (m.from === "me" ? "me" : "them");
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
    const msg = { from: "me", text: text.trim(), ts: Date.now() };
    chats[current.id].push(msg);
    saveChats(chats);
    renderMessages(chats[current.id]);

    // Simulate reply
    setTimeout(() => {
      const replies = [
        "Terima kasih pesanannya! ☕",
        "Baik, saya segera antar! 🚴‍♂️",
        "Pesanan diterima, tunggu sebentar ya! 👍",
        "Siap, sedang menuju lokasi Anda! 📍",
        "Oke, langsung saya proses! ✅",
      ];
      const reply = {
        from: "them",
        text: replies[Math.floor(Math.random() * replies.length)],
        ts: Date.now(),
      };
      const cs = loadChats();
      cs[current.id].push(reply);
      saveChats(cs);
      renderMessages(cs[current.id]);
    }, 800 + Math.random() * 900);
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

  // Initialize
  renderRiderList();

  // Auto-open based on query param: ?rider=r1
  try {
    const qp = new URLSearchParams(window.location.search);
    const openId = qp.get("rider");
    if (openId && riders.find((r) => r.id === openId)) {
      setTimeout(() => openChat(openId), 120);
    }
  } catch (e) {
    // ignore
  }

  // Focus search on small devices
  if (window.innerWidth <= 800) DOM.search.focus();

  // Expose for debug
  window.__ksj_chat = { openChat, renderRiderList };
})();
