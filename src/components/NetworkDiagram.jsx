import { useEffect, useRef } from 'react';
import { SEPTA_CORRIDORS, STATIONS } from '../data/septaLines';

const points = SEPTA_CORRIDORS.flatMap((route) => route.coords);
const west = Math.min(...points.map(([lng]) => lng));
const east = Math.max(...points.map(([lng]) => lng));
const south = Math.min(...points.map(([, lat]) => lat));
const north = Math.max(...points.map(([, lat]) => lat));
const lngScale = Math.cos(39.95 * Math.PI / 180);

export default function NetworkDiagram({ snapshot, filter, selectedId, stationId, onSelectTrain }) {
  const canvasRef = useRef(null);
  const sceneRef = useRef({ snapshot, filter, selectedId, stationId });
  const hitRef = useRef([]);
  const drawRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const draw = () => {
      const { width: w, height: h } = canvas.getBoundingClientRect();
      if (!w || !h) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#0c1721';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#182733';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 32) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      for (let y = 0; y < h; y += 32) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
      const availableW = Math.max(80, w - (w < 500 ? 58 : 130));
      const top = w < 500 ? 142 : 154;
      const bottom = 78;
      const availableH = Math.max(80, h - top - bottom);
      const scale = Math.min(availableW / ((east - west) * lngScale), availableH / (north - south));
      const project = ([lng, lat]) => [
        w / 2 + (lng - (west + east) / 2) * lngScale * scale,
        top + availableH / 2 + ((north + south) / 2 - lat) * scale,
      ];
      const s = sceneRef.current;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const route of SEPTA_CORRIDORS) {
        const enabled = s.filter === 'ALL' || route.group === s.filter;
        ctx.globalAlpha = enabled ? 1 : 0.16;
        const trace = () => {
          ctx.beginPath();
          route.coords.forEach((coord, i) => {
            const [x, y] = project(coord);
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          });
        };
        trace(); ctx.lineWidth = 12; ctx.strokeStyle = route.color + '25'; ctx.stroke();
        trace(); ctx.lineWidth = 3; ctx.strokeStyle = route.color; ctx.stroke();
        for (const coord of route.coords) {
          const [x, y] = project(coord);
          ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2);
          ctx.fillStyle = '#0c1721'; ctx.fill(); ctx.lineWidth = 1.8; ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      ctx.font = '600 11px system-ui, sans-serif';
      const labels = s.stationId ? STATIONS.filter((st) => st.id === s.stationId) : STATIONS.filter((st) => ['city-hall','30th-st','temple'].includes(st.id));
      for (const station of labels) {
        const [x, y] = project(station.coords);
        const active = s.stationId === station.id;
        ctx.fillStyle = active ? '#d9ff75' : '#bccbd5';
        if (active) { ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.strokeStyle = '#d9ff75'; ctx.lineWidth = 2; ctx.stroke(); }
        const labelX = Math.max(4, Math.min(x + 9, w - ctx.measureText(station.label).width - 4));
        ctx.strokeStyle = '#0c1721'; ctx.lineWidth = 4; ctx.strokeText(station.label, labelX, y - 9);
        ctx.fillText(station.label, labelX, y - 9);
      }
      const hits = [];
      for (const train of s.snapshot) {
        if (s.filter !== 'ALL' && train.group !== s.filter) continue;
        const [x, y] = project(train.coords);
        const selected = train.id === s.selectedId;
        ctx.beginPath(); ctx.arc(x, y, selected ? 15 : 10, 0, Math.PI * 2);
        ctx.fillStyle = train.color + (selected ? '60' : '25'); ctx.fill();
        ctx.beginPath(); ctx.arc(x, y, selected ? 7 : 5.5, 0, Math.PI * 2);
        ctx.fillStyle = train.color; ctx.fill();
        ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = selected ? 2 : 1.4; ctx.stroke();
        hits.push({ x, y, train });
      }
      hitRef.current = hits;
    };
    drawRef.current = draw;
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    draw();
    return () => { observer.disconnect(); drawRef.current = null; };
  }, []);

  useEffect(() => {
    sceneRef.current = { snapshot, filter, selectedId, stationId };
    drawRef.current?.();
  }, [snapshot, filter, selectedId, stationId]);

  return <canvas ref={canvasRef} className="pw-diagram" aria-label="Approximate network diagram; select trains from the vehicle list or map"
    onClick={(event) => {
      const rect = event.currentTarget.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const nearest = hitRef.current.map((hit) => ({ ...hit, distance: Math.hypot(x - hit.x, y - hit.y) }))
        .filter((hit) => hit.distance <= 22).sort((a, b) => a.distance - b.distance)[0];
      if (nearest) onSelectTrain(nearest.train.id);
    }}
  />;
}
