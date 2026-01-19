const container = document.querySelector(".container");
const registerBtn = document.querySelector(".register-btn");
const loginBtn = document.querySelector(".login-btn");

const ACCOUNTS_KEY = "customerAccounts";
const SESSION_KEY = "customerSession";
const LOGGED_IN_KEY = "customerLoggedIn";
const PROFILE_PHOTO_PREFIX = "customerProfilePhoto:";

// TODO: set this to your Google OAuth Client ID (Web)
// Example: "1234567890-xxxx.apps.googleusercontent.com"
const GOOGLE_CLIENT_ID = "";

let _googleInited = false;

function loadAccounts() {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveAccounts(accounts) {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts || []));
}

function setSession(sessionData) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(sessionData));
  localStorage.setItem(LOGGED_IN_KEY, "true");
}

function saveProfilePhoto(userId, dataUrlOrHttpUrl) {
  const key = `${PROFILE_PHOTO_PREFIX}${String(userId || "").trim()}`;
  const v = String(dataUrlOrHttpUrl || "").trim();
  if (v) localStorage.setItem(key, v);
  else localStorage.removeItem(key);
}

function base64UrlDecode(str) {
  const s = String(str || "")
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(String(str || "").length / 4) * 4, "=");
  try {
    return decodeURIComponent(
      atob(s)
        .split("")
        .map((c) => `%${("00" + c.charCodeAt(0).toString(16)).slice(-2)}`)
        .join("")
    );
  } catch {
    return "";
  }
}

function decodeJwtPayload(idToken) {
  const parts = String(idToken || "").split(".");
  if (parts.length < 2) return null;
  const json = base64UrlDecode(parts[1]);
  if (!json) return null;
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function upsertGoogleAccount(profile) {
  const sub = String(profile?.sub || "").trim();
  const email = String(profile?.email || "").trim();
  const name = String(profile?.name || "").trim();
  const picture = String(profile?.picture || "").trim();

  if (!sub || !email) {
    showError("Google login gagal: data akun tidak lengkap.");
    return;
  }

  const id = `google:${sub}`;
  const username = email.split("@")[0] || email;

  const accounts = loadAccounts();
  const idx = accounts.findIndex((a) => String(a.id) === id);
  const record = {
    id,
    username,
    email,
    name: name || username,
    provider: "google",
    googleSub: sub,
    updatedAt: new Date().toISOString(),
    createdAt: idx >= 0 ? accounts[idx]?.createdAt : new Date().toISOString(),
  };

  if (idx >= 0) accounts[idx] = { ...accounts[idx], ...record };
  else accounts.push(record);
  saveAccounts(accounts);

  // Save photo for profile page
  if (picture) saveProfilePhoto(id, picture);

  setSession({
    id: record.id,
    username: record.username,
    name: record.name,
    email: record.email,
    provider: "google",
    picture,
    loginTime: new Date().toISOString(),
  });

  window.location.href = getNextUrl();
}

function canUseGoogleLogin() {
  if (window.location.protocol === "file:") {
    showError(
      "Google Login tidak bisa jalan di file://. Jalankan via http:// (misal Live Server atau http://localhost)."
    );
    return false;
  }
  if (!GOOGLE_CLIENT_ID) {
    showError(
      "Google Login belum dikonfigurasi. Isi GOOGLE_CLIENT_ID di Customer/account/login.js (Web client id .apps.googleusercontent.com)."
    );
    return false;
  }
  return true;
}

function revealGisButtons() {
  const ids = ["googleSignInLogin", "googleSignInRegister"];
  ids.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.display = "block";
  });
}

function startGoogleLogin() {
  if (!canUseGoogleLogin()) return;

  // Ensure GIS is initialized/rendered
  const ok = initGoogleSignIn();
  if (!ok) {
    showError("Google Login sedang loading. Tunggu sebentar lalu coba lagi.");
    return;
  }

  // If prompt can't be displayed, user can still click the rendered button.
  revealGisButtons();

  try {
    google.accounts.id.prompt();
  } catch {
    // ignore
  }
}

function initGoogleSignIn() {
  // GIS requires http(s) origin (not file://). If not configured, skip.
  if (_googleInited) return true;
  if (!GOOGLE_CLIENT_ID) return false;
  if (typeof window.google === "undefined" || !google.accounts?.id)
    return false;

  google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    callback: (response) => {
      const payload = decodeJwtPayload(response?.credential);
      if (!payload) {
        showError("Google login gagal: token tidak valid.");
        return;
      }
      upsertGoogleAccount(payload);
    },
    ux_mode: "popup",
    auto_select: false,
  });

  const common = {
    theme: "outline",
    size: "large",
    text: "continue_with",
    shape: "pill",
    width: 280,
  };

  const elLogin = document.getElementById("googleSignInLogin");
  const elRegister = document.getElementById("googleSignInRegister");
  if (elLogin) google.accounts.id.renderButton(elLogin, common);
  if (elRegister) google.accounts.id.renderButton(elRegister, common);

  _googleInited = true;
  return true;
}

function getNextUrl() {
  try {
    const qp = new URLSearchParams(window.location.search);
    const next = String(qp.get("next") || "").trim();
    if (next) return next;
  } catch {
    // ignore
  }
  return "../index.html";
}

function isLoggedIn() {
  return (
    localStorage.getItem(LOGGED_IN_KEY) === "true" &&
    Boolean(localStorage.getItem(SESSION_KEY))
  );
}

function showError(msg) {
  alert(msg);
}

registerBtn?.addEventListener("click", () => {
  container?.classList.add("active");
});

loginBtn?.addEventListener("click", () => {
  container?.classList.remove("active");
});

document.addEventListener("DOMContentLoaded", () => {
  // If already logged in, go directly
  if (isLoggedIn()) {
    window.location.href = getNextUrl();
    return;
  }

  const loginForm = document.getElementById("customerLoginForm");
  const registerForm = document.getElementById("customerRegisterForm");

  const googleBtnLogin = document.getElementById("googleBtnLogin");
  const googleBtnRegister = document.getElementById("googleBtnRegister");
  googleBtnLogin?.addEventListener("click", startGoogleLogin);
  googleBtnRegister?.addEventListener("click", startGoogleLogin);

  // Google sign-in button
  initGoogleSignIn();
  // GIS script may load after DOMContentLoaded; retry briefly.
  let tries = 0;
  const timer = setInterval(() => {
    tries += 1;
    if (initGoogleSignIn() || tries >= 25) clearInterval(timer);
  }, 200);

  loginForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const username = String(
      document.getElementById("loginUsername")?.value || ""
    ).trim();
    const password = String(
      document.getElementById("loginPassword")?.value || ""
    );

    if (!username || !password) {
      showError("Username dan password wajib diisi.");
      return;
    }

    const accounts = loadAccounts();
    const user = accounts.find(
      (a) => a.username === username && a.password === password
    );
    if (!user) {
      showError("Akun tidak ditemukan atau password salah.");
      return;
    }

    setSession({
      id: user.id,
      username: user.username,
      name: user.name || user.username,
      loginTime: new Date().toISOString(),
    });

    window.location.href = getNextUrl();
  });

  registerForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const username = String(
      document.getElementById("registerUsername")?.value || ""
    ).trim();
    const email = String(
      document.getElementById("registerEmail")?.value || ""
    ).trim();
    const password = String(
      document.getElementById("registerPassword")?.value || ""
    );

    if (!username || !email || !password) {
      showError("Username, email, dan password wajib diisi.");
      return;
    }

    const accounts = loadAccounts();
    if (accounts.some((a) => a.username === username)) {
      showError("Username sudah terdaftar.");
      return;
    }

    const id =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `c-${Date.now()}-${Math.random().toString(16).slice(2)}`;

    const newUser = {
      id,
      username,
      email,
      password,
      name: username,
      createdAt: new Date().toISOString(),
    };
    accounts.push(newUser);
    saveAccounts(accounts);

    setSession({
      id: newUser.id,
      username: newUser.username,
      name: newUser.name,
      loginTime: new Date().toISOString(),
    });

    window.location.href = getNextUrl();
  });
});
