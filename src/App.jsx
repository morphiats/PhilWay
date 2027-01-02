import { useState, useEffect, useRef, useCallback } from 'react';
import { ArrowUpRight, Compass, Layers, Map as MapIcon, MapPin, Pause, Play, Route, TrainFront, X, Crosshair, Navigation } from 'lucide-react';
import MapView from './components/MapView';
import { CAMERA_MODES } from './lib/cameraRig';
import { INITIAL_TRAINS, SEPTA_CORRIDORS, STATIONS } from './data/septaLines';
import { createSimEngine, initialSnapshot } from './lib/simEngine';

const CAMERA_OPTIONS = [
  { id: CAMERA_MODES.RIDE, label: 'Ride' },
  { id: CAMERA_MODES.TOP, label: 'Top' },
  { id: CAMERA_MODES.SIDE, label: 'Side' },
  { id: CAMERA_MODES.FREE, label: 'Free' },
];

export default function App() {
  const [snapshot, setSnapshot] = useState(() => initialSnapshot(INITIAL_TRAINS));
  const [filter, setFilter] = useState('ALL');
  const [selectedId, setSelectedId] = useState(null);
  const [followId, setFollowId] = useState(null);
  const [cameraMode, setCameraMode] = useState(CAMERA_MODES.FREE);
  const [speed, setSpeed] = useState(1);
  const [paused, setPaused] = useState(false);
  const [jumpTarget, setJumpTarget] = useState(null);
  const [renderer, setRenderer] = useState('map');
  const [mapStatus, setMapStatus] = useState('loading');
  const engine = useRef(null);
  const mapPanel = useRef(null);

  useEffect(() => {
    const sim = createSimEngine({ trains: INITIAL_TRAINS, onFrame: setSnapshot });
    engine.current = sim;
    sim.start();
    return () => { sim.stop(); engine.current = null; };
  }, []);
  useEffect(() => { engine.current?.setPaused(paused); }, [paused]);
  useEffect(() => { engine.current?.setSpeedMultiplier(speed); }, [speed]);

  const releaseFollow = useCallback(() => {
    setFollowId(null); setCameraMode(CAMERA_MODES.FREE);
  }, []);
  const selectTrain = useCallback((id) => {
    setSelectedId(id); setJumpTarget(null); releaseFollow();
    if (window.matchMedia('(max-width: 760px)').matches && mapPanel.current?.getBoundingClientRect().bottom < 100) {
      mapPanel.current.scrollIntoView({ block: 'start' });
    }
  }, [releaseFollow]);
  const closeTrain = () => { setSelectedId(null); releaseFollow(); };
  const changeFilter = (group) => {
    setFilter(group);
    if (selectedId && group !== 'ALL' && snapshot.find((t) => t.id === selectedId)?.group !== group) closeTrain();
  };
  const jump = (station) => {
    releaseFollow(); setSelectedId(null); setJumpTarget({ ...station });
  };
  const chooseMode = (mode) => {
    setJumpTarget(null); setCameraMode(mode);
    setFollowId(mode === CAMERA_MODES.FREE ? null : selectedId);
  };
  const changeRenderer = (next) => {
    if (next === renderer) return;
    if (next !== 'map') releaseFollow();
    setMapStatus(next === 'map' ? 'loading' : 'diagram');
    setRenderer(next);
  };
  const visible = snapshot.filter((t) => filter === 'ALL' || t.group === filter);
  const selected = snapshot.find((t) => t.id === selectedId);
  const currentRoute = SEPTA_CORRIDORS.find((route) => route.group === filter);
  const currentStation = STATIONS.find((station) => station.id === jumpTarget?.id);
  const mapReady = renderer === 'map' && mapStatus === 'ready';

  return (
    <div className="pw-shell">
      <header className="pw-header">
        <a className="pw-brand" href="/" aria-label="PhilWay home">
          <span className="pw-logo" aria-hidden="true"><Route size={23} strokeWidth={2.8} /></span>
          <span className="pw-wordmark">phil<span>way.</span></span>
        </a>
        <div className="pw-header-title">Philadelphia <span>/</span> In motion</div>
        <div className="pw-header-actions">
          <span className="pw-status"><span className={'pw-status-dot' + (paused ? ' paused' : '')} />{paused ? 'Simulation paused' : 'Simulation mode'}</span>
          <a className="pw-external" href="https://www.septa.org/" target="_blank" rel="noreferrer">SEPTA <ArrowUpRight size={14} /></a>
        </div>
      </header>

      <main className="pw-workspace">
        <aside className="pw-sidebar" aria-label="Transit controls">
          <div className="pw-sidebar-intro">
            <div className="pw-kicker">The Pulse <span>•</span> Philadelphia</div>
            <h1>Mind the<br /> <em>jawn.</em></h1>
            <p>Follow the city, one train at a time.</p>
          </div>

          <section className="pw-section">
            <div className="pw-section-heading"><h2>Network</h2><span>{SEPTA_CORRIDORS.length} demo corridors</span></div>
            <button className={'pw-route-card all' + (filter === 'ALL' ? ' active' : '')} onClick={() => changeFilter('ALL')} aria-pressed={filter === 'ALL'}>
              <span className="pw-route-icon"><Layers size={17} /></span>
              <span className="pw-route-name"><strong>All lines</strong><small>Central Philadelphia</small></span>
              <span className="pw-count">{snapshot.length}</span>
            </button>
            {SEPTA_CORRIDORS.map((route) => <button key={route.id} className={'pw-route-card' + (filter === route.group ? ' active' : '')}
              style={{ '--line-color': route.color }} onClick={() => changeFilter(route.group)} aria-pressed={filter === route.group}>
              <span className="pw-line-code">{route.id === 'RAIL' ? 'RR' : route.id}</span>
              <span className="pw-route-name"><strong>{route.label}</strong><small>{route.id === 'RAIL' ? 'Center City corridor' : 'Metro demo corridor'}</small></span>
              <span className="pw-count">{snapshot.filter((t) => t.group === route.group).length}</span>
            </button>)}
          </section>

          <section className="pw-section pw-vehicles">
            <div className="pw-section-heading"><h2>On the move</h2><span>{visible.length} vehicles</span></div>
            {visible.map((train) => <button key={train.id} className={'pw-train-row' + (selectedId === train.id ? ' active' : '')} onClick={() => selectTrain(train.id)} aria-pressed={selectedId === train.id}>
              <span className="pw-train-icon" style={{ color: train.color }}><TrainFront size={18} /></span>
              <span className="pw-train-name"><strong>{train.label}</strong><small>Toward {train.dest}</small></span>
              <span className="pw-train-speed">{paused ? 'Paused' : train.speedMph + ' mph'}</span>
            </button>)}
          </section>

          <footer className="pw-disclaimer">Not live arrivals. Train IDs, speeds and simplified routes are simulated, not official SEPTA information.</footer>
        </aside>

        <section ref={mapPanel} className="pw-map-panel" aria-label="Transit network map">
          <MapView snapshot={snapshot} filter={filter} selectedId={selectedId}
            followId={followId} cameraMode={cameraMode} jumpTarget={jumpTarget}
            renderer={renderer} status={mapStatus} onSelectTrain={selectTrain} onReleaseFollow={releaseFollow} onStatus={setMapStatus} />

          <div className="pw-map-toolbar">
            <div className="pw-map-location">
              <Compass size={20} />
              <div><strong>{currentStation?.label ?? currentRoute?.label ?? 'Philadelphia'}</strong>
                <small>{mapReady ? 'Street map' : 'Diagram'} · {visible.length} trains</small></div>
            </div>
            <div className="pw-view-toggle" aria-label="Map view">
              <button aria-pressed={renderer === 'map'} onClick={() => changeRenderer('map')}><MapIcon size={15} /> <span>Map</span></button>
              <button aria-pressed={renderer === 'diagram'} onClick={() => changeRenderer('diagram')}><Route size={15} /> <span>Diagram</span></button>
            </div>
          </div>

          <div className="pw-station-strip">
            <button className={!jumpTarget || jumpTarget.id === 'overview' ? 'active' : ''} onClick={() => jump({ id: 'overview' })}><Crosshair size={15} /> Overview</button>
            {STATIONS.map((st) => <button key={st.id} className={jumpTarget?.id === st.id ? 'active' : ''} onClick={() => jump(st)}><MapPin size={14} /> {st.label}</button>)}
          </div>

          {selected && <section className="pw-vehicle-card" aria-label="Selected train">
            <div className="pw-detail-top">
              <span className="pw-detail-icon" style={{ color: selected.color }}><TrainFront size={23} /></span>
              <div className="pw-detail-title"><span className="pw-kicker">Demo vehicle</span><h2>{selected.label}</h2></div>
              <button className="pw-icon-btn" aria-label="Close train details" onClick={closeTrain}><X size={19} /></button>
            </div>
            <div className="pw-destination"><Navigation size={15} /> Toward {selected.dest}</div>
            <div className="pw-detail-stats">
              <div><small>Next checkpoint</small><strong>{selected.nextStop ?? '—'}</strong></div>
              <div><small>Simulated speed</small><strong>{paused ? 'Paused' : selected.speedMph + ' mph'}</strong></div>
            </div>
            {mapReady ? <div className="pw-camera-controls" aria-label="Camera mode">
              {CAMERA_OPTIONS.map((mode) => <button key={mode.id} onClick={() => chooseMode(mode.id)}
                aria-pressed={cameraMode === mode.id && (mode.id === CAMERA_MODES.FREE || followId === selected.id)}>{mode.label}</button>)}
            </div> : <p className="pw-camera-hint">Ride-along camera is available when the street map is ready.</p>}
          </section>}

          <div className="pw-playback">
            <button className="pw-play-btn" aria-label={paused ? 'Resume simulation' : 'Pause simulation'} onClick={() => setPaused((p) => !p)}>
              {paused ? <Play size={18} fill="currentColor" /> : <Pause size={18} fill="currentColor" />}
            </button>
            <div className="pw-playback-title"><strong>Demo playback</strong><small>{paused ? 'Paused' : 'Rolling through Philly'}</small></div>
            <div className="pw-speed-options" aria-label="Simulation speed">
              {[1, 2, 4].map((value) => <button key={value} aria-pressed={speed === value} onClick={() => setSpeed(value)}>{value}×</button>)}
            </div>
          </div>
          <div className="pw-map-footnote">Approximate route geometry</div>
        </section>
      </main>
    </div>
  );
}
