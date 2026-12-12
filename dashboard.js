import { configured, auth, db } from "./firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { collection, query, where, limit, getCountFromServer, getDocs, getDoc, doc }
  from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { logActivity, recentActivity } from "./activity.js";

const $ = (id) => document.getElementById(id);
const fmt = (n) => new Intl.NumberFormat("id-ID").format(n);
const STATUS = { running: "Berjalan", paused: "Dijeda" };

if (!configured) {
  $("banner").hidden = false;
  $("banner").textContent = "Firebase belum dikonfigurasi. Isi frontend/js/firebase-config.js (lihat README, langkah 1).";
} else {
  onAuthStateChanged(auth, (user) => (user ? start(user) : location.replace("login.html")));
}

async function start(user) {
  $("userName").textContent = user.displayName || user.email;
  $("logout").onclick = async () => {
    try { await logActivity(user, "auth.logout", "Keluar"); } catch {}
    await signOut(auth);
  };
  $("refresh").onclick = () => load(user);
  await load(user);
}

async function load(user) {
  const base = (name) => collection(db, "users", user.uid, name);
  try {
    const [records, sessions, active, live, all] = await Promise.all([
      getDoc(doc(db, "users", user.uid, "stats", "summary")),
      getCountFromServer(base("collection_sessions")),
      getCountFromServer(query(base("sources"), where("active", "==", true))),
      getDocs(query(base("collection_sessions"), where("status", "in", ["running", "paused"]), limit(1))),
      getDocs(query(base("collection_sessions"), limit(500))),
    ]);
    $("sRecords").textContent = fmt(records.exists() ? (records.data().totalRecords || 0) : 0);
    $("sSessions").textContent = fmt(sessions.data().count);
    $("sSources").textContent = fmt(active.data().count);
    const st = live.empty ? null : live.docs[0].data().status;
    $("sStatus").textContent = st ? STATUS[st] : "Siaga";
    $("sStatus").dataset.state = st || "idle";

    let ok = 0, bad = 0;
    all.forEach((d) => { ok += d.data().successCount || 0; bad += d.data().failedCount || 0; });
    $("statOk").textContent = fmt(ok);
    $("statBad").textContent = fmt(bad);
    $("statNote").textContent = all.empty
      ? "Belum ada sesi pengumpulan. Angka muncul setelah Collection Manager aktif (v0.2)."
      : `Dihitung dari ${fmt(all.size)} sesi terakhir.`;

    const acts = await recentActivity(user.uid, 10);
    const ul = $("activity"); ul.replaceChildren();
    if (!acts.length) ul.innerHTML = '<li class="empty">Belum ada aktivitas.</li>';
    acts.forEach((a) => {
      const li = document.createElement("li");
      const t = document.createElement("time");
      t.textContent = a.createdAt ? a.createdAt.toDate().toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" }) : "baru saja";
      const s = document.createElement("span"); s.textContent = a.message;
      const k = document.createElement("code"); k.textContent = a.type;
      li.append(t, s, k); ul.append(li);
    });
    $("err").hidden = true;
  } catch (e) {
    $("err").hidden = false;
    $("err").textContent = e.code === "permission-denied"
      ? "Akses ditolak oleh Firestore. Publikasikan isi firestore.rules di Firebase Console (README, langkah 4)."
      : `Gagal memuat data: ${e.code || e.message}`;
  }
}
