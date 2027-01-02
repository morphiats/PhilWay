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
