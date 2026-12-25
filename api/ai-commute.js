export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY not configured on Vercel' });
  }

  const { question = 'Give me a quick update on my next trains.', station = 'Suburban Station', trains = [], reports = [] } = req.body || {};

  const prompt = [
    `You are PhilWay AI, a concise Philadelphia SEPTA transit assistant.`,
    `Station: ${station}`,
    `Live SEPTA Arrivals JSON: ${JSON.stringify(trains.slice(0, 6))}`,
    `Recent Rider Reports: ${JSON.stringify(reports.slice(0, 5))}`,
    `User request: ${question}`,
    `Rules: Reply in 1–2 short, plain sentences. Mention exact train numbers, departure times, tracks, and delays only from the JSON above. If a delay or rider report matches, warn clearly.`,
  ].join('\n');

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      }
    );

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || `Gemini HTTP ${response.status}`,
      });
    }

    const text =
      data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ||
      'Live train data is loaded, but no summary could be generated right now.';

    return res.status(200).json({ summary: text });
  } catch (err) {
    return res.status(502).json({ error: 'AI request failed', detail: err.message });
  }
}
