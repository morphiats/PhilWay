import data from './metroNetwork.json' with { type: 'json' };

export const ROUTES = data.routes;
export const ROUTE_BY_ID = Object.fromEntries(ROUTES.map(r => [r.id, r]));
export const GROUPS = [
  { id: 'metro', name: 'Metro', color: '#74baff' },
  { id: 'trolley', name: 'Trolley', color: '#63dbad' },
  { id: 'rail', name: 'Regional Rail', color: '#d5b7ff' },
  { id: 'bus', name: 'Bus', color: '#efcc79' },
];
export const GROUP_BY_ID = Object.fromEntries(GROUPS.map(g => [g.id, g]));
const stations = new Map();
for (const r of ROUTES) for (const s of r.stops) {
  const key = 'metro:' + s.id;
  if (!stations.has(key)) stations.set(key, { id: key, stopId: s.id, name: s.name, coords: s.coords, routes: [], groups: [] });
  const st = stations.get(key);
  if (!st.routes.includes(r.id)) st.routes.push(r.id);
  if (!st.groups.includes(r.group)) st.groups.push(r.group);
}
for (const s of data.railStations) stations.set('rail:' + s.id, { ...s, id: 'rail:' + s.id, stopId: s.id, routes: [], groups: ['rail'] });
export const STATIONS = [...stations.values()];
export const STATION_BY_ID = Object.fromEntries(STATIONS.map(s => [s.id, s]));
export function findStop(route, stopId, direction) {
  return route?.stops.find(s => s.direction === direction && (s.id === stopId || s.child === stopId)) ??
    route?.stops.find(s => s.id === stopId || s.child === stopId);
}
export function visibleRoute(r, group, route) {
  return (group === 'all' || r.group === group) && (!route || r.id === route);
}
export function visibleVehicle(v, group, route) {
  return (group === 'all' ? v.group !== 'bus' : v.group === group) && (!route || v.route === route);
}
