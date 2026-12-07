// Shared by every page. What she enters stays in this browser (localStorage), so the pages can share it.
const lines = CSV.trim().split("\n"), head = lines[0].split(",");
const DATA = lines.slice(1).map(l => Object.fromEntries(l.split(",").map((v, i) => [head[i], v])));
const DATES = DATA.map(r => r.date);
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const FACES = { 1: "😩", 2: "😔", 3: "🙂", 4: "😀", 5: "🥳" };
const PAIN = ["none", "mild", "strong", "very strong"];
const PHASES = { normal: "Normal", pre3: "3 days before period", period1: "Period day 1", period2: "Period day 2", period3: "Period day 3" };
const TYPES = {
  pages:   { label: "Pages",         word: n => n === 1 ? "page" : "pages" },
  units:   { label: "Units", word: n => n === 1 ? "unit" : "units" },
  video:   { label: "Video minutes", word: () => "video min" },
  podcast: { label: "Podcast minutes", word: () => "podcast min" }
};

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const row = d => DATA.find(r => r.date === d);
const group = p => p === "pre3" ? "pre" : p.startsWith("period") ? "period" : "normal";
const nice = d => `${row(d).weekday}, Dec ${+d.slice(8)}`;
const prevDate = (d, n = 1) => DATES[DATES.indexOf(d) - n];
const amount = (type, n) => `${n} ${TYPES[type].word(n)}`;
const joinAnd = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];
const isWhole = v => /^\d{1,5}$/.test(v.trim());

// ---------- Saved state ----------
const KEY = "studyPlanner.v3";
const fresh = () => ({ date: DATES[0], saved: {}, override: {}, painAnswer: {}, dayType: {}, target: null, logged: {}, items: [], week: null, remind: null, subjects: [], subject: "", cards: [] });
let S = fresh();
function load() {
  S = fresh();
  try {
    const old = JSON.parse(localStorage.getItem("studyPlanner.workWeek")); // work week saved by version 2
    if (old && old.days && typeof old.end === "string") S.week = old;
    Object.assign(S, JSON.parse(localStorage.getItem(KEY)) || {});
  } catch (e) {}
  if (!DATES.includes(S.date)) S.date = DATES[0];
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

// ---------- Rules ----------
const shiftEnd = d => S.week ? (S.week.days[row(d).weekday] === "off" ? "off" : S.week.end) : row(d).shift_end;
const dayKind = d => { const e = shiftEnd(d); return !e ? S.dayType[d] || null : e === "off" ? "off" : "shift"; };
const cycleCost = d => row(d).phase === "normal" ? 0 : 2;
const points = d => S.saved[d].energy - S.saved[d].pain - cycleCost(d);
const isHard = d => !!S.saved[d] && points(d) <= 2;
const lightMinutes = d => isHard(d) ? 15 + 5 * Math.max(0, points(d)) : 15; // 0 or fewer: 15, 1: 20, 2: 25
const fullMinutes = kind => kind === "off" ? 60 : 40;
function weekDates(d) { // counters reset on Monday
  let i = DATES.indexOf(d);
  while (i > 0 && row(DATES[i]).weekday !== "Mon") i--;
  return DATES.slice(i, i + 7);
}
function weekTotals(d) { // the data, plus what she added up to this day
  const t = { pages: +row(d).pages_done_week, units: +row(d).units_done_week, video: 0, podcast: 0 };
  for (const x of weekDates(d)) if (x <= d && S.logged[x]) for (const k in t) t[k] += S.logged[x][k] || 0;
  return t;
}
function addLog(d, type, n) {
  const l = S.logged[d] = S.logged[d] || {};
  l[type] = (l[type] || 0) + n;
  if (!l[type]) delete l[type];
  save();
}
function addItem(kind, text, day) {
  const it = { id: Date.now() + "-" + Math.random().toString(36).slice(2, 7), kind, text, day, week: weekDates(S.date)[0], doneWeek: null };
  S.items.push(it); save();
  return it.id;
}
const itemsFor = wk => S.items.filter(i => i.week <= wk && (!i.doneWeek || i.doneWeek >= wk));

const askBox = (text, yes, yesAct, no, noAct) => `<div class="card ask" role="alert">${text}
  <div class="row"><button data-act="${yesAct}">${yes}</button><button data-act="${noAct}">${no}</button></div></div>`;
const actCard = a => `<a class="card act" href="content.html?id=${a.id}"><span class="status">${SECTIONS[a.section].icon} ${SECTIONS[a.section].name}</span>
  <b>${esc(a.title)}</b><span class="tag calm">${a.light ? "15–25" : a.min} min</span> ${a.light ? '<span class="tag pre">Light</span>' : ""}</a>`;

// ---------- Subject: what she studies. She types it; nothing is chosen for her ----------
const myCards = () => S.cards.filter(c => c.subject === S.subject);
function addSubject(text) {
  const name = text.trim().replace(/\s+/g, " ");
  if (!name) return false;
  const same = S.subjects.find(x => x.toLowerCase() === name.toLowerCase());
  if (!same) S.subjects.push(name);
  S.subject = same || name;
  S.cards.forEach(c => { if (!c.subject) c.subject = S.subject; }); // cards made before she named a subject
  save();
  return true;
}
function removeSubject(name) {
  S.subjects = S.subjects.filter(x => x !== name);
  S.cards = S.cards.filter(c => c.subject !== name);
  if (S.subject === name) S.subject = S.subjects[0] || "";
  save();
}
const subjectBox = () => !S.subjects.length || U.addSub
  ? `<div class="subject"><label for="newSub">What do you want to study?</label>
      <div class="row"><input id="newSub" maxlength="30" placeholder="Your subject"><button data-sub="add">Add</button></div></div>`
  : `<div class="subject"><label for="pickSub">What do you want to study?</label>
      <select id="pickSub">${S.subjects.map(x => `<option value="s${esc(x)}" ${x === S.subject ? "selected" : ""}>${esc(x)}</option>`).join("")}<option value="+">+ Add a subject</option></select></div>`;
function initSubject() {
  const main = document.querySelector("main");
  const add = () => { if (addSubject($("newSub").value)) U.addSub = false; else if (S.subjects.length) U.addSub = false; render(); };
  main.addEventListener("click", e => {
    if (e.target.closest("[data-sub=add]")) add();
    if (e.target.closest("#start") && $("newSub")) addSubject($("newSub").value); // typed, but Add not tapped
  });
  main.addEventListener("keydown", e => { if (e.target.id === "newSub" && e.key === "Enter" && !e.isComposing) add(); });
  main.addEventListener("change", e => {
    if (e.target.id !== "pickSub") return;
    U.addSub = e.target.value === "+";
    if (!U.addSub) { S.subject = e.target.value.slice(1); save(); }
    render();
    if (U.addSub) $("newSub").focus();
  });
}

// ---------- Date and tags (Today, Week) ----------
function renderDay() {
  const g = group(row(S.date).phase), e = shiftEnd(S.date);
  document.body.dataset.phase = g;
  if (!$("daybar")) return;
  $("daybar").innerHTML = `<select id="date" aria-label="Date">${DATES.map(d => `<option value="${d}" ${d === S.date ? "selected" : ""}>${nice(d)}</option>`).join("")}</select>
    <span class="tag ${g}">${PHASES[row(S.date).phase]}</span>
    <span class="tag calm" id="shiftTag">${!e ? "Shift unknown" : e === "off" ? "Day off" : "Work, ends " + esc(e)}</span>`;
}
function setDate(d) { S.date = d; U = newUi(); save(); render(); }

// ---------- Today ----------
const newUi = () => ({ addSub: false, cMsg: "", cAsk: null, draft: {}, editing: false, askOverride: false, msg: "", pending: null, tMsg: "", tEdit: false, tPending: null, iMsg: "", iAsk: null });
let U = newUi(), animate = false;

function renderCheckin() {
  const c = S.saved[S.date], dr = U.draft, box = $("checkin");
  if (c && !U.editing) {
    box.className = "card compact";
    box.innerHTML = `<span>Checked in: energy ${c.energy}, pain ${c.pain}</span><button class="textbtn" data-act="edit">Edit</button>`;
    return;
  }
  box.className = "card";
  const ready = dr.energy !== undefined && dr.pain !== undefined;
  const same = c && dr.energy === c.energy && dr.pain === c.pain;
  const pick = (k, v, face, word) => `<button data-k="${k}" data-v="${v}" aria-label="${k} ${word}" aria-pressed="${dr[k] === v}" class="${dr[k] === v ? "on" : ""}">${face}<span class="n">${word}</span></button>`;
  box.innerHTML = `<h2>How do you feel?</h2>
    <div class="label">Energy</div><div class="choices" id="energy">${[1, 2, 3, 4, 5].map(v => pick("energy", v, `<span class="emo" aria-hidden="true">${FACES[v]}</span>`, v)).join("")}</div>
    <div class="label">Pain</div><div class="choices p" id="pain">${[0, 1, 2, 3].map(v => pick("pain", v, `<span class="dot l${v}" aria-hidden="true"></span>`, `${v} ${PAIN[v]}`)).join("")}</div>
    ${same ? `<button class="primary done" data-act="close">Saved ✓</button>` : `<button class="primary" data-act="save" ${ready ? "" : "disabled"}>${c ? "Update" : "Save"}</button>`}`;
}

function renderToday() {
  renderCheckin();
  const d = S.date, c = S.saved[d], area = $("taskArea"), prev = prevDate(d);
  $("browse").classList.toggle("hidden", isHard(d));
  if (!c) { area.innerHTML = `<div class="card"><div class="big">Check in first</div></div>`; return; }
  if (c.pain === 3 && prev && S.saved[prev] && S.saved[prev].pain === 3 && !S.painAnswer[d]) {
    area.innerHTML = askBox("Pain 3 two days in a row. Still want today's task?", "Yes", "pain-yes", "Not today", "pain-no"); return;
  }
  if (S.painAnswer[d] === "no") { area.innerHTML = `<div class="card"><div class="big">No task today</div></div>`; return; }
  const kind = dayKind(d);
  if (!kind) { area.innerHTML = askBox("Is today a work day or a day off?", "Work day", "kind-shift", "Day off", "kind-off"); return; }

  const pts = points(d), hard = isHard(d), light = hard && !S.override[d];
  const easy = lightMinutes(d), mins = light ? easy : pts === 3 ? 40 : fullMinutes(kind);
  const ideas = light ? (myCards().length ? ["my-cards"] : ["reread", "tell-back", "summary"]) : mins === 60 ? ["compare-two"] : ["new-lesson"];
  const idea = ACTIVITIES.find(a => a.id === ideas[DATES.indexOf(d) % ideas.length]);
  const cost = cycleCost(d);
  area.innerHTML = `<div class="card task ${light ? "light" : "normal"}${animate ? " enter" : ""}">
      <div class="top"><div class="icon" aria-hidden="true">${light ? "🌙" : kind === "off" ? "☀️" : "📖"}</div>
      <div><div class="title">${light ? `${mins} min light review` : `${mins} min review + something new`}</div>
      <div>${light ? `${mins} minutes is enough today.` : kind === "off" ? "A longer session on your day off." : "A steady session after work."}</div></div></div>
      ${subjectBox()}
      <a class="btn primary" id="start" href="content.html?id=${idea.id}">Start</a>
      <a class="link" href="filter.html?min=${light ? 15 : mins}">Study another way</a>
    </div>
    ${U.askOverride ? askBox("Normal plan 3 hard days in a row. Switch anyway?", "Yes", "ov-yes", `Keep ${easy} min`, "ov-no")
      : light ? `<button class="textbtn quiet" data-act="override">I feel fine, give me the normal plan</button>`
      : hard ? `<button class="textbtn quiet" data-act="undo">Back to ${easy} min</button>` : ""}
    <details><summary>Why ${mins} minutes?</summary>
      ${hard && !light ? "You chose the normal plan." : `Energy adds ${c.energy}. Pain takes away ${c.pain}.${cost ? ` The days around your period take away ${cost}.` : ""} That makes ${pts}.`}
      <a class="link" href="content.html?id=how-it-works">How it works</a></details>`;
}

function initToday() {
  $("browse").querySelector(".tiles").innerHTML = Object.entries(SECTIONS).map(([k, s]) => `<a class="btn" href="section.html?type=${k}">${s.icon} ${s.name}</a>`).join("");
  $("checkin").addEventListener("click", e => {
    const k = e.target.closest("[data-k]"), a = e.target.closest("[data-act]"), d = S.date;
    if (k) {
      U.draft[k.dataset.k] = +k.dataset.v; renderCheckin();
      $("checkin").querySelector(`[data-k="${k.dataset.k}"][data-v="${k.dataset.v}"]`).focus({ preventScroll: true });
      return;
    }
    if (!a) return;
    if (a.dataset.act === "edit") { U.editing = true; U.draft = { ...S.saved[d] }; }
    if (a.dataset.act === "close") U.editing = false;
    if (a.dataset.act === "save") {
      S.saved[d] = { energy: U.draft.energy, pain: U.draft.pain };
      delete S.painAnswer[d]; delete S.override[d];
      U = newUi(); animate = true; save();
    }
    render();
    if (a.dataset.act === "save") window.scrollTo(0, 0);
  });
  $("taskArea").addEventListener("click", e => {
    const a = e.target.closest("[data-act]"); if (!a) return;
    const d = S.date;
    switch (a.dataset.act) {
      case "override": {
        const before = [prevDate(d), prevDate(d, 2)];
        if (before.every(x => x && isHard(x) && S.override[x])) U.askOverride = true; else S.override[d] = true;
        break;
      }
      case "ov-yes": S.override[d] = true; U.askOverride = false; break;
      case "ov-no": U.askOverride = false; break;
      case "undo": delete S.override[d]; break;
      case "pain-yes": S.painAnswer[d] = "yes"; break;
      case "pain-no": S.painAnswer[d] = "no"; break;
      case "kind-shift": S.dayType[d] = "shift"; break;
      case "kind-off": S.dayType[d] = "off"; break;
    }
    animate = true; save(); render();
  });
}

// ---------- Week ----------
function renderWeek() {
  const d = S.date, wk = weekDates(d), tg = S.target, tot = weekTotals(d);
  $("strip").innerHTML = `<div class="strip">${wk.map(x => `<button class="day${x === d ? " sel" : ""}" data-date="${x}" aria-pressed="${x === d}" aria-label="${nice(x)}, ${PHASES[row(x).phase]}${S.saved[x] ? ", checked in" : ""}">
      <div class="wd">${row(x).weekday}</div><div class="dn">${+x.slice(8)}</div><div class="ph ${group(row(x).phase)}"></div>
      <div class="sh">${shiftEnd(x) === "off" ? "off" : "work"}</div><div class="ck">${S.saved[x] ? "✓" : ""}</div></button>`).join("")}</div>
    <div class="legend"><span>Normal</span><span class="pre">Before period</span><span class="period">Period</span></div>`;

  const keys = tg ? Object.keys(TYPES).filter(k => tg[k]) : [];
  if (!tg) $("counts").innerHTML = `<div class="big">Set your weekly targets first</div><a class="link" href="#targets">Go to targets</a>`;
  else {
    const left = keys.filter(k => tot[k] < tg[k]).map(k => amount(k, tg[k] - tot[k]));
    const extra = Object.keys(TYPES).filter(k => !tg[k] && k in (S.logged[d] || {}) || (!tg[k] && (k === "video" || k === "podcast") && tot[k])).map(k => amount(k, tot[k]));
    $("counts").innerHTML = `<div class="big">${keys.map(k => `${tot[k]} of ${amount(k, tg[k])}`).join(", ")}</div>
      ${keys.map(k => `<div class="bar"><div class="row between"><span>${TYPES[k].label}</span><span>${tot[k]} / ${tg[k]}</span></div>
        <div class="track" role="progressbar" aria-label="${TYPES[k].label}" aria-valuenow="${Math.min(tot[k], tg[k])}" aria-valuemin="0" aria-valuemax="${tg[k]}"><div class="fill${tot[k] >= tg[k] ? " done" : ""}" style="width:${Math.min(100, tot[k] / tg[k] * 100)}%"></div></div></div>`).join("")}
      <p id="left" style="margin:12px 0 0">${left.length ? joinAnd(left) + " left" : "Target reached"}</p>
      ${extra.length ? `<p class="status" style="margin:4px 0 0">Also this week: ${joinAnd(extra)}</p>` : ""}`;
  }

  const l = S.logged[d], type = U.type || "pages";
  $("log").innerHTML = `<h2>What did you study?</h2>
    <div class="row"><select id="logType" aria-label="Type of study">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${k === type ? "selected" : ""}>${v.label}</option>`).join("")}</select>
    <input id="logN" class="num" inputmode="numeric" aria-label="How many" placeholder="0"><button data-act="log">Add</button></div>
    ${U.msg ? `<div class="error" role="alert">${U.msg}</div>` : ""}
    ${U.pending ? askBox(`${U.pending.n} pages in one go is more than 60. Add anyway?`, "Add", "log-yes", "Change", "log-no") : ""}
    ${l && Object.keys(l).length ? `<p class="status" style="margin:10px 0 0">Added on ${nice(d)}: ${joinAnd(Object.keys(l).map(k => amount(k, l[k])))}</p>` : ""}`;

  const items = itemsFor(wk[0]), done = items.filter(i => i.doneWeek === wk[0]).length;
  $("list").innerHTML = `<div class="row between"><h2>Homework and to-dos</h2>${items.length ? `<span class="status">${done} of ${items.length} done</span>` : ""}</div>
    ${items.length ? `<ul class="items">${items.map(i => {
      const ok = i.doneWeek === wk[0], day = i.week === wk[0] && i.day ? ", " + i.day : "";
      return `<li><label><input type="checkbox" data-tick="${i.id}" ${ok ? "checked" : ""}><span><span class="${ok ? "done" : ""}">${esc(i.text)}</span><small>${i.kind === "homework" ? "Homework" : "To-do"}${day}</small></span></label>
        <button class="textbtn" data-act="i-del" data-id="${i.id}" aria-label="Remove ${esc(i.text)}">Remove</button></li>`;
    }).join("")}</ul>` : `<p class="status" style="margin-top:0">Nothing here yet.</p>`}
    ${U.iAsk ? askBox("This one isn't ticked. Remove it?", "Remove", "i-yes", "Keep it", "i-no") : ""}
    <div class="row"><input id="iText" class="grow" maxlength="80" aria-label="What is it?" placeholder="Essay outline" value="${esc(U.iText || "")}">
    <select id="iKind" aria-label="Kind"><option value="homework">Homework</option><option value="todo" ${U.iKind === "todo" ? "selected" : ""}>To-do</option></select>
    <select id="iDay" aria-label="Day"><option value="">Any day</option>${WEEKDAYS.map(w => `<option ${U.iDay === w ? "selected" : ""}>${w}</option>`).join("")}</select><button data-act="i-add">Add</button></div>
    ${U.iMsg ? `<div class="error" role="alert">${U.iMsg}</div>` : ""}`;

  const form = !tg || U.tEdit, val = U.tVals || tg || {};
  $("targets").innerHTML = `<h2>Weekly targets</h2>${form ? `<p class="status" style="margin-top:0">Fill in the ones you want.</p>
    <div class="targets">${Object.entries(TYPES).map(([k, v]) => `<label>${v.label}<input data-t="${k}" inputmode="numeric" value="${esc(val[k] || "")}"></label>`).join("")}</div>
    <button class="primary" data-act="t-save">Save targets</button>
    ${U.tMsg ? `<div class="error" role="alert">${U.tMsg}</div>` : ""}
    ${U.tPending ? askBox("More than 60 pages this week. Save anyway?", "Save", "t-yes", "Change", "t-no") : ""}`
    : `<div class="row between"><span>Target: ${keys.map(k => amount(k, tg[k])).join(", ")}</span><button class="textbtn" data-act="t-edit">Change</button></div>`}`;
}

function initWeek() {
  // Keep half-typed text when something else on the page redraws it.
  document.querySelector("main").addEventListener("input", e => {
    const t = e.target;
    if (t.id === "iText") U.iText = t.value;
    if (t.id === "iKind") U.iKind = t.value;
    if (t.id === "iDay") U.iDay = t.value;
    if (t.id === "logType") U.type = t.value;
    if (t.dataset.t) U.tVals = Object.fromEntries([...document.querySelectorAll("[data-t]")].map(i => [i.dataset.t, i.value]));
  });
  document.querySelector("main").addEventListener("change", e => {
    const id = e.target.dataset.tick; if (!id) return;
    S.items.find(i => i.id === id).doneWeek = e.target.checked ? weekDates(S.date)[0] : null;
    U.iAsk = null; save(); render();
  });
  document.querySelector("main").addEventListener("keydown", e => {
    if (e.key !== "Enter" || e.isComposing) return;
    const act = { iText: "i-add", logN: "log" }[e.target.id] || (e.target.dataset.t && "t-save");
    if (act) document.querySelector(`[data-act="${act}"]`).click();
  });
  document.querySelector("main").addEventListener("click", e => {
    const day = e.target.closest("[data-date]"), a = e.target.closest("[data-act]"), d = S.date;
    if (day) { setDate(day.dataset.date); return; }
    if (!a) return;
    const remove = id => { S.items = S.items.filter(i => i.id !== id); U.iAsk = null; };
    const setTarget = t => { S.target = t; U.tEdit = false; U.tPending = null; U.tVals = null; };
    switch (a.dataset.act) {
      case "log": {
        const v = $("logN").value, type = $("logType").value;
        U.msg = ""; U.pending = null;
        if (!isWhole(v) || +v < 1) U.msg = "Enter a whole number above 0";
        else if (type === "pages" && +v > 60) U.pending = { type, n: +v };
        else addLog(d, type, +v);
        break;
      }
      case "log-yes": addLog(d, U.pending.type, U.pending.n); U.pending = null; break;
      case "log-no": U.pending = null; break;
      case "i-add":
        U.iMsg = "";
        if (!$("iText").value.trim()) U.iMsg = "Write what it is first";
        else { addItem($("iKind").value, $("iText").value.trim(), $("iDay").value); U.iText = ""; }
        break;
      case "i-del": if (S.items.find(i => i.id === a.dataset.id).doneWeek) remove(a.dataset.id); else U.iAsk = a.dataset.id; break;
      case "i-yes": remove(U.iAsk); break;
      case "i-no": U.iAsk = null; break;
      case "t-edit": U.tEdit = true; break;
      case "t-save": {
        const t = {}; let ok = true;
        document.querySelectorAll("[data-t]").forEach(i => { const v = i.value.trim() || "0"; if (!isWhole(v)) ok = false; else if (+v) t[i.dataset.t] = +v; });
        U.tMsg = ""; U.tPending = null;
        if (!ok || !Object.keys(t).length) U.tMsg = "Enter at least 1";
        else if (t.pages > 60) U.tPending = t;
        else setTarget(t);
        break;
      }
      case "t-yes": setTarget(U.tPending); break;
      case "t-no": U.tPending = null; break;
    }
    save(); render();
  });
}

// ---------- Find (filter page) ----------
const F = { q: "", min: "", open: [] }; // open: the types whose block is open
function saveFind() { // in the address, so Back from an activity brings the same view
  const qs = new URLSearchParams(Object.entries({ q: F.q, min: F.min, type: F.open.join(",") }).filter(([, v]) => v)).toString();
  try { history.replaceState(null, "", "filter.html" + (qs ? "?" + qs : "")); } catch (e) {}
}
function renderFind() {
  $("mins").innerHTML = [["", "Any"], ["15", "15–25 min, light"], ["40", "40 min"], ["60", "60 min"]].map(([v, label]) =>
    `<button data-min="${v}" aria-pressed="${F.min === v}" class="${F.min === v ? "on" : ""}">${label}</button>`).join("");
  const words = F.q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = ACTIVITIES.filter(a => a.section && (!F.min || a.min === +F.min) &&
    words.every(w => [a.title, a.intro, SECTIONS[a.section].name, ...(a.steps || [])].join(" ").toLowerCase().includes(w)));
  $("results").innerHTML = hits.length ? Object.entries(SECTIONS).map(([k, s]) => {
    const list = hits.filter(a => a.section === k);
    return list.length ? `<details class="card block" data-type="${k}" ${words.length || F.open.includes(k) ? "open" : ""}>
      <summary><span class="icon" aria-hidden="true">${s.icon}</span><span class="what"><b>${s.name}</b>${s.pick}</span></summary>
      ${list.map(a => `<a class="pick" href="content.html?id=${a.id}"><b>${esc(a.title)}</b><span>${a.intro}</span><span class="tag ${a.light ? "pre" : "calm"}">${a.light ? "15–25 min, light" : a.min + " min"}</span></a>`).join("")}</details>` : "";
  }).join("") : `<div class="card"><div class="big">Nothing matches</div><button class="primary" data-clear>Clear filters</button></div>`;
  saveFind();
}
function initFind() {
  const p = new URLSearchParams(location.search);
  F.q = p.get("q") || "";
  F.open = (p.get("type") || "").split(",").filter(k => Object.hasOwn(SECTIONS, k));
  F.min = ["15", "40", "60"].includes(p.get("min")) ? p.get("min") : "";
  $("q").value = F.q;
  $("q").addEventListener("input", e => { F.q = e.target.value; renderFind(); });
  document.querySelector("main").addEventListener("click", e => {
    const b = e.target.closest("[data-min]"), sum = e.target.closest(".block summary");
    if (b) { F.min = b.dataset.min; renderFind(); document.querySelector(`[data-min="${F.min}"]`).focus(); }
    if (sum && !F.q.trim()) { // runs just before the browser opens or closes the block
      const box = sum.parentNode, k = box.dataset.type;
      F.open = F.open.filter(x => x !== k);
      if (!box.open) F.open.push(k);
      saveFind();
    }
    if (e.target.closest("[data-clear]")) { F.q = F.min = ""; $("q").value = ""; renderFind(); window.scrollTo(0, 0); }
  });
}

// ---------- Section page ----------
function renderSection() {
  const p = new URLSearchParams(location.search).get("type"), type = Object.hasOwn(SECTIONS, p) ? p : "reading", s = SECTIONS[type];
  document.title = `${s.name} · Study Planner`;
  $("sections").innerHTML = Object.entries(SECTIONS).map(([k, x]) => `<a class="btn" href="section.html?type=${k}" ${k === type ? 'aria-current="page"' : ""}>${x.icon} ${x.name}</a>`).join("");
  $("title").textContent = `${s.icon} ${s.name}`;
  $("about").textContent = s.about;
  $("results").innerHTML = ACTIVITIES.filter(a => a.section === type).map(actCard).join("");
  $("more").href = `filter.html?type=${type}`;
  $("more").textContent = `Filter ${s.name.toLowerCase()} by minutes`;
}

// ---------- Content page ----------
let lastAdd = null;
const contentMin = a => a.light ? lightMinutes(S.date) : a.min;
const countN = a => a.light && (a.count.type === "video" || a.count.type === "podcast") ? contentMin(a) : a.count.n;
const activity = () => ACTIVITIES.find(a => a.id === (new URLSearchParams(location.search).get("id") || "how-it-works"));
function ownCards() {
  const list = myCards();
  return `${list.length ? list.map(c => `<div class="cardrow"><button class="flip" data-flip="${c.id}" aria-expanded="false">${esc(c.front)}<span>Tap to check</span></button>
      <button class="textbtn" data-act="c-del" data-id="${c.id}" aria-label="Remove ${esc(c.front)}">Remove</button></div>
      ${U.cAsk === c.id ? askBox("Remove this card?", "Remove", "c-yes", "Keep it", "c-no") : ""}`).join("")
      : `<div class="card"><div class="big">No cards yet</div><p style="margin:6px 0 0">Make one below, or <a href="content.html?id=tell-back">say what you remember</a> instead. That needs no cards.</p></div>`}
    <details ${!list.length || U.cMsg || U.cOpen ? "open" : ""}><summary>Add a card</summary>
      <div class="targets"><label>Front<input id="cFront" maxlength="200" placeholder="A word or question" value="${esc(U.cFront || "")}"></label>
      <label>Back<input id="cBack" maxlength="300" placeholder="The answer" value="${esc(U.cBack || "")}"></label></div>
      <button class="primary" data-act="c-add">Add card</button>
      ${U.cMsg ? `<div class="error" role="alert">${U.cMsg}</div>` : ""}</details>`;
}
function renderContent() {
  const a = activity(), box = $("article");
  if (!a) { box.innerHTML = `<h1>We can't find that activity</h1><a class="btn primary" href="filter.html">Find another one</a>`; return; }
  document.title = `${a.title} · Study Planner`;
  const s = SECTIONS[a.section];
  const table = (h, rows) => `<div class="card"><h2>${h}</h2><table>${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join("")}</table></div>`;
  const what = a.count && amount(a.count.type, countN(a));
  const others = s ? ACTIVITIES.filter(x => x.section && x.id !== a.id && x.min === a.min && x.section !== a.section).slice(0, 2) : [];
  box.innerHTML = `${s ? `<a class="link" href="section.html?type=${a.section}">← ${s.name}</a>` : ""}
    <h1>${esc(a.title)}</h1>
    ${s ? `<p style="margin:0"><span class="tag calm">${contentMin(a)} min</span> ${a.light ? '<span class="tag pre">Light</span>' : ""}</p>` : ""}
    <p>${a.intro}</p>
    ${a.table ? table("Adding up the points", a.table) + table("What the points mean", a.table2) + `<p>${a.note}</p><a class="btn primary" href="index.html">Check in</a>` : ""}
    ${s && !a.list ? subjectBox() : ""}
    ${a.own ? ownCards() : ""}
    ${a.steps ? `<div class="card"><h2>Steps</h2><ol>${a.steps.map(x => `<li>${x.replace("{min}", contentMin(a))}</li>`).join("")}</ol></div>` : ""}
    <div id="finish"></div>
    ${others.length ? `<h2 style="margin-top:20px">${a.light ? "Also light" : `Also ${a.min} minutes`}</h2><div class="grid">${others.map(actCard).join("")}</div>` : ""}`;
  renderFinish(a, what);
}
function renderFinish(a, what) {
  if (!a.section) return;
  $("finish").innerHTML = lastAdd ? `<div class="card" role="status">Added ${lastAdd.text} ${lastAdd.log ? "on" : "to your list for the week of"} ${nice(lastAdd.log ? lastAdd.date : weekDates(lastAdd.date)[0])}.
      <div class="row"><a class="link" href="week.html">See my week</a><button class="textbtn" data-act="undo-add">Undo</button></div></div>`
    : a.count ? `<button class="primary" data-act="add">I did it: add ${what}</button><p class="status">Goes to ${nice(S.date)}.</p>`
    : a.list ? `<button class="primary" data-act="add">Add to my list</button>`
    : `<p class="status">This is review, so there is nothing to record. You're done when you stop.</p>`;
}
function initContent() {
  $("article").addEventListener("input", e => { if (e.target.id === "cFront" || e.target.id === "cBack") U[e.target.id] = e.target.value; });
  $("article").addEventListener("keydown", e => { if (e.target.id === "cBack" && e.key === "Enter" && !e.isComposing) document.querySelector("[data-act=c-add]").click(); });
  $("article").addEventListener("click", e => {
    const f = e.target.closest("[data-flip]"), b = e.target.closest("[data-act]"), a = activity();
    if (f) {
      const open = f.getAttribute("aria-expanded") === "true";
      f.setAttribute("aria-expanded", !open);
      f.querySelector("span").textContent = open ? "Tap to check" : S.cards.find(c => c.id === f.dataset.flip).back;
    }
    if (!b) return;
    if (b.dataset.act.startsWith("c-")) {
      const act = b.dataset.act;
      if (act === "c-del") U.cAsk = b.dataset.id;
      if (act === "c-no") U.cAsk = null;
      if (act === "c-yes") { S.cards = S.cards.filter(c => c.id !== U.cAsk); U.cAsk = null; }
      if (act === "c-add") {
        const front = $("cFront").value.trim(), back = $("cBack").value.trim();
        U.cMsg = front && back ? "" : "Fill in both sides";
        if (!U.cMsg) { S.cards.push({ id: Date.now() + "-" + S.cards.length, subject: S.subject, front, back }); U.cFront = U.cBack = ""; U.cOpen = true; }
      }
      save(); render();
      if (act === "c-add" && !U.cMsg) $("cFront").focus();
      return;
    }
    if (b.dataset.act === "add") {
      if (a.count) { const n = countN(a); addLog(S.date, a.count.type, n); lastAdd = { log: true, n, date: S.date, text: amount(a.count.type, n) }; }
      else lastAdd = { date: S.date, id: addItem(a.list.kind, a.list.text, ""), text: `“${a.list.text}”` };
    } else {
      if (lastAdd.log) addLog(lastAdd.date, a.count.type, -lastAdd.n); else { S.items = S.items.filter(i => i.id !== lastAdd.id); save(); }
      lastAdd = null;
    }
    renderFinish(a, a.count && amount(a.count.type, countN(a)));
  });
}

// ---------- Reminders: a calendar file, because a closed web page can't ring ----------
function reminderTimes(first, time) { // 3 days before to day 3, leaving out what is already past
  return [-3, -2, -1, 0, 1, 2].map(n => { const t = new Date(`${first}T${time}`); t.setDate(t.getDate() + n); return t; }).filter(t => t > new Date());
}
function reminderFile(first, time) {
  const two = n => String(n).padStart(2, "0"), days = reminderTimes(first, time), t = days[0];
  const start = `${t.getFullYear()}${two(t.getMonth() + 1)}${two(t.getDate())}T${two(t.getHours())}${two(t.getMinutes())}00`; // no time zone: rings at this hour wherever she is
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Study Planner//EN", "BEGIN:VEVENT", `UID:study-planner-${first}`, `DTSTAMP:${stamp}`,
    `DTSTART:${start}`, "DURATION:PT15M", `RRULE:FREQ=DAILY;COUNT=${days.length}`, "SUMMARY:How do you feel today?", `URL:${new URL("index.html", location.href).href}`,
    "TRANSP:TRANSPARENT", "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:How do you feel today?", "TRIGGER:PT0S", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
}
function addReminders() {
  const n = reminderTimes(W.first, W.time).length, a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([reminderFile(W.first, W.time)], { type: "text/calendar;charset=utf-8" }));
  if (!/iPhone|iPad/.test(navigator.userAgent)) a.download = "study-reminders.ics"; // iPhone opens the file in Calendar instead
  a.click();
  S.remind = { first: W.first, time: W.time }; save();
  W.rAsk = false;
  W.rMsg = `Your calendar file has ${n} ${n === 1 ? "alert" : "alerts"}. Open it and tap Add. On iPhone, use Safari.`;
}

// ---------- Side panel: work week and reminders ----------
let W = null; // the work week being edited
const sampleWeek = () => ({ days: Object.fromEntries(WEEKDAYS.map(w => [w, DATA.find(r => r.weekday === w).shift_end === "off" ? "off" : "work"])), end: "18:00" });
const openWeek = () => { const w = S.week || sampleWeek(); W = { first: "", time: "18:30", ...S.remind, rMsg: "", rAsk: false, days: { ...w.days }, end: w.end, msg: "", ask: false, clear: false }; };
function renderPanel() {
  $("panel").innerHTML = `<div class="row between"><h2 style="margin:0">Settings</h2><button data-act="p-close">Close</button></div>
    <h2 style="margin-top:16px">My work week</h2>
    <p class="status">Tap a day to switch it between work and off.</p>
    <div class="wkdays">${WEEKDAYS.map(d => { const on = W.days[d] === "work"; return `<button data-day="${d}" class="${on ? "on" : ""}" aria-pressed="${on}" aria-label="${d}: ${on ? "Work" : "Off"}"><b>${d}</b>${on ? "Work" : "Off"}</button>`; }).join("")}</div>
    <label>Shift ends <input type="time" id="wEnd" value="${esc(W.end)}"></label>
    <button class="primary" data-act="w-save">Save work week</button>
    ${W.msg ? `<div class="${W.msg.startsWith("Enter") ? "error" : "status"}" role="status" style="margin-top:8px">${W.msg}</div>` : ""}
    ${W.ask ? askBox(`Ends at ${esc(W.end)}. Is that a night shift? Save anyway?`, "Save", "w-yes", "Change", "w-no") : ""}
    ${S.week ? `<button class="textbtn" data-act="w-reset">Reset to sample week</button>` : ""}
    <hr><h2>My subjects</h2>
    ${S.subjects.length ? `<ul class="items">${S.subjects.map((x, i) => `<li><span class="name">${esc(x)}</span><button class="textbtn" data-act="s-del" data-i="${i}" aria-label="Remove ${esc(x)}">Remove</button></li>`).join("")}</ul>` : ""}
    ${W.sAsk ? askBox(`Remove ${esc(W.sAsk)} and its cards?`, "Remove", "s-yes", "Keep it", "s-no") : ""}
    <div class="row"><input id="sNew" maxlength="30" aria-label="New subject" placeholder="Your subject"><button data-act="s-add">Add</button></div>
    <hr><h2>Reminders around my period</h2>
    <p class="status">One calendar alert a day for 6 days: the 3 days before, and the first 3 days. The alert only says “How do you feel today?”</p>
    <div class="fields"><label>First day of my next period <input type="date" id="rFirst" value="${esc(W.first)}"></label>
    <label>Remind me at <input type="time" id="rTime" value="${esc(W.time)}"></label></div>
    <button class="primary" data-act="r-add">Add to my calendar</button>
    ${W.rMsg ? `<div class="${/^(Enter|Those)/.test(W.rMsg) ? "error" : "status"}" role="status" style="margin-top:8px">${W.rMsg}</div>` : ""}
    ${W.rAsk ? askBox("That is more than 45 days away. Is the date right?", "Yes", "r-yes", "Change", "r-no") : ""}
    <hr><p class="status">Everything you enter stays in this browser. Nobody else can see it from their phone.</p>
    ${W.clear ? askBox("Delete your check-ins, subjects, cards, targets, list and settings? You can't undo this. Alerts already in your calendar stay there.", "Delete", "c-yes", "Keep", "c-no") : `<button data-act="c-ask">Clear my data</button>`}`;
}
function initPanel() {
  const p = $("panel");
  $("openPanel").addEventListener("click", () => { openWeek(); renderPanel(); p.showModal(); });
  p.addEventListener("input", e => { const k = { wEnd: "end", rFirst: "first", rTime: "time" }[e.target.id]; if (k) W[k] = e.target.value; });
  p.addEventListener("click", e => {
    if (e.target === p) { const r = p.getBoundingClientRect(); if (e.clientX && e.clientX < r.left) p.close(); return; }
    const day = e.target.closest("[data-day]"), a = e.target.closest("[data-act]");
    if (day) {
      const d = day.dataset.day; W.days[d] = W.days[d] === "work" ? "off" : "work"; W.msg = ""; renderPanel();
      p.querySelector(`[data-day="${d}"]`).focus(); return;
    }
    if (!a) return;
    const commit = () => { S.week = { days: { ...W.days }, end: W.end }; W.ask = false; W.msg = "Saved in this browser."; save(); };
    const works = Object.values(W.days).includes("work");
    switch (a.dataset.act) {
      case "p-close": p.close(); return;
      case "w-save":
        W.ask = false; W.msg = "";
        if (works && !W.end) W.msg = "Enter an end time";
        else if (works && (W.end >= "23:00" || W.end < "06:00")) W.ask = true;
        else commit();
        break;
      case "w-yes": commit(); break;
      case "w-no": W.ask = false; break;
      case "w-reset": S.week = null; try { localStorage.removeItem("studyPlanner.workWeek"); } catch (err) {} save(); openWeek(); W.msg = "Back to the sample week."; break;
      case "s-add": addSubject($("sNew").value); break;
      case "s-del": { const x = S.subjects[a.dataset.i]; if (S.cards.some(c => c.subject === x)) W.sAsk = x; else removeSubject(x); break; }
      case "s-yes": removeSubject(W.sAsk); W.sAsk = null; break;
      case "s-no": W.sAsk = null; break;
      case "r-add": {
        W.rAsk = false; W.rMsg = "";
        if (!W.first || !W.time) { W.rMsg = "Enter the first day and a time"; break; }
        if (!reminderTimes(W.first, W.time).length) { W.rMsg = "Those days are over. Enter your next period."; break; }
        if (new Date(W.first + "T00:00") - Date.now() > 45 * 864e5) W.rAsk = true; else addReminders();
        break;
      }
      case "r-yes": addReminders(); break;
      case "r-no": W.rAsk = false; break;
      case "c-ask": W.clear = true; break;
      case "c-no": W.clear = false; break;
      case "c-yes":
        try { localStorage.removeItem(KEY); localStorage.removeItem("studyPlanner.workWeek"); } catch (err) {}
        S = fresh(); U = newUi(); lastAdd = null; openWeek(); W.msg = "Your data is cleared."; break;
    }
    renderPanel(); render();
  });
}

// ---------- Start ----------
const PAGES = { today: [initToday, renderToday], week: [initWeek, renderWeek], find: [initFind, renderFind], section: [() => {}, renderSection], content: [initContent, renderContent] };
const [init, draw] = PAGES[document.body.dataset.page];
function render() { renderDay(); draw(); animate = false; }
load(); initPanel(); initSubject(); init(); render();
if ($("daybar")) $("daybar").addEventListener("change", e => setDate(e.target.value));
window.addEventListener("pageshow", e => { if (e.persisted) { load(); U = newUi(); render(); } }); // coming back with the Back button
