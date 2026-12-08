window.NS_PAGE = true;

(function () {
  const ALLOWED = ["apply.html", "status.html", "admin.html", "index.html"];

  function destination(role) {
    const requested = new URLSearchParams(location.search).get("next");
    if (requested && ALLOWED.indexOf(requested) !== -1) {
      if (role === "admin") return requested === "admin.html" ? requested : "admin.html";
      if (requested !== "admin.html") return requested;
    }
    return role === "admin" ? "admin.html" : "apply.html";
  }

  function showError(message) {
    const banner = document.getElementById("auth-error");
    banner.hidden = !message;
    banner.textContent = message || "";
  }

  function showMode(mode) {
    const signup = mode === "signup";
    document.getElementById("panel-signin").hidden = signup;
    document.getElementById("panel-signup").hidden = !signup;
    document.getElementById("tab-signin").classList.toggle("active", !signup);
    document.getElementById("tab-signup").classList.toggle("active", signup);
    document.getElementById("tab-signin").setAttribute("aria-selected", String(!signup));
    document.getElementById("tab-signup").setAttribute("aria-selected", String(signup));
    showError("");
    if (signup) history.replaceState(null, "", "login.html#signup");
    else history.replaceState(null, "", "login.html" + location.search);
  }

  document.addEventListener("DOMContentLoaded", async function () {
    await NS.ready();
    UI.enhanceNav();
    document.getElementById("demo-account").textContent = "Staff demonstration: " + NS.staffEmail + " · " + NS.staffPassword;

    const current = NS.session();
    if (current) {
      document.getElementById("auth-forms").hidden = true;
      document.getElementById("signed-in").hidden = false;
      document.getElementById("signed-in-text").textContent = current.name + " · " + (current.role === "admin" ? "Admissions staff" : "Student");
      const next = document.getElementById("continue-link");
      next.href = destination(current.role);
      next.textContent = current.role === "admin" ? "Open dashboard" : "Continue application";
      return;
    }

    showMode(location.hash === "#signup" ? "signup" : "signin");
    document.getElementById("tab-signin").addEventListener("click", function () { showMode("signin"); });
    document.getElementById("tab-signup").addEventListener("click", function () { showMode("signup"); });

    document.getElementById("panel-signin").addEventListener("submit", async function (event) {
      event.preventDefault();
      showError("");
      try {
        const user = await NS.signIn({
          email: document.getElementById("signin-email").value,
          password: document.getElementById("signin-password").value
        });
        location.href = destination(user.role);
      } catch (error) {
        showError(error.message);
      }
    });

    document.getElementById("panel-signup").addEventListener("submit", async function (event) {
      event.preventDefault();
      showError("");
      if (document.getElementById("website").value) {
        showError("Account could not be created.");
        return;
      }
      const password = document.getElementById("signup-password").value;
      if (password !== document.getElementById("signup-confirm").value) {
        showError("The passwords do not match.");
        return;
      }
      try {
        await NS.signUp({
          name: document.getElementById("signup-name").value,
          email: document.getElementById("signup-email").value,
          password: password
        });
        location.href = "apply.html";
      } catch (error) {
        showError(error.message);
      }
    });
  });
})();
