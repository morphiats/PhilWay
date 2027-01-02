import { useEffect, useRef, useState } from 'react';
import { Map, NavigationControl, config } from 'maplibre-gl';
import { SEPTA_CORRIDORS, INITIAL_TRAINS } from '../data/septaLines';

const BASE_STYLE = {
  version: 8,
  sources: {},
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#0b1120' } }],
};

function pointAlongCoords(coords, progress = 0) {
  if (!Array.isArray(coords) || coords.length === 0) return [-75.1636, 39.9526];
  if (coords.length === 1) return coords[0];
  const clamped = Math.max(0, Math.min(1, progress));
  const scaled = clamped * (coords.length - 1);
  const i = Math.min(coords.length - 2, Math.floor(scaled));
  const t = scaled - i;
  const [x1, y1] = coords[i];
  const [x2, y2] = coords[i + 1];
  return [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t];
}

function getWorkerUrl() {
  try {
    return new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href;
  } catch {
    return undefined;
  }
}

export default function MapView({ activeFilter, filter = 'ALL', jumpTarget, onSelectTrain }) {
  const effectiveFilter = activeFilter ?? filter;
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const [mapError, setMapError] = useState(null);

  useEffect(() => {
    if (!containerRef.current) return undefined;

    const resolvedWorkerUrl = getWorkerUrl();
    if (resolvedWorkerUrl && config) {
      config.WORKER_URL = resolvedWorkerUrl;
    }

    let map;
    try {
      map = new Map({
        container: containerRef.current,
        style: BASE_STYLE,
        center: [-75.1636, 39.9526],
        zoom: 12.2,
        pitch: 0,
        bearing: 0,
      });
    } catch (err) {
      setMapError(err?.message || String(err));
      return undefined;
    }

    mapRef.current = map;
    map.addControl(new NavigationControl({ showCompass: false }), 'bottom-right');

    let seeded = false;
    const seedLayers = () => {
      if (seeded || !map.isStyleLoaded()) return;
      seeded = true;

      map.addSource('philway-corridors', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: SEPTA_CORRIDORS.map((c) => ({
            type: 'Feature',
            properties: { id: c.id, group: c.group, color: c.color },
            geometry: { type: 'LineString', coordinates: c.coords },
          })),
        },
      });
      map.addLayer({
        id: 'philway-corridors-line',
        type: 'line',
        source: 'philway-corridors',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 4,
          'line-opacity': 0.95,
        },
      });

      map.addSource('philway-trains', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: INITIAL_TRAINS.map((t) => ({
            type: 'Feature',
            properties: { id: t.id, group: t.group, color: t.color, label: t.label ?? t.id },
            geometry: { type: 'Point', coordinates: pointAlongCoords(t.coords, t.startProgress) },
          })),
        },
      });
      map.addLayer({
        id: 'philway-trains-dot',
        type: 'circle',
        source: 'philway-trains',
        paint: {
          'circle-radius': 7,
          'circle-color': ['get', 'color'],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
        },
      });

      map.on('click', 'philway-trains-dot', (e) => {
        const feat = e.features?.[0];
        if (feat && onSelectTrain) onSelectTrain(feat.properties);
      });
    };

    map.on('load', seedLayers);
    map.on('styledata', seedLayers);
    map.on('error', (e) => {
      const msg = e?.error?.message || e?.message;
      if (msg) setMapError(msg);
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [onSelectTrain]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const expr = effectiveFilter === 'ALL' ? null : ['==', ['get', 'group'], effectiveFilter];
    if (map.getLayer('philway-corridors-line')) map.setFilter('philway-corridors-line', expr);
    if (map.getLayer('philway-trains-dot')) map.setFilter('philway-trains-dot', expr);
  }, [effectiveFilter]);

  useEffect(() => {
    if (!jumpTarget || !mapRef.current) return;
    mapRef.current.flyTo({ center: jumpTarget.coords, zoom: jumpTarget.zoom ?? 14, duration: 500 });
  }, [jumpTarget]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', minHeight: '100vh' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      {mapError && (
        <div
          style={{
            position: 'fixed',
            bottom: 16,
            left: 16,
            zIndex: 30,
            padding: '8px 12px',
            borderRadius: 8,
            background: 'rgba(127, 29, 29, 0.92)',
            color: '#fecaca',
            fontSize: 12,
          }}
        >
          Map error: {mapError}
        </div>
      )}
    </div>
  );
}
