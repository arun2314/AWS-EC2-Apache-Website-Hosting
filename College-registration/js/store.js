/* Northstar admissions data layer (browser demonstration).
   Tables, all stored together under one localStorage key:
   - users: accounts. Passwords are salted SHA-256 hashes, never plaintext.
   - applications: one registration record per student.
   - documents: checked file name, type, and size. File bytes are not stored.
   - status_events: each status change, who made it, and the note.
   A production system would keep these tables on a server, serve the site
   over HTTPS, and store session tokens in HTTP-only cookies. */

(function () {
  const DB_KEY = "northstar.db.v1";
  const SESSION_KEY = "northstar.session";
  const LOCK_KEY = "northstar.lock";
  const SESSION_MS = 8 * 60 * 60 * 1000;
  const MAX_FILE_BYTES = 2 * 1024 * 1024;
  const STAFF_EMAIL = "admissions@northstar.edu";
  const STAFF_PASSWORD = "Northstar#2026";
  const STAFF_STATUSES = ["under_review", "documents_requested", "accepted", "waitlisted", "rejected"];
  const KNOWN_HASH = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

  const FILE_RULES = {
    photo: {
      label: "Passport-size photograph",
      accept: ["image/jpeg", "image/png"],
      extensions: ["jpg", "jpeg", "png"]
    },
    idProof: {
      label: "Government photo identity proof",
      accept: ["application/pdf", "image/jpeg", "image/png"],
      extensions: ["pdf", "jpg", "jpeg", "png"]
    },
    marksheet: {
      label: "Latest mark sheet",
      accept: ["application/pdf", "image/jpeg", "image/png"],
      extensions: ["pdf", "jpg", "jpeg", "png"]
    },
    signature: {
      label: "Signature",
      accept: ["image/jpeg", "image/png"],
      extensions: ["jpg", "jpeg", "png"]
    }
  };

  const CHOICES = {
    gender: ["Female", "Male", "Other", "Prefer not to say"],
    bloodGroup: ["", "A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"],
    category: ["General", "OBC", "SC", "ST", "EWS"],
    relation: ["Parent", "Guardian", "Grandparent", "Sibling", "Relative", "Friend", "Other"],
    emergencyRelation: ["Parent", "Guardian", "Grandparent", "Sibling", "Relative", "Friend", "Other"],
    qualification: ["12th", "Diploma", "Undergraduate"],
    stream: ["Science", "Commerce", "Arts", "Vocational", "Other"],
    program: [
      "B.Sc. Computer Science",
      "B.C.A.",
      "B.Com. Commerce",
      "B.B.A.",
      "B.Sc. Life Sciences"
    ],
    intake: ["2026–27", "2027–28"],
    campus: ["Harbor Campus", "City Campus"],
    hostel: ["no", "shared", "single"],
    transport: ["none", "central", "airport", "harbour"],
    activities: ["sports", "arts", "nss", "coding"]
  };

  const MODEL = [
    {
      name: "users",
      purpose: "Student and staff accounts",
      columns: ["id", "name", "email", "passwordHash", "salt", "role", "createdAt"]
    },
    {
      name: "applications",
      purpose: "One registration per student, including draft and submitted answers",
      columns: [
        "id", "userId", "applicationNo", "status", "lastStep",
        "personal", "contact", "guardian", "academic", "addons",
        "consent", "createdAt", "updatedAt", "submittedAt"
      ]
    },
    {
      name: "documents",
      purpose: "Metadata for files that passed type and size checks",
      columns: ["id", "applicationId", "docType", "fileName", "mimeType", "size", "uploadedAt"]
    },
    {
      name: "status_events",
      purpose: "History shown on the application tracker",
      columns: ["id", "applicationId", "status", "note", "at", "actorName", "actorRole"]
    }
  ];

  function emptyDb() {
    return { users: [], applications: [], documents: [], statusEvents: [] };
  }

  function load() {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) return null;
    try {
      const db = JSON.parse(raw);
      if (!Array.isArray(db.users) || !Array.isArray(db.applications) || !Array.isArray(db.documents) || !Array.isArray(db.statusEvents)) {
        return null;
      }
      return db;
    } catch (error) {
      return null;
    }
  }

  function persist(db) {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function uid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  function iso() {
    return new Date().toISOString();
  }

  function clean(value, max) {
    return String(value == null ? "" : value).replace(/\s+/g, " ").trim().slice(0, max);
  }

  function digits(value) {
    return String(value == null ? "" : value).replace(/\D/g, "");
  }

  function randomSalt() {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes).map(function (byte) { return byte.toString(16).padStart(2, "0"); }).join("");
  }

  function rotr(x, n) {
    return (x >>> n) | (x << (32 - n));
  }

  function sha256Fallback(message) {
    const k = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    const bytes = new TextEncoder().encode(message);
    const bitLen = bytes.length * 8;
    const padded = new Uint8Array(((bytes.length + 9 + 63) >> 6) << 6);
    padded.set(bytes);
    padded[bytes.length] = 0x80;
    const view = new DataView(padded.buffer);
    view.setUint32(padded.length - 8, Math.floor(bitLen / 0x100000000));
    view.setUint32(padded.length - 4, bitLen >>> 0);

    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Uint32Array(64);

    for (let i = 0; i < padded.length; i += 64) {
      for (let t = 0; t < 16; t++) w[t] = view.getUint32(i + t * 4);
      for (let t = 16; t < 64; t++) {
        const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
        const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let t = 0; t < 64; t++) {
        const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + s1 + ch + k[t] + w[t]) >>> 0;
        const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (s0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0; d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }

    return [h0, h1, h2, h3, h4, h5, h6, h7].map(function (n) { return n.toString(16).padStart(8, "0"); }).join("");
  }

  async function sha256Hex(message) {
    if (crypto.subtle) {
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(message));
      return Array.from(new Uint8Array(buf)).map(function (byte) { return byte.toString(16).padStart(2, "0"); }).join("");
    }
    return sha256Fallback(message);
  }

  async function hashPassword(password, salt) {
    return sha256Hex(salt + ":" + password);
  }

  function safeEqual(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  function createDraft(userId) {
    const now = iso();
    return {
      id: uid(),
      userId: userId,
      applicationNo: null,
      status: "draft",
      lastStep: 0,
      personal: {},
      contact: {},
      guardian: {},
      academic: {},
      addons: {},
      consent: null,
      createdAt: now,
      updatedAt: now,
      submittedAt: null
    };
  }

  let readyPromise = null;

  function ready() {
    if (!readyPromise) {
      readyPromise = (async function () {
        const check = crypto.subtle ? await sha256Hex("abc") : sha256Fallback("abc");
        if (check !== KNOWN_HASH) throw new Error("Password hashing is unavailable in this browser.");
        let db = load();
        if (!db) {
          db = emptyDb();
          const salt = randomSalt();
          db.users.push({
            id: uid(),
            name: "Admissions Office",
            email: STAFF_EMAIL,
            passwordHash: await hashPassword(STAFF_PASSWORD, salt),
            salt: salt,
            role: "admin",
            createdAt: iso()
          });
          persist(db);
        }
      })();
    }
    return readyPromise;
  }

  function session() {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.exp || Date.now() > parsed.exp) {
        sessionStorage.removeItem(SESSION_KEY);
        return null;
      }
      const db = load();
      const user = db && db.users.find(function (item) { return item.id === parsed.userId; });
      if (!user) {
        sessionStorage.removeItem(SESSION_KEY);
        return null;
      }
      return { userId: user.id, role: user.role, name: user.name, email: user.email, exp: parsed.exp };
    } catch (error) {
      sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
  }

  function startSession(user) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({
      userId: user.id,
      exp: Date.now() + SESSION_MS
    }));
  }

  function signOut() {
    sessionStorage.removeItem(SESSION_KEY);
  }

  function publicUser(user) {
    return { id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt };
  }

  function nameProblem(name) {
    if (!/^[A-Za-z][A-Za-z .'-]{1,59}$/.test(name)) return "Use letters, and keep the name under 60 characters.";
    return "";
  }

  function emailProblem(email) {
    if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid email address.";
    return "";
  }

  function passwordProblem(password) {
    if (typeof password !== "string" || password.length < 8) return "Use at least 8 characters.";
    if (password.length > 72) return "Use 72 characters or fewer.";
    if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
      return "Include an uppercase letter, a lowercase letter, and a number.";
    }
    return "";
  }

  function lockBucket() {
    try {
      return JSON.parse(sessionStorage.getItem(LOCK_KEY) || "{}");
    } catch (error) {
      return {};
    }
  }

  function readLock(email) {
    return lockBucket()[email] || { count: 0, until: 0 };
  }

  function writeLock(email, record) {
    const all = lockBucket();
    all[email] = record;
    sessionStorage.setItem(LOCK_KEY, JSON.stringify(all));
  }

  function clearLock(email) {
    const all = lockBucket();
    delete all[email];
    sessionStorage.setItem(LOCK_KEY, JSON.stringify(all));
  }

  async function signUp(input) {
    await ready();
    const name = clean(input.name, 60);
    const email = clean(input.email, 120).toLowerCase();
    const password = String(input.password || "");
    const nameError = nameProblem(name);
    if (nameError) throw new Error(nameError);
    const mailError = emailProblem(email);
    if (mailError) throw new Error(mailError);
    const passError = passwordProblem(password);
    if (passError) throw new Error(passError);
    if (email === STAFF_EMAIL) throw new Error("This email is reserved for the admissions office.");
    const db = load();
    if (db.users.some(function (user) { return user.email === email; })) {
      throw new Error("An account with this email already exists. Sign in instead.");
    }
    const salt = randomSalt();
    const user = {
      id: uid(),
      name: name,
      email: email,
      passwordHash: await hashPassword(password, salt),
      salt: salt,
      role: "student",
      createdAt: iso()
    };
    db.users.push(user);
    db.applications.push(createDraft(user.id));
    persist(db);
    startSession(user);
    return publicUser(user);
  }

  async function signIn(input) {
    await ready();
    const email = clean(input.email, 120).toLowerCase();
    const password = String(input.password || "");
    if (emailProblem(email) || !password) throw new Error("Email or password is incorrect.");
    const locked = readLock(email);
    if (locked.until && Date.now() < locked.until) {
      throw new Error("Too many attempts. Wait 30 seconds and try again.");
    }
    const db = load();
    const user = db.users.find(function (item) { return item.email === email; });
    const hash = user ? await hashPassword(password, user.salt) : await hashPassword(password, "missing-account");
    const matches = user ? safeEqual(hash, user.passwordHash) : false;
    if (!matches) {
      const next = readLock(email);
      next.count += 1;
      if (next.count >= 5) {
        next.count = 0;
        next.until = Date.now() + 30000;
      }
      writeLock(email, next);
      throw new Error(next.until && Date.now() < next.until
        ? "Too many attempts. Wait 30 seconds and try again."
        : "Email or password is incorrect.");
    }
    clearLock(email);
    startSession(user);
    return publicUser(user);
  }

  function requireSession() {
    const current = session();
    if (!current) throw new Error("Please sign in again.");
    return current;
  }

  function ownApplication(db, current) {
    const app = db.applications.find(function (item) { return item.userId === current.userId; });
    if (!app) throw new Error("No application was found for this account.");
    return app;
  }

  function decorate(db, app) {
    const student = db.users.find(function (user) { return user.id === app.userId; });
    return {
      application: clone(app),
      documents: db.documents.filter(function (doc) { return doc.applicationId === app.id; }).map(clone),
      events: db.statusEvents.filter(function (event) { return event.applicationId === app.id; }).map(clone),
      studentName: student ? student.name : "Unknown",
      studentEmail: student ? student.email : ""
    };
  }

  function myApplication() {
    const current = requireSession();
    if (current.role !== "student") throw new Error("Staff accounts do not have a student application.");
    const db = load();
    return decorate(db, ownApplication(db, current));
  }

  function phoneProblem(value) {
    if (!/^[6-9]\d{9}$/.test(digits(value))) return "Enter a 10-digit mobile number starting with 6, 7, 8, or 9.";
    return "";
  }

  function requiredChoice(value, list, message) {
    if (list.indexOf(value) === -1) return message;
    return "";
  }

  function personalProblems(d) {
    const errors = {};
    if (nameProblem(clean(d.firstName, 40))) errors.firstName = "Enter a first name using letters.";
    if (clean(d.middleName, 40) && nameProblem(clean(d.middleName, 40))) errors.middleName = "Enter a middle name using letters, or leave it blank.";
    if (nameProblem(clean(d.lastName, 40))) errors.lastName = "Enter a last name using letters.";
    const dob = clean(d.dob, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || Number.isNaN(new Date(dob + "T00:00:00").getTime())) {
      errors.dob = "Enter a valid date of birth.";
    } else {
      const birth = new Date(dob + "T00:00:00");
      const today = new Date();
      let age = today.getFullYear() - birth.getFullYear();
      const month = today.getMonth() - birth.getMonth();
      if (month < 0 || (month === 0 && today.getDate() < birth.getDate())) age -= 1;
      if (age < 16 || age > 80) errors.dob = "Applicants must be between 16 and 80 years old.";
    }
    const gender = requiredChoice(d.gender, CHOICES.gender, "Select a gender.");
    if (gender) errors.gender = gender;
    if (d.bloodGroup && CHOICES.bloodGroup.indexOf(d.bloodGroup) === -1) errors.bloodGroup = "Select a blood group from the list.";
    if (!/^[A-Za-z][A-Za-z .'-]{1,39}$/.test(clean(d.nationality, 40))) errors.nationality = "Enter a nationality.";
    const category = requiredChoice(d.category, CHOICES.category, "Select a category.");
    if (category) errors.category = category;
    return errors;
  }

  function contactProblems(d) {
    const errors = {};
    const mobile = phoneProblem(d.mobile);
    if (mobile) errors.mobile = mobile;
    if (clean(d.altPhone, 20)) {
      const alt = phoneProblem(d.altPhone);
      if (alt) errors.altPhone = alt;
      else if (digits(d.altPhone) === digits(d.mobile)) errors.altPhone = "Use a different number from your mobile.";
    }
    if (clean(d.address1, 120).length < 5) errors.address1 = "Enter a street address of at least 5 characters.";
    if (clean(d.address2, 120).length > 120) errors.address2 = "Keep the second address line under 120 characters.";
    if (!/^[A-Za-z][A-Za-z .'-]{1,39}$/.test(clean(d.city, 40))) errors.city = "Enter a city name.";
    if (!clean(d.state, 60)) errors.state = "Select a state or union territory.";
    if (!/^\d{6}$/.test(digits(d.pin))) errors.pin = "Enter a 6-digit PIN code.";
    if (!/^[A-Za-z][A-Za-z .'-]{1,39}$/.test(clean(d.country, 40))) errors.country = "Enter a country.";
    return errors;
  }

  function guardianProblems(d, studentMobile) {
    const errors = {};
    if (nameProblem(clean(d.guardianName, 60))) errors.guardianName = "Enter the parent or guardian name.";
    const relation = requiredChoice(d.guardianRelation, CHOICES.relation, "Select a relationship.");
    if (relation) errors.guardianRelation = relation;
    if (clean(d.guardianOccupation, 60).length < 2) errors.guardianOccupation = "Enter an occupation.";
    const guardianPhone = phoneProblem(d.guardianPhone);
    if (guardianPhone) errors.guardianPhone = guardianPhone;
    else if (digits(d.guardianPhone) === digits(studentMobile)) errors.guardianPhone = "Use a different number from the student's mobile.";
    if (clean(d.guardianEmail, 120) && emailProblem(clean(d.guardianEmail, 120).toLowerCase())) {
      errors.guardianEmail = "Enter a valid email, or leave it blank.";
    }
    if (d.sameEmergency) return errors;
    if (nameProblem(clean(d.emergencyName, 60))) errors.emergencyName = "Enter an emergency contact name.";
    const emergencyRelationError = requiredChoice(d.emergencyRelation, CHOICES.emergencyRelation, "Select how this person is related to you.");
    if (emergencyRelationError) errors.emergencyRelation = emergencyRelationError;
    const emergencyPhoneError = phoneProblem(d.emergencyPhone);
    if (emergencyPhoneError) errors.emergencyPhone = emergencyPhoneError;
    else if (digits(d.emergencyPhone) === digits(d.guardianPhone)) errors.emergencyPhone = "Use a different number, or mark that the emergency contact is the same person.";
    else if (digits(d.emergencyPhone) === digits(studentMobile)) errors.emergencyPhone = "Use a different number from the student's mobile.";
    return errors;
  }

  function academicProblems(d) {
    const errors = {};
    const qualification = requiredChoice(d.qualification, CHOICES.qualification, "Select a qualification.");
    if (qualification) errors.qualification = qualification;
    if (clean(d.board, 80).length < 2) errors.board = "Enter the board or university.";
    if (clean(d.institution, 80).length < 2) errors.institution = "Enter the school or college name.";
    const year = Number(clean(d.passYear, 4));
    const maxYear = new Date().getFullYear();
    if (!/^\d{4}$/.test(clean(d.passYear, 4)) || year < 1995 || year > maxYear) {
      errors.passYear = "Enter a completion year between 1995 and " + maxYear + ".";
    }
    const percentage = Number(d.percentage);
    if (d.percentage === "" || d.percentage == null || !Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
      errors.percentage = "Enter a percentage from 0 to 100.";
    }
    const stream = requiredChoice(d.stream, CHOICES.stream, "Select a stream.");
    if (stream) errors.stream = stream;
    const program = requiredChoice(d.program, CHOICES.program, "Select a program.");
    if (program) errors.program = program;
    if (d.program2 && CHOICES.program.indexOf(d.program2) === -1) errors.program2 = "Select a second program from the list.";
    else if (d.program2 && d.program2 === d.program) errors.program2 = "Choose a different second preference, or leave it blank.";
    const intake = requiredChoice(d.intake, CHOICES.intake, "Select an intake.");
    if (intake) errors.intake = intake;
    const campus = requiredChoice(d.campus, CHOICES.campus, "Select a campus.");
    if (campus) errors.campus = campus;
    return errors;
  }

  function addonsProblems(d) {
    const errors = {};
    if (CHOICES.hostel.indexOf(d.hostel) === -1) errors.hostel = "Select a hostel option.";
    if (CHOICES.transport.indexOf(d.transport) === -1) errors.transport = "Select a transport option.";
    const activities = Array.isArray(d.activities) ? d.activities : [];
    if (activities.some(function (item) { return CHOICES.activities.indexOf(item) === -1; })) {
      errors.activities = "Select campus activities from the list.";
    }
    return errors;
  }

  function consentProblems(d, personal) {
    const errors = {};
    if (d.declare !== true) errors.declare = "Confirm that the information is true.";
    if (d.privacy !== true) errors.privacy = "Consent to the admissions office using your details to process this application.";
    const expected = clean((clean(personal.firstName, 40) + " " + clean(personal.lastName, 40)), 80).toLowerCase();
    const typed = clean(d.signatureName, 80).toLowerCase();
    if (!typed || typed !== expected) errors.signatureName = "Type your first and last name exactly as entered in personal details.";
    return errors;
  }

  function sanitize(payload, email) {
    const personal = {
      firstName: clean(payload.personal.firstName, 40),
      middleName: clean(payload.personal.middleName, 40),
      lastName: clean(payload.personal.lastName, 40),
      dob: clean(payload.personal.dob, 10),
      gender: clean(payload.personal.gender, 20),
      bloodGroup: clean(payload.personal.bloodGroup, 3),
      nationality: clean(payload.personal.nationality, 40),
      category: clean(payload.personal.category, 20)
    };
    const contact = {
      email: email,
      mobile: digits(payload.contact.mobile).slice(0, 10),
      altPhone: digits(payload.contact.altPhone).slice(0, 10),
      address1: clean(payload.contact.address1, 120),
      address2: clean(payload.contact.address2, 120),
      city: clean(payload.contact.city, 40),
      state: clean(payload.contact.state, 60),
      pin: digits(payload.contact.pin).slice(0, 6),
      country: clean(payload.contact.country, 40)
    };
    const sameEmergency = Boolean(payload.guardian.sameEmergency);
    const guardian = {
      guardianName: clean(payload.guardian.guardianName, 60),
      guardianRelation: clean(payload.guardian.guardianRelation, 20),
      guardianOccupation: clean(payload.guardian.guardianOccupation, 60),
      guardianPhone: digits(payload.guardian.guardianPhone).slice(0, 10),
      guardianEmail: clean(payload.guardian.guardianEmail, 120).toLowerCase(),
      sameEmergency: sameEmergency,
      emergencyName: clean(sameEmergency ? payload.guardian.guardianName : payload.guardian.emergencyName, 60),
      emergencyRelation: clean(sameEmergency ? payload.guardian.guardianRelation : payload.guardian.emergencyRelation, 20),
      emergencyPhone: digits(sameEmergency ? payload.guardian.guardianPhone : payload.guardian.emergencyPhone).slice(0, 10)
    };
    const activities = (Array.isArray(payload.addons.activities) ? payload.addons.activities : [])
      .map(function (item) { return clean(item, 20); })
      .filter(function (item) { return CHOICES.activities.indexOf(item) !== -1; });
    const academic = {
      qualification: clean(payload.academic.qualification, 30),
      board: clean(payload.academic.board, 80),
      institution: clean(payload.academic.institution, 80),
      passYear: clean(payload.academic.passYear, 4),
      percentage: clean(payload.academic.percentage, 6),
      stream: clean(payload.academic.stream, 20),
      program: clean(payload.academic.program, 40),
      program2: clean(payload.academic.program2, 40),
      intake: clean(payload.academic.intake, 12),
      campus: clean(payload.academic.campus, 40)
    };
    const addons = {
      hostel: clean(payload.addons.hostel, 10),
      transport: clean(payload.addons.transport, 12),
      scholarship: Boolean(payload.addons.scholarship),
      activities: activities
    };
    return { personal: personal, contact: contact, guardian: guardian, academic: academic, addons: addons };
  }

  function sectionProblems(section, payload) {
    if (section === "personal") return personalProblems(payload.personal);
    if (section === "contact") return contactProblems(payload.contact);
    if (section === "guardian") return guardianProblems(payload.guardian, payload.contact.mobile);
    if (section === "academic") return academicProblems(payload.academic);
    if (section === "addons") return addonsProblems(payload.addons);
    if (section === "consent") return consentProblems(payload.consent || {}, payload.personal);
    return {};
  }

  function allProblems(payload) {
    return Object.assign(
      {},
      personalProblems(payload.personal),
      contactProblems(payload.contact),
      guardianProblems(payload.guardian, payload.contact.mobile),
      academicProblems(payload.academic),
      addonsProblems(payload.addons),
      consentProblems(payload.consent || {}, payload.personal)
    );
  }

  function saveDraft(payload, lastStep) {
    const current = requireSession();
    if (current.role !== "student") throw new Error("Sign in with a student account to save a draft.");
    const db = load();
    const app = ownApplication(db, current);
    if (app.status !== "draft") throw new Error("This application can no longer be edited.");
    const safe = sanitize(payload, current.email);
    app.personal = safe.personal;
    app.contact = safe.contact;
    app.guardian = safe.guardian;
    app.academic = safe.academic;
    app.addons = safe.addons;
    app.lastStep = Math.max(0, Math.min(7, Number(lastStep) || 0));
    app.updatedAt = iso();
    persist(db);
    return decorate(db, app);
  }

  function fileProblem(docType, file) {
    const rule = FILE_RULES[docType];
    if (!rule) return "Unknown document.";
    if (!file || !file.name) return "Choose a file for " + rule.label.toLowerCase() + ".";
    if (file.size <= 0) return "The file is empty.";
    if (file.size > MAX_FILE_BYTES) return rule.label + " must be 2 MB or smaller.";
    const extension = String(file.name).split(".").pop().toLowerCase();
    const mime = file.type === "image/jpg" ? "image/jpeg" : file.type;
    if (rule.extensions.indexOf(extension) === -1 || (mime && rule.accept.indexOf(mime) === -1)) {
      return rule.label + " must be a " + rule.extensions.join(", ") + " file.";
    }
    if (file.name.length > 120) return "Use a file name of 120 characters or fewer.";
    return "";
  }

  function assertCanEditDocuments(app) {
    if (app.status !== "draft" && app.status !== "documents_requested") {
      throw new Error("Documents can only be changed on a draft, or when admissions asks for a new copy.");
    }
  }

  function saveDocument(docType, file) {
    const current = requireSession();
    if (current.role !== "student") throw new Error("Only a student can upload application documents.");
    const problem = fileProblem(docType, file);
    if (problem) throw new Error(problem);
    const db = load();
    const app = ownApplication(db, current);
    assertCanEditDocuments(app);
    const existing = db.documents.find(function (doc) {
      return doc.applicationId === app.id && doc.docType === docType;
    });
    const record = {
      id: existing ? existing.id : uid(),
      applicationId: app.id,
      docType: docType,
      fileName: clean(file.name, 120),
      mimeType: file.type,
      size: file.size,
      uploadedAt: iso()
    };
    if (existing) {
      Object.assign(existing, record);
    } else {
      db.documents.push(record);
    }
    app.updatedAt = iso();
    persist(db);
    return clone(record);
  }

  function missingDocuments(db, applicationId) {
    const errors = {};
    Object.keys(FILE_RULES).forEach(function (docType) {
      const found = db.documents.some(function (doc) {
        return doc.applicationId === applicationId && doc.docType === docType;
      });
      if (!found) errors[docType] = "Upload your " + FILE_RULES[docType].label.toLowerCase() + ".";
    });
    return errors;
  }

  function addEvent(db, app, status, note, actor) {
    db.statusEvents.push({
      id: uid(),
      applicationId: app.id,
      status: status,
      note: clean(note, 500),
      at: iso(),
      actorName: actor.name,
      actorRole: actor.role
    });
  }

  function nextApplicationNo(db) {
    let max = 0;
    db.applications.forEach(function (app) {
      const match = /^NSC2026(\d{4})$/.exec(app.applicationNo || "");
      if (match) max = Math.max(max, Number(match[1]));
    });
    return "NSC2026" + String(max + 1).padStart(4, "0");
  }

  function submitApplication(payload) {
    const current = requireSession();
    if (current.role !== "student") throw new Error("Sign in with a student account to submit.");
    const safe = sanitize(payload, current.email);
    safe.consent = {
      declare: payload.consent && payload.consent.declare === true,
      privacy: payload.consent && payload.consent.privacy === true,
      updates: Boolean(payload.consent && payload.consent.updates),
      signatureName: clean(payload.consent && payload.consent.signatureName, 80),
      acceptedAt: iso()
    };
    const db = load();
    const app = ownApplication(db, current);
    if (app.status !== "draft") throw new Error("This application has already been submitted.");
    const errors = Object.assign(allProblems(safe), missingDocuments(db, app.id));
    if (Object.keys(errors).length) {
      const error = new Error("Complete the required fields before submitting.");
      error.fields = errors;
      throw error;
    }
    app.personal = safe.personal;
    app.contact = safe.contact;
    app.guardian = safe.guardian;
    app.academic = safe.academic;
    app.addons = safe.addons;
    app.consent = safe.consent;
    app.status = "submitted";
    app.applicationNo = app.applicationNo || nextApplicationNo(db);
    app.submittedAt = iso();
    app.updatedAt = app.submittedAt;
    app.lastStep = 7;
    addEvent(db, app, "submitted", "Application submitted by the student.", current);
    persist(db);
    return decorate(db, app);
  }

  function resubmitDocuments() {
    const current = requireSession();
    if (current.role !== "student") throw new Error("Sign in with a student account to resubmit documents.");
    const db = load();
    const app = ownApplication(db, current);
    if (app.status !== "documents_requested") throw new Error("Admissions has not requested new documents.");
    const errors = missingDocuments(db, app.id);
    if (Object.keys(errors).length) {
      const error = new Error("Upload every required document before resubmitting.");
      error.fields = errors;
      throw error;
    }
    app.status = "submitted";
    app.updatedAt = iso();
    addEvent(db, app, "submitted", "Documents updated and the application was resubmitted.", current);
    persist(db);
    return decorate(db, app);
  }

  function listApplications() {
    const current = requireSession();
    if (current.role !== "admin") throw new Error("Only the admissions office can view every application.");
    const db = load();
    return db.applications.map(function (app) { return decorate(db, app); }).sort(function (a, b) {
      return String(b.application.updatedAt).localeCompare(String(a.application.updatedAt));
    });
  }

  function getApplication(id) {
    const current = requireSession();
    const db = load();
    const app = db.applications.find(function (item) { return item.id === id; });
    if (!app) throw new Error("Application not found.");
    if (current.role !== "admin" && app.userId !== current.userId) throw new Error("You cannot access this application.");
    return decorate(db, app);
  }

  function setStatus(id, status, note) {
    const current = requireSession();
    if (current.role !== "admin") throw new Error("Only the admissions office can change a status.");
    if (STAFF_STATUSES.indexOf(status) === -1) throw new Error("Choose a valid status.");
    const db = load();
    const app = db.applications.find(function (item) { return item.id === id; });
    if (!app) throw new Error("Application not found.");
    if (app.status === "draft") throw new Error("The student has not submitted this application yet.");
    app.status = status;
    app.updatedAt = iso();
    addEvent(db, app, status, note || "Status updated by admissions.", current);
    persist(db);
    return decorate(db, app);
  }

  function counts() {
    const current = requireSession();
    if (current.role !== "admin") throw new Error("Only the admissions office can view record counts.");
    const db = load();
    return {
      users: db.users.length,
      applications: db.applications.length,
      documents: db.documents.length,
      statusEvents: db.statusEvents.length
    };
  }

  const api = {
    ready: ready,
    signUp: signUp,
    signIn: signIn,
    signOut: signOut,
    session: session,
    myApplication: myApplication,
    saveDraft: saveDraft,
    saveDocument: saveDocument,
    submitApplication: submitApplication,
    resubmitDocuments: resubmitDocuments,
    listApplications: listApplications,
    getApplication: getApplication,
    setStatus: setStatus,
    counts: counts,
    sectionProblems: sectionProblems,
    fileProblem: fileProblem,
    choices: CHOICES,
    fileRules: FILE_RULES,
    model: MODEL,
    maxFileBytes: MAX_FILE_BYTES,
    staffEmail: STAFF_EMAIL,
    staffPassword: STAFF_PASSWORD,
    staffStatuses: STAFF_STATUSES
  };

  const root = typeof window !== "undefined" ? window : globalThis;
  root.NS = api;
})();
