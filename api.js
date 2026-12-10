import { auth } from "./firebase.js";
import { API_BASE } from "./api-config.js";

export async function api(path, opts = {}) {
  const token = await auth.currentUser.getIdToken();
  let res;
  try {
    res = await fetch(API_BASE + path, {
      ...opts,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    });
  } catch {
    throw new Error("OFFLINE");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Input tidak valid.");
  return data;
}
