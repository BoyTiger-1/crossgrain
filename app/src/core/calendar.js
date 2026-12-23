// Reminders as a calendar file (RFC 5545), so nothing has to run in the background.
const esc = s => String(s).replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n'), day = d => d.replace(/-/g, '');
export const addDays = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const fold = l => { const out = []; let cur = '', n = 0; for (const c of l) { const b = new TextEncoder().encode(c).length; if (n + b > 73) { out.push(cur); cur = ' '; n = 1; } cur += c; n += b; } out.push(cur); return out.join('\r\n'); };
export function calendar(events, stamp = new Date()) {
  const at = stamp.toISOString().replace(/[-:]|\.\d+/g, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Crossgrain//Jobs//EN', ...events.flatMap(e => ['BEGIN:VEVENT', `UID:${esc(e.id)}@crossgrain`, `DTSTAMP:${at}`, `DTSTART;VALUE=DATE:${day(e.date)}`, `DTEND;VALUE=DATE:${day(addDays(e.date, 1))}`, `SUMMARY:${esc(e.title)}`, `DESCRIPTION:${esc(e.text || '')}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR', ''].map(fold).join('\r\n');
}
