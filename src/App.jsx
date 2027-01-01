import * as THREE from 'three';
const SUPPORT_STRIPE_URL = 'https://www.paypal.com/paypalme/warech'; // Replace with your blockPad Core LLC Stripe Payment Link
import { recordRouteCheck, predictCurrentRoute } from './utils/routeLearning';
import { fetchStationArrivals } from './utils/septaSchedule';
import { shareRideViaText, downloadCommuteICS, loadLocalReports, saveLocalReport, fetchRemoteReports, submitRemoteReport, haversineMiles } from './utils/commuterTools';
import { Component, useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Radio, X, Compass, Crosshair, Copy, Check, TrainFront, Search, Volume2, VolumeX, Bike, Zap, Navigation, Landmark } from 'lucide-react';
import { haversineKm } from './lib/geo.js';

const PHILLY_CENTER = [-75.163604, 39.952583];

const STATIONS = [
  { id: 'city-hall', label: 'City Hall', name: 'City Hall / 15th St', coords: [-75.163604, 39.952583], zoom: 15.0, pitch: 58, bearing: -24 },
  { id: '30th-st', label: '30th St', name: '30th St Station', coords: [-75.182, 39.9557], zoom: 15.0, pitch: 58, bearing: -15 },
  { id: 'suburban', label: 'Suburban', name: 'Suburban Station', coords: [-75.1678, 39.9539], zoom: 15.2, pitch: 58, bearing: -20 },
  { id: 'jefferson', label: 'Jefferson', name: 'Jefferson Station', coords: [-75.1582, 39.9524], zoom: 15.2, pitch: 58, bearing: -20 },
  { id: 'temple', label: 'Temple', name: 'Temple University', coords: [-75.1496, 39.9815], zoom: 14.8, pitch: 55, bearing: -10 },
];

const L1_PATH = [
  [-75.205, 39.9557],
  [-75.182, 39.9557],
  [-75.1636, 39.9526],
  [-75.1538, 39.9519],
  [-75.142, 39.9512],
  [-75.126, 39.972],
];

const B1_PATH = [
  [-75.172, 39.926],
  [-75.166, 39.943],
  [-75.1636, 39.9526],
  [-75.157, 39.966],
  [-75.148, 39.986],
];

const PAOLI_PATH = [
  [-75.481, 40.042],
  [-75.385, 40.018],
  [-75.285, 39.992],
  [-75.205, 39.965],
  [-75.182, 39.9557],
];

const TRENTON_PATH = [
  [-75.1636, 39.9526],
  [-75.122, 39.995],
  [-75.042, 40.065],
  [-74.918, 40.145],
  [-74.764, 40.217],
];

const TROLLEY_10_PATH = [
  [-75.226, 39.958],
  [-75.196, 39.956],
  [-75.182, 39.9557],
  [-75.1636, 39.9526],
];

const TROLLEY_34_PATH = [
  [-75.219, 39.944],
  [-75.199, 39.951],
  [-75.182, 39.9557],
];

const BUS_21_PATH = [
  [-75.214, 39.9535],
  [-75.182, 39.9522],
  [-75.1636, 39.9504],
  [-75.143, 39.9488],
];

const BUS_42_PATH = [
  [-75.221, 39.9501],
  [-75.184, 39.9498],
  [-75.164, 39.9486],
  [-75.142, 39.9472],
];

const BUS_47_PATH = [
  [-75.1585, 39.924],
  [-75.1558, 39.949],
  [-75.1532, 39.975],
  [-75.151, 39.998],
];

const BUS_23_PATH = [
  [-75.1605, 39.926],
  [-75.1592, 39.9525],
  [-75.1575, 39.982],
  [-75.1552, 40.012],
];


const DESTINATIONS = [
  {
    id: 'west-philly',
    name: 'West Philly / University City',
    aliases: ['west philly', 'west philadelphia', 'university city', 'ucity', 'upenn', 'penn', 'drexel', '40th', '34th', 'baltimore ave', 'spruce hill'],
    coords: [-75.1995, 39.9538],
    hubName: '30th St / 34th & Market',
    hubCoords: [-75.182, 39.9557],
    recommended: [
      { badge: 'L1', color: '#00c8ff', text: 'Take Market-Frankford Line (L1) westbound to 34th St or 40th St' },
      { badge: '10/34', color: '#22c55e', text: 'Or board Subway-Surface Trolley 10 or 34 westbound from 13th/15th St' },
      { badge: '21/42', color: '#a855f7', text: 'Bus alternative: Route 21 (Walnut) or Route 42 (Spruce) westbound' },
    ],
  },
  {
    id: '30th-st',
    name: '30th St Station',
    aliases: ['30th', '30th st', '30th street', 'amtrak', 'gray 30th'],
    coords: [-75.182, 39.9557],
    hubName: '30th St Station',
    hubCoords: [-75.182, 39.9557],
    recommended: [
      { badge: 'L1', color: '#00c8ff', text: 'Take Market-Frankford Line (L1) to 30th St Station' },
      { badge: 'RAIL', color: '#38bdf8', text: 'Any SEPTA Regional Rail line via Center City stops at 30th St' },
    ],
  },
  {
    id: 'temple',
    name: 'Temple University',
    aliases: ['temple', 'temple university', 'north philly', 'cecil b moore', 'liacouras'],
    coords: [-75.1496, 39.9815],
    hubName: 'Cecil B. Moore / Temple Regional Rail',
    hubCoords: [-75.1496, 39.9815],
    recommended: [
      { badge: 'B1', color: '#ff8a00', text: 'Take Broad Street Line (B1) northbound to Cecil B. Moore Station' },
      { badge: 'RAIL', color: '#38bdf8', text: 'Or take Regional Rail (Lansdale, Warminster, Trenton, Fox Chase) to Temple Univ.' },
      { badge: '23/47', color: '#a855f7', text: 'Bus alternative: Route 23 (11th St) or Route 47 (8th St) northbound' },
    ],
  },
  {
    id: 'city-hall',
    name: 'City Hall / Center City',
    aliases: ['city hall', 'center city', '15th st', 'dilworth', 'downtown'],
    coords: [-75.1636, 39.9526],
    hubName: 'City Hall / 15th St Hub',
    hubCoords: [-75.1636, 39.9526],
    recommended: [
      { badge: 'L1/B1', color: '#00c8ff', text: 'Free interchange between Market-Frankford (L1) & Broad St Line (B1)' },
      { badge: 'RAIL', color: '#38bdf8', text: '1-block underground concourse walk from Suburban Station' },
    ],
  },
  {
    id: 'rittenhouse',
    name: 'Rittenhouse Square',
    aliases: ['rittenhouse', 'rittenhouse square', '18th and walnut', '19th and walnut'],
    coords: [-75.1718, 39.9495],
    hubName: '15th-16th & Locust / Walnut',
    hubCoords: [-75.1675, 39.9492],
    recommended: [
      { badge: '21/42', color: '#a855f7', text: 'Take Route 21 (Walnut) or Route 42 (Spruce) directly to 18th/19th St' },
      { badge: 'B1', color: '#ff8a00', text: 'Or take Broad Street Line (B1) to Walnut-Locust & walk 4 blocks west' },
    ],
  },
  {
    id: 'old-city',
    name: 'Old City / Penn’s Landing',
    aliases: ['old city', 'penns landing', "penn's landing", 'waterfront', '2nd st', 'independence hall', 'liberty bell'],
    coords: [-75.1432, 39.9496],
    hubName: '2nd St Station (L1)',
    hubCoords: [-75.1438, 39.9511],
    recommended: [
      { badge: 'L1', color: '#00c8ff', text: 'Take Market-Frankford Line (L1) eastbound to 2nd St Station' },
      { badge: '21/42', color: '#a855f7', text: 'Or ride Route 21 / 42 Bus eastbound to Front & Chestnut / Penn’s Landing' },
    ],
  },
  {
    id: 'fishtown',
    name: 'Fishtown / Frankford Ave',
    aliases: ['fishtown', 'girard', 'berks', 'frankford ave', 'northern liberties'],
    coords: [-75.1342, 39.9692],
    hubName: 'Girard or Berks Station (L1)',
    hubCoords: [-75.1361, 39.9691],
    recommended: [
      { badge: 'L1', color: '#00c8ff', text: 'Take Market-Frankford Line (L1) eastbound to Girard or Berks Station' },
    ],
  },
  {
    id: 'south-philly',
    name: 'South Philly / Stadium District',
    aliases: ['south philly', 'stadium', 'nrg', 'lincoln financial', 'citizens bank', 'wells fargo', 'passyunk', 'italian market'],
    coords: [-75.1719, 39.9068],
    hubName: 'NRG Station / Tasker-Morris (B1)',
    hubCoords: [-75.1719, 39.9068],
    recommended: [
      { badge: 'B1', color: '#ff8a00', text: 'Take Broad Street Line (B1) southbound to Tasker-Morris or NRG Station' },
      { badge: '47', color: '#a855f7', text: 'Or take Route 47 Bus southbound via 7th St to South Philly' },
    ],
  },
  {
    id: 'airport',
    name: 'Philadelphia Intl. Airport (PHL)',
    aliases: ['airport', 'phl', 'terminal'],
    coords: [-75.2424, 39.8744],
    hubName: 'Airport Terminals A–F',
    hubCoords: [-75.2424, 39.8744],
    recommended: [
      { badge: 'AIR', color: '#38bdf8', text: 'Board SEPTA Airport Line Regional Rail from Jefferson, Suburban, or 30th St (~25 min)' },
    ],
  },
];

function parseDirectionQuery(raw) {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;
  const stripped = cleaned
    .replace(/^(how do i get to|how to get to|directions to|route to|take me to|get me to|go to|navigate to|way to)\s+/i, '')
    .replace(/[?.!]+$/g, '')
    .trim();

  const isExplicitPhrase = /^(how do i get to|how to get to|directions to|route to|take me to|get me to|go to|navigate to|way to)\b/i.test(cleaned);
  if (!isExplicitPhrase && stripped.length < 4) return null;

  for (const dest of DESTINATIONS) {
    if (dest.aliases.some((a) => stripped.includes(a) || a.includes(stripped))) {
      return dest;
    }
  }
  return null;
}

function isWithinGreaterPhilly([lon, lat]) {
  return lon >= -75.65 && lon <= -74.70 && lat >= 39.75 && lat <= 40.30;
}

const ROUTE_DIRECTORY = [
  { id: 'L1', code: 'L1', group: 'L1', name: 'Market-Frankford Line', endpoints: '69th St TC ↔ Frankford TC', color: '#00c8ff', center: [-75.1636, 39.9526], zoom: 14.4 },
  { id: 'B1', code: 'B1', group: 'B1', name: 'Broad Street Line', endpoints: 'NRG Station ↔ Fern Rock TC', color: '#ff8a00', center: [-75.1636, 39.9526], zoom: 14.4 },
  { id: 'PAO', code: 'PAO', group: 'RAIL', name: 'Paoli / Thorndale Line', endpoints: 'Thorndale ↔ Center City', color: '#38bdf8', center: [-75.205, 39.965], zoom: 13.4 },
  { id: 'TRE', code: 'TRE', group: 'RAIL', name: 'Trenton Line', endpoints: 'Center City ↔ Trenton TC', color: '#38bdf8', center: [-75.122, 39.995], zoom: 13.2 },
  { id: 'T10', code: '10', group: 'TROLLEY', name: 'Route 10 Trolley', endpoints: '63rd-Malvern ↔ 13th-Market', color: '#22c55e', center: [-75.182, 39.9557], zoom: 14.8 },
  { id: 'T34', code: '34', group: 'TROLLEY', name: 'Route 34 Trolley', endpoints: '61st-Baltimore ↔ 13th-Market', color: '#22c55e', center: [-75.199, 39.951], zoom: 14.8 },
  { id: 'BUS21', code: '21', group: 'BUS', name: 'Route 21 Bus', endpoints: '69th St TC ↔ Penn’s Landing (Walnut/Chestnut)', color: '#a855f7', center: [-75.1636, 39.9504], zoom: 14.8 },
  { id: 'BUS42', code: '42', group: 'BUS', name: 'Route 42 Bus', endpoints: 'Wycombe ↔ Penn’s Landing (Spruce/Chestnut)', color: '#a855f7', center: [-75.164, 39.9486], zoom: 14.8 },
  { id: 'BUS47', code: '47', group: 'BUS', name: 'Route 47 Bus', endpoints: 'Whitman Plaza ↔ Olney (7th & 8th Sts)', color: '#a855f7', center: [-75.1558, 39.949], zoom: 14.5 },
  { id: 'BUS23', code: '23', group: 'BUS', name: 'Route 23 Bus', endpoints: '11th-Market ↔ Chestnut Hill (11th & 12th Sts)', color: '#a855f7', center: [-75.1592, 39.9525], zoom: 14.5 },
];




const LANDMARKS = [
  { id: 'lm-liberty-bell', name: 'Liberty Bell Center', category: 'Historic', coords: [-75.1503, 39.9496], nearest: '5th St / Independence Hall (L1)', walk: '2 min walk', blurb: 'Iconic cracked bell and historic park pavilion; free timed entry.' },
  { id: 'lm-independence-hall', name: 'Independence Hall', category: 'Historic', coords: [-75.1500, 39.9489], nearest: '5th St / Independence Hall (L1)', walk: '3 min walk', blurb: 'Birthplace of the Declaration of Independence and U.S. Constitution.' },
  { id: 'lm-reading-terminal', name: 'Reading Terminal Market', category: 'Food', coords: [-75.1591, 39.9532], nearest: 'Jefferson Station (Rail) / 11th St (L1)', walk: '1 min walk', blurb: 'Bustling 1893 indoor food market—cheesesteaks, Amish baked goods, and coffee.' },
  { id: 'lm-love-park', name: 'LOVE Park & Dilworth Plaza', category: 'Sightseeing', coords: [-75.1656, 39.9541], nearest: 'City Hall / 15th St (L1/B1)', walk: '2 min walk', blurb: 'Classic Philly photo op and gateway to the Benjamin Franklin Parkway.' },
  { id: 'lm-art-museum', name: 'Phila. Museum of Art (Rocky Steps)', category: 'Museum', coords: [-75.1810, 39.9656], nearest: 'Bus 7/38/48 or Indego Bike', walk: 'From Parkway', blurb: 'World-class art collection and the famous steps overlooking Center City.' },
  { id: 'lm-franklin', name: 'The Franklin Institute', category: 'Museum', coords: [-75.1726, 39.9582], nearest: 'Suburban Station / Race-Vine (B1)', walk: '8 min walk', blurb: 'Hands-on science museum featuring the Giant Heart and planetarium.' },
  { id: 'lm-eastern-state', name: 'Eastern State Penitentiary', category: 'Historic', coords: [-75.1727, 39.9683], nearest: 'Bus 33/48 or Fairmount (B1)', walk: '10 min walk', blurb: 'Atmospheric 1829 gothic prison known for audio tours and Al Capone’s cell.' },
  { id: 'lm-elfreths', name: "Elfreth's Alley", category: 'Historic', coords: [-75.1425, 39.9527], nearest: '2nd St Station (L1)', walk: '4 min walk', blurb: 'America’s oldest continuously inhabited residential street (1702).' },
  { id: 'lm-italian-market', name: 'Italian Market (9th St)', category: 'Food', coords: [-75.1583, 39.9383], nearest: 'Ellsworth-Federal (B1) / Bus 47', walk: '7 min walk', blurb: 'Open-air curb market packed with pasta shops, bakeries, and taquerias.' },
  { id: 'lm-penns-landing', name: "Spruce St Harbor / Penn's Landing", category: 'Waterfront', coords: [-75.1411, 39.9462], nearest: '2nd St Station (L1)', walk: '8 min walk', blurb: 'Delaware River waterfront park with hammocks, food stalls, and river views.' },
];

const EV_STATIONS = [
  // Center City
  { id: 'ev-east-market-tesla', name: 'East Market Supercharger', address: '34 S 11th St', coords: [-75.1583, 39.9511], network: 'Tesla', speed: '72 kW DCFC', connectors: 'NACS (6 stalls)' },
  { id: 'ev-east-market-cp', name: 'East Market Garage', address: '15 S 12th St', coords: [-75.1600, 39.9516], network: 'ChargePoint', speed: 'Level 2', connectors: 'J1772' },
  { id: 'ev-w-garage', name: 'W Garage Chestnut', address: '1439 Chestnut St', coords: [-75.1646, 39.9508], network: 'ChargePoint', speed: 'Level 2', connectors: 'J1772' },
  { id: 'ev-parkway-filbert', name: 'Parkway 12th & Filbert', address: '1201 Filbert St', coords: [-75.1597, 39.9537], network: 'ChargePoint', speed: 'Level 2', connectors: 'J1772' },
  { id: 'ev-three-logan', name: 'Three Logan Square', address: '1717 Arch St', coords: [-75.1684, 39.9554], network: 'Blink', speed: 'Level 2', connectors: 'J1772' },
  { id: 'ev-rittenhouse', name: '10 Rittenhouse Garage', address: '130 S 18th St', coords: [-75.1704, 39.9500], network: 'ChargePoint', speed: 'Level 2', connectors: 'J1772' },
  { id: 'ev-walnut-evconnect', name: 'Rittenhouse Parking Garage', address: '2000 Walnut St', coords: [-75.1743, 39.9505], network: 'EV Connect', speed: 'Level 2', connectors: 'J1772' },
  { id: 'ev-8th-walnut', name: 'Parkway 8th & Walnut', address: '804 Walnut St', coords: [-75.1544, 39.9478], network: 'ChargePoint', speed: 'Level 2', connectors: 'J1772' },
  { id: 'ev-conv-center', name: 'PA Convention Center', address: '1220 Race St', coords: [-75.1594, 39.9557], network: 'EVGateway', speed: 'Level 2', connectors: 'J1772' },
  // University City / 30th St
  { id: 'ev-cira', name: 'BDN Cira Station', address: '2929 Walnut St', coords: [-75.1828, 39.9522], network: 'ChargePoint', speed: 'Level 2', connectors: 'J1772' },
  { id: 'ev-3025-jfk', name: '3025 JFK Station', address: '3025 JFK Blvd', coords: [-75.1846, 39.9562], network: 'ChargePoint', speed: 'Level 2', connectors: 'J1772' },
  { id: 'ev-one-ucity', name: 'One uCity Garage', address: '25 N 38th St', coords: [-75.1976, 39.9571], network: 'ChargePoint', speed: 'Level 2', connectors: 'J1772' },
  { id: 'ev-penn-38th', name: 'Penn 38th & Walnut Garage', address: '119 S 38th St', coords: [-75.1991, 39.9532], network: 'Blink', speed: 'Level 2', connectors: 'J1772' },
  { id: 'ev-penn-chestnut', name: 'UPenn Chestnut Garage', address: '3386 Chestnut St', coords: [-75.1916, 39.9547], network: 'Blink', speed: 'Level 2', connectors: 'J1772' },
  // North Philly / Spring Garden / Temple / Fairmount
  { id: 'ev-n20th-tesla', name: 'North 20th St Supercharger', address: '420 N 20th St', coords: [-75.1714, 39.9615], network: 'Tesla', speed: '72 kW DCFC', connectors: 'NACS' },
  { id: 'ev-broadridge', name: 'Broadridge Fairmount', address: '1300 Fairmount Ave', coords: [-75.1591, 39.9669], network: 'ChargePoint', speed: 'Level 2', connectors: 'J1772' },
  { id: 'ev-noble', name: 'The Noble Spring Garden', address: '200 Spring Garden St', coords: [-75.1419, 39.9611], network: 'ChargePoint', speed: 'Level 2', connectors: 'J1772' },
  { id: 'ev-temple-broad', name: 'Temple North Broad', address: '2029 N Broad St', coords: [-75.1566, 39.9839], network: 'Blink', speed: 'Level 2', connectors: 'J1772' },
  { id: 'ev-temple-montgomery', name: 'Temple Montgomery Garage', address: '1859 N 11th St', coords: [-75.1516, 39.9802], network: 'Blink', speed: 'Level 2', connectors: 'J1772' },
  { id: 'ev-temple-carlisle', name: 'Temple Carlisle Garage', address: '3423 N 15th St', coords: [-75.1558, 40.0056], network: 'Blink', speed: 'Level 2', connectors: 'J1772' },
  // High-Speed Regional Hubs
  { id: 'ev-riverview-ea', name: 'Riverview Plaza EA', address: '1100 S Columbus Blvd', coords: [-75.1417, 39.9324], network: 'Electrify America', speed: '350 kW DCFC', connectors: 'CCS' },
  { id: 'ev-fishtown-evgo', name: 'Fishtown Crossing EVgo', address: '2401 Aramingo Ave', coords: [-75.1181, 39.9839], network: 'EVgo', speed: '50 kW DCFC', connectors: 'CCS / CHAdeMO' },
  { id: 'ev-bakers-ea', name: 'Bakers Centre EA', address: '2800 Fox St', coords: [-75.1778, 40.0061], network: 'Electrify America', speed: '350 kW DCFC', connectors: 'CCS' },
];

const EBIKE_STATIONS = [
  { id: 'eb-city-hall', name: 'City Hall / 15th & Market', coords: [-75.1642, 39.9521], docks: 24, bikes: 11, type: 'Indego E-Bike' },
  { id: 'eb-30th', name: '30th St Station Plaza', coords: [-75.1815, 39.9562], docks: 30, bikes: 14, type: 'Indego E-Bike' },
  { id: 'eb-suburban', name: 'Suburban / 16th & JFK', coords: [-75.1674, 39.9543], docks: 20, bikes: 9, type: 'Indego E-Bike' },
  { id: 'eb-jefferson', name: 'Jefferson / 10th & Filbert', coords: [-75.1578, 39.9529], docks: 22, bikes: 8, type: 'Indego E-Bike' },
  { id: 'eb-temple', name: 'Temple Univ. / Broad & Cecil B.', coords: [-75.1502, 39.9808], docks: 26, bikes: 12, type: 'Indego E-Bike' },
  { id: 'eb-rittenhouse', name: 'Rittenhouse Square / 18th & Walnut', coords: [-75.1711, 39.9498], docks: 18, bikes: 7, type: 'Indego E-Bike' },
  { id: 'eb-washington', name: 'Washington Sq / 7th & Walnut', coords: [-75.1528, 39.9476], docks: 20, bikes: 10, type: 'Indego E-Bike' },
  { id: 'eb-upenn', name: 'Penn / 34th & Walnut', coords: [-75.1924, 39.9531], docks: 28, bikes: 15, type: 'Indego E-Bike' },
];

const CORRIDORS_GEOJSON = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: { line: 'L1', color: '#00c8ff' }, geometry: { type: 'LineString', coordinates: L1_PATH } },
    { type: 'Feature', properties: { line: 'B1', color: '#ff8a00' }, geometry: { type: 'LineString', coordinates: B1_PATH } },
    { type: 'Feature', properties: { line: 'RAIL', color: '#38bdf8' }, geometry: { type: 'LineString', coordinates: PAOLI_PATH } },
    { type: 'Feature', properties: { line: 'RAIL', color: '#38bdf8' }, geometry: { type: 'LineString', coordinates: TRENTON_PATH } },
    { type: 'Feature', properties: { line: 'TROLLEY', color: '#22c55e' }, geometry: { type: 'LineString', coordinates: TROLLEY_10_PATH } },
    { type: 'Feature', properties: { line: 'TROLLEY', color: '#22c55e' }, geometry: { type: 'LineString', coordinates: TROLLEY_34_PATH } },
    { type: 'Feature', properties: { line: 'BUS', color: '#a855f7' }, geometry: { type: 'LineString', coordinates: BUS_21_PATH } },
    { type: 'Feature', properties: { line: 'BUS', color: '#a855f7' }, geometry: { type: 'LineString', coordinates: BUS_42_PATH } },
    { type: 'Feature', properties: { line: 'BUS', color: '#a855f7' }, geometry: { type: 'LineString', coordinates: BUS_47_PATH } },
    { type: 'Feature', properties: { line: 'BUS', color: '#a855f7' }, geometry: { type: 'LineString', coordinates: BUS_23_PATH } },
  ],
};

function computeBearing(fromCoords, toCoords) {
  const [lon1, lat1] = fromCoords;
  const [lon2, lat2] = toCoords;
  if (lon1 === lon2 && lat1 === lat2) return 0;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function samplePath(path, t) {
  const segCount = path.length - 1;
  const scaled = Math.max(0, Math.min(0.9999, t)) * segCount;
  const idx = Math.floor(scaled);
  const localT = scaled - idx;
  const a = path[idx];
  const b = path[idx + 1];
  const coords = [a[0] + (b[0] - a[0]) * localT, a[1] + (b[1] - a[1]) * localT];
  return { coords, bearing: computeBearing(a, b) };
}


function classifyDirection(vehicle) {
  const [vx, vy] = vehicle.coords || [];
  if (vx == null || vy == null) return 'Inbound';
  const toCenterX = PHILLY_CENTER[0] - vx;
  const toCenterY = PHILLY_CENTER[1] - vy;
  const rad = ((vehicle.bearing || 0) * Math.PI) / 180;
  const headX = Math.sin(rad);
  const headY = Math.cos(rad);
  const dot = headX * toCenterX + headY * toCenterY;
  return dot >= 0 ? 'Inbound' : 'Outbound';
}



function createCityAmbience() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;

  const ctx = new AudioCtx();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);

  const bufferSize = ctx.sampleRate * 3;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let lastOut = 0;
  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    data[i] = (lastOut + 0.025 * white) / 1.025;
    lastOut = data[i];
    data[i] *= 2.8;
  }

  // Layer 1: Traffic / subway rumble
  const rumble = ctx.createBufferSource();
  rumble.buffer = buffer;
  rumble.loop = true;
  const rumbleFilter = ctx.createBiquadFilter();
  rumbleFilter.type = 'lowpass';
  rumbleFilter.frequency.value = 185;
  const rumbleGain = ctx.createGain();
  rumbleGain.gain.value = 0.24;
  rumble.connect(rumbleFilter).connect(rumbleGain).connect(master);
  rumble.start();

  // Layer 2: Street air / breeze
  const air = ctx.createBufferSource();
  air.buffer = buffer;
  air.loop = true;
  const airFilter = ctx.createBiquadFilter();
  airFilter.type = 'bandpass';
  airFilter.frequency.value = 520;
  airFilter.Q.value = 0.7;
  const airGain = ctx.createGain();
  airGain.gain.value = 0.045;

  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.value = 0.09;
  lfoGain.gain.value = 0.025;
  lfo.connect(lfoGain).connect(airGain.gain);
  lfo.start();

  air.connect(airFilter).connect(airGain).connect(master);
  air.start();

  // Layer 3: Subtle morning chime (day) or calm low drone (night)
  const chimeGain = ctx.createGain();
  chimeGain.gain.value = 0;
  chimeGain.connect(master);

  const drone = ctx.createOscillator();
  drone.type = 'sine';
  drone.frequency.value = 64;
  const droneGain = ctx.createGain();
  droneGain.gain.value = 0.015;
  drone.connect(droneGain).connect(master);
  drone.start();

  let currentPeriod = 'day';
  const chimeTimer = setInterval(() => {
    if (currentPeriod !== 'day' || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const notes = [880, 1046.5, 1174.66, 1318.5];
    osc.type = 'sine';
    osc.frequency.value = notes[Math.floor(Math.random() * notes.length)];
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.018, now + 0.12);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
    osc.connect(env).connect(chimeGain);
    osc.start(now);
    osc.stop(now + 1.9);
  }, 5500);

  return {
    applyProfile(period, enabled) {
      currentPeriod = period;
      if (enabled && ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;
      const isDay = period === 'day';

      rumbleFilter.frequency.setTargetAtTime(isDay ? 240 : 125, now, 0.5);
      rumbleGain.gain.setTargetAtTime(isDay ? 0.25 : 0.21, now, 0.5);
      airFilter.frequency.setTargetAtTime(isDay ? 780 : 310, now, 0.5);
      airGain.gain.setTargetAtTime(isDay ? 0.065 : 0.022, now, 0.5);
      chimeGain.gain.setTargetAtTime(isDay ? 0.7 : 0, now, 0.4);
      droneGain.gain.setTargetAtTime(isDay ? 0.006 : 0.032, now, 0.6);

      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(enabled ? 0.85 : 0, now, 0.35);
    },
    destroy() {
      clearInterval(chimeTimer);
      try { rumble.stop(); air.stop(); lfo.stop(); drone.stop(); ctx.close(); } catch {}
    },
  };
}

function PhilWayLogo({ size = 26 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" style={{ flexShrink: 0 }}>
      <rect width="64" height="64" rx="14" fill="#0b1324" stroke="rgba(56,189,248,0.35)" strokeWidth="2" />
      <path d="M16 14H34C43.941 14 52 21.611 52 31C52 40.389 43.941 48 34 48H27V54" stroke="#00c8ff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M19 20H33.5C40.404 20 46 24.925 46 31C46 37.075 40.404 42 33.5 42H14" stroke="#ff8a00" strokeWidth="4" strokeLinecap="round" />
      <path d="M27 14V53M13 47H33C38.5 47 42 44 42 39" stroke="#22c55e" strokeWidth="4" strokeLinecap="round" />
      <path d="M21 53L25 35C25.8 31.8 28.5 30 32 30H49M44 25L50 30L44 35" stroke="#3b82f6" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function shortLineTag(line) {
  if (!line) return 'RAIL';
  const map = {
    'Paoli/Thorndale': 'PAO',
    'Lansdale/Doylestown': 'LAN',
    'Wilmington/Newark': 'WIL',
    'Warminster': 'WAR',
    'Trenton': 'TRE',
    'West Trenton': 'WTR',
    'Media/Wawa': 'MED',
    'Airport': 'AIR',
    'Chestnut Hill East': 'CHE',
    'Chestnut Hill West': 'CHW',
    'Fox Chase': 'FOX',
    'Manayunk/Norristown': 'NOR',
    'Cynwyd': 'CYN',
  };
  if (map[line]) return map[line];
  return line.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'RAIL';
}




function hideLegacyRailDots(map) {
  if (!map || typeof map.getStyle !== 'function') return;
  const style = map.getStyle();
  const layers = style?.layers || [];
  for (const layer of layers) {
    const id = String(layer.id || '');
    const isLegacy =
      /septa.*(glow|dot|pill|icon|label|arrow|chevron|capsule|bar)|rail.*consists.*glow|vehicles.*(icons|labels|dots|pills)/i.test(id);
    if (!isLegacy) continue;
    try {
      map.setLayoutProperty(id, 'visibility', 'none');
    } catch (_) {}
  }
}

function PhilWaySubwazeOverlay({ mapRef, trainsWebglRef, selectedVehicle }) {
  const canvasRef = useRef(null);
  const interpRef = useRef(new Map());
  const screenBoxesRef = useRef([]);
  const [camMode, setCamMode] = useState('free'); // ride | side | 360 | top
  const orbitRef = useRef({ yaw: 0.65, pitch: 0.34, dragging: false, lastX: 0, lastY: 0, zoom: 1.05 });
  const lockRef = useRef({
    id: null,
    lastFollowMs: 0,
    userOverrideUntil: 0,
  });

  useEffect(() => {
    const map = mapRef && 'current' in mapRef ? mapRef.current : mapRef;
    if (!map) return;

    const markManualOverride = () => {
      lockRef.current.userOverrideUntil = performance.now() + 3500;
    };

    const onMapClick = (e) => {
      const pt = e.point;
      if (!pt) return;
      const hit = screenBoxesRef.current.find(
        (b) => pt.x >= b.minX && pt.x <= b.maxX && pt.y >= b.minY && pt.y <= b.maxY
      );
      if (!hit) {
        lockRef.current.id = null;
        return;
      }
      if (hit) {
        lockRef.current.id = hit.id;
        lockRef.current.userOverrideUntil = 0;
        map.easeTo({
          center: [hit.lng, hit.lat],
          zoom: Math.max(map.getZoom(), 17.1),
          pitch: camMode === 'top' ? 0 : camMode === 'side' ? 78 : 68,
          bearing: camMode === 'side' ? (hit.bearing + 90) % 360 : hit.bearing,
          duration: 320,
          essential: true,
        });
      }
    };

    hideLegacyRailDots(map);
    const onStyleSync = () => hideLegacyRailDots(map);
    map.on('styledata', onStyleSync);
    map.on('idle', onStyleSync);
    map.on('dragstart', markManualOverride);
    map.on('wheel', markManualOverride);
    map.on('click', onMapClick);

    return () => {
      map.off('styledata', onStyleSync);
      map.off('idle', onStyleSync);
      map.off('dragstart', markManualOverride);
      map.off('wheel', markManualOverride);
      map.off('click', onMapClick);
    };
  }, [mapRef, camMode]);

  useEffect(() => {
    if (selectedVehicle?.id != null) {
      lockRef.current.id = String(selectedVehicle.id);
      lockRef.current.userOverrideUntil = 0;
    }
  }, [selectedVehicle?.id]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    } catch (e) {
      console.warn('[PhilWay] Overlay Three.js init failed:', e);
      return;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 2000);
    camera.position.set(0, 0, 600);

    scene.add(new THREE.AmbientLight(0xffffff, 1.35));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
    keyLight.position.set(220, 360, 320);
    scene.add(keyLight);

    const texCache = new Map();
    const makeSeptaDecal = (group, accentCss) => {
      const tag = group === 'RAIL' ? 'REGIONAL RAIL' : (group || 'L1');
      const key = group + '|' + accentCss;
      if (texCache.has(key)) return texCache.get(key);

      const c = document.createElement('canvas');
      c.width = 1024;
      c.height = 256;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, c.width, c.height);

      ctx.fillStyle = 'rgba(9, 18, 36, 0.94)';
      ctx.beginPath();
      ctx.roundRect(12, 24, c.width - 24, c.height - 48, 24);
      ctx.fill();

      ctx.fillStyle = accentCss;
      ctx.fillRect(24, 186, c.width - 48, 16);

      ctx.fillStyle = '#bae6fd';
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(48 + i * 112, 54, 82, 48);
      }

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 88px system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText('SEPTA', 535, 114);

      ctx.fillStyle = accentCss;
      ctx.font = '800 40px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(tag, c.width - 44, 118);

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      texCache.set(key, tex);
      return tex;
    };

    const liveryForGroup = (group) => {
      if (group === 'B1') return { body: 0xff8a00, stripe: 0xfef08a, css: '#ffb84d' };
      if (group === 'RAIL') return { body: 0x0f766e, stripe: 0x6ee7b7, css: '#34d399' };
      return { body: 0x0284c7, stripe: 0xe0f2fe, css: '#7dd3fc' };
    };

    const makeConsist = (group) => {
      const pal = liveryForGroup(group);
      const decalTex = makeSeptaDecal(group, pal.css);
      const root = new THREE.Group();
      const carCount = group === 'RAIL' ? 4 : 3;
      const carLen = 44;
      const gap = 6;

      for (let i = 0; i < carCount; i++) {
        const car = new THREE.Group();
        const xOff = (carCount - 1 - i) * (carLen + gap) - ((carCount - 1) * (carLen + gap)) / 2;

        const body = new THREE.Mesh(
          new THREE.BoxGeometry(carLen - 1.5, 9.6, 13.6),
          new THREE.MeshStandardMaterial({ color: pal.body, roughness: 0.26, metalness: 0.42 })
        );
        body.position.set(xOff, 6.2, 0);
        car.add(body);

        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(carLen - 0.5, 2.4, 14.1),
          new THREE.MeshStandardMaterial({ color: pal.stripe, roughness: 0.22, metalness: 0.65 })
        );
        stripe.position.set(xOff, 2.6, 0);
        car.add(stripe);

        const sideMat = new THREE.MeshBasicMaterial({ map: decalTex, transparent: true, side: THREE.DoubleSide });
        const sideGeo = new THREE.PlaneGeometry(carLen - 3, 8.6);

        const leftDecal = new THREE.Mesh(sideGeo, sideMat);
        leftDecal.position.set(xOff, 6.4, 7.05);
        car.add(leftDecal);

        const rightDecal = new THREE.Mesh(sideGeo, sideMat);
        rightDecal.rotation.y = Math.PI;
        rightDecal.position.set(xOff, 6.4, -7.05);
        car.add(rightDecal);

        if (i < carCount - 1) {
          const gangway = new THREE.Mesh(
            new THREE.BoxGeometry(gap + 2, 8.4, 10.2),
            new THREE.MeshBasicMaterial({ color: 0x1e293b })
          );
          gangway.position.set(xOff + (carLen + gap) / 2, 5.8, 0);
          car.add(gangway);
        }

        root.add(car);
      }
      return root;
    };

    const consistGroups = new Map();
    const heroGroup = makeConsist(selectedVehicle?.group || 'L1');
    heroGroup.visible = false;
    scene.add(heroGroup);

    let rafId = 0;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.left = -w / 2;
      camera.right = w / 2;
      camera.top = h / 2;
      camera.bottom = -h / 2;
      camera.updateProjectionMatrix();
    };

    const draw = (now) => {
      resize();
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      const map = mapRef && 'current' in mapRef ? mapRef.current : mapRef;
      const trains = trainsWebglRef?.current || [];
      const activeIds = new Set();

      for (const t of trains) {
        if (!t || !Array.isArray(t.coords) || t.coords.length !== 2) continue;
        if (!['L1', 'B1', 'RAIL'].includes(t.group)) continue;
        const id = String(t.id ?? t.coords.join(','));
        activeIds.add(id);

        const prev = interpRef.current.get(id);
        const targetBearing = Number.isFinite(Number(t.bearing)) ? Number(t.bearing) : 90;
        if (!prev) {
          interpRef.current.set(id, {
            lng: t.coords[0],
            lat: t.coords[1],
            targetLng: t.coords[0],
            targetLat: t.coords[1],
            bearing: targetBearing,
            group: t.group,
          });
        } else {
          prev.targetLng = t.coords[0];
          prev.targetLat = t.coords[1];
          prev.bearing = targetBearing;
          prev.group = t.group;
        }
      }

      for (const [id, st] of interpRef.current.entries()) {
        if (!activeIds.has(id)) {
          interpRef.current.delete(id);
          continue;
        }
        st.lng += (st.targetLng - st.lng) * 0.16;
        st.lat += (st.targetLat - st.lat) * 0.16;
      }

      const lock = lockRef.current;
      const trackedId = lock.id;
      const tracked = trackedId ? interpRef.current.get(trackedId) : null;

      if (
        map &&
        tracked &&
        camMode !== 'free' &&
        camMode !== '360' &&
        now > lock.userOverrideUntil &&
        now - lock.lastFollowMs > 180
      ) {
        lock.lastFollowMs = now;
        hideLegacyRailDots(map);
        const desiredBearing =
          camMode === 'side'
            ? (tracked.bearing + 90) % 360
            : camMode === 'top'
              ? tracked.bearing
              : tracked.bearing;
        map.easeTo({
          center: [tracked.lng, tracked.lat],
          zoom: Math.max(map.getZoom(), camMode === 'top' ? 16.4 : 17.0),
          pitch: camMode === 'top' ? 0 : camMode === 'side' ? 78 : 68,
          bearing: desiredBearing,
          duration: 220,
          essential: true,
        });
      }

      const nextBoxes = [];
      if (camMode === '360' && (tracked || selectedVehicle)) {
        for (const [, obj] of consistGroups.entries()) obj.visible = false;
        const nextGroup = tracked?.group || selectedVehicle?.group || 'L1';
        if (heroGroup.userData.group !== nextGroup) {
          const fresh = makeConsist(nextGroup);
          heroGroup.clear();
          fresh.children.forEach((c) => heroGroup.add(c));
          heroGroup.userData.group = nextGroup;
        }
        heroGroup.visible = true;
        heroGroup.position.set(0, -24, 120);
        heroGroup.rotation.set(orbitRef.current.pitch, orbitRef.current.yaw, 0);
        heroGroup.scale.setScalar((Math.min(w, h) / 420) * orbitRef.current.zoom);
      } else {
        heroGroup.visible = false;
        if (map && typeof map.project === 'function') {
          const zoom = map.getZoom();
          const mapBearing = map.getBearing() || 0;
          const scale = THREE.MathUtils.clamp(Math.pow(1.26, zoom - 14.8), 0.95, 2.45);

          for (const [id, st] of interpRef.current.entries()) {
            let obj = consistGroups.get(id);
            if (!obj) {
              obj = makeConsist(st.group);
              scene.add(obj);
              consistGroups.set(id, obj);
            }

            const pt = map.project([st.lng, st.lat]);
            const screenYawRad = ((st.bearing - mapBearing - 90) * Math.PI) / 180;
            const isLocked = trackedId === id;

            obj.visible = zoom >= 12.6;
            obj.position.set(pt.x - w / 2, h / 2 - pt.y, 0);
            obj.rotation.set(0, 0, -screenYawRad);
            obj.scale.setScalar(scale * (isLocked ? 1.15 : 1.0));

            const halfW = 78 * scale;
            const halfH = 36 * scale;
            nextBoxes.push({
              id,
              lng: st.lng,
              lat: st.lat,
              bearing: st.bearing,
              minX: pt.x - halfW,
              maxX: pt.x + halfW,
              minY: pt.y - halfH,
              maxY: pt.y + halfH,
            });
          }
        }
      }
      screenBoxesRef.current = nextBoxes;

      for (const [id, obj] of consistGroups.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(obj);
          consistGroups.delete(id);
        }
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      texCache.forEach((t) => t.dispose());
      texCache.clear();
      renderer.dispose();
    };
  }, [mapRef, trainsWebglRef, camMode, selectedVehicle?.id, selectedVehicle?.group]);

  const onPointerDown = (e) => {
    if (camMode !== '360') return;
    orbitRef.current.dragging = true;
    orbitRef.current.lastX = e.clientX;
    orbitRef.current.lastY = e.clientY;
  };
  const onPointerMove = (e) => {
    if (camMode !== '360' || !orbitRef.current.dragging) return;
    orbitRef.current.yaw += (e.clientX - orbitRef.current.lastX) * 0.012;
    orbitRef.current.pitch = THREE.MathUtils.clamp(
      orbitRef.current.pitch + (e.clientY - orbitRef.current.lastY) * 0.008,
      -0.65,
      1.15
    );
    orbitRef.current.lastX = e.clientX;
    orbitRef.current.lastY = e.clientY;
  };
  const onPointerUp = () => {
    orbitRef.current.dragging = false;
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: camMode === '360' ? 'auto' : 'none',
          cursor: camMode === '360' ? 'grab' : 'default',
          zIndex: 3,
          background: camMode === '360' ? 'rgba(2, 6, 23, 0.88)' : 'transparent',
        }}
      />
      <div
        style={{
          position: 'absolute',
          right: 14,
          bottom: 74,
          zIndex: 6,
          display: 'flex',
          gap: 6,
          padding: 4,
          borderRadius: 999,
          background: 'rgba(9, 18, 36, 0.9)',
          border: '1px solid rgba(148, 163, 184, 0.25)',
          backdropFilter: 'blur(10px)',
        }}
      >
        {[
          ['free', 'Free'],
          ['ride', 'Ride'],
          ['side', 'Side'],
          ['360', '360°'],
          ['top', 'Top'],
        ].map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            onClick={() => {
              lockRef.current.userOverrideUntil = 0;
              setCamMode(mode);
            }}
            style={{
              padding: '5px 10px',
              borderRadius: 999,
              border: 'none',
              fontSize: 11,
              fontWeight: 700,
              cursor: 'pointer',
              background: camMode === mode ? '#38bdf8' : 'transparent',
              color: camMode === mode ? '#04111d' : '#e2e8f0',
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </>
  );
}

function createSubwazeTrainLayer(getTrainsRef) {
  let mapRef = null;
  let scene = null;
  let camera = null;
  let renderer = null;
  const consistMeshes = new Map();

  const ORIGIN = [-75.1635, 39.9526];
  const originMerc = maplibregl.MercatorCoordinate.fromLngLat(ORIGIN, 0);
  const scale = originMerc.meterInMercatorCoordinateUnits();

  function lngLatToWorld([lng, lat], altMeters = 0) {
    const m = maplibregl.MercatorCoordinate.fromLngLat([lng, lat], altMeters);
    return new THREE.Vector3(
      (m.x - originMerc.x) / scale,
      -(m.y - originMerc.y) / scale,
      altMeters
    );
  }

  function buildTrainGroup(colorHex = '#f97316') {
    const group = new THREE.Group();
    const accent = new THREE.Color(colorHex);

    const chassisMat = new THREE.MeshStandardMaterial({ color: 0x090d16, metalness: 0.4, roughness: 0.7 });
    const glowMat = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.55 });
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.82, roughness: 0.2 });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: accent,
      emissive: accent,
      emissiveIntensity: 0.45,
      metalness: 0.35,
      roughness: 0.3,
    });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x020617, metalness: 0.95, roughness: 0.08 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.32 });

    // Grounded under-consist neon rail strip
    const underGlow = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.25, 56), glowMat);
    underGlow.position.y = 0.25;
    group.add(underGlow);

    for (const zOff of [-18.5, 0, 18.5]) {
      const car = new THREE.Group();
      car.position.set(0, 0, zOff);

      const skirt = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.9, 15.6), chassisMat);
      skirt.position.y = 0.75;
      car.add(skirt);

      const hull = new THREE.Mesh(new THREE.BoxGeometry(3.35, 3.3, 15.2), bodyMat);
      hull.position.y = 2.65;
      car.add(hull);

      const belt = new THREE.Mesh(new THREE.BoxGeometry(3.48, 0.85, 15.35), stripeMat);
      belt.position.y = 2.85;
      car.add(belt);

      const windows = new THREE.Mesh(new THREE.BoxGeometry(3.52, 0.95, 12.2), glassMat);
      windows.position.y = 3.75;
      car.add(windows);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.45, 14.0), roofMat);
      roof.position.y = 4.45;
      car.add(roof);

      const capFront = new THREE.Mesh(new THREE.BoxGeometry(3.42, 2.8, 1.1), stripeMat);
      capFront.position.set(0, 2.5, 7.6);
      car.add(capFront);

      const capBack = new THREE.Mesh(new THREE.BoxGeometry(3.42, 2.8, 1.1), stripeMat);
      capBack.position.set(0, 2.5, -7.6);
      car.add(capBack);

      group.add(car);
    }

    group.traverse((obj) => { if (obj.isMesh) obj.frustumCulled = false; });
    return group;
  }

  return {
    id: 'septa-trains-webgl',
    type: 'custom',
    renderingMode: '3d',

    onAdd(map, gl) {
      mapRef = map;
      scene = new THREE.Scene();
      camera = new THREE.Camera();

      scene.add(new THREE.AmbientLight(0xe2e8f0, 1.45));
      const keyLight = new THREE.DirectionalLight(0xffffff, 2.8);
      keyLight.position.set(220, 320, 260);
      scene.add(keyLight);
      const cyanRim = new THREE.DirectionalLight(0x38bdf8, 1.25);
      cyanRim.position.set(-240, -140, 180);
      scene.add(cyanRim);

      try {
        renderer = new THREE.WebGLRenderer({
          canvas: map.getCanvas(),
          context: gl,
          antialias: true,
        });
        renderer.autoClear = false; window.__philwayWebglReady = true;
      } catch (err) {
        console.warn('[PhilWay] Three.js WebGL context attach failed:', err); window.__philwayWebglErr = String(err && err.message || err);
        renderer = null;
      }
    },

    render(gl, matrix) {
      const zoom = mapRef ? mapRef.getZoom() : 15;
      const trains = getTrainsRef.current || [];
      window.__philwayTrainDebug = {
        zoom,
        total: trains.length,
        rail: trains.filter(t => t && (t.group === 'L1' || t.group === 'B1' || t.group === 'RAIL')).length,
        sampleGroups: [...new Set(trains.map(t => t && t.group))].slice(0, 8),
        hasRenderer: Boolean(renderer),
      };
      if (!renderer || !scene || !camera) { window.__philwayWebglDisabled = true; return; }
      const activeIds = new Set();

      for (const t of trains) {
        if (!t || !Array.isArray(t.coords)) continue;
        const isRail = t.group === 'L1' || t.group === 'B1' || t.group === 'RAIL';
        if (!isRail || zoom < 13.2) continue;

        activeIds.add(t.id);
        let mesh = consistMeshes.get(t.id);
        if (!mesh) {
          mesh = buildTrainGroup(t.color || '#f97316');
          scene.add(mesh);
          consistMeshes.set(t.id, mesh);
        }

        mesh.position.copy(lngLatToWorld(t.coords, 0.4));
        const yaw = -((Number(t.bearing) || 0) * Math.PI) / 180;
        mesh.rotation.set(0, yaw, 0);
      }

      for (const [id, mesh] of consistMeshes.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(mesh);
          consistMeshes.delete(id);
        }
      }

      const m = new THREE.Matrix4().fromArray(matrix);
      const l = new THREE.Matrix4()
        .makeTranslation(originMerc.x, originMerc.y, originMerc.z)
        .scale(new THREE.Vector3(scale, -scale, scale));

      camera.projectionMatrix.copy(m.multiply(l));
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      camera.matrixWorldInverse.identity();
      renderer.resetState();
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.CULL_FACE);
      if (mapRef) {
        const c = mapRef.getCanvas();
        renderer.setViewport(0, 0, c.width, c.height);
      }
      renderer.render(scene, camera);
      if (consistMeshes.size > 0) mapRef?.triggerRepaint();
    },
  };
}

const SUBWAZE_CHASE_CAM = { zoom: 16.7, pitch: 72, duration: 450 };
function applySubwazeChaseCamera(map, coords, bearing) {
  if (!map || !Array.isArray(coords)) return;
  map.easeTo({
    center: coords,
    bearing: Number.isFinite(bearing) ? bearing : map.getBearing(),
    pitch: SUBWAZE_CHASE_CAM.pitch,
    zoom: Math.max(map.getZoom(), SUBWAZE_CHASE_CAM.zoom),
    duration: SUBWAZE_CHASE_CAM.duration,
    essential: true,
  });
}
function getDelayStyle(lateMinutes) {
  if (lateMinutes >= 6) return { icon: 'consist-rail-late', color: '#ef4444', label: `${lateMinutes}m late` };
  if (lateMinutes >= 1) return { icon: 'consist-rail-warn', color: '#f59e0b', label: `${lateMinutes}m late` };
  return { icon: 'consist-rail-ok', color: '#10b981', label: 'On time' };
}

function build3DTrainPolygon([lng, lat], bearingDeg, lengthMeters = 54, widthMeters = 6.2, offsetMeters = 0) {
  const rad = (bearingDeg * Math.PI) / 180;
  const latRad = (lat * Math.PI) / 180;
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * Math.max(0.25, Math.cos(latRad));

  // Unit forward vector (along bearing) and right vector (perpendicular)
  const fx = Math.sin(rad);
  const fy = Math.cos(rad);
  const rx = Math.cos(rad);
  const ry = -Math.sin(rad);

  const cx = lng + (fx * offsetMeters) / metersPerDegLng;
  const cy = lat + (fy * offsetMeters) / metersPerDegLat;

  const halfL = lengthMeters / 2;
  const halfW = widthMeters / 2;

  const corners = [
    [-halfL, -halfW],
    [halfL, -halfW],
    [halfL, halfW],
    [-halfL, halfW],
  ].map(([along, across]) => [
    cx + (fx * along + rx * across) / metersPerDegLng,
    cy + (fy * along + ry * across) / metersPerDegLat,
  ]);

  corners.push(corners[0]);
  return corners;
}

function buildConsist3DFeatures(coords, bearingDeg, color, group) {
  const isRail = group === 'L1' || group === 'B1' || group === 'RAIL';
  const isTrolley = group === 'TROLLEY';
  const isBus = group === 'BUS';
  if (!isRail && !isTrolley && !isBus) return [];

  const specs = isRail
    ? [
        { offset: 22, len: 16, width: 6.4, base: 0.2, height: 3.2, color: '#0f172a', tier: 'chassis' },
        { offset: 22, len: 15.2, width: 5.6, base: 2.2, height: 4.4, color, tier: 'body' },
        { offset: 0, len: 15, width: 6.4, base: 0.2, height: 3.2, color: '#0f172a', tier: 'chassis' },
        { offset: 0, len: 14.2, width: 5.6, base: 2.2, height: 4.2, color, tier: 'body' },
        { offset: -22, len: 16, width: 6.4, base: 0.2, height: 3.2, color: '#0f172a', tier: 'chassis' },
        { offset: -22, len: 15.2, width: 5.6, base: 2.2, height: 4.4, color, tier: 'body' },
      ]
    : isTrolley
      ? [
          { offset: 8, len: 11, width: 5.0, base: 0.2, height: 2.6, color: '#052e16', tier: 'chassis' },
          { offset: 8, len: 10.4, width: 4.4, base: 2.6, height: 6.8, color, tier: 'body' },
          { offset: -8, len: 10.5, width: 5.0, base: 0.2, height: 2.6, color: '#052e16', tier: 'chassis' },
          { offset: -8, len: 9.9, width: 4.4, base: 2.6, height: 6.6, color, tier: 'body' },
        ]
      : [
          { offset: 0, len: 14.5, width: 5.2, base: 0.2, height: 2.6, color: '#1e1b4b', tier: 'chassis' },
          { offset: 0, len: 13.8, width: 4.6, base: 2.6, height: 7.0, color, tier: 'body' },
        ];

  return specs.map((part) => ({
    type: 'Feature',
    geometry: {
      type: 'Polygon',
      coordinates: [build3DTrainPolygon(coords, bearingDeg, part.len, part.width, part.offset)],
    },
    properties: {
      color: part.color,
      height: part.height,
      base: part.base,
      tier: part.tier,
    },
  }));
}

function createVehicleIconImage(accentHex, kind = 'rail') {
  const width = 96;
  const height = 220;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const cx = width / 2;

  // 1. Soft forward LED headlight cone
  const beamGrad = ctx.createLinearGradient(cx, 32, cx, 2);
  beamGrad.addColorStop(0, 'rgba(255, 255, 255, 0.50)');
  beamGrad.addColorStop(0.5, 'rgba(224, 242, 254, 0.18)');
  beamGrad.addColorStop(1, 'rgba(224, 242, 254, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 10, 32);
  ctx.lineTo(cx - 24, 2);
  ctx.lineTo(cx + 24, 2);
  ctx.lineTo(cx + 10, 32);
  ctx.closePath();
  ctx.fill();

  // 2. Ground contact shadow + subtle route underglow
  ctx.save();
  ctx.shadowColor = accentHex;
  ctx.shadowBlur = 14;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
  ctx.beginPath();
  ctx.ellipse(cx + 3, 114, kind === 'bus' ? 19 : 16, kind === 'bus' ? 62 : 88, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Helper for bus/trolley
  const drawExtrudedCar = (x, y, w, h, radius, roofColor, wallColor, isLead = false) => {
    const depth = 5;
    ctx.fillStyle = wallColor;
    ctx.beginPath();
    ctx.roundRect(x - w / 2 + 2, y + depth, w, h, radius);
    ctx.fill();

    ctx.save();
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 12;
    ctx.fillStyle = roofColor;
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y, w, h, radius);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (isLead) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(x - w / 2 + 4, y + 5, w - 8, 12, 3);
      ctx.fill();
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.arc(x - w / 2 + 6, y + 3, 2.8, 0, Math.PI * 2);
      ctx.arc(x + w / 2 - 6, y + 3, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  // Subwaze.io-style metallic subway / rail car
  const drawSubwazeCar = (x, y, w, h, isLead = false, isTail = false) => {
    const rTop = isLead ? 10 : 4;
    const rBot = isTail ? 10 : 4;

    // 3D lower chassis edge
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(x - w / 2 + 2, y + 4, w, h, [rTop, rTop, rBot, rBot]);
    ctx.fill();

    // Brushed metallic stainless-steel roof gradient
    const bodyGrad = ctx.createLinearGradient(x - w / 2, y, x + w / 2, y);
    bodyGrad.addColorStop(0, '#64748b');
    bodyGrad.addColorStop(0.22, '#cbd5e1');
    bodyGrad.addColorStop(0.5, '#f8fafc');
    bodyGrad.addColorStop(0.78, '#cbd5e1');
    bodyGrad.addColorStop(1, '#475569');

    ctx.save();
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y, w, h, [rTop, rTop, rBot, rBot]);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Route-colored racing stripes along both sides
    ctx.fillStyle = accentHex;
    ctx.fillRect(x - w / 2 + 1.5, y + (isLead ? 11 : 4), 3.2, h - (isLead || isTail ? 15 : 8));
    ctx.fillRect(x + w / 2 - 4.7, y + (isLead ? 11 : 4), 3.2, h - (isLead || isTail ? 15 : 8));

    // Recessed center roof spine & HVAC pods
    ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.fillRect(x - 6, y + 10, 12, h - 20);
    ctx.fillStyle = 'rgba(71, 85, 105, 0.45)';
    ctx.beginPath();
    ctx.roundRect(x - 5, y + h * 0.28, 10, 9, 2);
    ctx.roundRect(x - 5, y + h * 0.62, 10, 9, 2);
    ctx.fill();

    // Segmented lit side windows (subtle warm-white cabin glow)
    ctx.fillStyle = '#0f172a';
    const winStart = isLead ? y + 16 : y + 7;
    const winCount = isLead ? 3 : 4;
    for (let i = 0; i < winCount; i++) {
      const wy = winStart + i * 10;
      if (wy + 6 < y + h - (isTail ? 12 : 4)) {
        ctx.fillRect(x - w / 2 + 5.5, wy, 2.2, 6);
        ctx.fillRect(x + w / 2 - 7.7, wy, 2.2, 6);
      }
    }

    if (isLead) {
      // Dark tinted wrap-around cab windshield
      ctx.fillStyle = '#020617';
      ctx.beginPath();
      ctx.roundRect(x - w / 2 + 4, y + 4, w - 8, 9, [5, 5, 2, 2]);
      ctx.fill();

      // Subtle windshield reflection
      ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.fillRect(x - w / 2 + 6, y + 5.5, w - 12, 2);

      // Bright white LED headlights
      ctx.save();
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x - w / 2 + 6.5, y + 2.5, 2.4, 0, Math.PI * 2);
      ctx.arc(x + w / 2 - 6.5, y + 2.5, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (isTail) {
      // Rear cab window
      ctx.fillStyle = '#020617';
      ctx.beginPath();
      ctx.roundRect(x - w / 2 + 5, y + h - 10, w - 10, 5, 2);
      ctx.fill();

      // Red LED taillights
      ctx.save();
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#f87171';
      ctx.beginPath();
      ctx.arc(x - w / 2 + 6.5, y + h - 2.5, 2.2, 0, Math.PI * 2);
      ctx.arc(x + w / 2 - 6.5, y + h - 2.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  if (kind === 'bus') {
    drawExtrudedCar(cx, 54, 26, 104, 12, '#0f172a', accentHex, true);
    ctx.fillStyle = accentHex;
    ctx.fillRect(cx - 10, 74, 20, 22);
    ctx.fillRect(cx - 10, 114, 20, 22);
  } else if (kind === 'trolley') {
    drawExtrudedCar(cx, 46, 24, 118, 10, '#052e16', accentHex, true);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 11, 95);
    ctx.lineTo(cx, 82);
    ctx.lineTo(cx + 11, 95);
    ctx.lineTo(cx, 108);
    ctx.closePath();
    ctx.stroke();
  } else {
    // 3-Car Subwaze.io-style Articulated Train Consist
    const carW = 28;
    // Dark ribbed articulated bellows between cars
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(cx - 9, 75, 18, 7);
    ctx.fillRect(cx - 9, 133, 18, 7);
    ctx.fillStyle = '#334155';
    ctx.fillRect(cx - 8, 77, 16, 1.5);
    ctx.fillRect(cx - 8, 80, 16, 1.5);
    ctx.fillRect(cx - 8, 135, 16, 1.5);
    ctx.fillRect(cx - 8, 138, 16, 1.5);

    drawSubwazeCar(cx, 22, carW, 55, true, false);
    drawSubwazeCar(cx, 81, carW, 53, false, false);
    drawSubwazeCar(cx, 139, carW, 55, false, true);
  }

  return { width, height, data: ctx.getImageData(0, 0, width, height).data };
}

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 24, background: '#050912', color: '#f8fafc', minHeight: '100vh', fontFamily: 'system-ui, sans-serif' }}>
          <h2 style={{ marginTop: 0 }}>PhilWay Map Error</h2>
          <pre style={{ color: '#fda4af', whiteSpace: 'pre-wrap' }}>{this.state.error.message}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}

const VIRTUAL_FLEET = [
  { id: 'v-l1-1', routeCode: 'L1', group: 'L1', tag: 'L1', color: '#00c8ff', icon: 'consist-l1', title: 'L1 Eastbound #101', dest: 'Frankford TC', nextstop: '8th & Market', path: L1_PATH, progress: 0.12, speed: 0.00055, dir: 1 },
  { id: 'v-l1-2', routeCode: 'L1', group: 'L1', tag: 'L1', color: '#00c8ff', icon: 'consist-l1', title: 'L1 Express #105', dest: 'Frankford TC', nextstop: '15th St', path: L1_PATH, progress: 0.48, speed: 0.00062, dir: 1 },
  { id: 'v-l1-3', routeCode: 'L1', group: 'L1', tag: 'L1', color: '#00c8ff', icon: 'consist-l1', title: 'L1 Westbound #102', dest: '69th St TC', nextstop: '30th St Station', path: L1_PATH, progress: 0.78, speed: 0.00052, dir: -1 },
  { id: 'v-b1-1', routeCode: 'B1', group: 'B1', tag: 'B1', color: '#ff8a00', icon: 'consist-b1', title: 'B1 Northbound #201', dest: 'Fern Rock TC', nextstop: 'Temple Univ.', path: B1_PATH, progress: 0.18, speed: 0.00058, dir: 1 },
  { id: 'v-b1-2', routeCode: 'B1', group: 'B1', tag: 'B1', color: '#ff8a00', icon: 'consist-b1', title: 'B1 Local #203', dest: 'Fern Rock TC', nextstop: 'City Hall', path: B1_PATH, progress: 0.54, speed: 0.0005, dir: 1 },
  { id: 'v-b1-3', routeCode: 'B1', group: 'B1', tag: 'B1', color: '#ff8a00', icon: 'consist-b1', title: 'B1 Southbound #202', dest: 'NRG Station', nextstop: 'Walnut-Locust', path: B1_PATH, progress: 0.86, speed: 0.00054, dir: -1 },
  { id: 'v-paoli-1', routeCode: 'PAO', group: 'RAIL', tag: 'PAO', color: '#10b981', icon: 'consist-rail-ok', title: 'Paoli/Thorndale #521', dest: 'Suburban Sta.', nextstop: '30th St Station', path: PAOLI_PATH, progress: 0.22, speed: 0.00048, dir: 1 },
  { id: 'v-paoli-2', routeCode: 'PAO', group: 'RAIL', tag: 'PAO', color: '#10b981', icon: 'consist-rail-ok', title: 'Paoli/Thorndale #524', dest: 'Thorndale', nextstop: 'Overbrook', path: PAOLI_PATH, progress: 0.74, speed: 0.00046, dir: -1 },
  { id: 'v-trenton-1', routeCode: 'TRE', group: 'RAIL', tag: 'TRE', color: '#10b981', icon: 'consist-rail-ok', title: 'Trenton Line #712', dest: 'Trenton TC', nextstop: 'North Broad', path: TRENTON_PATH, progress: 0.15, speed: 0.00044, dir: 1 },
  { id: 'v-trenton-2', routeCode: 'TRE', group: 'RAIL', tag: 'TRE', color: '#10b981', icon: 'consist-rail-ok', title: 'Trenton Line #719', dest: 'Suburban Sta.', nextstop: 'Temple Univ.', path: TRENTON_PATH, progress: 0.82, speed: 0.00047, dir: -1 },
  { id: 'v-trl-10', routeCode: '10', group: 'TROLLEY', tag: '10', color: '#22c55e', icon: 'trolley-car', title: 'Route 10 Trolley #901', dest: '13th-Market', nextstop: '30th St', path: TROLLEY_10_PATH, progress: 0.25, speed: 0.00042, dir: 1 },
  { id: 'v-trl-34', routeCode: '34', group: 'TROLLEY', tag: '34', color: '#22c55e', icon: 'trolley-car', title: 'Route 34 Trolley #914', dest: '61st-Baltimore', nextstop: '33rd St', path: TROLLEY_34_PATH, progress: 0.65, speed: 0.0004, dir: -1 },
  { id: 'v-bus-21', routeCode: '21', group: 'BUS', tag: '21', color: '#a855f7', icon: 'bus-coach', title: 'Route 21 Bus #3204', dest: 'Penn’s Landing', nextstop: '15th & Walnut', path: BUS_21_PATH, progress: 0.32, speed: 0.00038, dir: 1 },
  { id: 'v-bus-42', routeCode: '42', group: 'BUS', tag: '42', color: '#a855f7', icon: 'bus-coach', title: 'Route 42 Bus #3318', dest: 'Wycombe', nextstop: '30th & Spruce', path: BUS_42_PATH, progress: 0.68, speed: 0.00036, dir: -1 },
  { id: 'v-bus-47', routeCode: '47', group: 'BUS', tag: '47', color: '#a855f7', icon: 'bus-coach', title: 'Route 47 Bus #3411', dest: 'Olney TC', nextstop: '8th & Market', path: BUS_47_PATH, progress: 0.41, speed: 0.00039, dir: 1 },
  { id: 'v-bus-23', routeCode: '23', group: 'BUS', tag: '23', color: '#a855f7', icon: 'bus-coach', title: 'Route 23 Bus #3509', dest: 'Chestnut Hill', nextstop: '11th & Arch', path: BUS_23_PATH, progress: 0.57, speed: 0.00037, dir: 1 },
];

function PhilwayMap() {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const trainsWebglRef = useRef([]);
  const latestVehiclesRef = useRef([]);
  const [selected, setSelected] = useState(null);
  const [selectedStation, setSelectedStation] = useState(null);
  const [selectedEbike, setSelectedEbike] = useState(null);
  const [selectedEv, setSelectedEv] = useState(null);
  const [selectedLandmark, setSelectedLandmark] = useState(null);
  const [activeDirections, setActiveDirections] = useState(null);
  const [locatingDir, setLocatingDir] = useState(false);
  const [arrivals, setArrivals] = useState({ inbound: [], outbound: [] });
  const [followId, setFollowId] = useState(null);
  const followRef = useRef(null);
  const [filter, setFilter] = useState('ALL');
  const filterRef = useRef('ALL');
  const [routeFilter, setRouteFilter] = useState(null);
  const routeFilterRef = useRef(null);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [audioOn, setAudioOn] = useState(false);
  const [clockStr, setClockStr] = useState(() => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
  const [showAlertsModal, setShowAlertsModal] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [alertsTab, setAlertsTab] = useState('reports');
  const [reports, setReports] = useState(() => loadLocalReports());
  useEffect(() => {
    fetchRemoteReports().then(setReports).catch(() => {});
  }, []);
  const [repLine, setRepLine] = useState('L1');
  const [repStatus, setRepStatus] = useState('Delayed');
  const [repNote, setRepNote] = useState('');
  const [alertLine, setAlertLine] = useState('L1');
  const [alertLabel, setAlertLabel] = useState('Work Commute');
  const [alertTime, setAlertTime] = useState('08:15');
  const [nearMeBusy, setNearMeBusy] = useState(false);
  const [boardStation, setBoardStation] = useState(null);
  const [boardTrains, setBoardTrains] = useState([]);
  const [boardLoading, setBoardLoading] = useState(false);
  const [boardError, setBoardError] = useState(null);
  const [aiSummary, setAiSummary] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [predictedRoute, setPredictedRoute] = useState(() => predictCurrentRoute());

  const runAiBriefing = async () => {
    if (!boardStation || boardTrains.length === 0) return;
    setAiBusy(true);
    setAiSummary('');
    try {
      const res = await fetch('/api/ai-commute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          station: boardStation,
          trains: boardTrains,
          reports,
        }),
      });
      const data = await res.json();
      setAiSummary(data.summary || data.error || 'No summary returned.');
    } catch {
      setAiSummary('Could not reach AI briefing service.');
    } finally {
      setAiBusy(false);
    }
  };

  const openDepartureBoard = async (stationName) => {
    setBoardStation(stationName);
    setAiSummary('');
    recordRouteCheck({ station: stationName });
    setPredictedRoute(predictCurrentRoute());
    setBoardLoading(true);
    setBoardError(null);
    try {
      const trains = await fetchStationArrivals(stationName, 8);
      setBoardTrains(trains);
    } catch (err) {
      setBoardError('Could not load live times right now.');
    } finally {
      setBoardLoading(false);
    }
  };
  const audioRef = useRef(null);
  const [status, setStatus] = useState({ mode: 'virtual', count: VIRTUAL_FLEET.length });

  useEffect(() => {
    filterRef.current = filter;
    const map = mapRef.current;
    if (map && map.getLayer('septa-ebike-dot')) {
      const vis = filter === 'ALL' || filter === 'EBIKE' ? 'visible' : 'none';
      map.setLayoutProperty('septa-ebike-dot', 'visibility', vis);
      map.setLayoutProperty('septa-ebike-label', 'visibility', vis);
    }
    if (map && map.getLayer('septa-ev-dot')) {
      const vis = filter === 'ALL' || filter === 'EV' ? 'visible' : 'none';
      map.setLayoutProperty('septa-ev-dot', 'visibility', vis);
      map.setLayoutProperty('septa-ev-label', 'visibility', vis);
    }
    if (map && map.getLayer('philway-landmark-dot')) {
      const vis = filter === 'ALL' || filter === 'SIGHTS' ? 'visible' : 'none';
      map.setLayoutProperty('philway-landmark-glow', 'visibility', vis);
      map.setLayoutProperty('philway-landmark-dot', 'visibility', vis);
      map.setLayoutProperty('philway-landmark-label', 'visibility', vis);
    }
  }, [filter]);

  useEffect(() => {
    routeFilterRef.current = routeFilter;
  }, [routeFilter]);

  useEffect(() => {
    followRef.current = followId;
  }, [followId]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchedDest = parseDirectionQuery(query);
    if (!q) return { routes: ROUTE_DIRECTORY.slice(0, 6), vehicles: [], matchedDest: null };

    const routes = ROUTE_DIRECTORY.filter(
      (r) =>
        r.code.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.group.toLowerCase().includes(q) ||
        r.endpoints.toLowerCase().includes(q)
    );

    const vehicles = latestVehiclesRef.current
      .filter(
        (v) =>
          v.title.toLowerCase().includes(q) ||
          v.dest.toLowerCase().includes(q) ||
          v.tag.toLowerCase().includes(q)
      )
      .slice(0, 5);

    return { routes, vehicles, matchedDest };
  }, [query, searchOpen]);

  const selectRoute = (route) => {
    setFilter(route.group);
    setRouteFilter(route.code);
    setQuery(`${route.code} · ${route.name}`);
    setSearchOpen(false);
    setSelected(null);
    setSelectedStation(null);
    setFollowId(null);
    mapRef.current?.flyTo({
      center: route.center,
      zoom: route.zoom,
      pitch: 56,
      bearing: -20,
      duration: 900,
    });
  };

  const selectVehicleFromSearch = (v) => {
    setFilter('ALL');
    setRouteFilter(null);
    setQuery(v.title);
    setSearchOpen(false);
    setSelectedStation(null);
    setSelected(v);
    setFollowId(v.id);
    mapRef.current?.flyTo({
      center: v.coords,
      zoom: 15.4,
      duration: 850,
    });
  };

  
  const drawDirectionsOnMap = (originCoords, dest) => {
    const map = mapRef.current;
    if (!map) return;
    const coords = [originCoords, dest.hubCoords, dest.coords];
    const geojson = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: coords },
          properties: {},
        },
      ],
    };
    const pointsGeojson = {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', geometry: { type: 'Point', coordinates: originCoords }, properties: { role: 'Origin' } },
        { type: 'Feature', geometry: { type: 'Point', coordinates: dest.coords }, properties: { role: dest.name } },
      ],
    };
    map.getSource('philway-directions')?.setData(geojson);
    map.getSource('philway-direction-pins')?.setData(pointsGeojson);

    const midLon = (originCoords[0] + dest.coords[0]) / 2;
    const midLat = (originCoords[1] + dest.coords[1]) / 2;
    const distKm = haversineKm(originCoords, dest.coords);
    const zoom = distKm > 10 ? 11.8 : distKm > 4 ? 13.0 : 14.0;
    map.flyTo({ center: [midLon, midLat], zoom, pitch: 52, bearing: -18, duration: 950 });
  };

  const clearDirections = () => {
    setActiveDirections(null);
    const map = mapRef.current;
    map?.getSource('philway-directions')?.setData({ type: 'FeatureCollection', features: [] });
    map?.getSource('philway-direction-pins')?.setData({ type: 'FeatureCollection', features: [] });
  };

  const startDirections = (dest) => {
    setSearchOpen(false);
    setSelected(null);
    setSelectedStation(null);
    setSelectedEbike(null);
    setSelectedEv(null);
    setFollowId(null);
    setRouteFilter(null);
    setFilter('ALL');
    setQuery(`Directions to ${dest.name}`);
    setLocatingDir(true);

    const finalize = (originCoords, originLabel) => {
      setLocatingDir(false);
      const distKm = haversineKm(originCoords, dest.coords);
      const walkMin = Math.max(2, Math.min(6, Math.round(distKm * 1.4)));
      const transitMin = Math.max(4, Math.round((distKm / 26) * 60));
      const totalMin = walkMin + transitMin;
      setActiveDirections({
        originLabel,
        originCoords,
        dest,
        distKm: distKm.toFixed(1),
        totalMin,
      });
      drawDirectionsOnMap(originCoords, dest);
    };

    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const userCoords = [pos.coords.longitude, pos.coords.latitude];
          if (isWithinGreaterPhilly(userCoords)) {
            finalize(userCoords, 'Current GPS Location');
          } else {
            finalize([-75.1636, 39.9526], 'City Hall / 15th St (Outside Philly GPS)');
          }
        },
        () => {
          finalize([-75.1636, 39.9526], 'City Hall / 15th St (Default Origin)');
        },
        { enableHighAccuracy: true, timeout: 4500 }
      );
    } else {
      finalize([-75.1636, 39.9526], 'City Hall / 15th St (Default Origin)');
    }
  };

  const clearSearch = () => {
    setQuery('');
    setRouteFilter(null);
    setFilter('ALL');
    setSearchOpen(false);
    clearDirections();
  };

  const computeArrivals = (station) => {
    const enriched = latestVehiclesRef.current
      .map((v) => {
        const distKm = haversineKm(station.coords, v.coords);
        const speedKmh = v.group === 'RAIL' ? 45 : v.group === 'BUS' ? 22 : 28;
        const etaMin = Math.max(1, Math.round((distKm / speedKmh) * 60));
        const direction = classifyDirection(v);
        return { ...v, distKm, etaMin, direction };
      })
      .sort((a, b) => a.distKm - b.distKm);

    setArrivals({
      inbound: enriched.filter((v) => v.direction === 'Inbound').slice(0, 2),
      outbound: enriched.filter((v) => v.direction === 'Outbound').slice(0, 2),
    });
  };

  useEffect(() => {
    if (!selectedStation) return;
    computeArrivals(selectedStation);
    const id = setInterval(() => computeArrivals(selectedStation), 2000);
    return () => clearInterval(id);
  }, [selectedStation]);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (window.location.hash.startsWith('#c=')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }

    if (typeof maplibregl.setWorkerUrl === 'function') {
      maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');
    }

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: PHILLY_CENTER,
      zoom: 14.8,
      pitch: 58,
      bearing: -24,
      hash: true,
    });
    mapRef.current = map;

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
    map.on('dragstart', () => setFollowId(null));

    const fleet = VIRTUAL_FLEET.map((t) => ({ ...t, trail: [] }));
    const liveVehicles = new Map();
    let rafId = null;
    let frameCount = 0;

    const tick = () => {
      frameCount++;
      const activeFilter = filterRef.current;
      const activeRoute = routeFilterRef.current;
      const vehicleSrc = map.getSource('septa-vehicles');
      const train3dSrc = map.getSource('septa-trains-3d');
      const trailSrc = map.getSource('septa-trails');
      let followedTarget = null;
      const snapshot = [];

      if (vehicleSrc && trailSrc) {
        const vehicleFeatures = [];
        const train3dFeatures = [];
        const trailFeatures = [];

        fleet.forEach((vt) => {
          vt.progress += vt.speed * vt.dir;
          if (vt.progress >= 1) { vt.progress = 1; vt.dir = -1; }
          if (vt.progress <= 0) { vt.progress = 0; vt.dir = 1; }

          const sampled = samplePath(vt.path, vt.progress);
          const bearing = vt.dir === 1 ? sampled.bearing : (sampled.bearing + 180) % 360;

          vt.trail.push(sampled.coords);
          if (vt.trail.length > 26) vt.trail.shift();

          const snapObj = {
            id: vt.id,
            routeCode: vt.routeCode,
            group: vt.group,
            tag: vt.tag,
            color: vt.color,
            type: `${vt.group} (${vt.routeCode})`,
            title: vt.title,
            dest: vt.dest,
            nextstop: vt.nextstop,
            late: 0,
            delayLabel: 'On time',
            bearing,
            coords: sampled.coords,
          };
          snapshot.push(snapObj);

          if (followRef.current === vt.id) {
            followedTarget = { coords: sampled.coords, bearing };
          }

          if (activeRoute && vt.routeCode !== activeRoute) return;
          if (!activeRoute && activeFilter !== 'ALL' && activeFilter !== vt.group) return;

          if (vt.trail.length > 1) {
            trailFeatures.push({
              type: 'Feature',
              properties: { color: vt.color },
              geometry: { type: 'LineString', coordinates: vt.trail },
            });
          }

          vehicleFeatures.push({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: sampled.coords },
            properties: {
              ...snapObj,
              icon: vt.icon,
              bearing,
            },
          });
        });

        liveVehicles.forEach((v) => {
          v.current[0] += (v.target[0] - v.current[0]) * 0.08;
          v.current[1] += (v.target[1] - v.current[1]) * 0.08;
          v.trail.push([...v.current]);
          if (v.trail.length > 20) v.trail.shift();

          snapshot.push({
            ...v.meta,
            bearing: v.bearing,
            coords: [...v.current],
          });

          if (followRef.current === v.meta.id) {
            followedTarget = { coords: v.current, bearing: v.bearing };
          }

          if (activeRoute && v.meta.tag !== activeRoute) return;
          if (!activeRoute && activeFilter !== 'ALL' && activeFilter !== v.meta.group) return;

          if (v.trail.length > 1) {
            trailFeatures.push({
              type: 'Feature',
              properties: { color: v.meta.color },
              geometry: { type: 'LineString', coordinates: v.trail },
            });
          }

          vehicleFeatures.push({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: v.current },
            properties: { ...v.meta, bearing: v.bearing },
          });
        });

        latestVehiclesRef.current = snapshot;
        trainsWebglRef.current = snapshot.map((v) => ({
          id: v.id ?? v.vehicleId ?? v.label,
          coords: v.coords ?? v.coordinates ?? (Array.isArray(v.lngLat) ? v.lngLat : [v.lng, v.lat]),
          bearing: v.bearing ?? v.heading ?? 0,
          color: v.color ?? v.routeColor ?? '#f97316',
          group: v.group ?? v.mode ?? v.routeGroup ?? '',
        }));
        vehicleSrc.setData({ type: 'FeatureCollection', features: vehicleFeatures });
        train3dSrc?.setData({ type: 'FeatureCollection', features: train3dFeatures });
        trailSrc.setData({ type: 'FeatureCollection', features: trailFeatures });

        if (followedTarget && frameCount % 8 === 0) {
          map.easeTo({
            center: followedTarget.coords,
            bearing: followedTarget.bearing,
            duration: 300,
            easing: (t) => t,
          });
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    const pollSEPTA = async () => {
      try {
        const res = await fetch('/api/septa-gps');
        if (!res.ok) throw new Error('offline');
        const json = await res.json();
        const seen = new Set();

        (json?.buses || []).forEach((b) => {
          const lat = parseFloat(b.lat);
          const lon = parseFloat(b.lng);
          if (Number.isNaN(lat) || Number.isNaN(lon)) return;
          const id = `bus-${b.route}-${b.VehicleID}`;
          seen.add(id);

          const late = Number(b.late) || 0;
          const prev = liveVehicles.get(id);
          const meta = {
            id,
            routeCode: String(b.route),
            group: 'BUS',
            tag: String(b.route),
            color: '#a855f7',
            icon: 'bus-coach',
            type: `Bus Route ${b.route} (Live)`,
            title: `Route ${b.route} Bus #${b.VehicleID}`,
            dest: b.destination || b.Direction || '—',
            nextstop: b.next_stop_name || '—',
            late,
            delayLabel: late >= 6 ? `${late}m late` : late >= 1 ? `${late}m late` : 'On time',
          };
          if (!prev) {
            liveVehicles.set(id, { current: [lon, lat], target: [lon, lat], bearing: b.heading || 0, meta, trail: [] });
          } else {
            prev.bearing = b.heading || computeBearing(prev.target, [lon, lat]);
            prev.target = [lon, lat];
            prev.meta = meta;
          }
        });
          train3dFeatures.push(...buildConsist3DFeatures(sampled.coords, v.bearing, v.meta.color, 'BUS'));

        (json?.trains || []).forEach((t) => {
          const lat = parseFloat(t.lat);
          const lon = parseFloat(t.lon);
          if (Number.isNaN(lat) || Number.isNaN(lon)) return;
          const id = `rail-${t.trainno}`;
          seen.add(id);

          const late = Number(t.late) || 0;
          const delayStyle = getDelayStyle(late);
          const prev = liveVehicles.get(id);
          const meta = {
            id,
            group: 'RAIL',
            tag: shortLineTag(t.line),
            color: delayStyle.color,
            icon: delayStyle.icon,
            type: 'Regional Rail (Live)',
            title: `${t.line || 'SEPTA'} #${t.trainno}`,
            dest: t.dest || '—',
            nextstop: t.nextstop || '—',
            late,
            delayLabel: delayStyle.label,
          };
          if (!prev) {
            liveVehicles.set(id, { current: [lon, lat], target: [lon, lat], bearing: 0, meta, trail: [] });
          } else {
            prev.bearing = computeBearing(prev.target, [lon, lat]);
            prev.target = [lon, lat];
            prev.meta = meta;
          }
        });

        for (const id of liveVehicles.keys()) {
          if (!seen.has(id)) liveVehicles.delete(id);
        }

        setStatus({
          mode: liveVehicles.size > 0 ? 'live' : 'virtual',
          count: liveVehicles.size + fleet.length,
        });
      } catch {
        setStatus({ mode: 'virtual', count: fleet.length });
      }
    };

    map.on('load', () => {
      if (map.setFog) {
        map.setFog({
          color: '#050912',
          'high-color': '#0f172a',
          'horizon-blend': 0.14,
          'space-color': '#020617',
          'star-intensity': 0.25,
        });
      }
      map.addImage('consist-l1', createVehicleIconImage('#00c8ff', 'rail'), { pixelRatio: 2 });
      map.addImage('consist-b1', createVehicleIconImage('#ff8a00', 'rail'), { pixelRatio: 2 });
      map.addImage('consist-rail-ok', createVehicleIconImage('#10b981', 'rail'), { pixelRatio: 2 });
      map.addImage('consist-rail-warn', createVehicleIconImage('#f59e0b', 'rail'), { pixelRatio: 2 });
      map.addImage('consist-rail-late', createVehicleIconImage('#ef4444', 'rail'), { pixelRatio: 2 });
      map.addImage('trolley-car', createVehicleIconImage('#22c55e', 'trolley'), { pixelRatio: 2 });
      map.addImage('bus-coach', createVehicleIconImage('#a855f7', 'bus'), { pixelRatio: 2 });

      const layers = map.getStyle().layers || [];
      let labelLayerId;
      for (const layer of layers) {
        if (layer.type === 'symbol' && layer.layout?.['text-field'] && !labelLayerId) labelLayerId = layer.id;
        try {
          if (layer.id.includes('background')) map.setPaintProperty(layer.id, 'background-color', '#050912');
          else if (layer.type === 'fill' && layer.id.includes('water')) map.setPaintProperty(layer.id, 'fill-color', '#092b47');
          else if (layer.type === 'line' && (layer.id.includes('road') || layer.id.includes('street'))) map.setPaintProperty(layer.id, 'line-color', '#1e2f47');
          else if (layer.id.includes('poi') || layer.id.includes('place_suburb')) map.setLayoutProperty(layer.id, 'visibility', 'none');
        } catch {}
      }

      const styleSources = map.getStyle().sources || {};
      const buildingSourceId = styleSources.openmaptiles ? 'openmaptiles' : Object.keys(styleSources).find((k) => styleSources[k]?.type === 'vector');
      if (buildingSourceId) {
        map.addLayer(
          {
            id: 'philway-3d-buildings',
            source: buildingSourceId,
            'source-layer': 'building',
            type: 'fill-extrusion',
            minzoom: 13.5,
            filter: ['!=', ['get', 'hide_3d'], true],
            paint: {
              'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], ['get', 'height'], 12], 0, '#0d1526', 60, '#172554', 150, '#1e3a8a'],
              'fill-extrusion-height': ['coalesce', ['get', 'render_height'], ['get', 'height'], 12],
              'fill-extrusion-base': ['coalesce', ['get', 'render_base'], 0],
              'fill-extrusion-opacity': 0.82,
            },
          },
          labelLayerId
        );
      }

      
      map.addSource('philway-directions', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'philway-directions-glow',
        type: 'line',
        source: 'philway-directions',
        maxzoom: 13.5,
        paint: { 'line-color': '#38bdf8', 'line-width': 11, 'line-opacity': 0.28 },
      });
      map.addLayer({
        id: 'philway-directions-line',
        type: 'line',
        source: 'philway-directions',
        maxzoom: 13.5,
        paint: { 'line-color': '#38bdf8', 'line-width': 4.5, 'line-dasharray': [2, 1.2] },
      });

      map.addSource('philway-direction-pins', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'philway-direction-pins-circle',
        type: 'circle',
        source: 'philway-direction-pins',
        maxzoom: 13.5,
        paint: {
          'circle-radius': 8,
          'circle-color': ['case', ['==', ['get', 'role'], 'Origin'], '#10b981', '#38bdf8'],
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#050912',
        },
      });

      map.addSource('septa-corridors', { type: 'geojson', data: CORRIDORS_GEOJSON });
      map.addLayer({ id: 'septa-corridors-line', type: 'line', source: 'septa-corridors', paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-opacity': 0.4 } });

      map.addSource('septa-trails', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'septa-trails-line',
        type: 'line',
        source: 'septa-trails',
        paint: { 'line-color': ['get', 'color'], 'line-width': 6, 'line-opacity': 0.72 },
      });

      map.addSource('septa-stations', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: STATIONS.map((s) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: s.coords },
            properties: { id: s.id, name: s.name },
          })),
        },
      });
      map.addLayer({ id: 'septa-stations-dot', type: 'circle', source: 'septa-stations', paint: { 'circle-radius': 6, 'circle-color': '#38bdf8', 'circle-stroke-width': 2, 'circle-stroke-color': '#050912' } });
      map.addLayer({
        id: 'septa-stations-label',
        type: 'symbol',
        source: 'septa-stations',
        minzoom: 12.5,
        layout: { 'text-field': ['get', 'name'], 'text-size': 12, 'text-offset': [0, 1.3], 'text-anchor': 'top' },
        paint: { 'text-color': '#e2e8f0', 'text-halo-color': '#050912', 'text-halo-width': 2 },
      });

      map.addSource('septa-trains-3d', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'septa-trains-3d-extrusion',
        type: 'fill-extrusion',
        source: 'septa-trains-3d',
        minzoom: 10.5,
        maxzoom: 22,
        paint: {
          'fill-extrusion-color': ['get', 'color'],
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-base': ['get', 'base'],
          'fill-extrusion-opacity': ['case', ['==', ['get', 'tier'], 'chassis'], 0.72, 0.24],
        }
      }, labelLayerId);
      map.addSource('septa-vehicles', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      // Bypassed shared-GL Three.js layer; see septa-rail-consists-glow fallback
      map.addLayer({
        id: 'septa-vehicles-icons',
        type: 'symbol',
        source: 'septa-vehicles',
        layout: {
          'icon-image': ['get', 'icon'],
          'icon-size': [
            'interpolate', ['linear'], ['zoom'],
            10, 0.55,
            13, 0.88,
            15, 1.15,
          ],
          'icon-rotate': ['get', 'bearing'],
          'icon-rotation-alignment': 'map',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
        paint: {
          'icon-opacity': [
            'interpolate', ['linear'], ['zoom'],
            10, 0.85,
            14, 0.95,
            16, 0.75,
          ],
        },
      });
      map.addLayer({
        id: 'septa-rail-consists-glow',
        type: 'circle',
        source: 'septa-vehicles',
        filter: ['in', ['get', 'group'], ['literal', ['L1', 'B1', 'RAIL']]],
        paint: {
          'circle-opacity': 0,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 4, 16, 8],
          'circle-color': ['coalesce', ['get', 'color'], '#00c8ff'],
          'circle-opacity': 0.35,
          'circle-stroke-width': 3,
          'circle-stroke-color': '#ffffff',
        },
      });
      map.addLayer({
        id: 'septa-vehicles-tag',
        type: 'symbol',
        source: 'septa-vehicles',
        minzoom: 14.0,
        layout: { 'text-field': ['get', 'tag'], 'text-size': 10, 'text-offset': [0, -3.1], 'text-allow-overlap': false, 'text-ignore-placement': false },
        paint: { 'text-color': '#ffffff', 'text-halo-color': '#050912', 'text-halo-width': 2 },
      });

      if (map.getLayer('septa-trains-3d-extrusion')) map.moveLayer('septa-trains-3d-extrusion', 'septa-vehicles-icons');
      map.on('click', 'septa-vehicles-icons', (e) => {
        const feat = e.features?.[0];
        if (!feat) return;
        setSelectedStation(null);
        applySubwazeChaseCamera(map, feat.geometry.coordinates, Number(feat.properties?.bearing));
        setSelected({ ...feat.properties, late: Number(feat.properties.late) || 0 });
      });

      map.on('click', 'septa-stations-dot', (e) => {
        const feat = e.features?.[0];
        if (!feat) return;
        const st = STATIONS.find((s) => s.id === feat.properties.id);
        if (!st) return;
        setSelected(null);
        setFollowId(null);
        setSelectedStation(st);
        map.easeTo({ center: st.coords, zoom: st.zoom, duration: 600 });
      });

      map.on('mouseenter', 'septa-vehicles-icons', () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'septa-vehicles-icons', () => { map.getCanvas().style.cursor = ''; });
      
      map.addSource('septa-ebike-stations', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: EBIKE_STATIONS.map((s) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: s.coords },
            properties: { ...s },
          })),
        },
      });
      map.addLayer({
        id: 'septa-ebike-dot',
        type: 'circle',
        source: 'septa-ebike-stations',
        paint: {
          'circle-radius': 6,
          'circle-color': '#10b981',
          'circle-stroke-width': 2,
          'circle-stroke-color': '#050912',
        },
      });
      map.addLayer({
        id: 'septa-ebike-label',
        type: 'symbol',
        source: 'septa-ebike-stations',
        minzoom: 14.0,
        layout: {
          'text-field': ['concat', '⚡ ', ['get', 'bikes'], ' bikes'],
          'text-size': 10,
          'text-offset': [0, 1.3],
          'text-anchor': 'top',
          'text-allow-overlap': false,
        },
        paint: { 'text-color': '#34d399', 'text-halo-color': '#050912', 'text-halo-width': 1.5 },
      });

      map.on('click', 'septa-ebike-dot', (e) => {
        const feat = e.features?.[0];
        if (!feat) return;
        setSelected(null);
        setSelectedStation(null);
        setFollowId(null);
        setSelectedEbike({ ...feat.properties });
        map.easeTo({ center: feat.geometry.coordinates, zoom: 15.2, duration: 600 });
      });
      
      map.addSource('septa-ev-stations', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: EV_STATIONS.map((s) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: s.coords },
            properties: { ...s },
          })),
        },
      });
      map.addLayer({
        id: 'septa-ev-dot',
        type: 'circle',
        source: 'septa-ev-stations',
        paint: {
          'circle-radius': 6,
          'circle-color': '#facc15',
          'circle-stroke-width': 2,
          'circle-stroke-color': '#050912',
        },
      });
      map.addLayer({
        id: 'septa-ev-label',
        type: 'symbol',
        source: 'septa-ev-stations',
        minzoom: 14.2,
        layout: {
          'text-field': ['concat', '⚡ ', ['get', 'network']],
          'text-size': 10,
          'text-offset': [0, -1.3],
          'text-anchor': 'bottom',
          'text-allow-overlap': false,
        },
        paint: { 'text-color': '#fde047', 'text-halo-color': '#050912', 'text-halo-width': 1.5 },
      });

      map.on('click', 'septa-ev-dot', (e) => {
        const feat = e.features?.[0];
        if (!feat) return;
        setSelected(null);
        setSelectedStation(null);
        setSelectedEbike(null);
        setFollowId(null);
        setSelectedEv({ ...feat.properties });
        map.easeTo({ center: feat.geometry.coordinates, zoom: 15.2, duration: 600 });
      });
      
      map.addSource('philway-landmarks', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: LANDMARKS.map((l) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: l.coords },
            properties: { ...l },
          })),
        },
      });
      map.addLayer({
        id: 'philway-landmark-glow',
        type: 'circle',
        source: 'philway-landmarks',
        paint: {
          'circle-radius': 13,
          'circle-color': '#f43f5e',
          'circle-opacity': 0.25,
        },
      });
      map.addLayer({
        id: 'philway-landmark-dot',
        type: 'circle',
        source: 'philway-landmarks',
        paint: {
          'circle-radius': 7,
          'circle-color': '#f43f5e',
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#fff1f2',
        },
      });
      map.addLayer({
        id: 'philway-landmark-label',
        type: 'symbol',
        source: 'philway-landmarks',
        minzoom: 12.6,
        layout: {
          'text-field': ['get', 'name'],
          'text-size': 11,
          'text-offset': [0, 1.3],
          'text-anchor': 'top',
          'text-allow-overlap': false,
        },
        paint: { 'text-color': '#fda4af', 'text-halo-color': '#050912', 'text-halo-width': 1.8 },
      });

      map.on('click', 'philway-landmark-dot', (e) => {
        const feat = e.features?.[0];
        if (!feat) return;
        setSelected(null);
        setSelectedStation(null);
        setSelectedEbike(null);
        setSelectedEv(null);
        setFollowId(null);
        setSelectedLandmark({ ...feat.properties });
        map.easeTo({ center: feat.geometry.coordinates, zoom: 14.8, duration: 600 });
      });
      map.on('mouseenter', 'philway-landmark-dot', () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'philway-landmark-dot', () => { map.getCanvas().style.cursor = ''; });

      map.on('mouseenter', 'septa-ev-dot', () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'septa-ev-dot', () => { map.getCanvas().style.cursor = ''; });

      map.on('mouseenter', 'septa-ebike-dot', () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'septa-ebike-dot', () => { map.getCanvas().style.cursor = ''; });

      map.on('mouseenter', 'septa-stations-dot', () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'septa-stations-dot', () => { map.getCanvas().style.cursor = ''; });

      pollSEPTA();
      tick();
    });

    const interval = setInterval(pollSEPTA, 15000);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      clearInterval(interval);
      map.remove();
      mapRef.current = null;
    };
  }, []);

  const jumpTo = (station) => {
    setFollowId(null);
    setSelected(null);
    setSelectedStation(station);
    mapRef.current?.flyTo({
      center: station.coords,
      zoom: station.zoom,
      pitch: station.pitch,
      bearing: station.bearing,
      duration: 900,
    });
  };

  useEffect(() => {
    return () => {
      audioRef.current?.destroy();
      audioRef.current = null;
    };
  }, []);

  
  const getCurrentPeriod = () => {
    const hour = new Date().getHours();
    return hour >= 5 && hour < 18 ? 'day' : 'night';
  };

  useEffect(() => {
    if (!audioOn) return;
    const id = setInterval(() => {
      audioRef.current?.applyProfile(getCurrentPeriod(), true);
    }, 60000);
    return () => clearInterval(id);
  }, [audioOn]);

  useEffect(() => {
    const tick = () => setClockStr(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
    tick();
    const id = setInterval(tick, 15000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const follow = params.get('follow');
    if (follow && typeof setFollowId === 'function') {
      setFollowId(follow);
    }
  }, []);

  const handleNearMe = () => {
    if (!navigator.geolocation) return;
    setNearMeBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setNearMeBusy(false);
        const userCoords = [pos.coords.longitude, pos.coords.latitude];
        const candidates = [
          { id: 'st-suburban', name: 'Suburban Station', coords: [-75.1677, 39.9540], line: 'Regional Rail / L1' },
          { id: 'st-jefferson', name: 'Jefferson Station', coords: [-75.1581, 39.9525], line: 'Regional Rail / L1' },
          { id: 'st-30th', name: '30th Street Station', coords: [-75.1820, 39.9557], line: 'Regional Rail / L1' },
          { id: 'st-cityhall', name: 'City Hall / 15th St', coords: [-75.1636, 39.9524], line: 'L1 / B1 / Trolley' },
          { id: 'st-5th', name: '5th St / Independence Hall', coords: [-75.1489, 39.9513], line: 'L1' },
          { id: 'st-temple', name: 'Temple University', coords: [-75.1496, 39.9813], line: 'Regional Rail / B1' },
        ];
        let best = candidates[0];
        let bestDist = Infinity;
        candidates.forEach((c) => {
          const d = haversineMiles(userCoords, c.coords);
          if (d < bestDist) {
            bestDist = d;
            best = c;
          }
        });
        const walkMins = Math.max(1, Math.round(bestDist * 20));
        if (typeof startDirections === 'function') {
          startDirections({
            id: best.id,
            name: best.name,
            coords: best.coords,
            hubName: `${best.name} (${best.line})`,
            hubCoords: best.coords,
            recommended: [{ badge: 'NEAR', color: '#0ea5e9', text: `Closest station: ${bestDist.toFixed(2)} mi (~${walkMins} min walk)` }],
          });
        }
      },
      () => setNearMeBusy(false),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const submitReport = (e) => {
    e.preventDefault();
    const payload = {
      lineTag: repLine,
      vehicleId: selected?.id || null,
      status: repStatus,
      note: repNote,
    };
    const next = saveLocalReport(payload);
    setReports(next);
    submitRemoteReport(payload).then(setReports).catch(() => {});
    setRepNote('');
  };

  const toggleAudio = () => {
    if (!audioRef.current) {
      audioRef.current = createCityAmbience();
    }
    const next = !audioOn;
    audioRef.current?.applyProfile(getCurrentPeriod(), next);
    setAudioOn(next);
  };

  const copyViewLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const isFollowing = selected && followId === selected.id;

  return (
    <div style={{ width: '100%', height: '100vh', position: 'relative', overflow: 'hidden', background: '#050912', color: '#f8fafc', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />
        <PhilWaySubwazeOverlay mapRef={mapRef} trainsWebglRef={trainsWebglRef} selectedVehicle={selected} />
      </div>

      <div style={{ position: 'absolute', top: 12, left: 12, right: 12, paddingRight: 168, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-start', pointerEvents: 'none' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <div style={{ pointerEvents: 'auto', display: 'flex', gap: 8, alignItems: 'center', background: 'rgba(10,16,30,0.88)', backdropFilter: 'blur(10px)', padding: '8px 12px', borderRadius: 12, border: '1px solid rgba(148,163,184,0.2)' }}>
            <Compass size={16} color="#38bdf8" />
            <strong style={{ fontSize: 13, letterSpacing: '0.04em' }} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><PhilWayLogo size={24} /><span>Phil<span style={{ color: '#00c8ff' }}>Way</span></span></strong>
            <span style={{ fontSize: 11, padding: '2px 7px', borderRadius: 99, background: 'rgba(56,189,248,0.2)', color: '#38bdf8', display: 'flex', alignItems: 'center', gap: 4 }}>
              <Radio size={11} />
              {status.mode.toUpperCase()} · {status.count}
            </span>
          </div>

          <div style={{ pointerEvents: 'auto', position: 'relative', width: 255 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(10,16,30,0.92)', backdropFilter: 'blur(10px)', padding: '7px 10px', borderRadius: 11, border: routeFilter ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.25)' }}>
              <Search size={14} color="#94a3b8" />
              <input
                value={query}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSearchOpen(true);
                  if (!e.target.value.trim()) setRouteFilter(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchResults.matchedDest) {
                    e.preventDefault();
                    startDirections(searchResults.matchedDest);
                  } else if (e.key === 'Escape') {
                    setSearchOpen(false);
                  }
                }}
                placeholder="Search line, stop, or directions"
                style={{ flex: '1 1 180px', minWidth: 0, background: 'transparent', border: 'none', outline: 'none', color: '#f8fafc', fontSize: 12 }}
              />
              {(query || routeFilter) && (
                <button onClick={clearSearch} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 0, display: 'flex' }}>
                  <X size={14} />
                </button>
              )}
            </div>

            {searchOpen && (
              <div style={{ position: 'absolute', top: 40, left: 0, right: 0, background: 'rgba(10,16,30,0.96)', backdropFilter: 'blur(12px)', borderRadius: 12, border: '1px solid rgba(148,163,184,0.25)', padding: 6, zIndex: 30, maxHeight: 300, overflowY: 'auto' }}>
                
                {searchResults.matchedDest && (
                  <div style={{ marginBottom: 6, paddingBottom: 6, borderBottom: '1px solid rgba(148,163,184,0.18)' }}>
                    <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#38bdf8', padding: '4px 8px', fontWeight: 700 }}>
                      Transit Directions from Current Location
                    </div>
                    <button
                      onClick={() => startDirections(searchResults.matchedDest)}
                      style={{ width: '100%', textAlign: 'left', background: 'rgba(56,189,248,0.14)', border: '1px solid rgba(56,189,248,0.45)', color: '#f8fafc', padding: '8px 10px', borderRadius: 9, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Navigation size={15} color="#38bdf8" />
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 700 }}>Directions to {searchResults.matchedDest.name}</div>
                          <div style={{ fontSize: 10, color: '#94a3b8' }}>From current location · SEPTA + Walk</div>
                        </div>
                      </div>
                      <span style={{ fontSize: 10, fontWeight: 700, color: '#38bdf8' }}>GO →</span>
                    </button>
                  </div>
                )}

                <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#94a3b8', padding: '4px 8px' }}>Lines & Buses</div>
                {searchResults.routes.length === 0 && searchResults.vehicles.length === 0 && (
                  <div style={{ fontSize: 12, color: '#94a3b8', padding: '8px' }}>No matching line or bus</div>
                )}
                {searchResults.routes.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => selectRoute(r)}
                    style={{ width: '100%', textAlign: 'left', background: 'transparent', border: 'none', color: '#f8fafc', padding: '7px 8px', borderRadius: 8, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}
                  >
                    <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 7px', borderRadius: 6, background: 'rgba(30,41,59,0.9)', color: r.color, border: `1px solid ${r.color}` }}>{r.code}</span>
                    <div style={{ overflow: 'hidden' }}>
                      <div style={{ fontSize: 12, fontWeight: 600 }}>{r.name}</div>
                      <div style={{ fontSize: 10, color: '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.endpoints}</div>
                    </div>
                  </button>
                ))}

                {searchResults.vehicles.length > 0 && (
                  <>
                    <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#94a3b8', padding: '6px 8px 4px' }}>Active Vehicles</div>
                    {searchResults.vehicles.map((v) => (
                      <button
                        key={v.id}
                        onClick={() => selectVehicleFromSearch(v)}
                        style={{ width: '100%', textAlign: 'left', background: 'transparent', border: 'none', color: '#f8fafc', padding: '6px 8px', borderRadius: 8, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                      >
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 600 }}>{v.title}</div>
                          <div style={{ fontSize: 10, color: '#94a3b8' }}>To {v.dest}</div>
                        </div>
                        <span style={{ fontSize: 10, color: v.color, fontWeight: 700 }}>Track</span>
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>

          <div style={{ pointerEvents: 'auto', display: 'flex', gap: 4, background: 'rgba(10,16,30,0.86)', padding: 3, borderRadius: 99, border: '1px solid rgba(148,163,184,0.2)' }}>
            {['ALL', 'L1', 'B1', 'RAIL', 'TROLLEY', 'BUS', 'EBIKE', 'EV', 'SIGHTS'].map((g) => (
              <button
                key={g}
                onClick={() => {
                  setRouteFilter(null);
                  setFilter(g);
                }}
                style={{
                  background: !routeFilter && filter === g ? '#0284c7' : 'transparent',
                  color: '#f8fafc',
                  border: 'none',
                  padding: '5px 10px',
                  borderRadius: 99,
                  cursor: 'pointer',
                  fontSize: 11,
                  fontWeight: 600,
                }}
              >
                {g}
              </button>
            ))}
          </div>

          <div style={{ pointerEvents: 'auto', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {STATIONS.map((s) => (
              <button
                key={s.id}
                onClick={() => jumpTo(s)}
                style={{ background: selectedStation?.id === s.id ? 'rgba(56,189,248,0.22)' : 'rgba(10,16,30,0.86)', color: '#e2e8f0', border: selectedStation?.id === s.id ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.25)', padding: '7px 11px', borderRadius: 99, cursor: 'pointer', fontSize: 12 }}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ position: 'fixed', top: 12, right: 12, zIndex: 40, display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
          <div style={{ pointerEvents: 'auto', background: 'rgba(10,16,30,0.88)', color: '#e2e8f0', border: '1px solid rgba(148,163,184,0.25)', padding: '7px 10px', borderRadius: 10, fontSize: 11, fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
            {clockStr}
          </div>
          <button
            onClick={handleNearMe}
            style={{ pointerEvents: 'auto', background: 'rgba(14,165,233,0.18)', color: '#bae6fd', border: '1px solid rgba(14,165,233,0.45)', padding: '7px 10px', borderRadius: 10, cursor: 'pointer', fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' }}
          >
            {nearMeBusy ? 'Locating…' : 'Near Me'}
          </button>
          <button
            onClick={() => openDepartureBoard('Suburban Station')}
            style={{ pointerEvents: 'auto', background: 'rgba(16,185,129,0.18)', color: '#a7f3d0', border: '1px solid rgba(16,185,129,0.45)', padding: '7px 10px', borderRadius: 10, cursor: 'pointer', fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' }}
          >
            Live Board
          </button>
          <button
            onClick={() => setShowAlertsModal(true)}
            style={{ pointerEvents: 'auto', background: 'rgba(10,16,30,0.88)', color: '#fde047', border: '1px solid rgba(250,204,21,0.35)', padding: '7px 10px', borderRadius: 10, cursor: 'pointer', fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' }}
          >
            Alerts{reports.length ? ` (${reports.length})` : ''}
          </button>
          <button
            onClick={() => setShowSupportModal(true)}
            style={{
              pointerEvents: 'auto',
              background: 'rgba(10,16,30,0.88)',
              color: '#38bdf8',
              border: '1px solid rgba(56,189,248,0.4)',
              padding: '6px 8px',
              flexShrink: 0,
              borderRadius: 10,
              cursor: 'pointer',
              fontSize: 11,
              fontWeight: 700,
              whiteSpace: 'nowrap',
            }}
          >
            Support
          </button>
          <button
            onClick={toggleAudio}
            title={audioOn ? 'Mute city ambience' : 'Play city ambience'}
            style={{
              pointerEvents: 'auto',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: audioOn ? 'rgba(56,189,248,0.22)' : 'rgba(10,16,30,0.88)',
              color: audioOn ? '#38bdf8' : '#e2e8f0',
              border: audioOn ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.25)',
              padding: '7px 11px',
              borderRadius: 10,
              cursor: 'pointer',
              fontSize: 12,
              whiteSpace: 'nowrap',
            }}
          >
            {audioOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
            {audioOn ? 'City Audio' : 'Muted'}
          </button>

          <button
            onClick={copyViewLink}
            title="Copy shareable view link"
            style={{ pointerEvents: 'auto', display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(10,16,30,0.88)', color: '#e2e8f0', border: '1px solid rgba(148,163,184,0.25)', padding: '7px 11px', borderRadius: 10, cursor: 'pointer', fontSize: 12, whiteSpace: 'nowrap', flexShrink: 0 }}
          >
            {copied ? <Check size={14} color="#34d399" /> : <Copy size={14} />}
            {copied ? 'Copied' : 'Copy Link'}
          </button>
        </div>
      </div>

      {selected && (
        <div style={{ position: 'absolute', bottom: 20, left: 20, width: 270, background: 'rgba(10,16,30,0.93)', backdropFilter: 'blur(12px)', padding: 14, borderRadius: 14, border: `1px solid ${selected.color || '#38bdf8'}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: selected.color || '#38bdf8' }}>{selected.type}</span>
            <button onClick={() => { setFollowId(null); setSelected(null); }} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}><X size={15} /></button>
          </div>
          <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>{selected.title}</div>
          <div style={{ fontSize: 12, color: '#cbd5e1', marginBottom: 2 }}>To: <strong>{selected.dest}</strong></div>
          <div style={{ fontSize: 12, color: '#cbd5e1', marginBottom: 10 }}>Next: {selected.nextstop}</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: selected.late >= 6 ? '#f87171' : selected.late >= 1 ? '#fbbf24' : '#34d399' }}>
              {selected.delayLabel || 'On time'}
            </span>
            <button
              onClick={() => setFollowId(isFollowing ? null : selected.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                background: isFollowing ? '#0284c7' : 'rgba(148,163,184,0.16)',
                color: '#f8fafc',
                border: '1px solid rgba(148,163,184,0.25)',
                padding: '5px 10px',
                borderRadius: 99,
                cursor: 'pointer',
                fontSize: 11,
                fontWeight: 600,
              }}
            >
              <Crosshair size={12} />
              {isFollowing ? 'Following' : 'Follow'}
            </button>
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
            <button
              onClick={() => shareRideViaText({
                id: selected.id,
                title: selected.title || selected.routeCode,
                routeCode: selected.routeCode,
                dest: selected.dest,
                nextstop: selected.nextstop,
                delayLabel: selected.delayLabel || (selected.late > 0 ? `${selected.late} min late` : 'On time'),
              })}
              style={{ flex: 1, background: 'rgba(14,165,233,0.18)', border: '1px solid rgba(14,165,233,0.45)', color: '#bae6fd', padding: '7px 8px', borderRadius: 8, cursor: 'pointer', fontSize: 11, fontWeight: 700 }}
            >
              Share via Text
            </button>
            <button
              onClick={() => {
                const tag = String(selected.routeCode || selected.line || 'L1').toUpperCase();
                if (['L1', 'B1', 'RAIL', 'TROLLEY'].includes(tag)) setRepLine(tag);
                setAlertsTab('reports');
                setShowAlertsModal(true);
              }}
              style={{ flex: 1, background: 'rgba(244,63,94,0.18)', border: '1px solid rgba(244,63,94,0.45)', color: '#fecdd3', padding: '7px 8px', borderRadius: 8, cursor: 'pointer', fontSize: 11, fontWeight: 700 }}
            >
              Report Issue
            </button>
          </div>
        </div>
      )}




      {(locatingDir || activeDirections) && (
        <div style={{ position: 'absolute', bottom: 20, left: 20, width: 320, background: 'rgba(10,16,30,0.95)', backdropFilter: 'blur(12px)', padding: 14, borderRadius: 14, border: '1px solid #38bdf8', zIndex: 25 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Navigation size={14} color="#38bdf8" />
              <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#38bdf8', fontWeight: 700 }}>
                {locatingDir ? 'Locating...' : `Transit Route · ~${activeDirections.totalMin} min (${activeDirections.distKm} km)`}
              </span>
            </div>
            <button onClick={clearDirections} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}><X size={15} /></button>
          </div>
          {locatingDir ? (
            <div style={{ fontSize: 12, color: '#cbd5e1', padding: '8px 0' }}>Checking current location...</div>
          ) : (
            <>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 2 }}>To {activeDirections.dest.name}</div>
              <div style={{ fontSize: 11, color: '#34d399', marginBottom: 10 }}>From: {activeDirections.originLabel}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {activeDirections.dest.recommended.map((step, idx) => (
                  <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, background: 'rgba(30,41,59,0.65)', padding: '7px 9px', borderRadius: 9 }}>
                    <span style={{ fontSize: 10, fontWeight: 800, padding: '2px 6px', borderRadius: 5, color: step.color, border: `1px solid ${step.color}`, whiteSpace: 'nowrap', marginTop: 1 }}>
                      {step.badge}
                    </span>
                    <span style={{ fontSize: 11, color: '#e2e8f0', lineHeight: 1.35 }}>{step.text}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}




      {boardStation && (
        <div style={{ position: 'fixed', bottom: 20, right: 20, width: 330, maxWidth: 'calc(100vw - 40px)', background: 'rgba(10,16,30,0.96)', backdropFilter: 'blur(12px)', padding: 14, borderRadius: 14, border: '1px solid rgba(16,185,129,0.45)', color: '#f8fafc', zIndex: 45, boxShadow: '0 12px 32px rgba(2,6,23,0.65)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#a7f3d0' }}>Live Departures</div>
            <button onClick={() => setBoardStation(null)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: 15 }}>✕</button>
          </div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 10 }}>
            {['Suburban Station', 'Jefferson Station', '30th Street Station', 'Temple University'].map((st) => (
              <button
                key={st}
                onClick={() => openDepartureBoard(st)}
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  padding: '4px 8px',
                  borderRadius: 7,
                  border: '1px solid rgba(148,163,184,0.25)',
                  background: boardStation === st ? '#10b981' : 'rgba(15,23,42,0.8)',
                  color: boardStation === st ? '#020617' : '#cbd5e1',
                  cursor: 'pointer',
                }}
              >
                {st.replace(' Station', '').replace(' Street', ' St').replace(' University', '')}
              </button>
            ))}
          </div>
          
          <div style={{ marginBottom: 8 }}>
            {predictedRoute?.station && predictedRoute.station !== boardStation && (
              <div style={{ fontSize: 10, color: '#bae6fd', background: 'rgba(14,165,233,0.12)', border: '1px solid rgba(14,165,233,0.3)', borderRadius: 7, padding: '5px 8px', marginBottom: 6 }}>
                Usual route around now: <strong>{predictedRoute.station}</strong>{' '}
                <button
                  onClick={() => openDepartureBoard(predictedRoute.station)}
                  style={{ background: 'none', border: 'none', color: '#38bdf8', fontWeight: 700, cursor: 'pointer', padding: 0, textDecoration: 'underline', fontSize: 10 }}
                >
                  Open
                </button>
              </div>
            )}
            <button
              onClick={runAiBriefing}
              disabled={aiBusy || boardLoading || boardTrains.length === 0}
              style={{ width: '100%', background: 'rgba(139,92,246,0.22)', border: '1px solid rgba(139,92,246,0.5)', color: '#ddd6fe', padding: '6px 8px', borderRadius: 8, cursor: aiBusy ? 'wait' : 'pointer', fontSize: 11, fontWeight: 700 }}
            >
              {aiBusy ? 'Generating AI Briefing…' : 'AI Briefing on Next Trains'}
            </button>
            {aiSummary && (
              <div style={{ marginTop: 6, fontSize: 11, lineHeight: 1.4, color: '#e2e8f0', background: 'rgba(139,92,246,0.12)', border: '1px solid rgba(139,92,246,0.3)', borderRadius: 8, padding: '7px 9px' }}>
                {aiSummary}
              </div>
            )}
          </div>
          {boardLoading ? (
            <div style={{ fontSize: 12, color: '#94a3b8', padding: '12px 0' }}>Loading live SEPTA times…</div>
          ) : boardError ? (
            <div style={{ fontSize: 12, color: '#fda4af', padding: '8px 0' }}>{boardError}</div>
          ) : boardTrains.length === 0 ? (
            <div style={{ fontSize: 12, color: '#94a3b8', padding: '8px 0' }}>No upcoming trains found.</div>
          ) : (
            <div style={{ maxHeight: 220, overflowY: 'auto', display: 'grid', gap: 6 }}>
              {boardTrains.map((t, i) => {
                const isLate = t.status && t.status.toLowerCase() !== 'on time';
                const timePart = (t.departTime || t.schedTime || '').split(' ')[1]?.slice(0, 5) || '';
                return (
                  <div key={`${t.trainId}-${i}`} style={{ background: 'rgba(15,23,42,0.9)', border: '1px solid rgba(148,163,184,0.18)', borderRadius: 8, padding: '7px 9px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {t.destination} <span style={{ color: '#64748b', fontWeight: 600 }}>#{t.trainId}</span>
                      </div>
                      <div style={{ fontSize: 10, color: '#94a3b8' }}>
                        {t.line} · Track {t.track} · {t.direction}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{timePart}</div>
                      <div style={{ fontSize: 10, fontWeight: 700, color: isLate ? '#fda4af' : '#4ade80' }}>{t.status}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {showSupportModal && (
        <div
          onClick={() => setShowSupportModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2,6,23,0.72)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#0f172a',
              border: '1px solid rgba(148,163,184,0.25)',
              borderRadius: 16,
              padding: '22px 24px',
              maxWidth: 380,
              width: '100%',
              color: '#e2e8f0',
              boxShadow: '0 20px 50px rgba(0,0,0,0.5)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#f8fafc' }}>
                Support PhilWay
              </h3>
              <button
                onClick={() => setShowSupportModal(false)}
                style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: 18, lineHeight: 1 }}
              >
                ×
              </button>
            </div>
            <p style={{ margin: '0 0 16px', fontSize: 13, lineHeight: 1.5, color: '#cbd5e1' }}>
              PhilWay is free and ad-free. If it helps your commute, pay what you want to help cover live data and server costs.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 14 }}>
              {['$3', '$5', 'Custom'].map((label) => (
                <a
                  key={label}
                  href={SUPPORT_STRIPE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    textAlign: 'center',
                    padding: '9px 0',
                    borderRadius: 10,
                    background: 'rgba(16,185,129,0.18)',
                    border: '1px solid rgba(16,185,129,0.45)',
                    color: '#a7f3d0',
                    textDecoration: 'none',
                    fontSize: 13,
                    fontWeight: 700,
                  }}
                >
                  {label}
                </a>
              ))}
            </div>
            <div style={{ borderTop: '1px solid rgba(148,163,184,0.18)', paddingTop: 10, fontSize: 11, color: '#94a3b8', textAlign: 'center' }}>
              © 2026 blockPad Core LLC · Payments processed securely via PayPal
            </div>
          </div>
        </div>
      )}
      {showAlertsModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(2,6,23,0.72)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div style={{ width: '100%', maxWidth: 380, background: 'rgba(10,16,30,0.96)', border: '1px solid rgba(148,163,184,0.3)', borderRadius: 16, padding: 16, color: '#f8fafc' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ fontSize: 14, fontWeight: 700 }}>Commuter Hub</div>
              <button onClick={() => setShowAlertsModal(false)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: 16 }}>✕</button>
            </div>
            <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
              <button onClick={() => setAlertsTab('reports')} style={{ flex: 1, padding: '6px 8px', borderRadius: 8, border: '1px solid rgba(148,163,184,0.25)', background: alertsTab === 'reports' ? '#0ea5e9' : 'transparent', color: alertsTab === 'reports' ? '#020617' : '#cbd5e1', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>Rider Reports</button>
              <button onClick={() => setAlertsTab('schedule')} style={{ flex: 1, padding: '6px 8px', borderRadius: 8, border: '1px solid rgba(148,163,184,0.25)', background: alertsTab === 'schedule' ? '#facc15' : 'transparent', color: alertsTab === 'schedule' ? '#020617' : '#cbd5e1', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>Schedule Alert</button>
            </div>

            {alertsTab === 'reports' ? (
              <div>
                <form onSubmit={submitReport} style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <select value={repLine} onChange={(e) => setRepLine(e.target.value)} style={{ flex: 1, background: '#0f172a', color: '#f8fafc', border: '1px solid rgba(148,163,184,0.3)', borderRadius: 8, padding: 6, fontSize: 12 }}>
                      {['L1', 'B1', 'RAIL', 'TROLLEY', 'BUS 21', 'BUS 23', 'BUS 42', 'BUS 47'].map((l) => <option key={l} value={l}>{l}</option>)}
                    </select>
                    <select value={repStatus} onChange={(e) => setRepStatus(e.target.value)} style={{ flex: 1, background: '#0f172a', color: '#f8fafc', border: '1px solid rgba(148,163,184,0.3)', borderRadius: 8, padding: 6, fontSize: 12 }}>
                      {['Delayed', 'Crowded', 'Skipped Stop', 'Cleared', 'Info'].map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <input value={repNote} onChange={(e) => setRepNote(e.target.value)} placeholder="Quick update (e.g., holding at 15th St)" maxLength={180} style={{ background: '#0f172a', color: '#f8fafc', border: '1px solid rgba(148,163,184,0.3)', borderRadius: 8, padding: 8, fontSize: 12 }} />
                  <button type="submit" style={{ background: '#0ea5e9', color: '#020617', border: 'none', borderRadius: 8, padding: '8px 10px', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>Post Rider Update</button>
                </form>
                <div style={{ maxHeight: 170, overflowY: 'auto', display: 'grid', gap: 6 }}>
                  {reports.length === 0 ? (
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>No rider reports in the last 3 hours.</div>
                  ) : reports.map((r) => (
                    <div key={r.id} style={{ background: 'rgba(15,23,42,0.85)', border: '1px solid rgba(148,163,184,0.2)', borderRadius: 8, padding: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700 }}>
                        <span>{r.lineTag} · <span style={{ color: r.status === 'Cleared' ? '#4ade80' : '#fda4af' }}>{r.status}</span></span>
                        <span style={{ color: '#64748b' }}>{new Date(r.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
                      </div>
                      {r.note && <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 3 }}>{r.note}</div>}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                <input value={alertLabel} onChange={(e) => setAlertLabel(e.target.value)} placeholder="Label (e.g., Work, Doctor)" style={{ background: '#0f172a', color: '#f8fafc', border: '1px solid rgba(148,163,184,0.3)', borderRadius: 8, padding: 8, fontSize: 12 }} />
                <div style={{ display: 'flex', gap: 6 }}>
                  <select value={alertLine} onChange={(e) => setAlertLine(e.target.value)} style={{ flex: 1, background: '#0f172a', color: '#f8fafc', border: '1px solid rgba(148,163,184,0.3)', borderRadius: 8, padding: 6, fontSize: 12 }}>
                    {['L1', 'B1', 'RAIL', 'TROLLEY', 'BUS 21', 'BUS 23', 'BUS 42', 'BUS 47'].map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                  <input type="time" value={alertTime} onChange={(e) => setAlertTime(e.target.value)} style={{ flex: 1, background: '#0f172a', color: '#f8fafc', border: '1px solid rgba(148,163,184,0.3)', borderRadius: 8, padding: 6, fontSize: 12 }} />
                </div>
                <button
                  onClick={() => downloadCommuteICS({ label: alertLabel, line: alertLine, timeHHMM: alertTime })}
                  style={{ background: '#facc15', color: '#020617', border: 'none', borderRadius: 8, padding: '8px 10px', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}
                >
                  Add Recurring Alert to Calendar (.ics)
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {selectedLandmark && (
        <div style={{ position: 'absolute', bottom: 20, left: 20, width: 295, background: 'rgba(10,16,30,0.95)', backdropFilter: 'blur(12px)', padding: 14, borderRadius: 14, border: '1px solid #f43f5e', zIndex: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Landmark size={14} color="#fda4af" />
              <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#fda4af', fontWeight: 700 }}>{selectedLandmark.category}</span>
            </div>
            <button onClick={() => setSelectedLandmark(null)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}><X size={15} /></button>
          </div>
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>{selectedLandmark.name}</div>
          <div style={{ fontSize: 11, color: '#cbd5e1', lineHeight: 1.4, marginBottom: 8 }}>{selectedLandmark.blurb}</div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 10 }}>
            Nearest: <span style={{ color: '#e2e8f0', fontWeight: 600 }}>{selectedLandmark.nearest}</span> · {selectedLandmark.walk}
          </div>
          <button
            onClick={() => {
              const lm = selectedLandmark;
              setSelectedLandmark(null);
              startDirections({
                id: lm.id,
                name: lm.name,
                coords: lm.coords,
                hubName: lm.nearest,
                hubCoords: lm.coords,
                recommended: [{ badge: 'SEPTA', color: '#f43f5e', text: `Head to ${lm.nearest} (${lm.walk} to entrance)` }],
              });
            }}
            style={{ width: '100%', background: 'rgba(244,63,94,0.18)', border: '1px solid #f43f5e', color: '#ffe4e6', padding: '7px 10px', borderRadius: 9, cursor: 'pointer', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
          >
            <Navigation size={13} /> Directions from Current Location
          </button>
        </div>
      )}

      {selectedEv && (
        <div style={{ position: 'absolute', bottom: 20, left: 20, width: 280, background: 'rgba(10,16,30,0.93)', backdropFilter: 'blur(12px)', padding: 14, borderRadius: 14, border: '1px solid #facc15' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Zap size={14} color="#fde047" />
              <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#fde047', fontWeight: 700 }}>{selectedEv.network}</span>
            </div>
            <button onClick={() => setSelectedEv(null)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}><X size={15} /></button>
          </div>
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 2 }}>{selectedEv.name}</div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 10 }}>{selectedEv.address}</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{ flex: 1, background: 'rgba(250,204,21,0.14)', padding: '7px 9px', borderRadius: 9, textAlign: 'center' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#fde047' }}>{selectedEv.speed}</div>
              <div style={{ fontSize: 10, color: '#94a3b8' }}>Power</div>
            </div>
            <div style={{ flex: 1, background: 'rgba(30,41,59,0.7)', padding: '7px 9px', borderRadius: 9, textAlign: 'center' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#e2e8f0' }}>{selectedEv.connectors}</div>
              <div style={{ fontSize: 10, color: '#94a3b8' }}>Connectors</div>
            </div>
          </div>
        </div>
      )}

      {selectedEbike && (
        <div style={{ position: 'absolute', bottom: 20, left: 20, width: 270, background: 'rgba(10,16,30,0.93)', backdropFilter: 'blur(12px)', padding: 14, borderRadius: 14, border: '1px solid #10b981' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Bike size={14} color="#34d399" />
              <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#34d399', fontWeight: 700 }}>{selectedEbike.type}</span>
            </div>
            <button onClick={() => setSelectedEbike(null)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}><X size={15} /></button>
          </div>
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>{selectedEbike.name}</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{ flex: 1, background: 'rgba(16,185,129,0.14)', padding: '8px 10px', borderRadius: 9, textAlign: 'center' }}>
              <div style={{ fontSize: 16, fontWeight: 800, color: '#34d399' }}>{selectedEbike.bikes}</div>
              <div style={{ fontSize: 10, color: '#94a3b8' }}>Available</div>
            </div>
            <div style={{ flex: 1, background: 'rgba(30,41,59,0.7)', padding: '8px 10px', borderRadius: 9, textAlign: 'center' }}>
              <div style={{ fontSize: 16, fontWeight: 800, color: '#e2e8f0' }}>{selectedEbike.docks}</div>
              <div style={{ fontSize: 10, color: '#94a3b8' }}>Total Docks</div>
            </div>
          </div>
        </div>
      )}

      {selectedStation && (
        <div style={{ position: 'absolute', bottom: 20, left: 20, width: 295, background: 'rgba(10,16,30,0.93)', backdropFilter: 'blur(12px)', padding: 14, borderRadius: 14, border: '1px solid rgba(56,189,248,0.45)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <TrainFront size={14} color="#38bdf8" />
              <span style={{ fontSize: 13, fontWeight: 700 }}>{selectedStation.name}</span>
            </div>
            <button onClick={() => setSelectedStation(null)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}><X size={15} /></button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[
              { label: 'Inbound · Center City', items: arrivals.inbound, accent: '#38bdf8' },
              { label: 'Outbound · Away', items: arrivals.outbound, accent: '#c084fc' },
            ].map((section) => (
              <div key={section.label}>
                <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: section.accent, marginBottom: 6, fontWeight: 700 }}>
                  {section.label}
                </div>
                {section.items.length === 0 ? (
                  <div style={{ fontSize: 11, color: '#64748b', padding: '4px 2px' }}>No active vehicles</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {section.items.map((a) => (
                      <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(30,41,59,0.6)', padding: '7px 9px', borderRadius: 9, borderLeft: `3px solid ${a.color}` }}>
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 600 }}>{a.title}</div>
                          <div style={{ fontSize: 11, color: '#94a3b8' }}>To {a.dest}</div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: 12, fontWeight: 700, color: '#38bdf8' }}>~{a.etaMin} min</div>
                          <div style={{ fontSize: 10, color: a.late >= 6 ? '#f87171' : a.late >= 1 ? '#fbbf24' : '#34d399' }}>{a.delayLabel}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PhilwayMap />
    </ErrorBoundary>
  );
}
