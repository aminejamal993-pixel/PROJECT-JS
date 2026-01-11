/* ==========================================================
   auth.js
   - Login page logic
   - Route guard for index.html
   - Session stored in localStorage
   ========================================================== */

window.Auth = (() => {
  const LS_SESSION = "gb_session_v1";

  function setSession(session) {
    localStorage.setItem(LS_SESSION, JSON.stringify(session));
  }

  function getSession() {
    const raw = localStorage.getItem(LS_SESSION);
    return raw ? JSON.parse(raw) : null;
  }

  function clearSession() {
    localStorage.removeItem(LS_SESSION);
  }

  function isLoggedIn() {
    const s = getSession();
    return !!(s && s.username === "admin" && s.token);
  }

  function requireAuth() {
    if (!isLoggedIn()) {
      window.location.href = "./login.html";
    }
  }

  function login(username, password) {
    // Strict credentials
    if (username === "admin" && password === "admin") {
      setSession({
        username,
        token: "local_" + Date.now(),
        createdAt: new Date().toISOString()
      });
      return true;
    }
    return false;
  }

  function logout() {
    clearSession();
    window.location.href = "./login.html";
  }

  function initLoginPage() {
    // If already logged -> go dashboard
    if (isLoggedIn()) {
      window.location.href = "./index.html#/dashboard";
      return;
    }

    $("#loginForm").on("submit", function (e) {
      e.preventDefault();
      const username = $(this).find("[name='username']").val().trim();
      const password = $(this).find("[name='password']").val().trim();

      const ok = login(username, password);
      $("#loginError").toggleClass("d-none", ok);
      if (ok) window.location.href = "./index.html#/dashboard";
    });
  }

  return {
    getSession,
    isLoggedIn,
    requireAuth,
    initLoginPage,
    logout
  };
})();
