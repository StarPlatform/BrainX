import { configured, auth } from "./firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { logActivity } from "./activity.js";
import { api } from "./api.js";
import { API_BASE } from "./api-config.js";

const $ = (id) => document.getElementById(id);
const fmt = (n) => new Intl.NumberFormat("id-ID").format(n);
const MAX = 10_000_000;
let content = null, busy = false;

if (!configured) { $("err").hidden = false; $("err").textContent = "Firebase belum dikonfigurasi."; }
else onAuthStateChanged(auth, (u) => (u ? init(u) : location.replace("login.html")));

function init(user) {
  $("userName").textContent = user.displayName || user.email;
  $("logout").onclick = async () => { try { await logActivity(user, "auth.logout", "Keluar"); } catch {} await signOut(auth); };
  $("file").onchange = readFile;
  $("form").addEventListener("input", () => { $("bImport").disabled = true; });
  $("strict").onchange = () => { $("bImport").disabled = true; };
  $("bCheck").onclick = () => submit(true);
  $("bImport").onclick = () => submit(false);
  api("/api/sources").then(() => { $("conn").textContent = "Backend terhubung"; $("conn").dataset.s = "ok"; }).catch(fail);
}

function fail(e) {
  const off = e.message === "OFFLINE";
  $("conn").textContent = off ? "Backend tidak terhubung" : "Backend bermasalah"; $("conn").dataset.s = "bad";
  $("err").hidden = false;
  $("err").textContent = off ? `Backend tidak terjangkau di ${API_BASE}. Jalankan backend di laptop dan pastikan CORS_ORIGINS memuat alamat situs ini.` : e.message;
}

async function readFile() {
  const f = $("file").files[0]; content = null; $("bImport").disabled = true; $("report").hidden = true;
  if (!f) { $("fileInfo").textContent = ""; return; }
  if (f.size > MAX) { $("fileInfo").textContent = `File terlalu besar (${fmt(Math.round(f.size / 1e6))} MB). Maksimal sekitar 10 MB.`; return; }
  content = await f.text();
  $("fileInfo").textContent = `${f.name} · ${fmt(Math.round(f.size / 1024))} KB`;
}

async function submit(dry) {
  if (busy) return;
  if (content === null) { $("err").hidden = false; $("err").textContent = "Pilih file dulu."; return; }
  busy = true; $("bCheck").disabled = $("bImport").disabled = true;
  const mapping = { instruction_col: $("mIns").value, response_col: $("mRes").value, context_col: $("mCtx").value, category_col: $("mCat").value };
  const body = { filename: $("file").files[0].name, format: $("fmt").value, content, category: $("category").value, license: $("license").value,
    mapping, delimiter: $("delim").value, dry_run: dry, strict: $("strict").checked };
  try {
    const r = await api("/api/import", { method: "POST", body: JSON.stringify(body) });
    $("err").hidden = true; show(r);
    $("bImport").disabled = !dry || r.valid === 0 || (r.invalid > 0 && $("strict").checked);
    if (!dry) $("bImport").disabled = true;
  } catch (e) {
    $("err").hidden = false; $("err").textContent = e.message === "OFFLINE" ? "Backend tidak terjangkau." : e.message;
  }
  busy = false; $("bCheck").disabled = false;
}

function show(r) {
  $("report").hidden = false;
  $("rTitle").textContent = r.dry_run ? "Hasil pemeriksaan (belum ada yang diimpor)" : "Hasil impor";
  $("rTotal").textContent = fmt(r.total); $("rValid").textContent = fmt(r.valid);
  $("rInvalid").textContent = fmt(r.invalid); $("rImported").textContent = fmt(r.imported);
  $("rNotes").textContent = r.notes.join(" ") + (!r.dry_run && r.imported ? " Berikutnya: jalankan Processing, lalu Quality Checker di Review Queue." : "");
  const pv = r.preview.map((x) => {
    const li = document.createElement("li");
    const t = document.createElement("time"); t.textContent = x.category;
    const s = document.createElement("span"); s.textContent = `${x.instruction} → ${x.response}`;
    li.append(t, s, document.createElement("code")); return li;
  });
  $("preview").replaceChildren(...pv); $("pvTitle").hidden = !pv.length;
  const rows = r.errors.map((e) => {
    const tr = document.createElement("tr");
    [e.where, e.message].forEach((v) => { const td = document.createElement("td"); td.textContent = v; td.style.whiteSpace = "normal"; tr.append(td); });
    return tr;
  });
  $("errors").replaceChildren(...rows);
  $("erTitle").hidden = !rows.length; $("erTitle").textContent = `Baris bermasalah${r.errors_total > r.errors.length ? ` (${fmt(r.errors.length)} pertama dari ${fmt(r.errors_total)})` : ""}`;
  $("errors").closest(".tw").hidden = !rows.length;
}
