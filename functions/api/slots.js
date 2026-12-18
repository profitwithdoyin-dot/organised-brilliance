import { RULES, sessionDates, ensureTable, json } from "../_schedule.js";

// GET /api/slots?k=ACCESS_KEY  -> upcoming sessions and seats left
export async function onRequestGet({ request, env }) {
  const k = new URL(request.url).searchParams.get("k");
  if (!env.BOOKING_KEY || k !== env.BOOKING_KEY) return json({ error: "This page is for Plan Your 2027 ticket holders." }, 403);
  if (!env.DB) return json({ error: "Booking isn't set up yet." }, 503);
  await ensureTable(env.DB);
  const dates = sessionDates();
  const counts = {};
  if (dates.length) {
    const q = `SELECT session, COUNT(*) AS n FROM bookings WHERE session IN (${dates.map(() => "?").join(",")}) GROUP BY session`;
    const { results } = await env.DB.prepare(q).bind(...dates.map(s => s.date)).all();
    for (const r of results) counts[r.session] = r.n;
  }
  return json({
    minutes: RULES.minutes,
    seats: RULES.seats,
    noticeHours: RULES.noticeHours,
    sessions: dates.map(s => ({ ...s, left: Math.max(0, RULES.seats - (counts[s.date] || 0)) }))
  });
}
