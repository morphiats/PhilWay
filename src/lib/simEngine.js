function haversineMeters(a, b) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function bearingDeg(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const toDeg = (r) => (r * 180) / Math.PI;
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const dLng = toRad(b[0] - a[0]);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function buildPolylineIndex(coords) {
  const cumMeters = [0];
  let totalMeters = 0;
  for (let i = 1; i < coords.length; i++) {
    totalMeters += haversineMeters(coords[i - 1], coords[i]);
    cumMeters.push(totalMeters);
  }
  return { coords, cumMeters, totalMeters: Math.max(totalMeters, 1) };
}

export function samplePolyline(index, progress) {
  const { coords, cumMeters, totalMeters } = index;
  const clamped = Math.max(0, Math.min(1, progress));
  const target = clamped * totalMeters;

  let i = 1;
  while (i < cumMeters.length - 1 && cumMeters[i] < target) i++;

  const segStart = cumMeters[i - 1];
  const segEnd = cumMeters[i];
  const t = segEnd > segStart ? (target - segStart) / (segEnd - segStart) : 0;

  const a = coords[i - 1];
  const b = coords[i];
  const lng = a[0] + (b[0] - a[0]) * t;
  const lat = a[1] + (b[1] - a[1]) * t;
  const bearing = bearingDeg(a, b);
  return { coords: [lng, lat], bearing };
}

function snapshotTrain(tr) {
  const sampled = samplePolyline(tr.index, tr.progress);
  const distance = tr.progress * tr.index.totalMeters;
  const positions = tr.index.cumMeters;
  let nextIndex;
  if (tr.dir === 1) {
    nextIndex = positions.findIndex((d) => d > distance + 0.01);
    if (nextIndex === -1) nextIndex = positions.length - 1;
  } else {
    nextIndex = 0;
    for (let i = positions.length - 1; i >= 0; i--) {
      if (positions[i] < distance - 0.01) { nextIndex = i; break; }
    }
  }
  return {
    id: tr.id, line: tr.line, group: tr.group, label: tr.label, color: tr.color,
    dest: tr.stops?.[tr.dir === 1 ? positions.length - 1 : 0] ?? tr.dest,
    nextStop: tr.stops?.[nextIndex] ?? tr.nextStop,
    speedMph: tr.speedMph, progress: tr.progress,
    bearing: tr.dir === 1 ? sampled.bearing : (sampled.bearing + 180) % 360,
    coords: sampled.coords,
    trail: tr.trail.slice(),
  };
}

function makeState(trains) {
  return trains.map((t) => ({
    ...t, index: buildPolylineIndex(t.coords), progress: t.startProgress ?? 0,
    dir: t.dir ?? 1, trail: [],
  }));
}

export function initialSnapshot(trains) {
  return makeState(trains).map(snapshotTrain);
}

// The simulation is independent of MapLibre so a renderer failure cannot stop it.
export function createSimEngine({ trains, onFrame, speedMultiplier = 1 }) {
  let rafId = null;
  let lastTime = null;
  let lastEmit = -Infinity;
  let lastTrail = -Infinity;
  let paused = false;
  let multiplier = speedMultiplier;
  let running = false;
  const state = makeState(trains);
  const emit = () => onFrame(state.map(snapshotTrain));

  function step(now) {
    if (!running) return;
    const dtSec = lastTime === null ? 0 : Math.max(0, Math.min(0.1, (now - lastTime) / 1000));
    lastTime = now;
    if (!paused) {
      for (const tr of state) {
        const metersPerSec = (tr.speedMph ?? 32) * 0.44704 * multiplier;
        tr.progress += metersPerSec * dtSec * tr.dir / tr.index.totalMeters;
        if (tr.progress >= 1) {
          tr.progress = 1; tr.dir = -1; tr.trail = [];
        } else if (tr.progress <= 0) {
          tr.progress = 0; tr.dir = 1; tr.trail = [];
        }
        if (now - lastTrail >= 200) {
          tr.trail.push(samplePolyline(tr.index, tr.progress).coords);
          if (tr.trail.length > 20) tr.trail.shift();
        }
      }
      if (now - lastTrail >= 200) lastTrail = now;
      if (now - lastEmit >= 50) { lastEmit = now; emit(); }
    }
    if (running) rafId = requestAnimationFrame(step);
  }

  return {
    start() {
      if (running) return;
      running = true;
      lastTime = null;
      lastEmit = -Infinity;
      lastTrail = -Infinity;
      emit();
      rafId = requestAnimationFrame(step);
    },
    stop() {
      running = false;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
    },
    setPaused(val) {
      paused = Boolean(val);
      lastTime = null;
      if (running) emit();
    },
    setSpeedMultiplier(val) {
      multiplier = Math.max(0.25, Math.min(8, Number(val) || 1));
    },
    getState() { return state; },
  };
}
