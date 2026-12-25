export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=15, stale-while-revalidate=30');

  const { endpoint = 'arrivals', station = 'Suburban Station', from, to, results = '8', route = 'L1' } = req.query;

  let targetUrl = '';
  if (endpoint === 'arrivals') {
    targetUrl = `https://www3.septa.org/api/Arrivals/index.php?station=${encodeURIComponent(station)}&results=${encodeURIComponent(results)}`;
  } else if (endpoint === 'next') {
    targetUrl = `https://www3.septa.org/api/NextToArrive/index.php?req1=${encodeURIComponent(from || station)}&req2=${encodeURIComponent(to || '30th Street Station')}&req3=${encodeURIComponent(results)}`;
  } else if (endpoint === 'trainview') {
    targetUrl = 'https://www3.septa.org/api/TrainView/index.php';
  } else if (endpoint === 'metro') {
    targetUrl = `https://www3.septa.org/api/v2/trips/?route_id=${encodeURIComponent(route)}`;
  } else {
    return res.status(400).json({ error: 'Unsupported SEPTA endpoint' });
  }

  try {
    const upstream = await fetch(targetUrl, { headers: { 'User-Agent': 'PhilWay/1.0' } });
    if (!upstream.ok) {
      return res.status(upstream.status).json({ error: `SEPTA upstream ${upstream.status}` });
    }
    const data = await upstream.json();
    return res.status(200).json(data);
  } catch (err) {
    return res.status(502).json({ error: 'Failed to reach SEPTA API', detail: err.message });
  }
}
