import { RULES, sessionDates, todayLocal, ensureTable, json } from "../_schedule.js";

// POST /api/book  { k, name, email, tz, date }
// One upcoming seat per email: booking a new date moves the old one.
export async function onRequestPost({ request, env, waitUntil }) {
  let body;
  try { body = await request.json(); } catch { return json({ error: "Something went wrong. Please try again." }, 400); }
  const { k, date } = body;
  const name = String(body.name || "").trim().slice(0, 80);
  const email = String(body.email || "").trim().toLowerCase().slice(0, 120);
  const tz = String(body.tz || "").slice(0, 60);
  if (!env.BOOKING_KEY || k !== env.BOOKING_KEY) return json({ error: "This page is for Plan Your 2027 ticket holders." }, 403);
  if (!env.DB) return json({ error: "Booking isn't set up yet." }, 503);
  if (!name) return json({ error: "Please add your name." }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Please check your email address." }, 400);

  const slot = sessionDates().find(s => s.date === date);
  if (!slot) return json({ error: "Please pick one of the dates shown." }, 400);
  if (slot.closed) return json({ error: "There's no session on that date." }, 400);
  if (slot.tooSoon) return json({ error: `Sessions need at least ${RULES.noticeHours} hours' notice. Please pick a later date.` }, 400);

  await ensureTable(env.DB);
  const now = new Date().toISOString();
  const existing = await env.DB.prepare("SELECT id FROM bookings WHERE email = ? AND session = ?").bind(email, date).first();
  if (!existing) {
    const ins = await env.DB.prepare(
      "INSERT INTO bookings (session, name, email, tz, created_at) SELECT ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM bookings WHERE session = ?) < ?"
    ).bind(date, name, email, tz, now, date, RULES.seats).run();
    if (!ins.meta || !ins.meta.changes) return json({ error: "That session just filled up. Please pick another date." }, 409);
  }
  // Release any other upcoming seat this email held.
  const prev = await env.DB.prepare("SELECT session FROM bookings WHERE email = ? AND session <> ? AND session >= ?")
    .bind(email, date, todayLocal()).all();
  const moved = await env.DB.prepare("DELETE FROM bookings WHERE email = ? AND session <> ? AND session >= ?")
    .bind(email, date, todayLocal()).run();

  // Tell Coach Dee: email + Google Calendar, via her Apps Script (optional).
  if (env.NOTIFY_URL && !existing) {
    const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM bookings WHERE session = ?").bind(date).first();
    const start = new Date(slot.start);
    const payload = {
      name, email, tz, date, start: slot.start,
      end: new Date(start.getTime() + RULES.minutes * 60000).toISOString(),
      seatsTaken: count ? count.n : null, seats: RULES.seats,
      zoom: env.ZOOM_LINK || "", movedFrom: (prev.results || []).map(r => r.session)
    };
    waitUntil(fetch(env.NOTIFY_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) }).catch(() => {}));
  }

  return json({
    ok: true, date, start: slot.start, minutes: RULES.minutes,
    zoom: env.ZOOM_LINK || "", moved: !!(moved.meta && moved.meta.changes), already: !!existing
  });
}
