import { ensureTable, json } from "../_schedule.js";

// GET /api/admin?k=ADMIN_KEY[&format=csv]  -> every booking, soonest first
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (!env.ADMIN_KEY || url.searchParams.get("k") !== env.ADMIN_KEY) return json({ error: "Not allowed." }, 403);
  if (!env.DB) return json({ error: "Booking isn't set up yet." }, 503);
  await ensureTable(env.DB);
  const { results } = await env.DB.prepare(
    "SELECT session, name, email, tz, created_at FROM bookings ORDER BY session, created_at"
  ).all();
  if (url.searchParams.get("format") === "csv") {
    const esc = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = ["Session date,Name,Email,Time zone,Booked at", ...results.map(r =>
      [r.session, r.name, r.email, r.tz, r.created_at].map(esc).join(","))].join("\n");
    return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8",
      "content-disposition": "attachment; filename=plan-your-2027-bookings.csv", "cache-control": "no-store" } });
  }
  return json({ bookings: results });
}

// POST /api/admin  { k, action: "remove", email, session }  -> remove one booking
export async function onRequestPost({ request, env }) {
  let b; try { b = await request.json(); } catch { return json({ error: "Bad request." }, 400); }
  if (!env.ADMIN_KEY || b.k !== env.ADMIN_KEY) return json({ error: "Not allowed." }, 403);
  if (b.action !== "remove") return json({ error: "Unknown action." }, 400);
  await ensureTable(env.DB);
  const r = await env.DB.prepare("DELETE FROM bookings WHERE email = ? AND session = ?")
    .bind(String(b.email || "").toLowerCase(), String(b.session || "")).run();
  return json({ ok: true, removed: r.meta ? r.meta.changes : 0 });
}
