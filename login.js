import { configured, auth } from "./firebase.js";
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signInWithPopup,
  GoogleAuthProvider, onAuthStateChanged, updateProfile }
  from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { logActivity, saveProfile } from "./activity.js";

const $ = (id) => document.getElementById(id);
const msg = $("msg");
let mode = "login";

const ERR = {
  "auth/invalid-credential": "Email atau kata sandi salah.",
  "auth/email-already-in-use": "Email ini sudah terdaftar. Silakan masuk.",
  "auth/weak-password": "Kata sandi minimal 6 karakter.",
  "auth/invalid-email": "Format email tidak valid.",
  "auth/too-many-requests": "Terlalu banyak percobaan. Coba lagi beberapa menit lagi.",
  "auth/popup-closed-by-user": "Jendela Google ditutup sebelum selesai.",
  "auth/operation-not-allowed": "Metode login ini belum diaktifkan di Firebase Console.",
  "auth/unauthorized-domain": "Domain ini belum diizinkan di Firebase > Authentication > Settings > Authorized domains.",
};
const show = (t, bad = true) => { msg.textContent = t; msg.className = bad ? "msg bad" : "msg"; };

if (!configured) {
  show("Firebase belum dikonfigurasi. Isi frontend/js/firebase-config.js (lihat README, langkah 1).");
  document.querySelectorAll("button, input").forEach((e) => (e.disabled = true));
} else {
  onAuthStateChanged(auth, (u) => { if (u && !busy) location.replace("index.html"); });
}
let busy = false;

function setMode(m) {
  mode = m;
  const reg = m === "register";
  $("title").textContent = reg ? "Buat akun" : "Masuk";
  $("nameRow").hidden = !reg;
  $("submit").textContent = reg ? "Daftar" : "Masuk";
  $("toggle").textContent = reg ? "Sudah punya akun? Masuk" : "Belum punya akun? Daftar";
  show("", false);
}
$("toggle").onclick = () => setMode(mode === "login" ? "register" : "login");

async function finish(user, type, text) {
  try { await saveProfile(user); await logActivity(user, type, text); }
  catch (e) { console.warn("Activity log gagal:", e); }
  location.replace("index.html");
}

$("form").onsubmit = async (e) => {
  e.preventDefault();
  busy = true; $("submit").disabled = true; show("", false);
  const email = $("email").value.trim(), pass = $("password").value;
  try {
    if (mode === "register") {
      const cred = await createUserWithEmailAndPassword(auth, email, pass);
      const name = $("name").value.trim();
      if (name) await updateProfile(cred.user, { displayName: name });
      await finish(cred.user, "auth.register", "Akun dibuat");
    } else {
      const cred = await signInWithEmailAndPassword(auth, email, pass);
      await finish(cred.user, "auth.login", "Masuk dengan email");
    }
  } catch (err) {
    busy = false; $("submit").disabled = false;
    show(ERR[err.code] || `Gagal: ${err.code || err.message}`);
  }
};

$("google").onclick = async () => {
  busy = true; show("", false);
  try {
    const cred = await signInWithPopup(auth, new GoogleAuthProvider());
    await finish(cred.user, "auth.login", "Masuk dengan Google");
  } catch (err) { busy = false; show(ERR[err.code] || `Gagal: ${err.code || err.message}`); }
};
