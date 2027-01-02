import { useEffect, useRef, useState } from 'react';
import { Map as LibreMap, NavigationControl, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { SEPTA_CORRIDORS, STATIONS } from '../data/septaLines';
import { CAMERA_MODES, getCameraPreset, attachGestureRelease } from '../lib/cameraRig';
import NetworkDiagram from './NetworkDiagram';

setWorkerUrl(workerUrl);

const MAP_STYLE = 'https://tiles.openfreemap.org/styles/dark';
const CENTER = [-75.1636, 39.949];
const BOUNDS = [[-75.209, 39.900], [-75.129, 39.984]];
const OVERVIEW_PADDING = { top: 145, bottom: 70, left: 40, right: 40 };
const collection = (features = []) => ({ type: 'FeatureCollection', features });
const feature = (geometry, properties) => ({ type: 'Feature', geometry, properties });
const routeData = (filter) => collection(SEPTA_CORRIDORS
  .filter((c) => filter === 'ALL' || c.group === filter)
  .map((c) => feature({ type: 'LineString', coordinates: c.coords }, { id: c.id, color: c.color })));

function carPolygon([lng, lat], bearingDeg) {
  const rad = bearingDeg * Math.PI / 180;
  const mPerDegLng = 111320 * Math.cos(lat * Math.PI / 180);
  const corners = [[-4, 28], [4, 28], [4, -28], [-4, -28], [-4, 28]];
  return [corners.map(([x, y]) => [
    lng + (x * Math.cos(rad) + y * Math.sin(rad)) / mPerDegLng,
    lat + (-x * Math.sin(rad) + y * Math.cos(rad)) / 111320,
  ])];
}

function addNetworkLayers(map) {
  const labelLayer = map.getStyle().layers?.find((l) => l.type === 'symbol' && l.layout?.['text-field'])?.id;
  if (map.getSource('openmaptiles')) {
    try {
      map.addLayer({
        id: 'pw-buildings', type: 'fill-extrusion', source: 'openmaptiles',
        'source-layer': 'building', minzoom: 13.5,
        paint: {
          'fill-extrusion-color': '#24333c',
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], ['get', 'height'], 10],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': 0.55,
        },
      }, labelLayer);
    } catch (err) { console.warn('Optional 3D buildings unavailable', err); }
  }
  const add = (id, data) => map.addSource(id, { type: 'geojson', data });
  add('pw-routes', routeData('ALL'));
  add('pw-stations', collection(STATIONS.map((st) => feature({ type: 'Point', coordinates: st.coords }, { id: st.id }))));
  add('pw-trails', collection());
  add('pw-cars', collection());
  add('pw-vehicles', collection());
  const layer = (id, type, source, paint, layout) => map.addLayer({ id, type, source, paint, ...(layout ? { layout } : {}) });
  const rounded = { 'line-join': 'round', 'line-cap': 'round' };
  layer('pw-route-glow', 'line', 'pw-routes', { 'line-color': ['get', 'color'], 'line-width': 10, 'line-opacity': .15, 'line-blur': 3 }, rounded);
  layer('pw-route-lines', 'line', 'pw-routes', { 'line-color': ['get', 'color'], 'line-width': 3, 'line-opacity': .92 }, rounded);
  layer('pw-station-points', 'circle', 'pw-stations', { 'circle-radius': 4, 'circle-color': '#13202b', 'circle-stroke-color': '#c9dae2', 'circle-stroke-width': 1.5 });
  layer('pw-trail-lines', 'line', 'pw-trails', { 'line-color': ['get', 'color'], 'line-width': 5, 'line-opacity': .4 }, rounded);
  layer('pw-car-extrusions', 'fill-extrusion', 'pw-cars', {
    'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-height': 7,
    'fill-extrusion-base': 1, 'fill-extrusion-opacity': .92,
  });
  layer('pw-vehicle-halos', 'circle', 'pw-vehicles', {
    'circle-radius': ['case', ['get', 'selected'], 15, 10],
    'circle-color': ['get', 'color'], 'circle-opacity': .23,
  });
  layer('pw-vehicle-points', 'circle', 'pw-vehicles', {
    'circle-radius': ['case', ['get', 'selected'], 7.5, 5.5],
    'circle-color': ['get', 'color'], 'circle-stroke-color': '#f8fafc', 'circle-stroke-width': 1.8,
  });
}

function updateVehicles(map, snapshot, filter, selectedId) {
  const visible = snapshot.filter((t) => filter === 'ALL' || t.group === filter);
  map.getSource('pw-trails')?.setData(collection(visible.filter((t) => t.trail.length > 1)
    .map((t) => feature({ type: 'LineString', coordinates: t.trail }, { color: t.color }))));
  map.getSource('pw-cars')?.setData(collection(visible
    .map((t) => feature({ type: 'Polygon', coordinates: carPolygon(t.coords, t.bearing) }, { color: t.color }))));
  map.getSource('pw-vehicles')?.setData(collection(visible
    .map((t) => feature({ type: 'Point', coordinates: t.coords }, { id: t.id, color: t.color, selected: t.id === selectedId }))));
}

export default function MapView({
  snapshot, filter, selectedId, followId, cameraMode, jumpTarget,
  renderer, status, onSelectTrain, onReleaseFollow, onStatus,
}) {
  const mapContainer = useRef(null);
  const mapRef = useRef(null);
  const readyRef = useRef(false);
  const current = useRef({ snapshot, filter, selectedId, followId, cameraMode, jumpTarget });
  const lastFollowTick = useRef(-Infinity);
  const followedCamera = useRef('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => { current.current = { snapshot, filter, selectedId, followId, cameraMode, jumpTarget }; },
    [snapshot, filter, selectedId, followId, cameraMode, jumpTarget]);

  useEffect(() => {
    if (renderer !== 'map') return;
    const container = mapContainer.current;
    if (!container) return;
    let map;
    let alive = true;
    let timer;
    let detachGestures = () => {};
    let resizeObserver;
    let canvas;
    const updateStatus = (value) => { if (alive) onStatus(value); };
    const fail = (err) => {
      if (!alive) return;
      console.warn('PhilWay map unavailable:', err);
      readyRef.current = false;
      clearTimeout(timer);
      updateStatus('fallback');
    };
    updateStatus('loading');
    try {
      map = new LibreMap({
        container, style: MAP_STYLE, center: CENTER, zoom: 12.4,
        pitch: 34, bearing: -12, maxPitch: 65,
        attributionControl: { compact: true },
      });
      mapRef.current = map;
      map.addControl(new NavigationControl({ showCompass: true }), 'bottom-right');
      canvas = map.getCanvas();
      canvas.addEventListener('webglcontextlost', onContextLost);
      function onContextLost(event) { event.preventDefault(); fail('WebGL context lost'); }
      detachGestures = attachGestureRelease(map, onReleaseFollow);
      resizeObserver = new ResizeObserver(() => { if (alive) map.resize(); });
      resizeObserver.observe(container);

      timer = setTimeout(() => fail('Map style or worker timed out'), 12000);
      map.on('error', (event) => {
        console.warn('PhilWay map:', event.error?.message ?? event);
        if (!readyRef.current && /worker|webgl|style|failed to fetch|load failed/i.test(event.error?.message ?? '')) fail(event.error);
      });
      map.on('load', () => {
        if (!alive) return;
        try {
          addNetworkLayers(map);
          const state = current.current;
          map.getSource('pw-routes').setData(routeData(state.filter));
          updateVehicles(map, state.snapshot, state.filter, state.selectedId);
          map.on('click', 'pw-vehicle-points', (event) => {
            const id = event.features?.[0]?.properties?.id;
            if (id) onSelectTrain(id);
          });
          map.on('mouseenter', 'pw-vehicle-points', () => { map.getCanvas().style.cursor = 'pointer'; });
          map.on('mouseleave', 'pw-vehicle-points', () => { map.getCanvas().style.cursor = ''; });
          map.resize();
          map.fitBounds(BOUNDS, { padding: OVERVIEW_PADDING, pitch: 34, bearing: -12, duration: 0 });
          readyRef.current = true;
          followedCamera.current = '';
          lastFollowTick.current = -Infinity;
          clearTimeout(timer);
          updateStatus('ready');
        } catch (err) { fail(err); }
      });
      return () => {
        alive = false; readyRef.current = false; clearTimeout(timer);
        detachGestures(); resizeObserver?.disconnect();
        canvas?.removeEventListener('webglcontextlost', onContextLost);
        map.remove(); mapRef.current = null;
      };
    } catch (err) {
      fail(err);
      return () => {
        alive = false; readyRef.current = false; clearTimeout(timer);
        detachGestures(); resizeObserver?.disconnect();
        map?.remove(); mapRef.current = null;
      };
    }
  }, [renderer, attempt, onReleaseFollow, onSelectTrain, onStatus]);

  useEffect(() => {
    if (status !== 'ready' || !readyRef.current) return;
    const map = mapRef.current;
    map.getSource('pw-routes')?.setData(routeData(filter));
  }, [filter, status]);

  useEffect(() => {
    if (status !== 'ready' || !readyRef.current) return;
    const map = mapRef.current;
    updateVehicles(map, snapshot, filter, selectedId);
    const key = followId && cameraMode !== CAMERA_MODES.FREE ? followId + ':' + cameraMode : '';
    if (!key) { followedCamera.current = ''; return; }
    const target = snapshot.find((train) => train.id === followId);
    const preset = target && getCameraPreset(cameraMode, target.bearing);
    if (!preset) return;
    const now = performance.now();
    const changed = key !== followedCamera.current;
    if (!changed && (now - lastFollowTick.current < 250 || map.isMoving())) return;
    followedCamera.current = key;
    lastFollowTick.current = now;
    map.easeTo({ center: target.coords, ...preset, duration: changed ? 650 : 180 });
  }, [snapshot, filter, selectedId, followId, cameraMode, status]);

  useEffect(() => {
    if (!jumpTarget || status !== 'ready' || !readyRef.current) return;
    const map = mapRef.current;
    if (jumpTarget.id === 'overview') {
      map.fitBounds(BOUNDS, { padding: OVERVIEW_PADDING, pitch: 34, bearing: -12, duration: 650 });
    } else {
      map.flyTo({ center: jumpTarget.coords, zoom: 15, pitch: 38, bearing: -12, duration: 650 });
    }
  }, [jumpTarget, status]);

  const streetVisible = renderer === 'map' && status === 'ready';
  return <div className="pw-map-surface">
    <div ref={mapContainer} className={'pw-street-map' + (streetVisible ? ' is-visible' : '')} aria-hidden={!streetVisible} inert={!streetVisible} />
    {!streetVisible && <NetworkDiagram snapshot={snapshot} filter={filter} selectedId={selectedId}
      stationId={jumpTarget?.id} onSelectTrain={onSelectTrain} />}
    {renderer === 'map' && status !== 'ready' && <div className="pw-map-notice" role="status">
      {status === 'loading' ? 'Loading street map · network diagram showing' : 'Street map unavailable · showing network diagram'}
      {status === 'fallback' && <button onClick={() => { onStatus('loading'); setAttempt((n) => n + 1); }}>Retry</button>}
    </div>}
  </div>;
}
