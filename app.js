const $ = (id) => document.getElementById(id);
const DAY = 24 * 60 * 60 * 1000;
// crypto.randomUUID is missing on older phones/tablets, so fall back to a simple random id.
const newId = () => crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);

// ---------- Family code (keeps each family's list separate) ----------
function getFamilyCode() {
  const url = new URL(location.href);
  let code = url.searchParams.get("family") || localStorage.getItem("familyCode");
  if (!code) {
    code = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
  }
  localStorage.setItem("familyCode", code);
  if (url.searchParams.get("family") !== code) {
    url.searchParams.set("family", code);
    history.replaceState(null, "", url);
  }
  return code;
}

// ---------- Storage backends ----------
function localStore() {
  const KEY = "tasks";
  const read = () => JSON.parse(localStorage.getItem(KEY) || "[]");
  const write = (list) => localStorage.setItem(KEY, JSON.stringify(list));
  let listener = () => {};
  const emit = () => listener(read());
  window.addEventListener("storage", (e) => e.key === KEY && emit());
  return {
    label: "💾 บันทึกในเครื่องนี้เท่านั้น",
    subscribe(fn) { listener = fn; emit(); },
    async add(task) { write([...read(), { id: newId(), ...task }]); emit(); },
    async update(id, patch) { write(read().map((t) => (t.id === id ? { ...t, ...patch } : t))); emit(); },
    async remove(id) { write(read().filter((t) => t.id !== id)); emit(); },
  };
}

async function firebaseStore(config, family) {
  const v = "10.12.2";
  const { initializeApp } = await import(`https://www.gstatic.com/firebasejs/${v}/firebase-app.js`);
  const fs = await import(`https://www.gstatic.com/firebasejs/${v}/firebase-firestore.js`);
  const db = fs.initializeFirestore(initializeApp(config), {
    localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }),
  });
  const col = fs.collection(db, "families", family, "tasks");
  return {
    label: "☁️ ซิงค์ทุกเครื่องแล้ว",
    subscribe(fn) {
      fs.onSnapshot(col, (snap) => fn(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        (err) => setStatus("⚠️ เชื่อมต่อไม่ได้: " + err.code));
    },
    add: (task) => fs.addDoc(col, task),
    update: (id, patch) => fs.updateDoc(fs.doc(col, id), patch),
    remove: (id) => fs.deleteDoc(fs.doc(col, id)),
  };
}

// ---------- UI helpers ----------
function setStatus(msg) { $("status").textContent = msg; }
function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.style.display = "block";
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (el.style.display = "none"), 2500);
}
function speak(text) {
  if (!("speechSynthesis" in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "th-TH";
  speechSynthesis.speak(u);
}
function timeAgo(ms) {
  const m = Math.floor((Date.now() - ms) / 60000);
  if (m < 1) return "เมื่อสักครู่";
  if (m < 60) return `${m} นาทีที่แล้ว`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ชั่วโมงที่แล้ว`;
  return `${Math.floor(h / 24)} วันที่แล้ว`;
}
function formatTime(ms) {
  const d = new Date(ms);
  const time = d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
  if (ms >= startOfToday()) return `วันนี้ ${time} น.`;
  if (ms >= startOfToday() - DAY) return `เมื่อวาน ${time} น.`;
  return `${d.toLocaleDateString("th-TH", { day: "numeric", month: "short" })} ${time} น.`;
}
function startOfToday() { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }

// ---------- App ----------
let store;
let tasks = [];
let selectedWho = "";

function render() {
  const todo = tasks.filter((t) => !t.doneAt).sort((a, b) => a.createdAt - b.createdAt);
  const done = tasks.filter((t) => t.doneAt && t.doneAt >= startOfToday()).sort((a, b) => b.doneAt - a.doneAt);
  $("count").textContent = todo.length;

  $("todo").replaceChildren(...(todo.length ? todo.map((t) => taskItem(t, false)) : [emptyItem("🎉 ไม่มีงานค้าง")]));
  $("done").replaceChildren(...done.map((t) => taskItem(t, true)));
}

function emptyItem(text) {
  const li = document.createElement("li");
  li.className = "empty";
  li.textContent = text;
  return li;
}

function taskItem(t, finished) {
  const li = document.createElement("li");
  li.className = "task" + (finished ? " finished" : "") + (!finished && Date.now() - t.createdAt > DAY ? " old" : "");

  const body = document.createElement("div");
  body.className = "body";
  const text = document.createElement("div");
  text.className = "t";
  text.textContent = t.text;
  const meta = document.createElement("div");
  meta.className = "meta";
  if (t.who) {
    const who = document.createElement("span");
    who.className = "who";
    who.textContent = t.who;
    meta.append(who);
  }
  meta.append(finished
    ? `🕒 เพิ่ม ${formatTime(t.createdAt)} · ✅ เสร็จ ${formatTime(t.doneAt)}`
    : `🕒 ${formatTime(t.createdAt)} (${timeAgo(t.createdAt)})`);
  body.append(text, meta);

  const sayBtn = document.createElement("button");
  sayBtn.className = "icon-btn";
  sayBtn.title = "อ่านออกเสียง";
  sayBtn.textContent = "🔊";
  sayBtn.onclick = () => speak((t.who ? t.who + " " : "") + t.text);

  const delBtn = document.createElement("button");
  delBtn.className = "icon-btn";
  delBtn.title = "ลบ";
  delBtn.textContent = "🗑️";
  delBtn.onclick = () => confirm(`ลบ "${t.text}" ?`) && store.remove(t.id);

  if (finished) {
    const undo = document.createElement("button");
    undo.className = "icon-btn";
    undo.title = "ยังไม่เสร็จ";
    undo.textContent = "↩️";
    undo.onclick = () => store.update(t.id, { doneAt: null });
    li.append(body, undo, delBtn);
  } else {
    const doneBtn = document.createElement("button");
    doneBtn.className = "done-btn";
    doneBtn.textContent = "✅ เสร็จแล้ว";
    doneBtn.onclick = () => { store.update(t.id, { doneAt: Date.now() }); toast("เก่งมาก! 👏"); };
    li.append(body, sayBtn, delBtn, doneBtn);
  }
  return li;
}

// Delete tasks finished more than KEEP_DAYS ago to keep the database small (and free).
const KEEP_DAYS = 7;
const deleting = new Set();
function cleanupOld() {
  const cutoff = Date.now() - KEEP_DAYS * DAY;
  for (const t of tasks) {
    if (t.doneAt && t.doneAt < cutoff && !deleting.has(t.id)) {
      deleting.add(t.id);
      store.remove(t.id).catch(() => deleting.delete(t.id));
    }
  }
}

async function addTask(text) {
  text = text.trim();
  if (!text) return;
  try {
    await store.add({ text, who: selectedWho, createdAt: Date.now(), doneAt: null });
    toast("เพิ่มแล้ว: " + text);
    return true;
  } catch (e) {
    console.error(e);
    toast("⚠️ เพิ่มไม่ได้: " + (e.message || e));
    return false;
  }
}

function setupPeople() {
  const names = window.FAMILY_MEMBERS || [];
  const wrap = $("people");
  const chips = ["ทุกคน", ...names].map((name, i) => {
    const b = document.createElement("button");
    b.className = "chip" + (i === 0 ? " on" : "");
    b.textContent = name;
    b.onclick = () => {
      selectedWho = i === 0 ? "" : name;
      chips.forEach((c) => c.classList.toggle("on", c === b));
    };
    return b;
  });
  wrap.replaceChildren(...chips);
}

function setupVoice() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const mic = $("mic");
  if (!SR) {
    mic.textContent = "🎤 เบราว์เซอร์นี้ไม่รองรับเสียง (ใช้ Chrome)";
    mic.disabled = true;
    return;
  }
  const MAX_MS = 15000;    // stop after 15 s no matter what
  const SILENCE_MS = 2500; // stop 2.5 s after the person stops talking
  const ERRORS = {
    "not-allowed": "กรุณาอนุญาตไมโครโฟนในเบราว์เซอร์",
    "service-not-allowed": "กรุณาอนุญาตไมโครโฟนในเบราว์เซอร์",
    "audio-capture": "ไม่พบไมโครโฟน: เช็คว่าเสียบไมค์ และเปิดสิทธิ์ไมค์ใน Windows/Mac Settings",
    "network": "ต้องต่ออินเทอร์เน็ต และใช้ Chrome/Edge/Safari (Brave ใช้ไม่ได้)",
    "language-not-supported": "เบราว์เซอร์นี้ไม่รองรับภาษาไทย",
  };

  const rec = new SR();
  rec.lang = "th-TH";
  rec.interimResults = true;
  rec.continuous = true;

  let wanted = false;   // user wants us to keep listening
  let running = false;  // recognizer is actually running
  let committed = "";   // text from earlier recognizer sessions (after auto-restart)
  let sessionFinal = "";
  let maxTimer, silenceTimer;

  const text = () => (committed + " " + sessionFinal).trim();
  const setUI = (on) => {
    mic.classList.toggle("listening", on);
    mic.textContent = on ? "👂 กำลังฟัง… พูดเสร็จแล้วกดอีกครั้ง" : "🎤 กดแล้วพูดงานที่ต้องทำ";
  };
  const stop = () => { wanted = false; clearTimeout(maxTimer); clearTimeout(silenceTimer); if (running) rec.stop(); else finish(); };
  const finish = async () => {
    setUI(false);
    const t = text();
    committed = sessionFinal = "";
    if (t && (await addTask(t))) $("text").value = "";
  };
  const start = () => {
    wanted = true;
    committed = sessionFinal = "";
    $("text").value = "";
    setUI(true);
    maxTimer = setTimeout(stop, MAX_MS);
    try { rec.start(); } catch { /* already started */ }
  };

  rec.onstart = () => { running = true; sessionFinal = ""; };
  rec.onresult = (e) => {
    let fin = "", interim = "";
    for (const r of e.results) r.isFinal ? (fin += r[0].transcript) : (interim += r[0].transcript);
    sessionFinal = fin;
    $("text").value = (text() + " " + interim).trim();
    clearTimeout(silenceTimer);
    silenceTimer = setTimeout(stop, SILENCE_MS);
  };
  rec.onerror = (e) => {
    if (e.error === "no-speech" || e.error === "aborted") return; // onend will restart if still wanted
    wanted = false;
    clearTimeout(maxTimer);
    toast("🎤 " + (ERRORS[e.error] || "เกิดข้อผิดพลาด: " + e.error));
  };
  rec.onend = () => {
    running = false;
    committed = text();
    sessionFinal = "";
    // Browsers often end recognition early on their own; keep going until the user is done.
    if (wanted) { try { rec.start(); return; } catch { wanted = false; } }
    clearTimeout(maxTimer);
    finish();
  };
  mic.onclick = () => (wanted ? stop() : start());
}

function setupClock() {
  const tick = () => {
    $("clock").textContent = new Date().toLocaleString("th-TH", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    render(); // refresh "x minutes ago"
    if (store) cleanupOld();
  };
  tick();
  setInterval(tick, 60000);
}

async function main() {
  const family = getFamilyCode();
  try {
    store = window.FIREBASE_CONFIG ? await firebaseStore(window.FIREBASE_CONFIG, family) : localStore();
  } catch (e) {
    console.error(e);
    store = localStore();
    store.label = "⚠️ ออฟไลน์ (บันทึกในเครื่องนี้)";
  }
  setStatus(store.label);

  setupPeople();
  setupVoice();
  $("addBtn").onclick = async () => { if (await addTask($("text").value)) $("text").value = ""; };
  $("text").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.isComposing) $("addBtn").click();
  });
  $("kioskBtn").onclick = () => {
    document.body.classList.toggle("kiosk");
    if (document.body.classList.contains("kiosk")) document.documentElement.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen();
  };

  store.subscribe((list) => { tasks = list; render(); cleanupOld(); });
  setupClock();
}

main();
