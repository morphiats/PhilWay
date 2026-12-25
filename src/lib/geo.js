import * as THREE from 'three';

export const ORIGIN_LAT = 39.952583; // Philadelphia City Hall
export const ORIGIN_LON = -75.163604;

const METERS_PER_DEG_LAT = 111035;
const METERS_PER_DEG_LON = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);
export const SCALE = 0.05; // 1 Three.js unit = 20 meters

export function latLonToScene(lat, lon, elevationY = 0) {
  const x = (lon - ORIGIN_LON) * METERS_PER_DEG_LON * SCALE;
  const z = -(lat - ORIGIN_LAT) * METERS_PER_DEG_LAT * SCALE; // North is -Z
  return new THREE.Vector3(x, elevationY, z);
}

export const STATIONS = [
  { id: 'city-hall', name: 'City Hall / 15th St', lat: 39.952583, lon: -75.163604, y: -0.4 },
  { id: 'suburban', name: 'Suburban Station', lat: 39.9539, lon: -75.1678, y: -0.8 },
  { id: 'jefferson', name: 'Jefferson Station', lat: 39.9524, lon: -75.1582, y: -0.8 },
  { id: '30th-st', name: '30th St Station', lat: 39.9557, lon: -75.1820, y: 0.2 },
  { id: '8th-st', name: '8th & Market', lat: 39.9519, lon: -75.1538, y: -0.4 },
  { id: 'temple', name: 'Temple University', lat: 39.9815, lon: -75.1496, y: 0.2 },
];
