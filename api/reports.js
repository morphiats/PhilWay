const REPORTS_KEY = 'philway:rider_reports';
const TTL_MS = 3 * 60 * 60 * 1000; // 3 hours

async function redisCmd(command, ...args) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    throw new Error('Upstash Redis environment variables not configured');
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify([command, ...args]),
  });

  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(data.error || `Redis HTTP ${res.status}`);
  }
  return data.result;
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    try {
      const now = Date.now();
      const raw = await redisCmd('ZRANGEBYSCORE', REPORTS_KEY, now - TTL_MS, '+inf');
      const reports = (raw || [])
        .map((item) => {
          try {
            return JSON.parse(item);
          } catch {
            return null;
          }
        })
        .filter(Boolean)
        .reverse(); // newest first

      return res.status(200).json({ reports });
    } catch (err) {
      return res.status(500).json({ error: err.message, reports: [] });
    }
  }

  if (req.method === 'POST') {
    try {
      const { line, vehicleId, type = 'Delay', note = '', station = '' } = req.body || {};
      if (!line && !note) {
        return res.status(400).json({ error: 'Report must include a line or note' });
      }

      const now = Date.now();
      const report = {
        id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
        line: String(line || 'SEPTA').slice(0, 40),
        vehicleId: vehicleId ? String(vehicleId).slice(0, 20) : null,
        station: station ? String(station).slice(0, 60) : null,
        type: String(type).slice(0, 30),
        note: String(note).slice(0, 240),
        createdAt: now,
      };

      // Add to sorted set scored by timestamp, prune >3h old entries, refresh key TTL
      await redisCmd('ZADD', REPORTS_KEY, now, JSON.stringify(report));
      await redisCmd('ZREMRANGEBYSCORE', REPORTS_KEY, '-inf', now - TTL_MS);
      await redisCmd('EXPIRE', REPORTS_KEY, 10800);

      return res.status(201).json({ report });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
