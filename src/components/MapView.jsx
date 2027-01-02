import { useEffect, useRef } from 'react';
import { Map, NavigationControl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { SEPTA_CORRIDORS, INITIAL_TRAINS } from '../data/septaLines';
import { createSimEngine } from '../lib/simEngine';
import { CAMERA_MODES, getCameraPreset, attachGestureRelease } from '../lib/cameraRig';

const MAP_STYLE = 'https://tiles.openfreemap.org/styles/dark';

function makeCarPolygon([lng, lat], bearingDeg, lengthM = 64, widthM = 16) {
  const rad = (bearingDeg * Math.PI) / 180;
  const sin = Math.sin(rad);
  const cos = Math.cos(rad);
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos((lat * Math.PI) / 180);

  const halfL = lengthM / 2;
  const halfW = widthM / 2;

  const corners = [
    [-halfW, halfL],
    [halfW, halfL],
    [halfW, -halfL],
    [-halfW, -halfL],
    [-halfW, halfL],
  ];

  return [
    corners.map(([x, y]) => {
      const rx = x * cos + y * sin;
      const ry = -x * sin + y * cos;
      return [lng + rx / mPerDegLng, lat + ry / mPerDegLat];
    }),
  ];
}

export default function MapView({
  activeFilter = 'ALL',
  followId = null,
  cameraMode = CAMERA_MODES.FREE,
  speedMultiplier = 1,
  paused = false,
  onSelectTrain,
  onReleaseFollow,
  jumpTarget = null,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const engineRef = useRef(null);
  const filterRef = useRef(activeFilter);
  const followRef = useRef(followId);
  const cameraModeRef = useRef(cameraMode);
  const lastFollowTickRef = useRef(0);

  useEffect(() => {
    filterRef.current = activeFilter;
  }, [activeFilter]);

  useEffect(() => {
    followRef.current = followId;
  }, [followId]);

  useEffect(() => {
    cameraModeRef.current = cameraMode;
  }, [cameraMode]);

  useEffect(() => {
    engineRef.current?.setSpeedMultiplier(speedMultiplier);
  }, [speedMultiplier]);

  useEffect(() => {
    engineRef.current?.setPaused(paused);
  }, [paused]);

  useEffect(() => {
    if (!jumpTarget || !mapRef.current) return;
    mapRef.current.flyTo({
      center: jumpTarget.coords,
      zoom: jumpTarget.zoom ?? 14.8,
      pitch: jumpTarget.pitch ?? 44,
      bearing: jumpTarget.bearing ?? -18,
      duration: 750,
    });
  }, [jumpTarget]);

  useEffect(() => {
    if (!containerRef.current) return undefined;

    const map = new Map({
      container: containerRef.current,
      style: MAP_STYLE,
      center: [-75.1636, 39.9526], // City Hall
      zoom: 13.8,
      pitch: 44,
      bearing: -18,
      antialias: true,
    });
    mapRef.current = map;

    map.addControl(new NavigationControl({ showCompass: true }), 'bottom-right');

    const canvas = map.getCanvas();
    const onContextLost = (e) => {
      e.preventDefault();
      engineRef.current?.stop();
    };
    const onContextRestored = () => {
      engineRef.current?.start();
    };
    canvas.addEventListener('webglcontextlost', onContextLost, false);
    canvas.addEventListener('webglcontextrestored', onContextRestored, false);

    const detachGestures = attachGestureRelease(map, () => {
      followRef.current = null;
      onReleaseFollow?.();
    });

    map.on('error', (err) => { console.warn('PhilWay map error:', err?.error?.message || err); });

    map.on('load', () => {
      requestAnimationFrame(() => {
        map.resize();
        console.log('PhilWay layers:', {
          corridorsSrc: !!map.getSource('philway-corridors'),
          corridorsLayer: !!map.getLayer('philway-corridors-line'),
          trainsSrc: !!map.getSource('philway-trains'),
          dotsLayer: !!map.getLayer('philway-train-dots'),
        });
      });
      const layers = map.getStyle().layers || [];
      const labelLayerId = layers.find((l) => l.type === 'symbol' && l.layout?.['text-field'])?.id;

      // Subtle dark 3D buildings so trains pop clearly
      if (map.getSource('openmaptiles')) {
        map.addLayer(
          {
            id: 'philway-buildings-3d',
            source: 'openmaptiles',
            'source-layer': 'building',
            type: 'fill-extrusion',
            minzoom: 13,
            paint: {
              'fill-extrusion-color': '#111827',
              'fill-extrusion-height': ['coalesce', ['get', 'render_height'], ['get', 'height'], 12],
              'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
              'fill-extrusion-opacity': 0.55,
            },
          },
          labelLayerId
        );
      }

      // Corridor tracks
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
        id: 'philway-corridors-glow',
        type: 'line',
        source: 'philway-corridors',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 8,
          'line-opacity': 0.18,
          'line-blur': 4,
        },
      });

      const corridorGeoJson = {
        type: 'FeatureCollection',
        features: SEPTA_CORRIDORS.map((c) => ({
          type: 'Feature',
          properties: { id: c.id, group: c.group, color: c.color },
          geometry: { type: 'LineString', coordinates: c.coordinates },
        })),
      };
      map.getSource('philway-corridors')?.setData(corridorGeoJson);

      map.addLayer({
        id: 'philway-corridors-line',
        type: 'line',
        source: 'philway-corridors',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 3,
          'line-opacity': 0.9,
        },
      });

      // Train trails
      map.addSource('philway-trails', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'philway-trails-line',
        type: 'line',
        source: 'philway-trails',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 4,
          'line-opacity': 0.65,
        },
      });

      // 3D train consists (GeoJSON fill-extrusion)
      map.addSource('philway-trains', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'philway-trains-3d',
        type: 'fill-extrusion',
        source: 'philway-trains',
        paint: {
          'fill-extrusion-color': ['get', 'color'],
          'fill-extrusion-height': 18,
          'fill-extrusion-base': 2,
          'fill-extrusion-opacity': 0.96,
        },
      });

      // Bright roof markers so trains are unmistakable from any zoom
      map.addSource('philway-train-points', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'philway-train-dots',
        type: 'circle',
        source: 'philway-train-points',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 5, 15, 9],
          'circle-color': ['get', 'color'],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
        },
      });

      map.on('click', 'philway-train-dots', (e) => {
        const feat = e.features?.[0];
        if (!feat) return;
        const p = feat.properties;
        onSelectTrain?.({
          id: p.id,
          line: p.line,
          group: p.group,
          label: p.label,
          color: p.color,
          dest: p.dest,
          nextStop: p.nextStop,
          speedMph: Number(p.speedMph),
        });
      });

      map.on('mouseenter', 'philway-train-dots', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'philway-train-dots', () => {
        map.getCanvas().style.cursor = '';
      });

      const engine = createSimEngine({
        trains: INITIAL_TRAINS,
        speedMultiplier,
        onFrame: (snapshot) => {
          const filter = filterRef.current;
          const visible = filter === 'ALL' ? snapshot : snapshot.filter((t) => t.group === filter);

          const trailSrc = map.getSource('philway-trails');
          try {
          const trainSrc = map.getSource('philway-trains');
          const pointSrc = map.getSource('philway-train-points');
          if (!trailSrc || !trainSrc || !pointSrc) return;

          trailSrc.setData({
            type: 'FeatureCollection',
            features: visible
              .filter((t) => t.trail.length > 1)
              .map((t) => ({
                type: 'Feature',
                properties: { color: t.color },
                geometry: { type: 'LineString', coordinates: t.trail },
              })),
          });

          trainSrc.setData({
            type: 'FeatureCollection',
            features: visible.map((t) => ({
              type: 'Feature',
              properties: { id: t.id, color: t.color },
              geometry: {
                type: 'Polygon',
                coordinates: makeCarPolygon(t.coords, t.bearing),
              },
            })),
          });

          pointSrc.setData({
            type: 'FeatureCollection',
            features: visible.map((t) => ({
              type: 'Feature',
              properties: {
                id: t.id,
                line: t.line,
                group: t.group,
                label: t.label,
                color: t.color,
                dest: t.dest,
                nextStop: t.nextStop,
                speedMph: t.speedMph,
              },
              geometry: { type: 'Point', coordinates: t.coords },
            })),
          });

          const fId = followRef.current;
          const mode = cameraModeRef.current;
          if (fId && mode !== CAMERA_MODES.FREE && !map.isMoving()) {
            const now = performance.now();
            if (now - lastFollowTickRef.current > 180) {
              const target = snapshot.find((t) => t.id === fId);
              const preset = target ? getCameraPreset(mode, target.bearing) : null;
              if (target && preset) {
                lastFollowTickRef.current = now;
                map.easeTo({
                  center: target.coords,
                  bearing: preset.bearing,
                  pitch: preset.pitch,
                  zoom: Math.max(map.getZoom(), preset.zoom),
                  duration: 220,
                });
              }
            }
          }
          } catch (err) {
            console.warn('PhilWay frame error:', err);
          }
        },
      });

      engineRef.current = engine;
      engine.setPaused(paused);
      engine.start();
    });

    return () => {
      detachGestures();
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      engineRef.current?.stop();
      engineRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  return <div ref={containerRef} style={{ width: '100%', height: '100%', background: '#0b1120' }} />;
}
