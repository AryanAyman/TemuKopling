// ============================================
// RIDERS KSJ - LOGIN SYSTEM
// ============================================

// Demo credentials (nanti ganti dengan real authentication)
const DEMO_CREDENTIALS = [
  { username: "rider1", password: "rider123", name: "Budi Santoso", id: 1 },
  { username: "rider2", password: "rider123", name: "Andi Wijaya", id: 2 },
  { username: "rider3", password: "rider123", name: "Dewi Lestari", id: 3 },
];

document.addEventListener("DOMContentLoaded", () => {
  const loginForm = document.getElementById("loginForm");
  const togglePassword = document.getElementById("togglePassword");
  const passwordInput = document.getElementById("password");

  // Toggle password visibility
  togglePassword.addEventListener("click", () => {
    const type =
      passwordInput.getAttribute("type") === "password" ? "text" : "password";
    passwordInput.setAttribute("type", type);
    togglePassword.textContent = type === "password" ? "👁️" : "🙈";
  });

  // Handle login
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const username = document.getElementById("username").value;
    const password = document.getElementById("password").value;
    const remember = document.getElementById("remember").checked;

    const submitBtn = loginForm.querySelector(".btn-login");
    submitBtn.classList.add("loading");

    // Simulate API call
    setTimeout(() => {
      const user = DEMO_CREDENTIALS.find(
        (u) => u.username === username && u.password === password
      );

      if (user) {
        // Login success
        const sessionData = {
          id: user.id,
          username: user.username,
          name: user.name,
          loginTime: new Date().toISOString(),
        };

        // Save to localStorage
        if (remember) {
          localStorage.setItem("riderSession", JSON.stringify(sessionData));
        } else {
          sessionStorage.setItem("riderSession", JSON.stringify(sessionData));
        }

        // Redirect to dashboard
        window.location.href = "rider-dashboard.html";
      } else {
        // Login failed
        submitBtn.classList.remove("loading");
        showError("Username atau password salah!");
      }
    }, 1000);
  });
});

function showError(message) {
  // Remove existing error
  const existingError = document.querySelector(".error-message");
  if (existingError) {
    existingError.remove();
  }

  // Create error message
  const error = document.createElement("div");
  error.className = "error-message";
  error.textContent = message;
  error.style.cssText = `
        background: #fee;
        color: #c00;
        padding: 12px 16px;
        border-radius: 8px;
        margin-bottom: 16px;
        font-size: 14px;
        font-weight: 600;
        animation: shake 0.5s;
    `;

  const form = document.getElementById("loginForm");
  form.insertBefore(error, form.firstChild);

  // Auto remove after 3 seconds
  setTimeout(() => error.remove(), 3000);
}

// Add shake animation
const style = document.createElement("style");
style.textContent = `
    @keyframes shake {
        0%, 100% { transform: translateX(0); }
        10%, 30%, 50%, 70%, 90% { transform: translateX(-5px); }
        20%, 40%, 60%, 80% { transform: translateX(5px); }
    }
`;
document.head.appendChild(style);

// Check if already logged in
window.addEventListener("load", () => {
  const session =
    localStorage.getItem("riderSession") ||
    sessionStorage.getItem("riderSession");
  if (session) {
    // Already logged in, redirect to dashboard
    window.location.href = "rider-dashboard.html";
  }
});
