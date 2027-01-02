import Gtfs from 'gtfs-realtime-bindings';
import { normalizeRail, normalizeGps, normalizeTrips, normalizeAlerts, feedIsFresh } from '../src/lib/liveFleet.js';
const BASE = 'https://www3.septa.org';
const GTFS = BASE + '/gtfsrt/';
const sources = {
  rail: [BASE + '/api/TrainView/index.php', false],
  gps: [BASE + '/api/TransitViewAll/index.php', false],
  predictions: [GTFS + 'septa-pa-us/Trip/rtTripUpdates.pb', true],
  alerts: [GTFS + 'septa-pa-us/Service/rtServiceAlerts.pb', true],
  railPredictions: [GTFS + 'septarail-pa-us/Trip/rtTripUpdates.pb', true],
  railAlerts: [GTFS + 'septarail-pa-us/Service/rtServiceAlerts.pb', true],
};
async function fetchSource([url, protobuf]) {
  const res = await fetch(url, { signal: AbortSignal.timeout(7500), headers: { 'User-Agent': 'PhilWay/2.0' } });
  if (!res.ok) throw Error('SEPTA HTTP ' + res.status);
  return protobuf ? Gtfs.transit_realtime.FeedMessage.decode(new Uint8Array(await res.arrayBuffer())) : res.json();
}
export async function getFleet(load = fetchSource, clock = Date.now) {
  const results = await Promise.allSettled(Object.values(sources).map(load));
  const now = clock()/1000, payload = {}, feeds = {};
  Object.keys(sources).forEach((key, i) => {
    const r = results[i];
    if (r.status === 'rejected') { feeds[key] = 'unavailable'; return; }
    const usable = sources[key][1] ? feedIsFresh(r.value, now) : key === 'rail' ? Array.isArray(r.value) : Array.isArray(r.value?.routes);
    feeds[key] = usable ? 'ok' : 'stale';
    if (usable) payload[key] = r.value;
  });
  const rail = normalizeRail(payload.rail), gps = normalizeGps(payload.gps, now);
  const metro = normalizeTrips(payload.predictions, now, gps), regional = normalizeTrips(payload.railPredictions, now, [], true);
  const vehicles = [...new Map([...rail, ...gps, ...metro.vehicles].map(v => [v.id, v])).values()];
  const arrivals = [...new Map([...metro.arrivals, ...regional.arrivals].map(a => [a.stationId+'|'+a.tripId, a])).values()].sort((a,b) => a.at-b.at);
  return { fetchedAt: now*1000, feeds, vehicles, arrivals, alerts: [...normalizeAlerts(payload.alerts, now, 'metro/bus'), ...normalizeAlerts(payload.railAlerts, now, 'rail')] };
}
export default async function handler(req, res) {
  if (req.method !== 'GET') { res.statusCode = 405; res.end('Method not allowed'); return; }
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control','public, s-maxage=15, stale-while-revalidate=20');
  const data = await getFleet();
  res.statusCode = Object.values(data.feeds).some(s => s === 'ok') ? 200 : 503;
  res.end(JSON.stringify(data));
}
