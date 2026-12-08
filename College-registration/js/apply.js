window.NS_PAGE = true;

(function () {
  const STEPS = [
    { id: "personal", title: "Personal" },
    { id: "contact", title: "Contact" },
    { id: "guardian", title: "Family" },
    { id: "academic", title: "Academics" },
    { id: "addons", title: "Campus" },
    { id: "documents", title: "Documents" },
    { id: "consent", title: "Declaration" },
    { id: "review", title: "Review" }
  ];

  const STEP_FIELDS = [
    ["firstName", "middleName", "lastName", "dob", "gender", "bloodGroup", "nationality", "category"],
    ["mobile", "altPhone", "address1", "address2", "city", "state", "pin", "country"],
    ["guardianName", "guardianRelation", "guardianOccupation", "guardianPhone", "guardianEmail", "emergencyName", "emergencyRelation", "emergencyPhone"],
    ["qualification", "board", "institution", "passYear", "percentage", "stream", "program", "program2", "intake", "campus"],
    ["hostel", "transport", "activities"],
    ["photo", "idProof", "marksheet", "signature"],
    ["declare", "privacy", "signatureName"],
    []
  ];

  const HOSTEL = { no: "No hostel", shared: "Yes — shared room", single: "Yes — single room" };
  const TRANSPORT = { none: "No transport", central: "Route 1 — Central", airport: "Route 2 — Airport", harbour: "Route 3 — Harbour" };
  const ACTIVITY = { sports: "Sports", arts: "Arts", nss: "NSS", coding: "Coding club" };
  const DOC_IDS = ["photo", "idProof", "marksheet", "signature"];

  let step = 0;
  let mode = "draft";
  let bundle = null;
  let toastTimer = 0;
  let painted = false;

  function val(id) {
    return document.getElementById(id).value;
  }

  function collect() {
    return {
      personal: {
        firstName: val("firstName"),
        middleName: val("middleName"),
        lastName: val("lastName"),
        dob: val("dob"),
        gender: val("gender"),
        bloodGroup: val("bloodGroup"),
        nationality: val("nationality"),
        category: val("category")
      },
      contact: {
        mobile: val("mobile"),
        altPhone: val("altPhone"),
        address1: val("address1"),
        address2: val("address2"),
        city: val("city"),
        state: val("state"),
        pin: val("pin"),
        country: val("country")
      },
      guardian: {
        guardianName: val("guardianName"),
        guardianRelation: val("guardianRelation"),
        guardianOccupation: val("guardianOccupation"),
        guardianPhone: val("guardianPhone"),
        guardianEmail: val("guardianEmail"),
        sameEmergency: document.getElementById("sameEmergency").checked,
        emergencyName: val("emergencyName"),
        emergencyRelation: val("emergencyRelation"),
        emergencyPhone: val("emergencyPhone")
      },
      academic: {
        qualification: val("qualification"),
        board: val("board"),
        institution: val("institution"),
        passYear: val("passYear"),
        percentage: val("percentage"),
        stream: val("stream"),
        program: val("program"),
        program2: val("program2"),
        intake: val("intake"),
        campus: val("campus")
      },
      addons: {
        hostel: val("hostel"),
        transport: val("transport"),
        scholarship: document.getElementById("scholarship").checked,
        activities: ["sports", "arts", "nss", "coding"].filter(function (id) {
          return document.getElementById("act-" + id).checked;
        })
      },
      consent: {
        declare: document.getElementById("declare").checked,
        privacy: document.getElementById("privacy").checked,
        updates: document.getElementById("updates").checked,
        signatureName: val("signatureName")
      }
    };
  }

  function setValue(id, value) {
    const field = document.getElementById(id);
    if (field && value != null) field.value = value;
  }

  function fill(app, email) {
    const personal = app.personal || {};
    const contact = app.contact || {};
    const guardian = app.guardian || {};
    const academic = app.academic || {};
    const addons = app.addons || {};
    const consent = app.consent || {};
    ["firstName", "middleName", "lastName", "dob", "gender", "bloodGroup", "nationality", "category"].forEach(function (id) {
      if (personal[id]) setValue(id, personal[id]);
    });
    if (!personal.nationality) setValue("nationality", "India");
    setValue("email", email);
    ["mobile", "altPhone", "address1", "address2", "city", "state", "pin"].forEach(function (id) {
      if (contact[id]) setValue(id, contact[id]);
    });
    setValue("country", contact.country || "India");
    ["guardianName", "guardianRelation", "guardianOccupation", "guardianPhone", "guardianEmail", "emergencyName", "emergencyRelation", "emergencyPhone"].forEach(function (id) {
      if (guardian[id]) setValue(id, guardian[id]);
    });
    document.getElementById("sameEmergency").checked = Boolean(guardian.sameEmergency);
    ["qualification", "board", "institution", "passYear", "percentage", "stream", "program", "program2", "intake", "campus"].forEach(function (id) {
      if (academic[id]) setValue(id, academic[id]);
    });
    if (!academic.program) {
      const preferred = sessionStorage.getItem("northstar.program");
      if (preferred && NS.choices.program.indexOf(preferred) !== -1) setValue("program", preferred);
    }
    if (addons.hostel) setValue("hostel", addons.hostel);
    if (addons.transport) setValue("transport", addons.transport);
    document.getElementById("scholarship").checked = Boolean(addons.scholarship);
    (addons.activities || []).forEach(function (id) {
      const box = document.getElementById("act-" + id);
      if (box) box.checked = true;
    });
    document.getElementById("declare").checked = Boolean(consent.declare);
    document.getElementById("privacy").checked = Boolean(consent.privacy);
    document.getElementById("updates").checked = Boolean(consent.updates);
    if (consent.signatureName) setValue("signatureName", consent.signatureName);
    syncEmergency();
    showDocuments();
    updatePercentageHint();
  }

  function showDocuments() {
    DOC_IDS.forEach(function (id) {
      const record = bundle.documents.find(function (doc) { return doc.docType === id; });
      document.getElementById(id + "-meta").textContent = record ? record.fileName + " · " + UI.formatSize(record.size) + " · checked" : "";
    });
  }

  function syncEmergency() {
    const same = document.getElementById("sameEmergency").checked;
    ["emergencyName", "emergencyRelation", "emergencyPhone"].forEach(function (id) {
      document.getElementById(id).disabled = same;
    });
    if (same) {
      setValue("emergencyName", val("guardianName"));
      setValue("emergencyRelation", val("guardianRelation"));
      setValue("emergencyPhone", val("guardianPhone"));
    }
  }

  function clearFields(ids) {
    ids.forEach(function (id) {
      const input = document.getElementById(id);
      const slot = document.getElementById(id + "-error");
      if (input) input.classList.remove("invalid");
      if (slot) slot.textContent = "";
    });
  }

  function applyProblems(map) {
    const ids = Object.keys(map);
    ids.forEach(function (id) {
      const input = document.getElementById(id);
      const slot = document.getElementById(id + "-error");
      if (input) input.classList.add("invalid");
      if (slot) slot.textContent = map[id];
    });
    if (ids.length) {
      const field = document.getElementById(ids[0]);
      if (field && !field.disabled && field.focus) field.focus();
    }
    return ids.length === 0;
  }

  function setBanner(message) {
    const banner = document.getElementById("step-error");
    banner.hidden = !message;
    banner.textContent = message || "";
  }

  function toast(message) {
    const el = document.getElementById("toast");
    el.hidden = false;
    el.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2400);
  }

  function documentProblems() {
    const errors = {};
    DOC_IDS.forEach(function (id) {
      const found = bundle.documents.some(function (doc) { return doc.docType === id; });
      if (!found) errors[id] = "Upload your " + NS.fileRules[id].label.toLowerCase() + ".";
    });
    return errors;
  }

  function problemsFor(index) {
    if (STEPS[index].id === "documents") return documentProblems();
    if (STEPS[index].id === "review") return {};
    return NS.sectionProblems(STEPS[index].id, collect());
  }

  function stepOf(fieldId) {
    for (let i = 0; i < STEP_FIELDS.length; i++) {
      if (STEP_FIELDS[i].indexOf(fieldId) !== -1) return i;
    }
    return step;
  }

  function updatePercentageHint() {
    const hint = document.getElementById("percentage-hint");
    const number = Number(val("percentage"));
    hint.textContent = val("percentage") && number < 50 ? "Most programs list 50% as a guide. You can still submit." : "";
  }

  function line(label, value) {
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = value || "—";
    return [dt, dd];
  }

  function renderReview() {
    const data = collect();
    const review = document.getElementById("review");
    review.replaceChildren();
    const personal = data.personal;
    const name = [personal.firstName, personal.middleName, personal.lastName].filter(Boolean).join(" ");
    const contact = data.contact;
    const address = [contact.address1, contact.address2, contact.city, contact.state, contact.pin, contact.country].filter(Boolean).join(", ");
    const guardian = data.guardian;
    const academic = data.academic;
    const addons = data.addons;
    const activities = addons.activities.map(function (id) { return ACTIVITY[id] || id; }).join(", ");
    const docs = DOC_IDS.map(function (id) {
      const record = bundle.documents.find(function (doc) { return doc.docType === id; });
      return NS.fileRules[id].label + ": " + (record ? record.fileName : "Missing");
    }).join("; ");

    function addSection(title, pairs) {
      const heading = document.createElement("h3");
      heading.textContent = title;
      review.append(heading);
      pairs.forEach(function (pair) {
        line(pair[0], pair[1]).forEach(function (node) { review.append(node); });
      });
    }

    addSection("Personal", [
      ["Name", name],
      ["Date of birth", personal.dob],
      ["Gender", personal.gender],
      ["Blood group", personal.bloodGroup],
      ["Nationality", personal.nationality],
      ["Category", personal.category]
    ]);
    addSection("Contact", [
      ["Email", val("email")],
      ["Mobile", contact.mobile],
      ["Alternate", contact.altPhone],
      ["Address", address]
    ]);
    addSection("Family", [
      ["Parent or guardian", guardian.guardianName + (guardian.guardianRelation ? " (" + guardian.guardianRelation + ")" : "")],
      ["Occupation", guardian.guardianOccupation],
      ["Guardian mobile", guardian.guardianPhone],
      ["Emergency", guardian.sameEmergency ? "Same as parent or guardian" : guardian.emergencyName + " (" + guardian.emergencyRelation + ") " + guardian.emergencyPhone]
    ]);
    addSection("Academics", [
      ["Qualification", academic.qualification + (academic.stream ? " · " + academic.stream : "")],
      ["Institution", academic.institution],
      ["Board", academic.board],
      ["Year and marks", (academic.passYear || "—") + " · " + (academic.percentage || "—") + "%"],
      ["Program", academic.program],
      ["Second preference", academic.program2],
      ["Intake", academic.intake],
      ["Campus", academic.campus]
    ]);
    addSection("Campus", [
      ["Hostel", HOSTEL[addons.hostel] || ""],
      ["Transport", TRANSPORT[addons.transport] || ""],
      ["Scholarship", addons.scholarship ? "Yes" : "No"],
      ["Activities", activities]
    ]);
    addSection("Documents", [["Files", docs]]);
    addSection("Declaration", [
      ["Accuracy", data.consent.declare ? "Confirmed" : "Not confirmed"],
      ["Privacy consent", data.consent.privacy ? "Confirmed" : "Not confirmed"],
      ["Signature", data.consent.signatureName]
    ]);
  }

  function paint() {
    document.querySelectorAll(".panel").forEach(function (panel, index) {
      panel.hidden = index !== step;
    });
    document.getElementById("step-count").textContent = "Step " + (step + 1) + " of " + STEPS.length + " · " + STEPS[step].title;
    document.querySelectorAll("#wizard-steps button").forEach(function (button, index) {
      button.classList.toggle("current", index === step);
      button.classList.toggle("done", index < step);
      button.disabled = mode !== "draft" || index > step;
    });
    document.getElementById("back").hidden = step === 0 || mode !== "draft";
    document.getElementById("save").hidden = mode !== "draft";
    const next = document.getElementById("next");
    if (mode === "documents") next.textContent = "Resubmit documents";
    else next.textContent = step === STEPS.length - 1 ? "Submit application" : "Continue";
    if (STEPS[step].id === "review") renderReview();
    const panel = document.querySelectorAll(".panel")[step];
    const focusable = panel.querySelector("input:not([readonly]):not(:disabled), select, textarea");
    if (painted && focusable) focusable.focus({ preventScroll: true });
    if (painted) window.scrollTo({ top: 0, behavior: "smooth" });
    painted = true;
  }

  function saveDraft() {
    bundle = NS.saveDraft(collect(), step);
    toast("Draft saved");
  }

  async function onNext() {
    setBanner("");
    if (mode === "documents") {
      clearFields(STEP_FIELDS[5]);
      if (!applyProblems(documentProblems())) {
        setBanner("Upload every required document before resubmitting.");
        return;
      }
      try {
        bundle = NS.resubmitDocuments();
        location.href = "status.html";
      } catch (error) {
        if (error.fields) applyProblems(error.fields);
        setBanner(error.message);
      }
      return;
    }

    if (step < STEPS.length - 1) {
      clearFields(STEP_FIELDS[step]);
      const problems = problemsFor(step);
      if (!applyProblems(problems)) {
        setBanner("Fix the highlighted fields to continue.");
        return;
      }
      try {
        bundle = NS.saveDraft(collect(), step + 1);
      } catch (error) {
        setBanner(error.message);
        return;
      }
      step += 1;
      paint();
      return;
    }

    try {
      bundle = NS.submitApplication(collect());
      location.href = "status.html";
    } catch (error) {
      if (error.fields) {
        clearFields([].concat.apply([], STEP_FIELDS));
        const first = Object.keys(error.fields)[0];
        step = stepOf(first);
        paint();
        applyProblems(error.fields);
      }
      setBanner(error.message);
    }
  }

  document.addEventListener("DOMContentLoaded", async function () {
    await NS.ready();
    UI.enhanceNav();
    const current = UI.guard("student");
    if (!current) return;
    bundle = NS.myApplication();
    const status = bundle.application.status;
    if (status !== "draft" && status !== "documents_requested") {
      document.getElementById("locked").hidden = false;
      document.getElementById("locked-text").textContent = (bundle.application.applicationNo || "Your application") + " is " + UI.statusLabel(status).toLowerCase() + ". Open the status page to follow the review.";
      return;
    }

    mode = status === "documents_requested" ? "documents" : "draft";
    document.getElementById("wizard-card").hidden = false;
    const list = document.getElementById("wizard-steps");
    STEPS.forEach(function (item, index) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = (index + 1) + " " + item.title;
      button.addEventListener("click", function () {
        if (mode !== "draft" || index > step) return;
        try {
          bundle = NS.saveDraft(collect(), index);
        } catch (error) {
          setBanner(error.message);
          return;
        }
        step = index;
        setBanner("");
        paint();
      });
      list.append(button);
    });

    const today = new Date();
    const maxDob = new Date(today.getFullYear() - 16, today.getMonth(), today.getDate());
    const minDob = new Date(today.getFullYear() - 80, today.getMonth(), today.getDate());
    const dob = document.getElementById("dob");
    dob.max = maxDob.toISOString().slice(0, 10);
    dob.min = minDob.toISOString().slice(0, 10);
    fill(bundle.application, current.email);

    if (mode === "documents") {
      step = 5;
      list.hidden = true;
      const note = document.getElementById("mode-note");
      note.hidden = false;
      note.textContent = "Admissions asked for documents on " + (bundle.application.applicationNo || "your application") + ". Replace any file that needs a new copy, then resubmit.";
    } else {
      step = Math.max(0, Math.min(STEPS.length - 1, Number(bundle.application.lastStep) || 0));
    }

    document.getElementById("sameEmergency").addEventListener("change", syncEmergency);
    ["guardianName", "guardianRelation", "guardianPhone"].forEach(function (id) {
      document.getElementById(id).addEventListener("input", syncEmergency);
      document.getElementById(id).addEventListener("change", syncEmergency);
    });
    document.getElementById("percentage").addEventListener("input", updatePercentageHint);
    document.getElementById("wizard").addEventListener("submit", function (event) {
      event.preventDefault();
      onNext();
    });
    document.getElementById("next").addEventListener("click", onNext);
    document.getElementById("back").addEventListener("click", function () {
      if (step === 0) return;
      try {
        bundle = NS.saveDraft(collect(), step - 1);
      } catch (error) {
        setBanner(error.message);
        return;
      }
      setBanner("");
      step -= 1;
      paint();
    });
    document.getElementById("save").addEventListener("click", function () {
      try {
        saveDraft();
        setBanner("");
      } catch (error) {
        setBanner(error.message);
      }
    });
    document.querySelectorAll("input[data-doc]").forEach(function (input) {
      input.addEventListener("change", function () {
        const file = input.files && input.files[0];
        if (!file) return;
        try {
          NS.saveDocument(input.dataset.doc, file);
          bundle = NS.myApplication();
          input.classList.remove("invalid");
          document.getElementById(input.id + "-error").textContent = "";
          showDocuments();
        } catch (error) {
          input.value = "";
          input.classList.add("invalid");
          document.getElementById(input.id + "-error").textContent = error.message;
        }
      });
    });
    paint();
  });
})();
