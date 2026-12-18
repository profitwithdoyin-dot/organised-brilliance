// Plan Your 2027 Live: schedule rules shared by the booking API.
// Sessions run every Monday and Friday at 2:00pm Central for 90 minutes.

export const RULES = {
  zone: "America/Chicago",
  weekdays: [1, 5],          // Monday, Friday
  hour: 14, minute: 0,       // 2:00pm Central
  minutes: 90,
  seats: 10,
  noticeHours: 48,           // book at least 48 hours ahead
  windowDays: 42,            // show the next six weeks
  firstDate: "2026-12-28",   // first session date
  closed: ["2026-12-25", "2027-01-01"] // holidays with no session
};

// Offset (minutes) of a time zone at a given instant, e.g. Chicago in January = -360.
function zoneOffset(instant, zone) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit"
  }).formatToParts(instant).reduce((o, p) => (o[p.type] = p.value, o), {});
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return Math.round((asUtc - instant.getTime()) / 60000);
}

// The UTC instant for a local wall-clock time in RULES.zone.
export function startOf(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, RULES.hour, RULES.minute));
  const off = zoneOffset(guess, RULES.zone);
  const first = new Date(guess.getTime() - off * 60000);
  const off2 = zoneOffset(first, RULES.zone);
  return off2 === off ? first : new Date(guess.getTime() - off2 * 60000);
}

// Today's date in Chicago, as YYYY-MM-DD.
export function todayLocal(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: RULES.zone }).format(now);
}

// Every session date in the booking window, with whether it is still bookable.
export function sessionDates(now = new Date()) {
  const out = [];
  const [y, m, d] = todayLocal(now).split("-").map(Number);
  for (let i = 0; i <= RULES.windowDays; i++) {
    const day = new Date(Date.UTC(y, m - 1, d + i));
    if (!RULES.weekdays.includes(day.getUTCDay())) continue;
    const date = day.toISOString().slice(0, 10);
    if (date < RULES.firstDate) continue;
    const start = startOf(date);
    const closed = RULES.closed.includes(date);
    const tooSoon = start.getTime() - now.getTime() < RULES.noticeHours * 3600000;
    out.push({ date, start: start.toISOString(), closed, tooSoon });
  }
  return out;
}

export async function ensureTable(db) {
  await db.prepare(
    "CREATE TABLE IF NOT EXISTS bookings (id INTEGER PRIMARY KEY AUTOINCREMENT, session TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, tz TEXT, created_at TEXT NOT NULL, UNIQUE(email, session))"
  ).run();
}

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}
