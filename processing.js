import { configured, auth } from "./firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { logActivity } from "./activity.js";
import { api } from "./api.js";
import { API_BASE } from "./api-config.js";

const $ = (id) => document.getElementById(id);
const fmt = (n) => new Intl.NumberFormat("id-ID").format(n);
let busy = false;

if (!configured) { $("err").hidden = false; $("err").textContent = "Firebase belum dikonfigurasi."; }
else onAuthStateChanged(auth, (u) => (u ? init(u) : location.replace("login.html")));

function init(user) {
  $("userName").textContent = user.displayName || user.email;
  $("logout").onclick = async () => { try { await logActivity(user, "auth.logout", "Keluar"); } catch {} await signOut(auth); };
  $("bRun").onclick = run;
  load();
}

function fail(e) {
  const off = e.message === "OFFLINE";
  $("conn").textContent = off ? "Backend tidak terhubung" : "Backend bermasalah"; $("conn").dataset.s = "bad";
  $("err").hidden = false;
  $("err").textContent = off ? `Backend tidak terjangkau di ${API_BASE}. Jalankan backend di laptop dan pastikan CORS_ORIGINS memuat alamat situs ini.` : e.message;
}

async function load() {
  try {
    const s = await api("/api/processing/summary");
    $("conn").textContent = "Backend terhubung"; $("conn").dataset.s = "ok";
    if (!busy) $("err").hidden = true;
    $("sTotal").textContent = fmt(s.total); $("sUnproc").textContent = fmt(s.unprocessed);
    $("sDup").textContent = fmt(s.duplicates); $("sShort").textContent = fmt(s.short);
    const rows = s.categories.map((c) => {
      const tr = document.createElement("tr");
      [c.category, fmt(c.count)].forEach((v) => { const td = document.createElement("td"); td.textContent = v; tr.append(td); });
      return tr;
    });
    if (!rows.length) { const tr = document.createElement("tr"), td = document.createElement("td"); td.colSpan = 2; td.className = "note"; td.textContent = "Belum ada record. Kumpulkan data dari halaman Collection."; tr.append(td); rows.push(tr); }
    $("cats").replaceChildren(...rows);
  } catch (e) { fail(e); }
}

async function run() {
  if (busy) return; busy = true; $("bRun").disabled = true; $("bRun").textContent = "Memproses…";
  try {
    const rep = await api("/api/processing/run", { method: "POST", body: JSON.stringify({ reprocess: $("reproc").checked }) });
    $("err").hidden = true; $("report").hidden = false;
    $("rProc").textContent = fmt(rep.processed); $("rClean").textContent = fmt(rep.cleaned);
    $("rCat").textContent = fmt(rep.category_changed); $("rDup").textContent = fmt(rep.duplicates); $("rShort").textContent = fmt(rep.short);
    const items = rep.examples.map((x) => {
      const li = document.createElement("li");
      const a = document.createElement("time"); a.textContent = `${x.id} · ${x.field}`;
      const b = document.createElement("span"); b.textContent = `“${x.before}” → “${x.after}”`;
      li.append(a, b, document.createElement("code")); return li;
    });
    if (!items.length) { const li = document.createElement("li"); li.className = "empty"; li.textContent = rep.processed ? "Tidak ada teks yang perlu dirapikan." : "Tidak ada record baru yang perlu diproses."; items.push(li); }
    $("examples").replaceChildren(...items);
  } catch (e) {
    $("err").hidden = false; $("err").textContent = e.message === "OFFLINE" ? "Backend tidak terjangkau." : e.message;
  }
  busy = false; $("bRun").disabled = false; $("bRun").textContent = "Jalankan pemrosesan"; load();
}
