window.NS_PAGE = true;

(function () {
  let selectedId = "";

  function countsByStatus(list) {
    const counts = { all: 0, awaiting: 0, review: 0, offers: 0 };
    list.forEach(function (item) {
      const status = item.application.status;
      if (status === "draft") return;
      counts.all += 1;
      if (status === "submitted") counts.awaiting += 1;
      if (status === "under_review" || status === "documents_requested") counts.review += 1;
      if (status === "accepted") counts.offers += 1;
    });
    return counts;
  }

  function stat(label, value) {
    const card = document.createElement("div");
    card.className = "stat";
    const strong = document.createElement("strong");
    strong.textContent = String(value);
    const span = document.createElement("span");
    span.textContent = label;
    card.append(strong, span);
    return card;
  }

  function paintStats(list) {
    const counts = countsByStatus(list);
    const row = document.getElementById("stats");
    row.replaceChildren(
      stat("Submitted files", counts.all),
      stat("Awaiting review", counts.awaiting),
      stat("In review", counts.review),
      stat("Offers", counts.offers)
    );
  }

  function matches(item) {
    const query = document.getElementById("search").value.trim().toLowerCase();
    const filter = document.getElementById("filter").value;
    const app = item.application;
    if (filter && app.status !== filter) return false;
    if (!query) return true;
    const haystack = [item.studentName, item.studentEmail, app.applicationNo, app.academic && app.academic.program].join(" ").toLowerCase();
    return haystack.indexOf(query) !== -1;
  }

  function paintTable(list) {
    const body = document.getElementById("rows");
    body.replaceChildren();
    const visible = list.filter(matches);
    document.getElementById("empty").hidden = visible.length !== 0;
    visible.forEach(function (item) {
      const app = item.application;
      const tr = document.createElement("tr");
      if (app.id === selectedId) tr.className = "selected";
      function cell(text) {
        const td = document.createElement("td");
        td.textContent = text || "—";
        return td;
      }
      const open = document.createElement("td");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "linkish";
      button.textContent = app.applicationNo || "Draft";
      button.addEventListener("click", function () {
        selectedId = app.id;
        paintTable(list);
        paintDetail(item);
      });
      open.append(button);
      const status = document.createElement("td");
      const badge = document.createElement("span");
      badge.className = "badge " + app.status;
      badge.textContent = UI.statusLabel(app.status);
      status.append(badge);
      tr.append(
        open,
        cell(item.studentName),
        cell(app.academic && app.academic.program),
        cell(UI.formatWhen(app.updatedAt)),
        status
      );
      body.append(tr);
    });
  }

  function pair(dl, label, value) {
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = value || "—";
    dl.append(dt, dd);
  }

  function paintDetail(item) {
    const root = document.getElementById("detail");
    root.replaceChildren();
    const app = item.application;
    const wrap = document.createElement("div");
    wrap.className = "detail";
    const title = document.createElement("h3");
    title.textContent = (app.applicationNo || "Draft") + " · " + item.studentName;
    wrap.append(title);
    const dl = document.createElement("dl");
    dl.className = "summary";
    const personal = app.personal || {};
    const contact = app.contact || {};
    const guardian = app.guardian || {};
    const academic = app.academic || {};
    pair(dl, "Email", item.studentEmail);
    pair(dl, "Mobile", contact.mobile);
    pair(dl, "City", [contact.city, contact.state, contact.pin].filter(Boolean).join(", "));
    pair(dl, "Guardian", [guardian.guardianName, guardian.guardianPhone].filter(Boolean).join(" · "));
    pair(dl, "Emergency", guardian.sameEmergency ? "Same as guardian" : [guardian.emergencyName, guardian.emergencyPhone].filter(Boolean).join(" · "));
    pair(dl, "Marks", academic.qualification ? academic.qualification + " · " + academic.percentage + "%" : "");
    pair(dl, "Program", [academic.program, academic.campus, academic.intake].filter(Boolean).join(" · "));
    pair(dl, "Documents", item.documents.map(function (doc) {
      return NS.fileRules[doc.docType].label + " (" + doc.fileName + ", " + UI.formatSize(doc.size) + ")";
    }).join("; "));
    wrap.append(dl);

    if (app.status === "draft") {
      const note = document.createElement("p");
      note.className = "note";
      note.textContent = "This student has not submitted the application, so the status cannot be changed yet.";
      wrap.append(note);
    } else {
      const form = document.createElement("form");
      form.className = "formgrid";
      const statusField = document.createElement("div");
      statusField.className = "field";
      const statusLabel = document.createElement("label");
      statusLabel.textContent = "New status";
      statusLabel.htmlFor = "new-status";
      const select = document.createElement("select");
      select.id = "new-status";
      NS.staffStatuses.forEach(function (status) {
        const option = document.createElement("option");
        option.value = status;
        option.textContent = UI.statusLabel(status);
        if (status === app.status) option.selected = true;
        select.append(option);
      });
      statusField.append(statusLabel, select);
      const noteField = document.createElement("div");
      noteField.className = "field";
      const noteLabel = document.createElement("label");
      noteLabel.textContent = "Note for the student";
      noteLabel.htmlFor = "status-note";
      const note = document.createElement("input");
      note.id = "status-note";
      note.maxLength = 500;
      note.placeholder = "Visible on the status tracker";
      noteField.append(noteLabel, note);
      const actions = document.createElement("div");
      actions.className = "field";
      const button = document.createElement("button");
      button.className = "submit";
      button.type = "submit";
      button.textContent = "Update status";
      actions.append(button);
      form.append(statusField, noteField, actions);
      const error = document.createElement("p");
      error.className = "field-error";
      form.append(error);
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        error.textContent = "";
        try {
          NS.setStatus(app.id, select.value, note.value);
          selectedId = app.id;
          render();
        } catch (err) {
          error.textContent = err.message;
        }
      });
      wrap.append(form);
    }
    root.append(wrap);
  }

  function paintSchema() {
    const counts = NS.counts();
    const labels = { users: "users", applications: "applications", documents: "documents", statusEvents: "status_events" };
    const row = document.getElementById("table-counts");
    row.replaceChildren();
    Object.keys(labels).forEach(function (key) {
      row.append(stat(labels[key], counts[key]));
    });
    const schema = document.getElementById("schema");
    schema.replaceChildren();
    NS.model.forEach(function (table) {
      const block = document.createElement("p");
      const name = document.createElement("strong");
      name.textContent = table.name;
      block.append(name, document.createTextNode(" — " + table.purpose + ". Columns: " + table.columns.join(", ") + "."));
      schema.append(block);
    });
  }

  function render() {
    const list = NS.listApplications();
    paintStats(list);
    paintTable(list);
    const selected = list.find(function (item) { return item.application.id === selectedId; });
    if (selected) paintDetail(selected);
    else document.getElementById("detail").replaceChildren();
    paintSchema();
  }

  document.addEventListener("DOMContentLoaded", async function () {
    await NS.ready();
    UI.enhanceNav();
    if (!UI.guard("admin")) return;
    document.getElementById("search").addEventListener("input", render);
    document.getElementById("filter").addEventListener("change", render);
    render();
    paintSchema();
  });
})();
