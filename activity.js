import { collection, addDoc, setDoc, doc, serverTimestamp, query, orderBy, limit, getDocs }
  from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { db } from "./firebase.js";

// Log bersifat append-only (lihat firestore.rules): hanya create dan read.
export async function logActivity(user, type, message) {
  await addDoc(collection(db, "users", user.uid, "activity_logs"), {
    type, message, createdAt: serverTimestamp(),
  });
}

export async function saveProfile(user) {
  await setDoc(doc(db, "users", user.uid), {
    email: user.email, displayName: user.displayName || null, lastLoginAt: serverTimestamp(),
  }, { merge: true });
}

export async function recentActivity(uid, n = 10) {
  const q = query(collection(db, "users", uid, "activity_logs"), orderBy("createdAt", "desc"), limit(n));
  return (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
}
