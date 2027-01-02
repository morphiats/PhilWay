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
    <div className="relative h-screen w-screen overflow-hidden bg-[#0b1120] text-slate-100 select-none">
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

      {/* Top frosted bar */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-white/10 bg-slate-950/80 px-3 py-1.5 backdrop-blur-md">
          <span className="text-sm font-semibold tracking-tight text-white">PhilWay</span>
          <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[11px] font-medium text-sky-300">
            SUBWAZE · 6
          </span>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-full border border-white/10 bg-slate-950/80 p-1 backdrop-blur-md">
          {FILTERS.map((g) => (
            <button
              key={g}
              onClick={() => setFilter(g)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                filter === g ? 'bg-white text-slate-950' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              {g}
            </button>
          ))}
        </div>

        <div className="pointer-events-auto hidden items-center gap-1 rounded-full border border-white/10 bg-slate-950/80 p-1 backdrop-blur-md md:flex">
          {STATIONS.map((st) => (
            <button
              key={st.id}
              onClick={() => setJumpTarget({ ...st, ts: Date.now() })}
              className="rounded-full px-2.5 py-1 text-xs text-slate-300 hover:bg-white/10 hover:text-white"
            >
              {st.label}
            </button>
          ))}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-white/10 bg-slate-950/80 px-2 py-1 backdrop-blur-md">
          <button
            onClick={() => setPaused((p) => !p)}
            className="rounded-full px-2.5 py-0.5 text-xs font-medium text-slate-200 hover:bg-white/10"
          >
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button
            onClick={cycleSpeed}
            className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-semibold text-sky-300 hover:bg-white/15"
          >
            {speedMultiplier}x
          </button>
        </div>
      </header>

      {/* Bottom ride sheet */}
      {selectedTrain && (
        <aside className="fixed inset-x-0 bottom-4 z-20 mx-auto w-[min(94vw,540px)] rounded-2xl border border-white/12 bg-slate-950/88 p-4 shadow-2xl backdrop-blur-xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="inline-block h-3 w-3 rounded-full"
                  style={{ backgroundColor: selectedTrain.color }}
                />
                <span className="text-sm font-semibold text-white">{selectedTrain.label}</span>
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-slate-300">
                  {selectedTrain.group}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                To <span className="text-slate-200">{selectedTrain.dest}</span> · Next:{' '}
                <span className="text-slate-200">{selectedTrain.nextStop}</span> ·{' '}
                {selectedTrain.speedMph} mph
              </p>
            </div>
            <button
              onClick={() => {
                setSelectedTrain(null);
                handleReleaseFollow();
              }}
              className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-white/10 hover:text-white"
            >
              Close
            </button>
          </div>

          <div className="mt-3 flex items-center gap-1.5">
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
                className={`flex-1 rounded-lg py-1.5 text-xs font-medium transition ${
                  cameraMode === m.id
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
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
