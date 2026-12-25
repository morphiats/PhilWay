// Normalize SEPTA Arrivals JSON into a flat, time-sorted departure list
export async function fetchStationArrivals(stationName = 'Suburban Station', results = 8) {
  const res = await fetch(`/api/septa?endpoint=arrivals&station=${encodeURIComponent(stationName)}&results=${results}`);
  if (!res.ok) throw new Error(`Arrivals HTTP ${res.status}`);
  const raw = await res.json();

  // SEPTA keys the outer object by "<Station Name> Departures: <Timestamp>"
  const rootKey = Object.keys(raw)[0];
  const groups = Array.isArray(raw[rootKey]) ? raw[rootKey] : [];
  const trains = [];

  groups.forEach((dirObj) => {
    ['Northbound', 'Southbound'].forEach((dir) => {
      if (Array.isArray(dirObj[dir])) {
        dirObj[dir].forEach((t) => {
          trains.push({
            direction: dir,
            trainId: t.train_id,
            line: t.line,
            destination: t.destination,
            departTime: t.depart_time,
            schedTime: t.sched_time,
            status: t.status, // "On Time" or "<N> min"
            track: t.track || 'TBD',
            serviceType: t.service_type,
          });
        });
      }
    });
  });

  return trains.sort((a, b) => new Date(a.schedTime) - new Date(b.schedTime));
}

// Point-to-point NextToArrive between two Regional Rail stations
export async function fetchNextToArrive(fromStation, toStation, results = 6) {
  const res = await fetch(
    `/api/septa?endpoint=next&from=${encodeURIComponent(fromStation)}&to=${encodeURIComponent(toStation)}&results=${results}`
  );
  if (!res.ok) throw new Error(`NextToArrive HTTP ${res.status}`);
  return res.json();
}
