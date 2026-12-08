window.NS_PAGE = true;

(function () {
  function trackerIndex(status) {
    if (status === "submitted") return 0;
    if (status === "under_review" || status === "documents_requested") return 1;
    if (status === "accepted" || status === "waitlisted" || status === "rejected") return 2;
    return -1;
  }

  function addPair(dl, label, value) {
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = value || "—";
    dl.append(dt, dd);
  }

  document.addEventListener("DOMContentLoaded", async function () {
    await NS.ready();
    UI.enhanceNav();
    const current = UI.guard("student");
    if (!current) return;
    const bundle = NS.myApplication();
    const app = bundle.application;
    const body = document.getElementById("status-body");
    const lead = document.getElementById("status-lead");

    if (app.status === "draft") {
      lead.textContent = "You have a draft. Submit it when every required section and document is complete.";
      const link = document.createElement("a");
      link.className = "apply";
      link.href = "apply.html";
      link.textContent = "Continue registration";
      body.append(link);
      return;
    }

    lead.textContent = app.applicationNo + " · " + [app.personal.firstName, app.personal.lastName].filter(Boolean).join(" ");
    const badge = document.createElement("span");
    badge.className = "badge " + app.status;
    badge.textContent = UI.statusLabel(app.status);
    body.append(badge);

    const track = document.createElement("ol");
    track.className = "track";
    const labels = ["Submitted", app.status === "documents_requested" ? "Documents requested" : "Under review", "Decision"];
    const currentIndex = trackerIndex(app.status);
    labels.forEach(function (label, index) {
      const item = document.createElement("li");
      item.textContent = label;
	//adding here
      //if (index < currentIndex) item.className = "done";
      //if (index === currentIndex) item.className = "current";
	const isFinalDecision = app.status === "accepted" || app.status === "rejected";

	if (index < currentIndex || (index === currentIndex && isFinalDecision)) {
  	item.className = "done";
	} else if (index === currentIndex) {
  	item.className = "current";
	}
      track.append(item);
    });
    body.append(track);

    if (app.status === "documents_requested") {
      const note = document.createElement("div");
      note.className = "banner warn";
      note.textContent = "Admissions needs an updated document. Replace the file and resubmit.";
      const link = document.createElement("a");
      link.className = "apply";
      link.href = "apply.html";
      link.textContent = "Update documents";
      link.style.marginLeft = "12px";
      note.append(link);
      body.append(note);
    }

    const heading = document.createElement("h3");
    heading.className = "group";
    heading.textContent = "History";
    body.append(heading);
    const timeline = document.createElement("ol");
    timeline.className = "timeline";
    const events = bundle.events.slice().sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    if (!events.length) {
      const item = document.createElement("li");
      item.textContent = "No updates yet.";
      timeline.append(item);
    }
    events.forEach(function (event) {
      const item = document.createElement("li");
      const title = document.createElement("strong");
      title.textContent = UI.statusLabel(event.status);
      const meta = document.createElement("span");
      meta.textContent = UI.formatWhen(event.at) + " · " + event.actorName;
      const note = document.createElement("div");
      note.textContent = event.note;
      item.append(title, meta, note);
      timeline.append(item);
    });
    body.append(timeline);

    const summaryTitle = document.createElement("h3");
    summaryTitle.className = "group";
    summaryTitle.textContent = "Submitted details";
    body.append(summaryTitle);
    const dl = document.createElement("dl");
    dl.className = "summary";
    addPair(dl, "Program", app.academic.program);
    addPair(dl, "Second preference", app.academic.program2);
    addPair(dl, "Campus", app.academic.campus);
    addPair(dl, "Intake", app.academic.intake);
    addPair(dl, "Submitted", UI.formatWhen(app.submittedAt));
    addPair(dl, "Documents", bundle.documents.map(function (doc) { return doc.fileName; }).join(", "));
    body.append(dl);
  });
})();
