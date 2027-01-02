export const SEPTA_CORRIDORS = [
  {
    id: 'L1',
    group: 'L1',
    label: 'Market-Frankford',
    color: '#38bdf8',
    coords: [
      [-75.2055, 39.9562], // 40th St
      [-75.1820, 39.9557], // 30th St
      [-75.1636, 39.9526], // 15th / City Hall
      [-75.1574, 39.9521], // 13th
      [-75.1462, 39.9496], // 2nd St
      [-75.1342, 39.9612], // Girard / Front
    ],
  },
  {
    id: 'B1',
    group: 'B1',
    label: 'Broad Street Line',
    color: '#f97316',
    coords: [
      [-75.1726, 39.9012], // NRG / South Philly
      [-75.1652, 39.9368], // Snyder
      [-75.1636, 39.9526], // City Hall
      [-75.1618, 39.9665], // Spring Garden
      [-75.1588, 39.9792], // Girard
      [-75.1496, 39.9815], // Temple U
    ],
  },
  {
    id: 'RAIL',
    group: 'RAIL',
    label: 'Center City Tunnel',
    color: '#a78bfa',
    coords: [
      [-75.1820, 39.9557], // 30th St
      [-75.1678, 39.9539], // Suburban
      [-75.1582, 39.9524], // Jefferson
      [-75.1445, 39.9552], // Spring Garden / East
    ],
  },
];

export const INITIAL_TRAINS = [
  { id: 'L1-101', line: 'L1', group: 'L1', label: 'L1 #101', color: '#38bdf8', dest: 'Frankford', nextStop: '15th St', speedMph: 34, startProgress: 0.15, dir: 1 },
  { id: 'L1-102', line: 'L1', group: 'L1', label: 'L1 #102', color: '#38bdf8', dest: '69th St', nextStop: '30th St', speedMph: 32, startProgress: 0.78, dir: -1 },
  { id: 'B1-201', line: 'B1', group: 'B1', label: 'B1 #201', color: '#f97316', dest: 'Fern Rock', nextStop: 'Girard', speedMph: 35, startProgress: 0.25, dir: 1 },
  { id: 'B1-202', line: 'B1', group: 'B1', label: 'B1 #202', color: '#f97316', dest: 'NRG Station', nextStop: 'City Hall', speedMph: 33, startProgress: 0.82, dir: -1 },
  { id: 'R-301', line: 'RAIL', group: 'RAIL', label: 'Paoli/Thorndale', color: '#a78bfa', dest: 'Thorndale', nextStop: 'Suburban', speedMph: 45, startProgress: 0.1, dir: 1 },
  { id: 'R-302', line: 'RAIL', group: 'RAIL', label: 'Trenton Line', color: '#a78bfa', dest: '30th St', nextStop: 'Jefferson', speedMph: 42, startProgress: 0.9, dir: -1 },
].map((t) => {
  const corridor = SEPTA_CORRIDORS.find((c) => c.id === t.line) || SEPTA_CORRIDORS[0];
  return { ...t, coords: corridor.coords };
});
