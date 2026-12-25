import { configured, auth } from "./firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { logActivity } from "./activity.js";
import { api } from "./api.js";
import { API_BASE } from "./api-config.js";

const $ = (id) => document.getElementById(id);
const fmt = (n) => new Intl.NumberFormat("id-ID").format(n);
const REASON = {
  duplicate: "Duplikat persis", incomplete: "Tidak lengkap", short_instruction: "Instruksi terlalu pendek",
  short_response: "Respons terlalu pendek", too_long: "Terlalu panjang", license_missing: "Lisensi tidak ada",
  license_not_allowed: "Lisensi tidak diizinkan", category_unknown: "Kategori tidak dikenal",
  pii_email: "Email terdeteksi", pii_phone: "Nomor telepon terdeteksi", pii_nik: "Pola NIK terdeteksi",
  pii_credit_card: "Pola kartu kredit terdeteksi", pii_ip: "Alamat IP terdeteksi",
};
const label = (c) => REASON[c] || c;
let tab = "review", items = [], total = 0, busy = false;
const selected = new Set();

if (!configured) { $("err").hidden = false; $("err").textContent = "Firebase belum dikonfigurasi."; }
else onAuthStateChanged(auth, (u) => (u ? init(u) : location.replace("login.html")));

function init(user) {
  $("userName").textContent = user.displayName || user.email;
  $("logout").onclick = async () => { try { await logActivity(user, "auth.logout", "Keluar"); } catch {} await signOut(auth); };
  $("bQC").onclick = runQC;
  $("tabs").onclick = (e) => { const b = e.target.closest(".tab"); if (b) { tab = b.dataset.tab; reload(); } };
  $("selAll").onchange = (e) => { items.forEach((x) => (e.target.checked ? selected.add(x.id) : selected.delete(x.id))); renderList(); };
  $("bApprove").onclick = () => decide("approve"); $("bReject").onclick = () => decide("reject"); $("bRestore").onclick = () => decide("restore");
  $("more").onclick = () => loadPage();
  reload();
}

function fail(e) {
  const off = e.message === "OFFLINE";
  $("conn").textContent = off ? "Backend tidak terhubung" : "Backend bermasalah"; $("conn").dataset.s = "bad";
  $("err").hidden = false;
  $("err").textContent = off ? `Backend tidak terjangkau di ${API_BASE}. Jalankan backend di laptop dan pastikan CORS_ORIGINS memuat alamat situs ini.` : e.message;
}

async function loadSummary() {
  const s = await api("/api/quality/summary");
  $("conn").textContent = "Backend terhubung"; $("conn").dataset.s = "ok";
  $("sReview").textContent = fmt(s.review); $("sApproved").textContent = fmt(s.approved);
  $("sRejected").textContent = fmt(s.rejected); $("sPending").textContent = fmt(s.pending);
  const r = s.rules;
  $("rules").textContent = `Aturan: ${r.licenses.length} lisensi diizinkan, instruksi maks ${fmt(r.maxInstruction)} dan respons maks ${fmt(r.maxResponse)} karakter, `
    + `daftar kategori ${r.categoriesConfigured ? "aktif" : "belum diatur (dilewati)"}. `
    + (s.unprocessed ? `${fmt(s.unprocessed)} record belum diproses (jalankan Processing dulu).` : "");
}

async function reload() {
  items = []; selected.clear(); $("selAll").checked = false;
  document.querySelectorAll(".tab").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tab === tab)));
  $("bApprove").hidden = $("bReject").hidden = tab !== "review"; $("bRestore").hidden = tab === "review";
  try { await Promise.all([loadSummary(), loadPage(true)]); $("err").hidden = true; } catch (e) { fail(e); }
}

async function loadPage() {
  const q = await api(`/api/review/queue?status=${tab}&limit=50&offset=${items.length}`);
  items = items.concat(q.items); total = q.total; renderList();
}

function chip(text, cls = "") { const s = document.createElement("span"); s.className = "chip " + cls; s.textContent = text; return s; }

function renderList() {
  const box = $("list"); box.replaceChildren();
  if (!items.length) { const p = document.createElement("p"); p.className = "note"; p.textContent = tab === "review" ? "Tidak ada record yang perlu ditinjau." : "Belum ada record di sini."; box.append(p); }
  items.forEach((x) => {
    const a = document.createElement("article"); a.className = "rec";
    const head = document.createElement("div"); head.className = "rh";
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = selected.has(x.id);
    cb.onchange = () => { cb.checked ? selected.add(x.id) : selected.delete(x.id); };
    const id = document.createElement("strong"); id.textContent = x.id;
    head.append(cb, id, chip(x.category, "cat"), ...x.reasons.map((r) => chip(label(r), r.startsWith("pii") ? "pii" : r === "duplicate" ? "dup" : "")));
    const q = document.createElement("p"); q.className = "q"; q.textContent = x.instruction;
    const r = document.createElement("p"); r.className = "a"; r.textContent = x.response;
    a.append(head, q, r);
    if (x.note) { const n = document.createElement("p"); n.className = "note"; n.textContent = `Catatan: ${x.note}`; a.append(n); }
    const det = document.createElement("details"); const sm = document.createElement("summary"); sm.textContent = "Detail"; det.append(sm);
    det.addEventListener("toggle", async () => {
      if (!det.open || det.dataset.loaded) return; det.dataset.loaded = "1";
      try { det.append(detailNode(await api(`/api/review/record/${encodeURIComponent(x.id)}`))); } catch (e) { det.append(Object.assign(document.createElement("p"), { className: "note bad", textContent: e.message })); }
    });
    a.append(det); box.append(a);
  });
  $("more").hidden = items.length >= total;
  $("count").textContent = total ? `Menampilkan ${fmt(items.length)} dari ${fmt(total)}` : "";
}

function detailNode(d) {
  const box = document.createElement("div"); box.className = "detail";
  const add = (title, text) => { if (!text) return; const h = document.createElement("h4"); h.textContent = title; const p = document.createElement("pre"); p.textContent = text; box.append(h, p); };
  [["Instruksi", d.cleanInstruction, d.originalInstruction], ["Respons", d.cleanResponse, d.originalResponse], ["Konteks", d.cleanContext, d.originalContext]].forEach(([n, c, o]) => {
    add(`${n} (rapi)`, c); if ((o || "") !== (c || "")) add(`${n} (asli)`, o);
  });
  const meta = document.createElement("p"); meta.className = "note";
  const o = d.origin; meta.textContent = `Lisensi: ${d.license} · Sumber: ${d.source}` + (o ? ` · ${o.dataset} / ${o.config} / ${o.split} / baris ${o.row_idx}` : "") + (d.duplicateOf ? ` · duplikat dari ${d.duplicateOf}` : "");
  box.append(meta);
  const h = document.createElement("h4"); h.textContent = "Riwayat"; const ul = document.createElement("ul"); ul.className = "log";
  d.audit.forEach((a) => {
    const li = document.createElement("li"); const t = document.createElement("time"); t.textContent = new Date(a.at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
    const s = document.createElement("span"); s.textContent = `${a.action}: ${a.from} → ${a.to} (${a.actor})` + (a.note ? ` — ${a.note}` : ""); li.append(t, s, document.createElement("code")); ul.append(li);
  });
  box.append(h, ul); return box;
}

async function runQC() {
  if (busy) return; busy = true; $("bQC").disabled = true; $("bQC").textContent = "Memeriksa…";
  try {
    const r = await api("/api/quality/run", { method: "POST" });
    $("qReport").hidden = false;
    $("qChecked").textContent = fmt(r.checked); $("qApproved").textContent = fmt(r.approved);
    $("qRejected").textContent = fmt(r.rejected); $("qReview").textContent = fmt(r.review);
    const ul = $("qReasons"); ul.replaceChildren();
    Object.entries(r.reasons).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => {
      const li = document.createElement("li"); const t = document.createElement("time"); t.textContent = fmt(v);
      const s = document.createElement("span"); s.textContent = label(k); li.append(t, s, document.createElement("code")); ul.append(li);
    });
    $("qNotes").textContent = r.notes.join(" ");
    $("err").hidden = true;
  } catch (e) { $("err").hidden = false; $("err").textContent = e.message === "OFFLINE" ? "Backend tidak terjangkau." : e.message; }
  busy = false; $("bQC").disabled = false; $("bQC").textContent = "Jalankan Quality Checker"; reload();
}

async function decide(action) {
  const ids = [...selected];
  if (!ids.length) { $("msg").textContent = "Pilih minimal satu record."; return; }
  if (ids.length > 500) { $("msg").textContent = "Maksimal 500 record sekali proses."; return; }
  if (busy) return; busy = true;
  try {
    const r = await api("/api/review/decide", { method: "POST", body: JSON.stringify({ ids, action, note: $("note").value.trim() || null }) });
    $("msg").textContent = `${fmt(r.changed)} record diubah` + (r.skipped ? `, ${fmt(r.skipped)} dilewati (status tidak sesuai).` : ".");
    $("note").value = "";
  } catch (e) { $("msg").textContent = e.message === "OFFLINE" ? "Backend tidak terjangkau." : e.message; }
  busy = false; reload();
}
