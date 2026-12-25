const BUS_ROUTES = ['21', '23', '42', '47'];

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=10, stale-while-revalidate=20');

  try {
    const [railRes, busRes] = await Promise.allSettled([
      fetch('https://www3.septa.org/api/TrainView/index.php'),
      fetch(`https://www3.septa.org/api/TransitViewAll/index.php`),
    ]);

    let trains = [];
    if (railRes.status === 'fulfilled' && railRes.value.ok) {
      const data = await railRes.value.json();
      trains = Array.isArray(data) ? data : [];
    }

    let buses = [];
    if (busRes.status === 'fulfilled' && busRes.value.ok) {
      const raw = await busRes.value.json();
      const routesObj = raw?.routes?.[0] || {};
      BUS_ROUTES.forEach((route) => {
        const list = routesObj[route] || [];
        list.forEach((b) => {
          buses.push({
            VehicleID: b.VehicleID || b.label || `${route}-${Math.random()}`,
            route,
            lat: b.lat,
            lng: b.lng,
            Direction: b.Direction || '',
            destination: b.destination || '',
            next_stop_name: b.next_stop_name || '',
            late: Number(b.late) || 0,
            heading: Number(b.heading) || 0,
          });
        });
      });
    }

    res.status(200).json({ trains, buses, updatedAt: Date.now() });
  } catch (err) {
    res.status(200).json({ trains: [], buses: [], error: err.message });
  }
}
