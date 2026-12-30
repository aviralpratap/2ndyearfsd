const API = "/api";
const HORIZON_DAYS = 180;
const $ = (id) => document.getElementById(id);
const prefersReducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let token = localStorage.getItem("examToken");
let currentUser = JSON.parse(localStorage.getItem("examUser") || "null");
let exams = [];
let myExams = [];
let activeCategory = "All";
let authMode = "login";

function headers() {
  return token
    ? { "Content-Type": "application/json", Authorization: `Bearer ${token}` }
    : { "Content-Type": "application/json" };
}

async function api(url, options = {}) {
  const response = await fetch(API + url, { ...options, headers: { ...headers(), ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Something went wrong.");
  return data;
}

function createIcon(paths, size = 14) {
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  paths.forEach(([tag, attrs]) => {
    const node = document.createElementNS(svgNS, tag);
    Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
    svg.appendChild(node);
  });
  return svg;
}

const ICONS = {
  calendar: () => createIcon([
    ["rect", { x: 3, y: 4, width: 18, height: 17, rx: 3 }],
    ["path", { d: "M8 2.5v3M16 2.5v3M3 9.5h18" }]
  ], 14),
  check: () => createIcon([["path", { d: "M20 6 9 17l-5-5" }]], 13),
  bell: () => createIcon([
    ["path", { d: "M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" }],
    ["path", { d: "M10.3 21a1.94 1.94 0 0 0 3.4 0" }]
  ], 13),
  external: () => createIcon([
    ["path", { d: "M15 3h6v6" }],
    ["path", { d: "M10 14 21 3" }],
    ["path", { d: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" }]
  ], 13),
  inbox: () => createIcon([
    ["rect", { x: 3, y: 4, width: 18, height: 16, rx: 3 }],
    ["path", { d: "M8 10h8M8 14h5" }]
  ], 18)
};

function toast(message, type = "info") {
  const item = document.createElement("div");
  item.className = `toast ${type}`;
  item.textContent = message;
  $("toasts").appendChild(item);
  setTimeout(() => {
    item.classList.add("is-leaving");
    setTimeout(() => item.remove(), 260);
  }, 3000);
}

function dateText(value) {
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function daysLeft(value) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const date = new Date(value); date.setHours(0, 0, 0, 0);
  return Math.ceil((date - today) / 86400000);
}

function urgencyMeta(days) {
  if (days < 0) return { tone: "passed", label: "Passed", countdown: "Date passed", progress: 1 };
  if (days === 0) return { tone: "urgent", label: "Today", countdown: "Today", progress: 1 };
  const progress = Math.max(0.1, Math.min(1, (HORIZON_DAYS - days) / HORIZON_DAYS));
  const countdown = `${days} ${days === 1 ? "day" : "days"} left`;
  if (days <= 30) return { tone: "urgent", label: "Approaching", countdown, progress };
  if (days <= 90) return { tone: "upcoming", label: "Upcoming", countdown, progress };
  return { tone: "calm", label: "On track", countdown, progress };
}

/* Intersection Observer for scroll-triggered fade-up & staggered cards */
const revealObserver = (!prefersReducedMotion && "IntersectionObserver" in window)
  ? new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        el.classList.add("is-visible");
        if (el.classList.contains("exam-card")) {
          const delayIdx = Number(el.style.getPropertyValue("--i")) || 0;
          setTimeout(() => el.classList.add("is-settled"), delayIdx * 55 + 560);
        }
        observer.unobserve(el);
      });
    }, { threshold: 0.04, rootMargin: "0px 0px -12px 0px" })
  : null;

function observeReveals(root = document) {
  const targets = root.querySelectorAll(".reveal, .exam-card");
  targets.forEach((el) => {
    if (el.classList.contains("is-visible")) return;
    if (!revealObserver) {
      el.classList.add("is-visible", "is-settled");
      return;
    }
    revealObserver.observe(el);
  });
}

/* Lightweight delegated pointer-glow tracking on exam cards */
if (!prefersReducedMotion) {
  document.addEventListener("pointermove", (event) => {
    const cardEl = event.target.closest(".exam-card");
    if (!cardEl) return;
    const rect = cardEl.getBoundingClientRect();
    cardEl.style.setProperty("--mx", `${(event.clientX - rect.left).toFixed(1)}px`);
    cardEl.style.setProperty("--my", `${(event.clientY - rect.top).toFixed(1)}px`);
  }, { passive: true });
}

function updateHeader() {
  $("hello").textContent = currentUser ? `Hi, ${currentUser.name}` : "Guest mode";
  $("authBtn").textContent = currentUser ? "Log out" : "Log in";
  $("addExamBtn").hidden = !currentUser;
  $("heroTitle").textContent = currentUser
    ? `Welcome back, ${currentUser.name.split(" ")[0]}!`
    : "Never miss an exam date";
  $("heroText").textContent = currentUser
    ? "Your exam schedule, organised in one place."
    : "Log in, follow your exams and get reminders before every important date.";
}

async function loadData() {
  try {
    exams = await api("/exams");
    myExams = currentUser ? await api("/my-exams") : [];
    render({ animateGrid: true });
  } catch (error) {
    toast(error.message, "warning");
  }
}

function buildEmptyState(text) {
  const empty = document.createElement("div");
  empty.className = "empty reveal";
  const iconWrap = document.createElement("span");
  iconWrap.className = "empty-icon";
  iconWrap.appendChild(ICONS.inbox());
  const copy = document.createElement("span");
  copy.textContent = text;
  empty.append(iconWrap, copy);
  return empty;
}

function buildStatusPill(meta) {
  const pill = document.createElement("span");
  pill.className = `status-pill ${meta.tone}`;
  const dot = document.createElement("span");
  dot.className = "status-dot";
  const label = document.createElement("span");
  label.textContent = meta.label;
  pill.append(dot, label);
  return pill;
}

function card(exam, personal = false, index = 0) {
  const followed = myExams.some((item) => item._id === exam._id);
  const owned = currentUser && exam.createdBy === currentUser.id;
  const days = daysLeft(exam.examDate);
  const meta = urgencyMeta(days);

  const cardEl = document.createElement("article");
  cardEl.className = "exam-card";
  cardEl.style.setProperty("--i", String(Math.min(index, 11)));
  cardEl.style.setProperty("--progress", meta.progress.toFixed(3));

  const top = document.createElement("div");
  top.className = "card-top";
  const category = document.createElement("span");
  const catName = exam.category || "Other";
  category.className = "category";
  category.dataset.cat = catName.toLowerCase();
  category.textContent = catName;
  top.append(category, buildStatusPill(meta));

  const title = document.createElement("h3");
  title.textContent = exam.title;
  const desc = document.createElement("p");
  desc.textContent = exam.description || "No additional details.";

  const dateBlock = document.createElement("div");
  dateBlock.className = "date-block";

  const dateRow = document.createElement("div");
  dateRow.className = "date";
  const dateMain = document.createElement("span");
  dateMain.className = "date-main";
  dateMain.append(ICONS.calendar(), document.createTextNode(dateText(exam.examDate)));
  const countdown = document.createElement("span");
  countdown.className = `date-countdown ${meta.tone}`;
  countdown.textContent = meta.countdown;
  dateRow.append(dateMain, countdown);

  const track = document.createElement("div");
  track.className = "progress-track";
  track.setAttribute("role", "progressbar");
  track.setAttribute("aria-label", `${exam.title} deadline proximity`);
  track.setAttribute("aria-valuemin", "0");
  track.setAttribute("aria-valuemax", "100");
  track.setAttribute("aria-valuenow", String(Math.round(meta.progress * 100)));
  const fill = document.createElement("div");
  fill.className = `progress-fill ${meta.tone}`;
  track.appendChild(fill);

  dateBlock.append(dateRow, track);
  cardEl.append(top, title, desc, dateBlock);

  const actions = document.createElement("div");
  actions.className = "card-actions";
  if (!personal) {
    const follow = document.createElement("button");
    follow.type = "button";
    follow.className = `btn ${followed ? "following" : "outline"}`;
    follow.append(followed ? ICONS.check() : ICONS.bell(), document.createTextNode(followed ? "Following" : "Remind me"));
    follow.addEventListener("click", async () => {
      if (!currentUser) return openAuth();
      try {
        await api(`/exams/${exam._id}/follow`, { method: followed ? "DELETE" : "POST" });
        await loadData();
        toast(followed ? "Removed from your dates." : "Added to your dates.", followed ? "info" : "success");
      } catch (e) {
        toast(e.message, "warning");
      }
    });
    actions.appendChild(follow);
  }
  if (owned) {
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "btn outline";
    edit.textContent = "Edit";
    edit.onclick = () => openExamForm(exam);
    const del = document.createElement("button");
    del.type = "button";
    del.className = "btn danger";
    del.textContent = "Delete";
    del.onclick = async () => {
      if (!confirm("Delete this exam?")) return;
      try {
        await api(`/exams/${exam._id}`, { method: "DELETE" });
        await loadData();
        toast("Exam deleted.", "info");
      } catch (e) {
        toast(e.message, "warning");
      }
    };
    actions.append(edit, del);
  }
  if (exam.officialUrl) {
    const link = document.createElement("a");
    link.href = exam.officialUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.className = "btn outline";
    link.append(document.createTextNode("Official site"), ICONS.external());
    actions.appendChild(link);
  }
  cardEl.appendChild(actions);
  return cardEl;
}

function renderHeroSpotlight(next, upcomingCount) {
  $("statUpcoming").textContent = String(upcomingCount);
  $("statFollowing").textContent = String(myExams.length);
  if (next) {
    const d = daysLeft(next.examDate);
    $("statSoonest").textContent = d === 0 ? "Today" : `${d}d`;
  } else {
    $("statSoonest").textContent = "\u2014";
  }

  const nextEl = $("next");
  nextEl.replaceChildren();
  if (!next) {
    const empty = document.createElement("span");
    empty.className = "next-empty";
    empty.textContent = "No upcoming exams listed.";
    nextEl.appendChild(empty);
    return;
  }

  const days = daysLeft(next.examDate);
  const meta = urgencyMeta(days);

  const top = document.createElement("div");
  top.className = "next-spotlight-top";

  const info = document.createElement("div");
  info.className = "next-spotlight-info";
  const label = document.createElement("span");
  label.className = "next-label";
  label.textContent = "Next listed exam";
  const titleRow = document.createElement("div");
  titleRow.className = "next-title-row";
  titleRow.textContent = next.title;
  const dateMeta = document.createElement("span");
  dateMeta.className = "next-date-meta";
  dateMeta.textContent = `${dateText(next.examDate)} \u00B7 ${meta.countdown}`;
  info.append(label, titleRow, dateMeta);

  top.append(info, buildStatusPill(meta));

  const track = document.createElement("div");
  track.className = "progress-track";
  const fill = document.createElement("div");
  fill.className = `progress-fill ${meta.tone}`;
  fill.style.setProperty("--progress", meta.progress.toFixed(3));
  track.appendChild(fill);

  nextEl.append(top, track);
  requestAnimationFrame(() => fill.classList.add("is-ready"));
}

function render({ animateGrid = false } = {}) {
  $("myCount").textContent = `(${myExams.length})`;
  const mineEl = $("mine");
  mineEl.replaceChildren();
  if (!currentUser) {
    mineEl.appendChild(buildEmptyState("Log in and press \u201CRemind me\u201D on an exam to build your personal schedule."));
  } else if (!myExams.length) {
    mineEl.appendChild(buildEmptyState("No followed exams yet. Browse all exams and select \u201CRemind me\u201D."));
  } else {
    const grid = document.createElement("div");
    grid.className = `exam-grid${animateGrid ? " is-filtering" : ""}`;
    myExams.forEach((exam, idx) => grid.appendChild(card(exam, true, idx)));
    mineEl.appendChild(grid);
  }

  const categories = ["All", ...new Set(exams.map((e) => e.category || "Other"))];
  const chipsEl = $("chips");
  chipsEl.replaceChildren();
  categories.forEach((category) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = `chip ${activeCategory === category ? "active" : ""}`;
    chip.setAttribute("aria-pressed", String(activeCategory === category));
    chip.textContent = category;
    chip.onclick = () => {
      if (activeCategory === category) return;
      activeCategory = category;
      render({ animateGrid: true });
    };
    chipsEl.appendChild(chip);
  });

  const query = $("q").value.trim().toLowerCase();
  const filtered = exams.filter((e) =>
    (activeCategory === "All" || e.category === activeCategory) &&
    `${e.title} ${e.description} ${e.category}`.toLowerCase().includes(query)
  );
  const sectionsEl = $("sections");
  sectionsEl.replaceChildren();
  if (!filtered.length) {
    sectionsEl.appendChild(buildEmptyState("No exams match your search."));
  } else {
    const grid = document.createElement("div");
    grid.className = `exam-grid${animateGrid ? " is-filtering" : ""}`;
    filtered.forEach((exam, idx) => grid.appendChild(card(exam, false, idx)));
    sectionsEl.appendChild(grid);
  }

  const upcoming = [...exams]
    .filter((e) => daysLeft(e.examDate) >= 0)
    .sort((a, b) => new Date(a.examDate) - new Date(b.examDate));
  renderHeroSpotlight(upcoming[0] || null, upcoming.length);

  observeReveals(mineEl);
  observeReveals(sectionsEl);
}

/* Smooth dialog close helper */
function closeDialogSmooth(dlg) {
  if (!dlg.open) return;
  if (prefersReducedMotion) {
    dlg.close();
    return;
  }
  dlg.classList.add("is-closing");
  setTimeout(() => {
    dlg.classList.remove("is-closing");
    dlg.close();
  }, 175);
}

function wireDialogDismiss(dlg) {
  dlg.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeDialogSmooth(dlg);
  });
  dlg.addEventListener("click", (event) => {
    if (event.target === dlg) closeDialogSmooth(dlg);
  });
}

function openAuth() {
  $("msg").textContent = "";
  $("dlg").showModal();
}

function setAuthMode(mode) {
  authMode = mode;
  document.querySelectorAll("[data-mode]").forEach((tab) =>
    tab.setAttribute("aria-selected", String(tab.dataset.mode === mode))
  );
  $("nameRow").hidden = mode !== "register";
  $("name").required = mode === "register";
  $("submit").textContent = mode === "register" ? "Create account" : "Log in";
  $("pass").autocomplete = mode === "register" ? "new-password" : "current-password";
}

document.querySelectorAll("[data-mode]").forEach((tab) =>
  tab.addEventListener("click", () => setAuthMode(tab.dataset.mode))
);

$("authBtn").onclick = async () => {
  if (!currentUser) return openAuth();
  if (confirm("Log out of ExamDates?")) {
    token = null;
    currentUser = null;
    localStorage.removeItem("examToken");
    localStorage.removeItem("examUser");
    updateHeader();
    await loadData();
    toast("Logged out.", "info");
  }
};

$("form").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("msg").textContent = "";
  const body = { email: $("email").value.trim(), password: $("pass").value };
  if (authMode === "register") body.name = $("name").value.trim();
  try {
    const data = await api(`/auth/${authMode === "register" ? "register" : "login"}`, {
      method: "POST",
      body: JSON.stringify(body)
    });
    token = data.token;
    currentUser = data.user;
    localStorage.setItem("examToken", token);
    localStorage.setItem("examUser", JSON.stringify(currentUser));
    closeDialogSmooth($("dlg"));
    $("form").reset();
    updateHeader();
    await loadData();
    toast(data.message, "success");
  } catch (e) {
    $("msg").textContent = e.message;
  }
});

$("closeDlg").onclick = () => closeDialogSmooth($("dlg"));
$("q").addEventListener("input", () => render({ animateGrid: false }));

$("notifyBtn").onclick = async () => {
  if (!currentUser) return openAuth();
  if (!myExams.length) return toast("Follow an exam first to see your reminders.", "info");
  const upcoming = myExams
    .filter((e) => daysLeft(e.examDate) >= 0)
    .sort((a, b) => new Date(a.examDate) - new Date(b.examDate));
  if (!upcoming.length) return toast("You have no upcoming followed exams.", "info");
  const message = upcoming
    .slice(0, 5)
    .map((e) => `${e.title}: ${dateText(e.examDate)} (${daysLeft(e.examDate)} days)`)
    .join("\n");
  if ("Notification" in window && Notification.permission === "granted") {
    new Notification("Your upcoming exams", { body: message });
    toast("Reminder notification sent.", "success");
  } else if ("Notification" in window && Notification.permission !== "denied") {
    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      new Notification("Your upcoming exams", { body: message });
      toast("Notifications enabled.", "success");
    } else {
      alert(message);
    }
  } else {
    alert(message);
  }
};

function openExamForm(exam = null) {
  if (!currentUser) return openAuth();
  $("examForm").reset();
  $("examMsg").textContent = "";
  $("examId").value = exam ? exam._id : "";
  $("examDlgTitle").textContent = exam ? "Edit your exam" : "Add an exam";
  $("examTitle").value = exam?.title || "";
  $("examCategory").value = exam?.category || "University";
  $("examDate").value = exam ? new Date(exam.examDate).toISOString().slice(0, 10) : "";
  $("examDescription").value = exam?.description || "";
  $("examUrl").value = exam?.officialUrl || "";
  $("examDlg").showModal();
}

$("addExamBtn").onclick = () => openExamForm();
$("closeExamDlg").onclick = () => closeDialogSmooth($("examDlg"));

$("examForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("examMsg").textContent = "";
  const id = $("examId").value;
  const body = {
    title: $("examTitle").value.trim(),
    category: $("examCategory").value,
    examDate: $("examDate").value,
    description: $("examDescription").value.trim(),
    officialUrl: $("examUrl").value.trim()
  };
  try {
    await api(id ? `/exams/${id}` : "/exams", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(body)
    });
    closeDialogSmooth($("examDlg"));
    await loadData();
    toast(id ? "Exam updated." : "Exam added.", "success");
  } catch (e) {
    $("examMsg").textContent = e.message;
  }
});

wireDialogDismiss($("dlg"));
wireDialogDismiss($("examDlg"));
observeReveals(document);
updateHeader();
setAuthMode("login");
loadData();
