import { configured, auth } from "./firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { logActivity } from "./activity.js";
import { api } from "./api.js";
import { API_BASE } from "./api-config.js";

const $ = (id) => document.getElementById(id);
const LABEL = { running: "Berjalan", paused: "Dijeda", stopped: "Dihentikan", completed: "Selesai", failed: "Gagal" };
const ACTIVE = ["running", "paused"];
let sources = [], timer = null, sending = false;

if (!configured) { $("err").hidden = false; $("err").textContent = "Firebase belum dikonfigurasi."; }
else onAuthStateChanged(auth, (u) => (u ? init(u) : location.replace("login.html")));

async function init(user) {
  $("userName").textContent = user.displayName || user.email;
  $("logout").onclick = async () => { try { await logActivity(user, "auth.logout", "Keluar"); } catch {} await signOut(auth); };
  $("form").onsubmit = (e) => { e.preventDefault(); act("/api/sessions", { category: $("category").value, source: $("source").value, limit: Number($("limit").value) }); };
  let cur = null;
  const ctl = (a) => () => cur && act(`/api/sessions/${cur.id}/${a}`);
  $("bPause").onclick = ctl("pause"); $("bResume").onclick = ctl("resume"); $("bStop").onclick = ctl("stop");
  window.__setCur = (s) => (cur = s);
  try { sources = await api("/api/sources"); } catch (e) { return fail(e); }
  $("source").replaceChildren(...sources.map((s) => Object.assign(document.createElement("option"), { value: s.id, textContent: s.label })));
  const upd = () => { const s = sources.find((x) => x.id === $("source").value); $("srcNote").textContent = s ? s.description : ""; if (s) $("limit").max = s.maxLimit; };
  $("source").onchange = upd; upd();
  refresh();
}

function fail(e) {
  const off = e.message === "OFFLINE";
  $("conn").textContent = off ? "Backend tidak terhubung" : "Backend bermasalah"; $("conn").dataset.s = "bad";
  $("err").hidden = false;
  $("err").textContent = off ? `Backend tidak terjangkau di ${API_BASE}. Jalankan backend di laptop (lihat backend/README.md) dan pastikan CORS_ORIGINS memuat alamat situs ini.` : e.message;
  schedule(5000);
}
const schedule = (ms) => { clearTimeout(timer); timer = setTimeout(refresh, ms); };

async function act(path, body) {
  if (sending) return; sending = true; setButtons(null, true);
  try { await api(path, { method: "POST", body: body ? JSON.stringify(body) : undefined }); $("err").hidden = true; }
  catch (e) { $("err").hidden = false; $("err").textContent = e.message === "OFFLINE" ? "Backend tidak terjangkau." : e.message; }
  sending = false; refresh();
}

async function refresh() {
  try {
    const list = await api("/api/sessions");
    $("conn").textContent = "Backend terhubung"; $("conn").dataset.s = "ok";
    if (!sending) $("err").hidden = true;
    render(list); schedule(list.some((s) => ACTIVE.includes(s.status)) ? 1000 : 5000);
  } catch (e) { fail(e); }
}

function setButtons(s, busy = false) {
  $("bStart").disabled = busy || !!s;
  $("bPause").disabled = busy || !s || s.status !== "running";
  $("bResume").disabled = busy || !s || s.status !== "paused";
  $("bStop").disabled = busy || !s;
  ["source", "category", "limit"].forEach((i) => ($(i).disabled = !!s));
}

function render(list) {
  const act = list.find((s) => ACTIVE.includes(s.status)) || null;
  window.__setCur(act); setButtons(act);
  const show = act || list[0];
  $("prog").hidden = !show;
  if (show) {
    $("pTitle").textContent = `${show.category} · ${show.id}`;
    $("pStatus").textContent = LABEL[show.status] || show.status;
    $("pBar").max = show.limit; $("pBar").value = show.processed;
    $("pDone").textContent = `${show.processed} / ${show.limit}`; $("pOk").textContent = show.success; $("pBad").textContent = show.failed;
    $("pErr").textContent = show.error || "";
  }
  const rows = list.map((s) => {
    const tr = document.createElement("tr");
    [new Date(s.createdAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" }), s.category, s.source,
     LABEL[s.status] || s.status, `${s.processed}/${s.limit}`, s.success, s.failed].forEach((v) => {
      const td = document.createElement("td"); td.textContent = v; tr.append(td);
    });
    return tr;
  });
  if (!rows.length) { const tr = document.createElement("tr"), td = document.createElement("td"); td.colSpan = 7; td.className = "note"; td.textContent = "Belum ada sesi. Isi kategori dan batas record, lalu klik Start."; tr.append(td); rows.push(tr); }
  $("rows").replaceChildren(...rows);
}
