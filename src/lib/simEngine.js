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

export function createSimEngine({ trains, onFrame, speedMultiplier = 1 }) {
  let rafId = null;
  let lastTime = 0;
  let paused = false;
  let multiplier = speedMultiplier;

  const state = trains.map((t) => {
    const index = buildPolylineIndex(t.coords);
    return {
      ...t,
      index,
      progress: t.startProgress ?? 0,
      dir: t.dir ?? 1,
      trail: [],
    };
  });

  function step(now) {
    if (!lastTime) lastTime = now;
    const dtSec = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;

    if (!paused) {
      const snapshot = state.map((tr) => {
        const metersPerSec = (tr.speedMph ?? 32) * 0.44704 * multiplier;
        const delta = (metersPerSec * dtSec) / tr.index.totalMeters;
        tr.progress += delta * tr.dir;

        if (tr.progress >= 1) {
          tr.progress = 1;
          tr.dir = -1;
        } else if (tr.progress <= 0) {
          tr.progress = 0;
          tr.dir = 1;
        }

        const sampled = samplePolyline(tr.index, tr.progress);
        const bearing =
          tr.dir === 1 ? sampled.bearing : (sampled.bearing + 180) % 360;

        tr.trail.push(sampled.coords);
        if (tr.trail.length > 24) tr.trail.shift();

        return {
          id: tr.id,
          line: tr.line,
          group: tr.group,
          label: tr.label,
          color: tr.color,
          dest: tr.dest,
          nextStop: tr.nextStop,
          speedMph: tr.speedMph,
          progress: tr.progress,
          bearing,
          coords: sampled.coords,
          trail: tr.trail.slice(),
        };
      });

      onFrame(snapshot);
    }

    rafId = requestAnimationFrame(step);
  }

  return {
    start() {
      if (rafId) return;
      lastTime = 0;
      rafId = requestAnimationFrame(step);
    },
    stop() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    },
    setPaused(val) {
      paused = Boolean(val);
    },
    setSpeedMultiplier(val) {
      multiplier = Math.max(0.25, Math.min(8, Number(val) || 1));
    },
    getState() {
      return state;
    },
  };
}
