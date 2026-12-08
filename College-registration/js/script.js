(function () {
  const STATUS_LABELS = {
    draft: "Draft",
    submitted: "Submitted",
    under_review: "Under review",
    documents_requested: "Documents requested",
    accepted: "Accepted",
    waitlisted: "Waitlisted",
    rejected: "Rejected"
  };

  function enhanceNav() {
    const slot = document.getElementById("nav-auth");
    if (!slot || !window.NS) return;
    const current = NS.session();
    slot.replaceChildren();
    if (!current) {
      slot.append(anchor("login.html", "Sign in", "apply"));
      return;
    }
    if (current.role === "admin") {
      slot.append(anchor("admin.html", "Dashboard", "textlink"));
    } else {
      slot.append(anchor("status.html", "My application", "textlink"));
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ghost sm";
    button.textContent = "Sign out";
    button.addEventListener("click", function () {
      NS.signOut();
      location.href = "index.html";
    });
    slot.append(button);
  }

  function anchor(href, text, className) {
    const link = document.createElement("a");
    link.href = href;
    link.className = className;
    link.textContent = text;
    return link;
  }

  function formatWhen(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
  }

  function formatSize(bytes) {
    const size = Number(bytes) || 0;
    if (size < 1024) return size + " B";
    if (size < 1024 * 1024) return (size / 1024).toFixed(1) + " KB";
    return (size / (1024 * 1024)).toFixed(2) + " MB";
  }

  function statusLabel(status) {
    return STATUS_LABELS[status] || "Unknown";
  }

  function guard(role) {
    const current = NS.session();
    const page = location.pathname.split("/").pop() || "index.html";
    if (!current) {
      location.replace("login.html?next=" + encodeURIComponent(page));
      return null;
    }
    if (role && current.role !== role) {
      location.replace(current.role === "admin" ? "admin.html" : "status.html");
      return null;
    }
    return current;
  }

  function bindPrograms() {
    document.querySelectorAll(".program-pick").forEach(function (button) {
      button.addEventListener("click", function () {
        sessionStorage.setItem("northstar.program", button.getAttribute("data-program") || "");
        const current = NS.session();
        location.href = current && current.role === "student" ? "apply.html" : "login.html#signup";
      });
    });
  }

  document.addEventListener("DOMContentLoaded", async function () {
    try {
      await NS.ready();
    } catch (error) {
      const slot = document.getElementById("nav-auth");
      if (slot) slot.textContent = "Accounts are unavailable in this browser.";
      return;
    }
    if (window.NS_PAGE) return;
    enhanceNav();
    bindPrograms();
  });

  window.UI = {
    enhanceNav: enhanceNav,
    formatWhen: formatWhen,
    formatSize: formatSize,
    statusLabel: statusLabel,
    guard: guard
  };
})();
