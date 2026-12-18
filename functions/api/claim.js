import { json } from "../_schedule.js";

// Launch-week bonus for people who bought Organised Brilliance on Amazon.
// POST /api/claim { name, email, order, format } -> { code, zoom, launch }
// Each order number can be claimed once. Claims close after Sun Jan 3, 2027, 11:59pm Central.

const CLOSES = "2027-01-04T05:59:00Z";        // Jan 3, 2027 11:59pm Central (CST, UTC-6)
const LAUNCH = "2027-01-02T18:00:00Z";        // Sat Jan 2, 2027 12:00pm Central
const CODE = "BOOK27";
const ORDER = /^(\d{3}|D\d{2})-\d{7}-\d{7}$/i; // Amazon print (123-...) and Kindle (D01-...) order numbers

async function ensureClaims(db) {
  await db.prepare(
    "CREATE TABLE IF NOT EXISTS claims (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL, order_no TEXT NOT NULL UNIQUE, format TEXT, created_at TEXT NOT NULL)"
  ).run();
}

export async function onRequestPost({ request, env }) {
  if (Date.now() > Date.parse(CLOSES)) return json({ error: "The launch-week bonus has closed. Thank you for reading." }, 410);
  if (!env.DB) return json({ error: "Claims aren't set up yet." }, 503);
  let b; try { b = await request.json(); } catch { return json({ error: "Bad request." }, 400); }
  const name = String(b.name || "").trim().slice(0, 80);
  const email = String(b.email || "").trim().toLowerCase().slice(0, 120);
  const order = String(b.order || "").trim().toUpperCase();
  const format = ["paperback", "kindle"].includes(b.format) ? b.format : "";
  if (!name) return json({ error: "Please add your name." }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Please check your email address." }, 400);
  if (!ORDER.test(order)) return json({ error: "That doesn't look like an Amazon order number. It looks like 112-1234567-1234567 (or D01-... for Kindle)." }, 400);
  if (!format) return json({ error: "Please choose paperback or Kindle." }, 400);

  await ensureClaims(env.DB);
  const prior = await env.DB.prepare("SELECT email FROM claims WHERE order_no = ?").bind(order).first();
  if (prior && prior.email !== email) return json({ error: "That order number has already been used to claim the bonus." }, 409);
  if (!prior) {
    await env.DB.prepare("INSERT INTO claims (name, email, order_no, format, created_at) VALUES (?, ?, ?, ?, ?)")
      .bind(name, email, order, format, new Date().toISOString()).run();
  }
  return json({ ok: true, name, code: CODE, zoom: env.ZOOM_LINK || "", launch: LAUNCH, closes: CLOSES });
}
