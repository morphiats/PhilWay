import { useState, useCallback } from 'react';
import MapView from './components/MapView';
import { CAMERA_MODES } from './lib/cameraRig';

const FILTERS = ['ALL', 'L1', 'B1', 'RAIL'];

const STATIONS = [
  { id: 'city-hall', label: 'City Hall', coords: [-75.1636, 39.9526], zoom: 14.8, pitch: 44, bearing: -18 },
  { id: '30th-st', label: '30th St', coords: [-75.182, 39.9557], zoom: 15.0, pitch: 44, bearing: -14 },
  { id: 'suburban', label: 'Suburban', coords: [-75.1678, 39.9539], zoom: 15.2, pitch: 44, bearing: -20 },
  { id: 'jefferson', label: 'Jefferson', coords: [-75.1582, 39.9524], zoom: 15.2, pitch: 44, bearing: -20 },
  { id: 'temple', label: 'Temple', coords: [-75.1496, 39.9815], zoom: 14.6, pitch: 40, bearing: -10 },
];

export default function App() {
  const [filter, setFilter] = useState('ALL');
  const [selectedTrain, setSelectedTrain] = useState(null);
  const [followId, setFollowId] = useState(null);
  const [cameraMode, setCameraMode] = useState(CAMERA_MODES.FREE);
  const [speedMultiplier, setSpeedMultiplier] = useState(1);
  const [paused, setPaused] = useState(false);
  const [jumpTarget, setJumpTarget] = useState(null);

  const handleSelectTrain = useCallback((train) => {
    setSelectedTrain(train);
    setFollowId(train.id);
    setCameraMode((prev) => (prev === CAMERA_MODES.FREE ? CAMERA_MODES.RIDE : prev));
  }, []);

  const handleReleaseFollow = useCallback(() => {
    setFollowId(null);
    setCameraMode(CAMERA_MODES.FREE);
  }, []);

  const cycleSpeed = () => {
    setSpeedMultiplier((s) => (s === 1 ? 2 : s === 2 ? 4 : 1));
  };

  return (
    <div className="pw-shell">
      <MapView
        activeFilter={filter}
        followId={followId}
        cameraMode={cameraMode}
        speedMultiplier={speedMultiplier}
        paused={paused}
        jumpTarget={jumpTarget}
        onSelectTrain={handleSelectTrain}
        onReleaseFollow={handleReleaseFollow}
      />

      <header className="pw-topbar">
        <div className="pw-pill-group">
          <strong style={{ fontSize: 13, padding: '0 6px' }}>PhilWay</strong>
          <span style={{ fontSize: 11, color: '#7dd3fc', paddingRight: 4 }}>LIVE · 6</span>
        </div>

        <div className="pw-pill-group">
          {FILTERS.map((g) => (
            <button
              key={g}
              onClick={() => setFilter(g)}
              className={`pw-btn ${filter === g ? 'pw-btn-active' : ''}`}
            >
              {g}
            </button>
          ))}
        </div>

        <div className="pw-pill-group">
          {STATIONS.map((st) => (
            <button
              key={st.id}
              onClick={() => setJumpTarget({ ...st, ts: Date.now() })}
              className="pw-btn"
            >
              {st.label}
            </button>
          ))}
        </div>

        <div className="pw-pill-group">
          <button onClick={() => setPaused((p) => !p)} className="pw-btn">
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button onClick={cycleSpeed} className="pw-btn" style={{ color: '#7dd3fc' }}>
            {speedMultiplier}x
          </button>
        </div>
      </header>

      {selectedTrain && (
        <aside className="pw-sheet">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 999,
                    backgroundColor: selectedTrain.color,
                    display: 'inline-block',
                  }}
                />
                <strong style={{ fontSize: 14 }}>{selectedTrain.label}</strong>
                <span style={{ fontSize: 11, color: '#cbd5e1' }}>{selectedTrain.group}</span>
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 12, color: '#94a3b8' }}>
                To {selectedTrain.dest} · Next: {selectedTrain.nextStop} · {selectedTrain.speedMph} mph
              </p>
            </div>
            <button
              onClick={() => {
                setSelectedTrain(null);
                handleReleaseFollow();
              }}
              className="pw-btn"
            >
              Close
            </button>
          </div>

          <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
            {[
              { id: CAMERA_MODES.FREE, label: 'Free' },
              { id: CAMERA_MODES.RIDE, label: 'Ride' },
              { id: CAMERA_MODES.TOP, label: 'Top' },
              { id: CAMERA_MODES.SIDE, label: 'Side' },
            ].map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  setCameraMode(m.id);
                  setFollowId(m.id === CAMERA_MODES.FREE ? null : selectedTrain.id);
                }}
                className={`pw-btn ${cameraMode === m.id ? 'pw-btn-active' : ''}`}
                style={{ flex: 1 }}
              >
                {m.label}
              </button>
            ))}
          </div>
        </aside>
      )}
    </div>
  );
}
