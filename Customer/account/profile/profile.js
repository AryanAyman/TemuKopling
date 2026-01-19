(() => {
  const SESSION_KEY = "customerSession";
  const LOGGED_IN_KEY = "customerLoggedIn";
  const ACCOUNTS_KEY = "customerAccounts";

  const DOM = {
    avatarBox: document.getElementById("avatarBox"),
    titleName: document.getElementById("titleName"),
    titleSub: document.getElementById("titleSub"),
    form: document.getElementById("profileForm"),
    name: document.getElementById("profileName"),
    username: document.getElementById("profileUsername"),
    email: document.getElementById("profileEmail"),
    photo: document.getElementById("profilePhoto"),
    logoutBtn: document.getElementById("logoutBtn"),
  };

  function safeJsonParse(raw, fallback) {
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function isLoggedIn() {
    return (
      localStorage.getItem(LOGGED_IN_KEY) === "true" &&
      Boolean(localStorage.getItem(SESSION_KEY))
    );
  }

  function loadSession() {
    return safeJsonParse(localStorage.getItem(SESSION_KEY) || "null", null);
  }

  function saveSession(session) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    localStorage.setItem(LOGGED_IN_KEY, "true");
  }

  function loadAccounts() {
    const parsed = safeJsonParse(
      localStorage.getItem(ACCOUNTS_KEY) || "[]",
      [],
    );
    return Array.isArray(parsed) ? parsed : [];
  }

  function saveAccounts(accounts) {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts || []));
  }

  function getPhotoKey(userId) {
    return `customerProfilePhoto:${String(userId || "").trim()}`;
  }

  function setAvatar(dataUrl) {
    if (!DOM.avatarBox) return;
    DOM.avatarBox.innerHTML = "";
    if (dataUrl) {
      const img = document.createElement("img");
      img.alt = "Foto profile";
      img.src = dataUrl;
      DOM.avatarBox.appendChild(img);
      return;
    }

    const icon = document.createElement("i");
    icon.className = "bx bxs-user";
    icon.style.fontSize = "34px";
    icon.style.opacity = "0.7";
    DOM.avatarBox.appendChild(icon);
  }

  function loadAvatar(userId) {
    const key = getPhotoKey(userId);
    return String(localStorage.getItem(key) || "").trim();
  }

  function saveAvatar(userId, dataUrl) {
    const key = getPhotoKey(userId);
    if (dataUrl) localStorage.setItem(key, dataUrl);
    else localStorage.removeItem(key);
  }

  async function fileToDataUrlResized(file, maxSize = 256, quality = 0.85) {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Gagal membaca file"));
      reader.readAsDataURL(file);
    });

    // If browser doesn't support canvas well, just return raw dataUrl.
    try {
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error("Gagal memuat gambar"));
        i.src = dataUrl;
      });

      const w = img.width;
      const h = img.height;
      if (!w || !h) return dataUrl;

      const scale = Math.min(1, maxSize / Math.max(w, h));
      const tw = Math.max(1, Math.round(w * scale));
      const th = Math.max(1, Math.round(h * scale));

      const canvas = document.createElement("canvas");
      canvas.width = tw;
      canvas.height = th;
      const ctx = canvas.getContext("2d");
      if (!ctx) return dataUrl;

      ctx.drawImage(img, 0, 0, tw, th);
      return canvas.toDataURL("image/jpeg", quality);
    } catch {
      return dataUrl;
    }
  }

  function requireLogin() {
    if (isLoggedIn()) return true;
    const next = encodeURIComponent("../account/profile/profile.html");
    window.location.href = `../login.html?next=${next}`;
    return false;
  }

  function init() {
    if (!requireLogin()) return;

    const session = loadSession();
    if (!session) return;

    const accounts = loadAccounts();
    const account = accounts.find((a) => String(a.id) === String(session.id));

    const username = String(account?.username || session.username || "");
    const email = String(account?.email || "");
    const name = String(account?.name || session.name || username || "");

    if (DOM.titleName) DOM.titleName.textContent = name || "Profile";
    if (DOM.titleSub) DOM.titleSub.textContent = username ? `@${username}` : "";

    if (DOM.name) DOM.name.value = name;
    if (DOM.username) DOM.username.value = username;
    if (DOM.email) DOM.email.value = email;

    setAvatar(loadAvatar(session.id));

    DOM.photo?.addEventListener("change", async () => {
      const file = DOM.photo.files && DOM.photo.files[0];
      if (!file) return;
      const resized = await fileToDataUrlResized(file);
      saveAvatar(session.id, resized);
      setAvatar(resized);
    });

    DOM.logoutBtn?.addEventListener("click", () => {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(LOGGED_IN_KEY);
      window.location.href = "../index.html";
    });

    DOM.form?.addEventListener("submit", (e) => {
      e.preventDefault();
      const nextName = String(DOM.name?.value || "").trim();
      const nextUsername = String(DOM.username?.value || "").trim();

      if (!nextName || !nextUsername) {
        alert("Nama dan username wajib diisi.");
        return;
      }

      // Update account record (nama + username) dengan cek duplikasi username
      const updatedAccounts = loadAccounts();
      const idx = updatedAccounts.findIndex(
        (a) => String(a.id) === String(session.id),
      );
      if (idx >= 0) {
        const isTaken = updatedAccounts.some(
          (a, i) => i !== idx && String(a.username) === nextUsername,
        );
        if (isTaken) {
          alert("Username sudah dipakai, pilih yang lain.");
          return;
        }

        updatedAccounts[idx] = {
          ...updatedAccounts[idx],
          name: nextName,
          username: nextUsername,
        };
        saveAccounts(updatedAccounts);
      }

      // Update session display name & username
      const nextSession = {
        ...session,
        name: nextName,
        username: nextUsername,
      };
      saveSession(nextSession);

      if (DOM.titleName) DOM.titleName.textContent = nextName;
      if (DOM.titleSub)
        DOM.titleSub.textContent = nextUsername ? `@${nextUsername}` : "";

      alert("Profile berhasil disimpan.");
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
