import { Component, useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Radio, X, Compass, Crosshair, Copy, Check, TrainFront } from 'lucide-react';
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

const TROLLEY_PATHS = [
  [
    [-75.226, 39.958],
    [-75.196, 39.956],
    [-75.182, 39.9557],
    [-75.1636, 39.9526],
  ],
  [
    [-75.219, 39.944],
    [-75.199, 39.951],
    [-75.182, 39.9557],
  ],
];

const CORRIDORS_GEOJSON = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: { line: 'L1', color: '#00c8ff' }, geometry: { type: 'LineString', coordinates: L1_PATH } },
    { type: 'Feature', properties: { line: 'B1', color: '#ff8a00' }, geometry: { type: 'LineString', coordinates: B1_PATH } },
    { type: 'Feature', properties: { line: 'RAIL', color: '#38bdf8' }, geometry: { type: 'LineString', coordinates: PAOLI_PATH } },
    { type: 'Feature', properties: { line: 'RAIL', color: '#38bdf8' }, geometry: { type: 'LineString', coordinates: TRENTON_PATH } },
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

function getDelayStyle(lateMinutes) {
  if (lateMinutes >= 6) return { icon: 'consist-rail-late', color: '#ef4444', label: `${lateMinutes}m late` };
  if (lateMinutes >= 1) return { icon: 'consist-rail-warn', color: '#f59e0b', label: `${lateMinutes}m late` };
  return { icon: 'consist-rail-ok', color: '#10b981', label: 'On time' };
}

function createConsistIconImage(accentHex) {
  const width = 64;
  const height = 168;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.shadowColor = accentHex;
  ctx.shadowBlur = 16;

  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(32, 8);
  ctx.lineTo(46, 34);
  ctx.lineTo(46, 62);
  ctx.lineTo(18, 62);
  ctx.lineTo(18, 34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 14;
  ctx.shadowColor = '#fef08a';
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(32, 24, 5.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowBlur = 8;
  ctx.shadowColor = accentHex;
  [66, 98, 130].forEach((y, i) => {
    ctx.globalAlpha = 1 - i * 0.22;
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(20, y, 24, 26, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accentHex;
    ctx.fillRect(25, y + 6, 14, 5);
  });

  ctx.globalAlpha = 1;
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
  { id: 'v-l1-1', group: 'L1', tag: 'L1', color: '#00c8ff', icon: 'consist-l1', title: 'L1 Eastbound #101', dest: 'Frankford TC', nextstop: '8th & Market', path: L1_PATH, progress: 0.12, speed: 0.00055, dir: 1 },
  { id: 'v-l1-2', group: 'L1', tag: 'L1', color: '#00c8ff', icon: 'consist-l1', title: 'L1 Express #105', dest: 'Frankford TC', nextstop: '15th St', path: L1_PATH, progress: 0.48, speed: 0.00062, dir: 1 },
  { id: 'v-l1-3', group: 'L1', tag: 'L1', color: '#00c8ff', icon: 'consist-l1', title: 'L1 Westbound #102', dest: '69th St TC', nextstop: '30th St Station', path: L1_PATH, progress: 0.78, speed: 0.00052, dir: -1 },
  { id: 'v-b1-1', group: 'B1', tag: 'B1', color: '#ff8a00', icon: 'consist-b1', title: 'B1 Northbound #201', dest: 'Fern Rock TC', nextstop: 'Temple Univ.', path: B1_PATH, progress: 0.18, speed: 0.00058, dir: 1 },
  { id: 'v-b1-2', group: 'B1', tag: 'B1', color: '#ff8a00', icon: 'consist-b1', title: 'B1 Local #203', dest: 'Fern Rock TC', nextstop: 'City Hall', path: B1_PATH, progress: 0.54, speed: 0.0005, dir: 1 },
  { id: 'v-b1-3', group: 'B1', tag: 'B1', color: '#ff8a00', icon: 'consist-b1', title: 'B1 Southbound #202', dest: 'NRG Station', nextstop: 'Walnut-Locust', path: B1_PATH, progress: 0.86, speed: 0.00054, dir: -1 },
  { id: 'v-paoli-1', group: 'RAIL', tag: 'PAO', color: '#10b981', icon: 'consist-rail-ok', title: 'Paoli/Thorndale #521', dest: 'Suburban Sta.', nextstop: '30th St Station', path: PAOLI_PATH, progress: 0.22, speed: 0.00048, dir: 1 },
  { id: 'v-paoli-2', group: 'RAIL', tag: 'PAO', color: '#10b981', icon: 'consist-rail-ok', title: 'Paoli/Thorndale #524', dest: 'Thorndale', nextstop: 'Overbrook', path: PAOLI_PATH, progress: 0.74, speed: 0.00046, dir: -1 },
  { id: 'v-trenton-1', group: 'RAIL', tag: 'TRE', color: '#10b981', icon: 'consist-rail-ok', title: 'Trenton Line #712', dest: 'Trenton TC', nextstop: 'North Broad', path: TRENTON_PATH, progress: 0.15, speed: 0.00044, dir: 1 },
  { id: 'v-trenton-2', group: 'RAIL', tag: 'TRE', color: '#10b981', icon: 'consist-rail-ok', title: 'Trenton Line #719', dest: 'Suburban Sta.', nextstop: 'Temple Univ.', path: TRENTON_PATH, progress: 0.82, speed: 0.00047, dir: -1 },
];

function PhilwayMap() {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const latestVehiclesRef = useRef([]);
  const [selected, setSelected] = useState(null);
  const [selectedStation, setSelectedStation] = useState(null);
  const [arrivals, setArrivals] = useState([]);
  const [followId, setFollowId] = useState(null);
  const followRef = useRef(null);
  const [filter, setFilter] = useState('ALL');
  const filterRef = useRef('ALL');
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState({ mode: 'virtual', count: VIRTUAL_FLEET.length });

  useEffect(() => {
    filterRef.current = filter;
  }, [filter]);

  useEffect(() => {
    followRef.current = followId;
  }, [followId]);

  const computeArrivals = (station) => {
    const list = latestVehiclesRef.current
      .map((v) => {
        const distKm = haversineKm(station.coords, v.coords);
        const speedKmh = v.group === 'RAIL' ? 45 : 28;
        const etaMin = Math.max(1, Math.round((distKm / speedKmh) * 60));
        return { ...v, distKm, etaMin };
      })
      .sort((a, b) => a.distKm - b.distKm)
      .slice(0, 3);
    setArrivals(list);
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
      const vehicleSrc = map.getSource('septa-vehicles');
      const trailSrc = map.getSource('septa-trails');
      let followedTarget = null;
      const snapshot = [];

      if (vehicleSrc && trailSrc) {
        const vehicleFeatures = [];
        const trailFeatures = [];

        fleet.forEach((vt) => {
          vt.progress += vt.speed * vt.dir;
          if (vt.progress >= 1) { vt.progress = 1; vt.dir = -1; }
          if (vt.progress <= 0) { vt.progress = 0; vt.dir = 1; }

          const sampled = samplePath(vt.path, vt.progress);
          const bearing = vt.dir === 1 ? sampled.bearing : (sampled.bearing + 180) % 360;

          vt.trail.push(sampled.coords);
          if (vt.trail.length > 26) vt.trail.shift();

          snapshot.push({
            id: vt.id,
            group: vt.group,
            tag: vt.tag,
            color: vt.color,
            title: vt.title,
            dest: vt.dest,
            late: 0,
            delayLabel: 'On time',
            coords: sampled.coords,
          });

          if (followRef.current === vt.id) {
            followedTarget = { coords: sampled.coords, bearing };
          }

          if (activeFilter !== 'ALL' && activeFilter !== vt.group) return;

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
              id: vt.id,
              group: vt.group,
              tag: vt.tag,
              color: vt.color,
              icon: vt.icon,
              type: `${vt.group} Consist (Virtual)`,
              title: vt.title,
              dest: vt.dest,
              nextstop: vt.nextstop,
              late: 0,
              delayLabel: 'On time',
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
            id: v.meta.id,
            group: v.meta.group,
            tag: v.meta.tag,
            color: v.meta.color,
            title: v.meta.title,
            dest: v.meta.dest,
            late: v.meta.late,
            delayLabel: v.meta.delayLabel,
            coords: [...v.current],
          });

          if (followRef.current === v.meta.id) {
            followedTarget = { coords: v.current, bearing: v.bearing };
          }

          if (activeFilter !== 'ALL' && activeFilter !== 'RAIL') return;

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

        const trolleySrc = map.getSource('septa-trolleys');
        if (trolleySrc) {
          const showTrolleys = activeFilter === 'ALL' || activeFilter === 'TROLLEY';
          const trolleyFeatures = showTrolleys
            ? TROLLEY_PATHS.map((path, idx) => {
                const offset = (frameCount * 0.00055 + idx * 0.45) % 1;
                const sampled = samplePath(path, offset);
                return {
                  type: 'Feature',
                  geometry: { type: 'Point', coordinates: sampled.coords },
                  properties: { bearing: sampled.bearing, tag: 'TRL' },
                };
              })
            : [];
          trolleySrc.setData({ type: 'FeatureCollection', features: trolleyFeatures });
        }

        vehicleSrc.setData({ type: 'FeatureCollection', features: vehicleFeatures });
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
            tag: t.line || 'RAIL',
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
      map.addImage('consist-l1', createConsistIconImage('#00c8ff'), { pixelRatio: 2 });
      map.addImage('consist-b1', createConsistIconImage('#ff8a00'), { pixelRatio: 2 });
      map.addImage('consist-rail-ok', createConsistIconImage('#10b981'), { pixelRatio: 2 });
      map.addImage('consist-rail-warn', createConsistIconImage('#f59e0b'), { pixelRatio: 2 });
      map.addImage('consist-rail-late', createConsistIconImage('#ef4444'), { pixelRatio: 2 });
      map.addImage('trolley-car', createConsistIconImage('#22c55e'), { pixelRatio: 2 });

      const layers = map.getStyle().layers || [];
      let labelLayerId;
      for (const layer of layers) {
        if (layer.type === 'symbol' && layer.layout?.['text-field'] && !labelLayerId) labelLayerId = layer.id;
        try {
          if (layer.id.includes('background')) map.setPaintProperty(layer.id, 'background-color', '#050912');
          else if (layer.type === 'fill' && layer.id.includes('water')) map.setPaintProperty(layer.id, 'fill-color', '#092b47');
          else if (layer.type === 'line' && (layer.id.includes('road') || layer.id.includes('street'))) map.setPaintProperty(layer.id, 'line-color', '#1e2f47');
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

      map.addSource('septa-corridors', { type: 'geojson', data: CORRIDORS_GEOJSON });
      map.addLayer({ id: 'septa-corridors-line', type: 'line', source: 'septa-corridors', paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-opacity': 0.45 } });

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

      map.addSource('septa-trolleys', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'septa-trolleys-icons',
        type: 'symbol',
        source: 'septa-trolleys',
        minzoom: 13.5,
        layout: {
          'icon-image': 'trolley-car',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 13.5, 0.42, 15.5, 0.8],
          'icon-rotate': ['get', 'bearing'],
          'icon-rotation-alignment': 'map',
          'icon-allow-overlap': true,
        },
      });

      map.addSource('septa-vehicles', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'septa-vehicles-icons',
        type: 'symbol',
        source: 'septa-vehicles',
        layout: {
          'icon-image': ['get', 'icon'],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.42, 13, 0.75, 15, 1.15],
          'icon-rotate': ['get', 'bearing'],
          'icon-rotation-alignment': 'map',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });
      map.addLayer({
        id: 'septa-vehicles-tag',
        type: 'symbol',
        source: 'septa-vehicles',
        minzoom: 13.5,
        layout: { 'text-field': ['get', 'tag'], 'text-size': 11, 'text-offset': [0, -3.4], 'text-allow-overlap': true },
        paint: { 'text-color': '#ffffff', 'text-halo-color': '#050912', 'text-halo-width': 2 },
      });

      map.on('click', 'septa-vehicles-icons', (e) => {
        const feat = e.features?.[0];
        if (!feat) return;
        setSelectedStation(null);
        map.easeTo({ center: feat.geometry.coordinates, zoom: 15.2, duration: 600 });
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

  const copyViewLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const isFollowing = selected && followId === selected.id;

  return (
    <div style={{ width: '100%', height: '100vh', position: 'relative', overflow: 'hidden', background: '#050912', color: '#f8fafc', fontFamily: 'system-ui, sans-serif' }}>
      <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />

      <div style={{ position: 'absolute', top: 14, left: 14, right: 14, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between', pointerEvents: 'none' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <div style={{ pointerEvents: 'auto', display: 'flex', gap: 8, alignItems: 'center', background: 'rgba(10,16,30,0.88)', backdropFilter: 'blur(10px)', padding: '8px 12px', borderRadius: 12, border: '1px solid rgba(148,163,184,0.2)' }}>
            <Compass size={16} color="#38bdf8" />
            <strong style={{ fontSize: 13, letterSpacing: '0.04em' }}>PhilWay</strong>
            <span style={{ fontSize: 11, padding: '2px 7px', borderRadius: 99, background: 'rgba(56,189,248,0.2)', color: '#38bdf8', display: 'flex', alignItems: 'center', gap: 4 }}>
              <Radio size={11} />
              {status.mode.toUpperCase()} · {status.count}
            </span>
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

          <div style={{ pointerEvents: 'auto', display: 'flex', gap: 4, background: 'rgba(10,16,30,0.86)', padding: 3, borderRadius: 99, border: '1px solid rgba(148,163,184,0.2)' }}>
            {['ALL', 'L1', 'B1', 'RAIL', 'TROLLEY'].map((g) => (
              <button
                key={g}
                onClick={() => setFilter(g)}
                style={{
                  background: filter === g ? '#0284c7' : 'transparent',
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
        </div>

        <button
          onClick={copyViewLink}
          title="Copy shareable view link"
          style={{ pointerEvents: 'auto', display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(10,16,30,0.88)', color: '#e2e8f0', border: '1px solid rgba(148,163,184,0.25)', padding: '8px 12px', borderRadius: 10, cursor: 'pointer', fontSize: 12 }}
        >
          {copied ? <Check size={14} color="#34d399" /> : <Copy size={14} />}
          {copied ? 'Copied' : 'Copy Link'}
        </button>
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
          <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#94a3b8', marginBottom: 8 }}>Nearest Arrivals (Est.)</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {arrivals.map((a) => (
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
