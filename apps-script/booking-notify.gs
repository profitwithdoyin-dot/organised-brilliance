/**
 * Plan Your 2027 Live: booking notifications for Coach Dee.
 * Runs in Google Apps Script on profitwithdoyin@gmail.com.
 * When someone books on brilliance.oladoyintaiwo.com/book it:
 *   1. emails NOTIFY_TO with the booking, and
 *   2. adds the person as a guest on that session's Google Calendar event
 *      (creating the event the first time someone books that date).
 */
const NOTIFY_TO = "profitwithdoyin@gmail.com";
const TITLE = "Plan Your 2027 Live with Coach Dee";

function doPost(e) {
  const d = JSON.parse(e.postData.contents);
  if (!d.email || !d.start || !d.end) return out({ ok: false });
  const cal = CalendarApp.getDefaultCalendar();
  const start = new Date(d.start), end = new Date(d.end);

  // Find or create this session's event, then add the guest.
  const ev = findSession(cal, start, end) ||
    cal.createEvent(TITLE, start, end, {
      location: d.zoom || "Zoom",
      description: "Group session, up to " + (d.seats || 10) + " people.\nZoom: " + (d.zoom || "") +
        "\n\nGuests are added automatically when they book."
    });
  ev.addGuest(d.email);

  // If they moved from another date, take them off that one.
  (d.movedFrom || []).forEach(function (date) {
    const s = new Date(date + "T00:00:00"), f = new Date(date + "T23:59:59");
    cal.getEvents(s, f, { search: "Plan Your 2027 Live" }).forEach(function (old) {
      if (old.getTitle() === TITLE) old.removeGuest(d.email);
    });
  });

  const when = Utilities.formatDate(start, "America/Chicago", "EEEE, MMMM d 'at' h:mm a 'Central'");
  const moved = (d.movedFrom || []).length ? "\nMoved from: " + d.movedFrom.join(", ") : "";
  MailApp.sendEmail({
    to: NOTIFY_TO,
    subject: "New booking: " + d.name + " for " + Utilities.formatDate(start, "America/Chicago", "EEE MMM d"),
    body: "Someone just booked Plan Your 2027 Live.\n\n" +
      "Name: " + d.name + "\nEmail: " + d.email + "\nTheir time zone: " + (d.tz || "not given") +
      "\nSession: " + when + "\nSeats taken: " + (d.seatsTaken || "?") + " of " + (d.seats || 10) + moved +
      "\n\nThey're now on the calendar event for that session." +
      "\nSee every booking on your admin page."
  });
  return out({ ok: true });
}

function findSession(cal, start, end) {
  const hits = cal.getEvents(start, end, { search: "Plan Your 2027 Live" });
  for (var i = 0; i < hits.length; i++) {
    if (hits[i].getTitle() === TITLE && hits[i].getStartTime().getTime() === start.getTime()) return hits[i];
  }
  return null;
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Run this once from the editor to grant permissions and send yourself a test.
function testNotify() {
  const start = new Date(Date.now() + 3 * 86400000);
  start.setMinutes(0, 0, 0);
  doPost({ postData: { contents: JSON.stringify({
    name: "Test Booking", email: NOTIFY_TO, tz: "America/Chicago",
    start: start.toISOString(), end: new Date(start.getTime() + 90 * 60000).toISOString(),
    seatsTaken: 1, seats: 10, zoom: "(your Zoom link)", movedFrom: []
  }) } });
}
