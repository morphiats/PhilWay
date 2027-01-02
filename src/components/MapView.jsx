import { useEffect, useRef } from 'react';
import { Map, NavigationControl } from 'maplibre-gl';
import { SEPTA_CORRIDORS, INITIAL_TRAINS } from '../data/septaLines';

const BASE_STYLE = {
  version: 8,
  sources: {},
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#0b1120' } }],
};

export default function MapView({ filter = 'ALL', jumpTarget, onSelectTrain }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return undefined;

    const map = new Map({
      container: containerRef.current,
      style: BASE_STYLE,
      center: [-75.1636, 39.9526],
      zoom: 12.6,
      pitch: 0,
      bearing: 0,
    });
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
            geometry: { type: 'Point', coordinates: t.coords ?? t.position ?? [-75.1636, 39.9526] },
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

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [onSelectTrain]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const expr = filter === 'ALL' ? null : ['==', ['get', 'group'], filter];
    if (map.getLayer('philway-corridors-line')) map.setFilter('philway-corridors-line', expr);
    if (map.getLayer('philway-trains-dot')) map.setFilter('philway-trains-dot', expr);
  }, [filter]);

  useEffect(() => {
    if (!jumpTarget || !mapRef.current) return;
    mapRef.current.flyTo({ center: jumpTarget.coords, zoom: jumpTarget.zoom ?? 14, duration: 500 });
  }, [jumpTarget]);

  return <div ref={containerRef} style={{ width: '100%', height: '100%', minHeight: '100vh' }} />;
}
