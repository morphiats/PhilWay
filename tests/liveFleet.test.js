import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRail, normalizeGps, normalizeTrips, feedIsFresh, positionBetween, normalizeAlerts } from '../src/lib/liveFleet.js';
import { ROUTES, STATIONS } from '../src/data/network.js';
import { getFleet } from '../api/fleet.js';
const now = 1798868800;
test('official network covers all Metro services and contains valid stations', () => {
  assert.equal(ROUTES.length,13); assert.ok(STATIONS.length>250);
  assert.ok(ROUTES.every(r=>r.paths.length&&r.stops.length));
});
test('GPS rejects stale or invalid records; rail does not invent observation times', () => {
  const route = { routes: [{ 31:[{lat:39.95,lng:-75.17,VehicleID:'A',route_id:'31',timestamp:now-20},{lat:39.95,lng:-75.17,VehicleID:'B',route_id:'31',timestamp:now-1000}]}] };
  assert.equal(normalizeGps(route,now).length,1);
  assert.equal(normalizeRail([{lat:39.95,lon:-75.17,trainno:'101',late:999,consist:'a,b'}])[0].observedAt,null);
  assert.equal(normalizeRail([{lat:39.95,lon:-75.17,trainno:'101',late:999}])[0].delayMinutes,null);
});
test('estimation uses route geometry and does not extrapolate before/after usable time bounds', () => {
  const route=ROUTES.find(r=>r.id==='L1'),path=route.paths[0],stops=route.stops.filter(s=>s.direction===path.direction);
  let pair;
  for(let i=1;i<stops.length;i++){if(positionBetween(route,{tripId:path.trips[0],directionId:path.direction},stops[i-1],stops[i],.5)){pair=[stops[i-1],stops[i]];break}}
  assert.ok(pair);
  const feed={header:{timestamp:now},entity:[{tripUpdate:{trip:{tripId:path.trips[0],routeId:'L1',directionId:path.direction},stopTimeUpdate:[{stopId:pair[0].child||pair[0].id,stopSequence:1,departure:{time:now-60}},{stopId:pair[1].child||pair[1].id,stopSequence:2,arrival:{time:now+60}}]}}]};
  const result=normalizeTrips(feed,now);assert.equal(result.vehicles.length,1);assert.equal(result.vehicles[0].positionKind,'estimated');assert.equal(result.arrivals.length,1);
  assert.equal(normalizeTrips(feed,now-100).vehicles.length,0);
  assert.equal(normalizeTrips(feed,now+100).vehicles.length,0);
  assert.equal(normalizeTrips(feed,now,[{tripId:path.trips[0]}]).vehicles.length,0);
  assert.equal(feedIsFresh(feed,now+301),false);
});
test('only active alerts are returned, and unavailable data stays empty',async()=>{
  const feed={header:{timestamp:now},entity:[{id:'old',alert:{activePeriod:[{end:now-1}]}},{id:'new',alert:{headerText:{translation:[{text:'Service change'}]}}}]};
  assert.equal(normalizeAlerts(feed,now,'rail').length,1);
  const result=await getFleet(async()=>{throw Error('offline')},()=>now*1000);
  assert.equal(result.vehicles.length,0);assert.equal(result.arrivals.length,0);
  assert.ok(Object.values(result.feeds).every(x=>x==='unavailable'));
});
