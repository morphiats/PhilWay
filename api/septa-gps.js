export default async function handler(req, res) {
  try {
    const [trainsRes, transitRes] = await Promise.all([
      fetch('https://www3.septa.org/api/TrainView/index.php'),
      fetch('https://www3.septa.org/api/TransitViewAll/index.php'),
    ]);

    const trains = await trainsRes.json();
    const transitData = await transitRes.json();

    res.setHeader('Cache-Control', 's-maxage=15, stale-while-revalidate=30');
    res.setHeader('Access-Control-Allow-Origin', '*');

    res.status(200).json({
      updatedAt: new Date().toISOString(),
      trains: Array.isArray(trains) ? trains : [],
      routes: transitData.routes?.[0] || {},
    });
  } catch (err) {
    res.status(502).json({
      error: 'Failed to reach SEPTA GPS feeds',
      detail: err.message,
    });
  }
}
