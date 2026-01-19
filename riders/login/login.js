// ============================================
// RIDERS KSJ - LOGIN & REGISTRATION (FRONTEND DEMO)
// ============================================

// Ganti nomor admin ini sesuai kebutuhan (format: 628xxxx)
const ADMIN_WHATSAPP_NUMBER = "628xxxxxxxxxx";

// Kode verifikasi yang dibuat admin (demo). Bisa ditambah/diubah.
// Alternatif: simpan daftar kode ini di localStorage via halaman admin.
const VALID_VERIFICATION_CODES = ["KSJ-RIDER-2026"];

// Demo credentials (bisa dipakai untuk testing)
const DEMO_CREDENTIALS = [
  { username: "rider1", password: "rider123", name: "Budi Santoso", id: 1 },
  { username: "rider2", password: "rider123", name: "Andi Wijaya", id: 2 },
  { username: "rider3", password: "rider123", name: "Dewi Lestari", id: 3 },
];

// Dummy login mode (frontend-only). Jika true: username/password apa pun akan bisa masuk.
const ENABLE_DUMMY_LOGIN = true;

function getStoredAccounts() {
  try {
    return JSON.parse(localStorage.getItem("riderAccounts") || "[]");
  } catch {
    return [];
  }
}

function setSession(sessionData, remember) {
  const payload = JSON.stringify(sessionData);
  if (remember) {
    localStorage.setItem("riderSession", payload);
    localStorage.setItem("riderLoggedIn", "true");
    sessionStorage.removeItem("riderSession");
    sessionStorage.removeItem("riderLoggedIn");
  } else {
    sessionStorage.setItem("riderSession", payload);
    sessionStorage.setItem("riderLoggedIn", "true");
    localStorage.removeItem("riderSession");
    localStorage.removeItem("riderLoggedIn");
  }
}

function getSession() {
  const session =
    localStorage.getItem("riderSession") ||
    sessionStorage.getItem("riderSession");
  const loggedIn =
    localStorage.getItem("riderLoggedIn") ||
    sessionStorage.getItem("riderLoggedIn");
  return { session, loggedIn };
}

function openAdminWhatsApp() {
  if (!ADMIN_WHATSAPP_NUMBER || ADMIN_WHATSAPP_NUMBER.includes("x")) {
    alert(
      "Nomor WhatsApp admin belum diset. Ubah ADMIN_WHATSAPP_NUMBER di riders/login/login.js"
    );
    return;
  }
  const text = encodeURIComponent(
    "Halo Admin KSJ, saya ingin daftar sebagai Riders. Mohon berikan kode verifikasi (pendaftaran resmi)."
  );
  window.open(`https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${text}`, "_blank");
}

function showInlineError(formEl, message) {
  const existing = formEl.querySelector(".error-message");
  if (existing) existing.remove();

  const error = document.createElement("div");
  error.className = "error-message";
  error.textContent = message;
  formEl.insertBefore(error, formEl.firstChild);
}

document.addEventListener("DOMContentLoaded", () => {
  const container = document.querySelector(".container");
  const registerBtn = document.querySelector(".register-btn");
  const loginBtn = document.querySelector(".login-btn");

  // Toggle panel
  registerBtn?.addEventListener("click", () =>
    container?.classList.add("active")
  );
  loginBtn?.addEventListener("click", () =>
    container?.classList.remove("active")
  );

  // If already logged in -> go dashboard
  const { session, loggedIn } = getSession();
  if (session && loggedIn === "true") {
    window.location.href = "../rider.html";
    return;
  }

  // Admin contact links
  document
    .getElementById("contactAdminLink")
    ?.addEventListener("click", (e) => {
      e.preventDefault();
      openAdminWhatsApp();
    });
  document
    .getElementById("contactAdminLink2")
    ?.addEventListener("click", (e) => {
      e.preventDefault();
      openAdminWhatsApp();
    });

  // Login
  const loginForm = document.getElementById("loginForm");
  loginForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const username = document.getElementById("loginUsername")?.value?.trim();
    const password = document.getElementById("loginPassword")?.value;

    if (!username || !password) {
      showInlineError(loginForm, "Username dan password wajib diisi.");
      return;
    }

    let user = null;
    if (!ENABLE_DUMMY_LOGIN) {
      const accounts = getStoredAccounts();
      const allUsers = [
        ...DEMO_CREDENTIALS,
        ...accounts.map((a, idx) => ({
          username: a.username,
          password: a.password,
          name: a.name || a.username,
          id: a.id || 1000 + idx,
        })),
      ];

      user = allUsers.find(
        (u) => u.username === username && u.password === password
      );
      if (!user) {
        showInlineError(loginForm, "Username atau password salah.");
        return;
      }
    } else {
      // Dummy login: pakai nama/id dari DEMO_CREDENTIALS kalau username-nya cocok,
      // kalau tidak, buat session sederhana.
      const demo = DEMO_CREDENTIALS.find((u) => u.username === username);
      user = demo || {
        id: Date.now(),
        username,
        name: username,
      };
    }

    setSession(
      {
        id: user.id,
        username: user.username,
        name: user.name,
        loginTime: new Date().toISOString(),
      },
      true
    );

    window.location.href = "../rider.html";
  });

  // Register (code-gated)
  const registerForm = document.getElementById("registerForm");
  registerForm?.addEventListener("submit", (e) => {
    e.preventDefault();

    const code = document.getElementById("registerCode")?.value?.trim();
    const username = document.getElementById("registerUsername")?.value?.trim();
    const email = document.getElementById("registerEmail")?.value?.trim();
    const password = document.getElementById("registerPassword")?.value;

    if (!code || !username || !email || !password) {
      showInlineError(
        registerForm,
        "Semua field wajib diisi (termasuk kode verifikasi). "
      );
      return;
    }

    const codesFromStorage = (() => {
      try {
        return JSON.parse(
          localStorage.getItem("riderVerificationCodes") || "[]"
        );
      } catch {
        return [];
      }
    })();

    const isCodeValid = [
      ...VALID_VERIFICATION_CODES,
      ...codesFromStorage,
    ].includes(code);
    if (!isCodeValid) {
      showInlineError(
        registerForm,
        "Kode verifikasi tidak valid. Silakan hubungi admin via WhatsApp untuk mendapatkan kode resmi."
      );
      return;
    }

    const accounts = getStoredAccounts();
    const exists =
      accounts.some((a) => a.username === username) ||
      DEMO_CREDENTIALS.some((a) => a.username === username);
    if (exists) {
      showInlineError(registerForm, "Username sudah terdaftar.");
      return;
    }

    accounts.push({
      id: Date.now(),
      username,
      email,
      password,
      name: username,
      createdAt: new Date().toISOString(),
    });
    localStorage.setItem("riderAccounts", JSON.stringify(accounts));

    alert("Registrasi berhasil. Silakan login menggunakan akun Anda.");
    container?.classList.remove("active");
    registerForm.reset();
  });
});
