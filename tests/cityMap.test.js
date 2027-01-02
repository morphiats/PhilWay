import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {VectorTile} from '@mapbox/vector-tile';
import {PbfReader} from 'pbf';
import {validTile} from '../api/map-tile.js';
import {world,lngLat,tileAt,cityGeometry} from '../src/lib/cityTiles.js';
import {rideCamera,vehicleDimensions,carCenter} from '../src/lib/vehicleGeometry.js';
test('packaged tiles contain actual building and road layers for Center City',()=>{
 for(const x of [4770,4771]){
  const blob=readFileSync('public/maps/14/'+x+'/6205.pbf');
  const tile=new VectorTile(new PbfReader(blob));
  assert.ok(tile.layers.building.length>50);assert.ok(tile.layers.transportation.length>100);
  assert.ok(tile.layers.transportation_name.length>10);
 }
});
test('tile fallback only accepts supported zooms and regional coordinates',()=>{
 assert.equal(validTile(14,4771,6205),true);
 assert.equal(validTile(14,100,100),false);
 assert.equal(validTile(21,4771,6205),false);
 assert.equal(validTile(14,4771.2,6205),false);
});
test('projected city coordinates round trip with real Philadelphia tile indices',()=>{
 const p=[-75.1636,39.9522],round=lngLat(world(p));assert.ok(Math.abs(round[0]-p[0])<1e-9&&Math.abs(round[1]-p[1])<1e-9);
 assert.deepEqual(tileAt(world(p),14).map(Math.floor),[4771,6205]);
 assert.equal(typeof cityGeometry,'function');
});
test('ride camera centers whole reported train, angles diagonally and fits narrower display',()=>{
 const v={group:'rail',coords:[-75.1674,39.9534],bearing:90,carCount:4},dims=vehicleDimensions(v),pose=rideCamera(v);
 assert.equal(dims.count,4);assert.ok(pose.center[0]<v.coords[0]);assert.deepEqual(pose.center,carCenter(v,1.5));
 assert.notEqual(pose.bearing,v.bearing);assert.ok(rideCamera(v,true).zoom<pose.zoom);assert.ok(rideCamera({...v,carCount:12}).zoom<pose.zoom);
 assert.equal(vehicleDimensions({...v,carCount:null}).count,1);
});

test('ride selection prefers actual reported trains near Center City and never a bus',async()=>{
 const {rankRideVehicles}=await import('../src/lib/vehicleGeometry.js');
 const train={id:'rail:1',group:'rail',positionKind:'reported',coords:[-75.17,39.95]};
 const bus={...train,id:'bus:1',group:'bus',coords:[-75.1636,39.9522]};
 const estimate={...train,id:'metro:1',group:'metro',positionKind:'estimated',coords:[-75.1636,39.9522]};
 const farther={...train,id:'rail:2',coords:[-75.4,40.2]};
 assert.deepEqual(rankRideVehicles([bus,farther,estimate,train]).map(v=>v.id),['rail:1','rail:2','metro:1']);
 assert.deepEqual(rankRideVehicles([bus]),[]);
});
test('ride animation interpolates within two reported positions and handles wrapped headings',async()=>{
 const {interpolateVehicle}=await import('../src/lib/vehicleGeometry.js');
 const a={id:'rail:1',coords:[-75.17,39.95],bearing:350},b={...a,coords:[-75.169,39.951],bearing:10};
 const m=interpolateVehicle(a,b,.5);assert.ok(Math.abs(m.coords[0]+75.1695)<1e-7);assert.equal(m.bearing,0);
 assert.deepEqual(interpolateVehicle(a,b,2).coords,b.coords);
 assert.deepEqual(interpolateVehicle(a,{...b,coords:[-76,40]},.5).coords,[-76,40]);
});

test('close-up rail artwork aligns only to a nearby actual rail segment',async()=>{
 const {alignRailArtwork}=await import('../src/lib/cityPainter.js');
 const v={id:'rail:1',group:'rail',coords:lngLat([0,3]),bearing:80},line={name:'transportation',kind:'rail',bounds:[-20,0,20,0],paths:[[[-20,0],[20,0]]]};
 const aligned=alignRailArtwork(v,[line]);assert.equal(aligned.bearing,90);assert.ok(Math.abs(world(aligned.coords)[1])<1e-6);assert.equal(v.bearing,80);assert.strictEqual(alignRailArtwork(v,[]),v);
});
