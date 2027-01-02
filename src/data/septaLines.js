// Demonstration geometry only: simplified central Philadelphia corridors,
// not surveyed tracks or an official SEPTA route feed.
export const SEPTA_CORRIDORS = [
  {
    id: 'L1', group: 'L1', label: 'Market–Frankford', color: '#38bdf8',
    stops: ['40th St', '30th St', '15th St', '13th St', '2nd St', 'Girard'],
    coords: [
      [-75.2055, 39.9562], [-75.1820, 39.9557], [-75.1636, 39.9526],
      [-75.1574, 39.9521], [-75.1462, 39.9496], [-75.1342, 39.9612],
    ],
  },
  {
    id: 'B1', group: 'B1', label: 'Broad Street', color: '#fb923c',
    stops: ['NRG', 'Snyder', 'City Hall', 'Spring Garden', 'Girard', 'North Philadelphia'],
    coords: [
      [-75.1726, 39.9012], [-75.1652, 39.9368], [-75.1636, 39.9526],
      [-75.1618, 39.9665], [-75.1588, 39.9792], [-75.1496, 39.9815],
    ],
  },
  {
    id: 'RAIL', group: 'RAIL', label: 'Regional Rail', color: '#a78bfa',
    stops: ['30th St', 'Suburban', 'Jefferson', 'East portal'],
    coords: [
      [-75.1820, 39.9557], [-75.1678, 39.9539],
      [-75.1582, 39.9524], [-75.1445, 39.9552],
    ],
  },
];

export const STATIONS = [
  { id: 'city-hall', label: 'City Hall', coords: [-75.1636, 39.9526] },
  { id: '30th-st', label: '30th St', coords: [-75.182, 39.9557] },
  { id: 'suburban', label: 'Suburban', coords: [-75.1678, 39.9539] },
  { id: 'jefferson', label: 'Jefferson', coords: [-75.1582, 39.9524] },
  { id: 'temple', label: 'Temple area', coords: [-75.1496, 39.9815] },
];

export const INITIAL_TRAINS = [
  { id: 'L1-101', line: 'L1', label: 'L1 · 101', speedMph: 34, startProgress: 0.15, dir: 1 },
  { id: 'L1-102', line: 'L1', label: 'L1 · 102', speedMph: 32, startProgress: 0.78, dir: -1 },
  { id: 'B1-201', line: 'B1', label: 'B1 · 201', speedMph: 35, startProgress: 0.25, dir: 1 },
  { id: 'B1-202', line: 'B1', label: 'B1 · 202', speedMph: 33, startProgress: 0.82, dir: -1 },
  { id: 'R-301', line: 'RAIL', label: 'Rail · 301', speedMph: 45, startProgress: 0.1, dir: 1 },
  { id: 'R-302', line: 'RAIL', label: 'Rail · 302', speedMph: 42, startProgress: 0.9, dir: -1 },
].map((train) => {
  const corridor = SEPTA_CORRIDORS.find((c) => c.id === train.line);
  return { ...train, group: corridor.group, color: corridor.color, coords: corridor.coords, stops: corridor.stops };
});
