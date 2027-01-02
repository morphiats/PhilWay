import { ROUTE_BY_ID, GROUP_BY_ID, findStop, STATION_BY_ID } from '../data/network.js';

const num = value => value == null || value === '' ? NaN : Number(value);
const string = value => value == null ? '' : String(value);
const coords = (lng, lat) => {
  const p = [num(lng), num(lat)];
  return Number.isFinite(p[0]) && Number.isFinite(p[1]) && p[0] > -76.5 && p[0] < -73.9 && p[1] > 38.9 && p[1] < 41.4 ? p : null;
};
const delay = value => Number.isFinite(num(value)) && Math.abs(num(value)) < 999 ? num(value) : null;
const bearing = n => Number.isFinite(num(n)) ? (num(n) + 360) % 360 : 0;
const freshness = (timestamp, now, max = 180) => Number.isFinite(num(timestamp)) && num(timestamp) <= now + 60 && num(timestamp) >= now - max;
export function normalizeRail(raw) {
  return (Array.isArray(raw) ? raw : []).flatMap(t => {
    const point = coords(t.lon, t.lat);
    if (!point || !t.trainno) return [];
    const count = string(t.consist).split(',').filter(Boolean).length;
    return [{ id: 'rail:' + t.trainno, label: string(t.trainno), route: string(t.line) || 'Rail', group: 'rail',
      color: GROUP_BY_ID.rail.color, coords: point, bearing: bearing(t.heading), destination: string(t.dest),
      nextStop: string(t.nextstop), currentStop: string(t.currentstop), delayMinutes: delay(t.late),
      carCount: count || null, positionKind: 'reported', observedAt: null }];
  });
}
export function normalizeGps(raw, now) {
  return (Array.isArray(raw?.routes) ? raw.routes : []).flatMap(entry => Object.values(entry).flat()).flatMap(t => {
    const point = coords(t.lng, t.lat);
    if (!point || !t.VehicleID || !freshness(t.timestamp, now, 240)) return [];
    const route = string(t.route_id), r = ROUTE_BY_ID[route], group = r?.group ?? 'bus';
    return [{ id: 'gps:' + t.VehicleID, label: string(t.VehicleID), tripId: string(t.trip), route, group,
      color: r?.color ?? GROUP_BY_ID.bus.color, coords: point, bearing: bearing(t.heading),
      destination: string(t.destination), nextStop: string(t.next_stop_name), delayMinutes: delay(t.late),
      carCount: group === 'bus' ? 1 : null, positionKind: 'reported', observedAt: num(t.timestamp) * 1000 }];
  });
}
const validStop = s => ![1, 2].includes(s.scheduleRelationship); // SKIPPED and NO_DATA
const eventTime = e => num(e?.time);
function pointMeters(p, center) {
  return [(p[0]-center[0]) * 111320 * Math.cos(center[1] * Math.PI / 180), (p[1]-center[1]) * 111320];
}
function projectLine(line, p) {
  let best = null, distance = 0;
  for (let i=1; i<line.length; i++) {
    const a = pointMeters(line[i-1], p), b = pointMeters(line[i], p);
    const dx = b[0]-a[0], dy = b[1]-a[1], len = Math.hypot(dx, dy);
    if (!len) continue;
    const t = Math.max(0, Math.min(1, -(a[0]*dx+a[1]*dy)/(len*len)));
    const err = Math.hypot(a[0]+dx*t, a[1]+dy*t);
    if (!best || err < best.err) best = { err, along: distance + len*t };
    distance += len;
  }
  return best;
}
function pointAlong(line, dist, reverse = false) {
  for (let i=1; i<line.length; i++) {
    const d = pointMeters(line[i], line[i-1]), len = Math.hypot(...d);
    if (dist <= len || i === line.length-1) {
      const t = Math.max(0, Math.min(1, dist / (len || 1)));
      return { coords: line[i-1].map((v,j) => v + (line[i][j] - v)*t), bearing: (Math.atan2(d[0], d[1])*180/Math.PI + (reverse ? 540 : 360))%360 };
    }
    dist -= len;
  }
  return null;
}
export function positionBetween(route, trip, from, to, ratio) {
  const exact = route.paths.filter(p => p.trips.includes(string(trip.tripId)));
  const candidates = exact.length ? exact : route.paths.filter(p => p.direction === trip.directionId);
  let best = null;
  for (const path of candidates) {
    const a = projectLine(path.coords, from.coords), b = projectLine(path.coords, to.coords);
    if (!a || !b || a.err > 220 || b.err > 220 || b.along < a.along || b.along-a.along > 18000) continue;
    const score = a.err+b.err;
    if (!best || score < best.score) best = { score, path, a, b };
  }
  return best ? pointAlong(best.path.coords, best.a.along + (best.b.along-best.a.along)*ratio) : null;
}
export function feedIsFresh(feed, now) {
  return !!feed && freshness(feed.header?.timestamp, now, 300);
}
export function normalizeTrips(feed, now, gps = [], rail = false) {
  const vehicles = [], arrivals = [];
  if (!feedIsFresh(feed, now)) return { vehicles, arrivals };
  const already = new Set(gps.map(v => v.tripId).filter(Boolean));
  for (const e of feed.entity ?? []) {
    const t = e.tripUpdate, trip = t?.trip;
    if (!trip || [3,6].includes(trip.scheduleRelationship) || (t.timestamp && !freshness(t.timestamp, now, 300))) continue;
    const route = ROUTE_BY_ID[trip.routeId], id = string(trip.tripId);
    if (!rail && !route) continue;
    const stops = (t.stopTimeUpdate ?? []).filter(validStop).map(s => ({ ...s,
      station: rail ? STATION_BY_ID['rail:' + s.stopId] : findStop(route, string(s.stopId), trip.directionId),
      arr: eventTime(s.arrival), dep: eventTime(s.departure),
    }));
    const terminal = [...stops].reverse().find(s => s.station)?.station?.name || '';
    for (const s of stops) {
      const time = Number.isFinite(s.arr) ? s.arr : s.dep;
      if (!s.station || !(time >= now && time <= now+5400)) continue;
      arrivals.push({ stationId: rail ? s.station.id : 'metro:' + s.station.id, route: string(trip.routeId),
        tripId: id, at: time*1000, destination: terminal, group: rail ? 'rail' : route.group });
    }
    if (rail || !route || already.has(id)) continue;
    for (let i=0; i<stops.length; i++) {
      const a = stops[i], b = stops[i+1];
      if (!a.station) continue;
      const start = Number.isFinite(a.dep) ? a.dep : a.arr, end = b?.arr;
      let position = null, next = '';
      if (a.arr <= now && now <= a.dep && a.dep-a.arr < 300) {
        position = { coords: a.station.coords, bearing: 0 }; next = b?.station?.name || a.station.name;
      } else if (b?.station && b.stopSequence === a.stopSequence + 1 && start <= now && now <= end && end > start && end-start <= 900) {
        position = positionBetween(route, trip, a.station, b.station, (now-start)/(end-start)); next = b.station.name;
      }
      if (!position) continue;
      vehicles.push({ id: 'estimate:' + id, label: string(t.vehicle?.id) || id, tripId: id, route: route.id,
        group: route.group, color: route.color, ...position, destination: terminal, nextStop: next,
        positionKind: 'estimated', observedAt: num(feed.header.timestamp)*1000, delayMinutes: null, carCount: null });
      break;
    }
  }
  return { vehicles, arrivals };
}
const translation = text => text?.translation?.find(x => x.language === 'en')?.text ?? text?.translation?.[0]?.text ?? '';
export function normalizeAlerts(feed, now, scope) {
  if (!feedIsFresh(feed, now)) return [];
  return (feed.entity ?? []).flatMap(e => {
    const a = e.alert;
    if (!a || (a.activePeriod?.length && !a.activePeriod.some(p => (!p.start || num(p.start) <= now) && (!p.end || num(p.end) > now)))) return [];
    const routes = [...new Set((a.informedEntity ?? []).map(x => x.routeId).filter(Boolean))];
    return [{ id: scope + ':' + e.id, scope, routes, title: translation(a.headerText) || 'Service notice',
      description: translation(a.descriptionText), severity: a.severityLevel ?? null }];
  });
}
