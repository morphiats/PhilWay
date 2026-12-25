const HABITS_KEY = 'philway_route_habits_v1';

// Log a station or line check with day/hour bucket
export function recordRouteCheck({ station, line }) {
  if (!station && !line) return;
  const now = new Date();
  const isWeekday = now.getDay() >= 1 && now.getDay() <= 5;
  const hour = now.getHours();
  const key = `${station || 'ANY'}::${line || 'ANY'}::${isWeekday ? 'WD' : 'WE'}::${hour}`;

  try {
    const habits = JSON.parse(localStorage.getItem(HABITS_KEY) || '{}');
    habits[key] = {
      station: station || habits[key]?.station || null,
      line: line || habits[key]?.line || null,
      isWeekday,
      hour,
      count: (habits[key]?.count || 0) + 1,
      lastSeen: Date.now(),
    };
    localStorage.setItem(HABITS_KEY, JSON.stringify(habits));
  } catch {
    // Ignore storage errors
  }
}

// Predict the most likely route for the current day/hour window (±1 hour)
export function predictCurrentRoute() {
  try {
    const habits = JSON.parse(localStorage.getItem(HABITS_KEY) || '{}');
    const now = new Date();
    const isWeekday = now.getDay() >= 1 && now.getDay() <= 5;
    const hour = now.getHours();

    const matches = Object.values(habits)
      .filter((h) => h.isWeekday === isWeekday && Math.abs(h.hour - hour) <= 1 && h.count >= 2)
      .sort((a, b) => b.count - a.count);

    return matches[0] || null;
  } catch {
    return null;
  }
}
