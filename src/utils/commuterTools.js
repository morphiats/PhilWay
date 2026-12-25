// 1. Share Ride via Text (Native Share Sheet -> SMS URI fallback)
export async function shareRideViaText({ title, routeCode, dest, nextstop, delayLabel, id }) {
  const url = `${window.location.origin}/?follow=${encodeURIComponent(id || '')}`;
  const text = `Tracking my ride on PhilWay: ${title || routeCode} heading to ${dest || 'Center City'}${
    nextstop ? ` (next stop: ${nextstop})` : ''
  }. Status: ${delayLabel || 'On time'}.\nLive map: ${url}`;

  if (navigator.share) {
    try {
      await navigator.share({ title: 'PhilWay Live Ride', text, url });
      return 'shared';
    } catch {
      // User cancelled or share sheet unavailable
    }
  }
  window.location.href = `sms:?&body=${encodeURIComponent(text)}`;
  return 'sms';
}

// 2. Generate downloadable .ics calendar alert for Work / Appointment train updates
export function downloadCommuteICS({ label, line, timeHHMM, days = ['MO', 'TU', 'WE', 'TH', 'FR'] }) {
  const [hh, mm] = (timeHHMM || '08:15').split(':').map(Number);
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0);
  if (start < now) start.setDate(start.getDate() + 1);
  const end = new Date(start.getTime() + 15 * 60000);

  const fmt = (d) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const rrule = days.length ? `RRULE:FREQ=WEEKLY;BYDAY=${days.join(',')}` : '';
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PhilWay//Commute Alert//EN',
    'BEGIN:VEVENT',
    `UID:philway-${Date.now()}@philway.vercel.app`,
    `DTSTAMP:${fmt(now)}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    rrule,
    `SUMMARY:Check ${line} Train (${label || 'Commute'})`,
    `DESCRIPTION:Open live SEPTA tracking on PhilWay: https://philway.vercel.app/?line=${encodeURIComponent(line)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT5M',
    'ACTION:DISPLAY',
    `DESCRIPTION:Time to check your ${line} train on PhilWay`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `philway-${line.toLowerCase().replace(/\s+/g, '-')}-alert.ics`;
  a.click();
  URL.revokeObjectURL(a.href);
}

// 3. Local-first Rider Reports store (swap for Supabase later)
const REPORTS_KEY = 'philway_rider_reports_v1';

export function loadLocalReports() {
  try {
    const raw = JSON.parse(localStorage.getItem(REPORTS_KEY) || '[]');
    const cutoff = Date.now() - 3 * 60 * 60 * 1000;
    return raw.filter((r) => r.createdAt > cutoff);
  } catch {
    return [];
  }
}

export function saveLocalReport({ lineTag, vehicleId, status, note }) {
  const report = {
    id: `rep-${Date.now()}`,
    lineTag,
    vehicleId: vehicleId || null,
    status,
    note: (note || '').trim().slice(0, 180),
    createdAt: Date.now(),
  };
  const next = [report, ...loadLocalReports()].slice(0, 30);
  localStorage.setItem(REPORTS_KEY, JSON.stringify(next));
  return next;
}

// 4. Haversine helper for Near Me closest-station lookup
export function haversineMiles([lon1, lat1], [lon2, lat2]) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 3958.8;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeReport(item) {
  if (!item) return null;
  return {
    id: item.id || `rep-${Date.now()}`,
    lineTag: item.lineTag || item.line || 'SEPTA',
    vehicleId: item.vehicleId || null,
    status: item.status || item.type || 'Delay',
    note: (item.note || '').trim().slice(0, 180),
    createdAt: Number(item.createdAt) || Date.now(),
  };
}

export async function fetchRemoteReports() {
  const res = await fetch('/api/reports', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Reports GET failed: ${res.status}`);
  const data = await res.json();
  const cutoff = Date.now() - 3 * 60 * 60 * 1000;
  const list = (Array.isArray(data?.reports) ? data.reports : [])
    .map(normalizeReport)
    .filter((r) => r && r.createdAt > cutoff)
    .slice(0, 30);
  localStorage.setItem(REPORTS_KEY, JSON.stringify(list));
  return list;
}

export async function submitRemoteReport({ lineTag, vehicleId, status, note }) {
  const payload = {
    line: lineTag,
    lineTag,
    vehicleId: vehicleId || null,
    type: status,
    status,
    note: (note || '').trim().slice(0, 180),
  };
  const res = await fetch('/api/reports', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Reports POST failed: ${res.status}`);
  const data = await res.json();
  const saved = normalizeReport(data?.report || payload);
  const existing = loadLocalReports().filter((r) => r.id !== saved.id);
  const next = [saved, ...existing].slice(0, 30);
  localStorage.setItem(REPORTS_KEY, JSON.stringify(next));
  return next;
}
