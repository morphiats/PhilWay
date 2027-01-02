import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, ArrowUpRight, Bell, ChevronDown, ChevronRight, Crosshair, Layers, MapPin, Minus, Plus, Radio, Search, TrainFront, X } from 'lucide-react';
import MapView from './components/MapView.jsx';
import { rankRideVehicles } from './lib/vehicleGeometry.js';
import { GROUPS, ROUTES, STATIONS, STATION_BY_ID, ROUTE_BY_ID, visibleVehicle } from './data/network.js';

const EMPTY = { vehicles:[], arrivals:[], alerts:[], feeds:{}, fetchedAt:null };
const fmtTime = ms => new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'}).format(ms);
const eta = (ms, now) => Math.max(0,Math.ceil((ms-now)/60000));
const feedOk = f => f==='ok';
function useFleet() {
  const [data,setData] = useState(EMPTY), [error,setError] = useState(null), [loading,setLoading] = useState(true), [now,setNow]=useState(() => Date.now());
  useEffect(()=>{
    let active=true, controller, busy=false;
    async function poll() {
      if(busy)return; busy=true; controller=new AbortController();
      try {
        const res=await fetch('/api/fleet',{signal:controller.signal,cache:'no-store'});
        if(!res.ok)throw Error('SEPTA data temporarily unavailable');
        const result=await res.json();
        if(active){setData(result);setError(null)}
      }catch(e){if(active&&e.name!=='AbortError')setError(e.message)}
      finally{busy=false;if(active)setLoading(false)}
    }
    poll();const timer=setInterval(poll,20000), ticker=setInterval(()=>setNow(Date.now()),1000);
    return()=>{active=false;controller?.abort();clearInterval(timer);clearInterval(ticker)};
  },[]);
  return {data,error,loading,now};
}
function RouteTag({id,color}) {
  return <span className="route-tag" style={{'--route':color||ROUTE_BY_ID[id]?.color||'#cdb4f3'}}>{id}</span>;
}
export default function App() {
  const {data,error,loading,now}=useFleet();
  const [group,setGroup]=useState('all'),[route,setRoute]=useState(null),[selected,setSelected]=useState(null),[stationId,setStationId]=useState(null),[follow,setFollow]=useState(null);
  const [dockOpen,setDockOpen]=useState(true);
  const startupRide=useRef(false);
  const [mode,setMode]=useState('3d'),[command,setCommand]=useState(null),[query,setQuery]=useState(''),[searchOpen,setSearchOpen]=useState(false),[tab,setTab]=useState('network'),[mobileOpen,setMobileOpen]=useState(true);
  const age = data.fetchedAt ? Math.max(0,Math.floor((now-data.fetchedAt)/1000)):null;
  const stale=age!==null&&age>90;
  const vehicles=useMemo(()=>stale?[]:data.vehicles,[stale,data.vehicles]);
  const service=data.feeds;
  const visible=useMemo(()=>vehicles.filter(v=>visibleVehicle(v,group,route)),[vehicles,group,route]);
  const rideFleet=useMemo(()=>rankRideVehicles(vehicles),[vehicles]);
  const filteredRide=useMemo(()=>rankRideVehicles(visible),[visible]);
  const suggested=filteredRide[0]||rideFleet[0];
  const activeRide=!!follow&&visible.some(v=>v.id===follow);
  const estimated=visible.filter(v=>v.positionKind==='estimated').length;
  const reported=visible.length-estimated;
  const focused=vehicles.find(v=>v.id===selected), station=STATION_BY_ID[stationId];
  const vehicleStops=focused?.tripId&&!stale?data.arrivals.filter(a=>a.tripId===focused.tripId&&a.at>=now-30000).slice(0,7):[];
  const vehicleAlerts=focused&&!stale?data.alerts.filter(a=>a.routes?.includes(focused.route)).slice(0,3):[];
  const arrivals=station&&!stale?data.arrivals.filter(a=>a.stationId===stationId&&a.at>=now-30000).slice(0,10):[];
  const railLive=feedOk(service.rail), gpsLive=feedOk(service.gps), predLive=feedOk(service.predictions);
  const live= !stale && !error && (railLive||gpsLive||predLive);
  const alertList=stale?[]:data.alerts;
  const counts=useMemo(()=>Object.fromEntries(GROUPS.map(g=>[g.id,vehicles.filter(v=>v.group===g.id).length])),[vehicles]);
  const results=useMemo(()=>{
    const q=query.trim().toLowerCase();if(!q)return [];
    const matches=(...v)=>v.some(s=>String(s??'').toLowerCase().includes(q));
    return [
      ...ROUTES.filter(r=>matches(r.id,r.name)).slice(0,4).map(r=>({type:'route',id:r.id,name:r.name,subtitle:r.id+' · '+r.group})),
      ...STATIONS.filter(s=>matches(s.name,s.routes.join(' '))).sort((a,b)=>Number(!a.name.toLowerCase().startsWith(q))-Number(!b.name.toLowerCase().startsWith(q))).slice(0,8).map(s=>({type:'station',id:s.id,name:s.name,subtitle:s.routes.join(' · ')||'Regional Rail'})),
      ...vehicles.filter(v=>matches(v.label,v.route,v.destination)).slice(0,4).map(v=>({type:'vehicle',id:v.id,name:v.route+' · '+v.label,subtitle:v.destination||'Vehicle'})),
    ].slice(0,12);
  },[query,vehicles]);
  function jump(type,coords,delta,bearing){setCommand({type,coords,delta,bearing,nonce:Date.now()})}
  function startRide(v){if(!v)return;startupRide.current=true;setSelected(v.id);setStationId(null);setFollow(v.id);setMode('3d');setDockOpen(false);if(!visibleVehicle(v,group,route)){setGroup(v.group);setRoute(null)}jump('vehicle',v.coords,null,v.bearing)}
  function exploreMap(){startupRide.current=true;setFollow(null);setSelected(null);setDockOpen(true);setMobileOpen(true);setGroup('all');setRoute(null);setMode('3d');jump('city')}
  function nextRide(){const list=filteredRide.length>1?filteredRide:rideFleet;const idx=list.findIndex(v=>v.id===follow);startRide(list[(idx+1)%list.length])}
  // The first successful feed opens a genuine live train, not a simulated demo.
  // A manual map interaction always takes precedence over automatic entry.
  useEffect(()=>{if(startupRide.current||!live||!rideFleet.length)return;const v=rideFleet[0];let canceled=false;queueMicrotask(()=>{if(canceled||startupRide.current)return;startupRide.current=true;setSelected(v.id);setFollow(v.id);setMode('3d');setDockOpen(false);setCommand({type:'vehicle',coords:v.coords,bearing:v.bearing,nonce:Date.now()})});return()=>{canceled=true}},[live,rideFleet]);
  // A missing train is never kept on the map as though it were still live.
  useEffect(()=>{if(!follow||vehicles.some(v=>v.id===follow))return;let canceled=false;queueMicrotask(()=>{if(!canceled){setFollow(null);setSelected(null);setDockOpen(true);setCommand({type:'city',nonce:Date.now()})}});return()=>{canceled=true}},[follow,vehicles]);
  function chooseGroup(g){startupRide.current=true;setGroup(g);setRoute(null);setFollow(null);setSelected(null)}
  function chooseRoute(id){startupRide.current=true;const r=ROUTE_BY_ID[id];setGroup(r.group);setRoute(id);setSelected(null);setStationId(null);setTab('network');setFollow(null);jump('city')}
  function chooseStation(id){startupRide.current=true;const s=STATION_BY_ID[id];if(!s)return;setStationId(id);setSelected(null);setFollow(null);if(!s.groups.includes(group)&&group!=='all')setGroup(s.groups[0]);if(route&&!s.routes.includes(route))setRoute(null);setTab('arrivals');setMobileOpen(true);jump('station',s.coords)}
  function chooseVehicle(id){const v=vehicles.find(v=>v.id===id);if(v)startRide(v)}
  function pick(result){if(result.type==='station')chooseStation(result.id);else if(result.type==='route')chooseRoute(result.id);else chooseVehicle(result.id);setSearchOpen(false);setQuery('')}
  const status=loading?'Connecting':stale?'Data stale':error?'Connection interrupted':live?'Live data':'Feeds unavailable';
  return <div className="app-shell">
    <header className="topbar">
      <a className="brand" href="/" aria-label="PhilWay home"><span className="brand-mark"><i/><i/><i/></span><span>Phil<span className="brand-accent">Way</span><small>PHILADELPHIA TRANSIT</small></span></a>
      <div className="search-wrap"><form className="searchbox" onSubmit={e=>{e.preventDefault();if(results.length)pick(results[0])}}><Search size={19}/><input aria-label="Search stations, lines, trains" placeholder="Find a station, line or train" value={query} onFocus={()=>setSearchOpen(true)} onChange={e=>{setQuery(e.target.value);setSearchOpen(true)}} onKeyDown={e=>{if(e.key==='Escape')setSearchOpen(false)}}/>{query&&<button type="button" aria-label="Clear search" onClick={()=>{setQuery('');setSearchOpen(false)}}><X size={16}/></button>}</form>
        {searchOpen&&query.trim()&&<div className="search-results">{results.length?results.map(r=><button key={r.type+r.id} onClick={()=>pick(r)}>{r.type==='station'?<MapPin size={16}/>:<TrainFront size={16}/>}<span>{r.name}<small>{r.subtitle}</small></span><ChevronRight size={14}/></button>):<p>No matching stations, routes or vehicles.</p>}</div>}
      </div>
      <div className="top-status"><span className={'status-dot '+(live?'ok':'warning')}/><div><strong>{status}</strong><small>{loading?'Contacting SEPTA':age===null?'No update yet':age<5?'Updated just now':'Updated '+age+'s ago'}</small></div></div>
      <a className="external" href="https://www.septa.org/" target="_blank" rel="noreferrer">SEPTA <ArrowUpRight size={13}/></a>
    </header>
    <main className={'workbench '+(!dockOpen||activeRide?'dock-closed':'')+(activeRide?' ride-active':'')}>
      <MapView {...{vehicles,group,route,selectedId:selected,command,mode,followId:follow,onVehicle:chooseVehicle,onStation:chooseStation,onReleaseFollow:()=>{startupRide.current=true;setFollow(null)}}}/>
      <aside className={'sidebar '+(mobileOpen?'expanded':'collapsed')+(activeRide?' focusing':'')}>
        <div className="side-heading"><div><h1>Philadelphia<span>.</span></h1><span className="eyebrow">LIVE TRANSIT NETWORK</span></div><button className="desktop-collapse" title="Hide network panel" aria-label="Hide network panel" onClick={()=>setDockOpen(false)}><X size={18}/></button><button className="mobile-collapse" onClick={()=>setMobileOpen(v=>!v)} aria-label="Toggle overview"><ChevronDown size={20}/></button></div>
        <div className="fleet-total"><div className="total-number">{loading?'—':visible.length}<span> vehicles tracked</span></div><div className="fleet-metrics"><span><i className="gps-dot"/>{reported} reported</span><span><i className="estimate-dot"/>{estimated} estimated</span></div>{(error||stale)&&<p className="data-warning">{stale?'Last update expired. Positions hidden.':'Refresh interrupted; reconnecting.'}</p>}</div>
        <button className="ride-launch" disabled={!suggested} onClick={()=>startRide(suggested)}><TrainFront size={19}/><span>Ride a live train<small>{suggested?(suggested.destination||suggested.route)+' · '+suggested.label:'Waiting for a reported vehicle'}</small></span><ChevronRight size={17}/></button>
        <div className="tabs" role="tablist" aria-label="Transit information"><button role="tab" aria-selected={tab==='network'} onClick={()=>setTab('network')}><Layers size={15}/> Network</button><button role="tab" aria-selected={tab==='arrivals'} onClick={()=>setTab('arrivals')}><Radio size={15}/> Arrivals</button><button role="tab" aria-selected={tab==='alerts'} onClick={()=>setTab('alerts')}><Bell size={15}/> Alerts {alertList.length>0&&<span className="alert-badge">{alertList.length}</span>}</button></div>
        <div className="sidebar-scroll">
        {tab==='network'&&<>
          <div className="section-label">NETWORK</div>
          <button className={'group-row '+(group==='all'?'active':'')} onClick={()=>chooseGroup('all')}><span className="group-indicator all-indicator"/><strong>All rail & trolley</strong><span>{counts.metro+counts.trolley+counts.rail}</span><ChevronRight size={14}/></button>
          {GROUPS.map(g=><button key={g.id} className={'group-row '+(group===g.id?'active':'')} onClick={()=>chooseGroup(g.id)}><span className="group-indicator" style={{background:g.color}}/><strong>{g.name}</strong><span>{counts[g.id]}</span><ChevronRight size={14}/></button>)}
          <div className="section-label routes-head">LIVE VEHICLES <span>{visible.length}</span></div>
          {(group==='bus'?visible:filteredRide).map(v=><button key={v.id} className="live-row" onClick={()=>chooseVehicle(v.id)}><RouteTag id={v.group==='rail'?'RR':v.route} color={v.color}/><span><strong>{v.destination||v.route}</strong><small>{v.group==='rail'?'Train':'Vehicle'} {v.label}{v.positionKind==='estimated'?' · estimated':''}</small></span><TrainFront size={15}/></button>)}
          {!visible.length&&<p className="empty-state">No reported positions for this selection.</p>}
          {(group==='all'||group==='metro'||group==='trolley')&&<><div className="section-label routes-head">METRO & TROLLEY LINES {route&&<button className="text-button" onClick={()=>setRoute(null)}>Clear line</button>}</div>
          {ROUTES.filter(r=>group==='all'||r.group===group).map(r=><button key={r.id} className={'line-row '+(route===r.id?'active':'')} onClick={()=>chooseRoute(r.id)}><RouteTag id={r.id}/><span>{r.name}</span><small>{vehicles.filter(v=>v.route===r.id).length}</small></button>)}</>}
          <div className="feed-note"><Activity size={14}/> Underground positions appear only when supported by usable stop predictions. Bus locations are shown separately.</div>
        </>}
        {tab==='arrivals'&&<div className="arrival-panel">
          <div className="section-label">STATION ARRIVALS</div>
          {station?<><h2>{station.name}</h2><div className="station-route-tags">{station.routes.map(id=><RouteTag id={id} key={id}/>)}</div>{arrivals.length?arrivals.map(a=><div className="arrival-row" key={a.tripId}><RouteTag id={a.route}/><div><strong>{a.destination||'Scheduled trip'}</strong><small>{fmtTime(a.at)} · reported prediction</small></div><b>{eta(a.at,now)===0?'Due':eta(a.at,now)+'m'}</b></div>):<p className="empty-state">No upcoming predictions are available for this station. Check the official SEPTA schedule before traveling.</p>}<button className="secondary-button" onClick={()=>{setStationId(null);setQuery('');document.querySelector('.searchbox input')?.focus()}}>Search another station</button></>:<><p className="empty-state">Select a station on the map or search by name for upcoming departures.</p>{STATIONS.filter(s=>/30th Street Station|Suburban Station|Jefferson Station|City Hall|Temple University/.test(s.name)).slice(0,7).map(s=><button className="line-row" key={s.id} onClick={()=>chooseStation(s.id)}><MapPin size={16}/><span>{s.name}</span><ChevronRight size={14}/></button>)}</>}
        </div>}
        {tab==='alerts'&&<><div className="section-label">SERVICE NOTICES</div>{alertList.length?alertList.map(a=><details className="alert-card" key={a.id}><summary><Bell size={16}/><span>{a.title}<small>{a.routes.join(' · ')||a.scope}</small></span><ChevronDown size={15}/></summary><p>{a.description||'See SEPTA for details.'}</p></details>):<p className="empty-state">{feedOk(service.alerts)&&feedOk(service.railAlerts)&&!stale?'No active notices returned by the feeds.':'Service notices are unavailable or incomplete.'}</p>}<a className="secondary-button" href="https://www.septa.org/alerts/" target="_blank" rel="noreferrer">Official service alerts <ArrowUpRight size={14}/></a></>}
        </div>
        <div className="side-footer"><span><i className="status-dot ok"/> GPS</span><span><i className="estimate-dot"/> Estimated</span><span className="feed-cycle">20s refresh</span></div>
      </aside>
      <button className="network-toggle" aria-label="Show network panel" onClick={exploreMap}><Layers size={17}/> Explore map</button><div className="map-toolbar"><div className="view-toggle"><button className={mode==='2d'?'active':''} onClick={()=>{startupRide.current=true;setMode('2d')}}>2D</button><button className={mode==='3d'?'active':''} onClick={()=>{startupRide.current=true;setMode('3d')}}>3D</button></div><div className="area-toggle"><button onClick={exploreMap}>City</button><button onClick={()=>{startupRide.current=true;setFollow(null);setSelected(null);setDockOpen(true);setMode('2d');jump('region')}}>Region</button></div></div>
      <div className="map-controls"><button aria-label="Zoom in" onClick={()=>{startupRide.current=true;jump('zoom',null,1)}}><Plus size={20}/></button><button aria-label="Zoom out" onClick={()=>{startupRide.current=true;jump('zoom',null,-1)}}><Minus size={20}/></button><button aria-label="Center Philadelphia" onClick={exploreMap}><Crosshair size={20}/></button></div>
      {focused&&<section className="vehicle-card">
        <div className="vehicle-card-head"><RouteTag id={focused.group==='rail'?'RR':focused.route} color={focused.color}/><span className="position-label">{focused.positionKind==='reported'?'GPS REPORTED':'ESTIMATED POSITION'}</span><button aria-label="Close vehicle" onClick={exploreMap}><X size={18}/></button></div>
        <p className="vehicle-kicker">SEPTA · {focused.group==='rail'?'REGIONAL RAIL':focused.group.toUpperCase()} · {focused.label}</p>
        <h2>{focused.destination||focused.route}</h2>
        <p className="vehicle-route">{focused.group==='rail'?focused.route:ROUTE_BY_ID[focused.route]?.name||focused.route} {focused.carCount?'· '+focused.carCount+' cars':''}</p>
        <div className="next-stop-card"><span>NEXT STOP</span><strong>{focused.nextStop||'Not reported'}</strong><small>{focused.delayMinutes==null?'Delay not reported':focused.delayMinutes===0?'On time':Math.abs(focused.delayMinutes)+' min '+(focused.delayMinutes>0?'late':'early')}</small></div>
        <button className={'follow-button '+(follow===focused.id?'following':'')} onClick={()=>{if(follow===focused.id)setFollow(null);else startRide(focused)}}><Crosshair size={17}/>{follow===focused.id?'Stop following':'Ride view · follow train'}</button>
        {vehicleStops.length>0&&<div className="vehicle-next-list"><div className="section-label">UPCOMING STOP PREDICTIONS</div>{vehicleStops.map(a=><div className="vehicle-stop" key={a.stationId+'-'+a.at}><i style={{background:focused.color}}/><span>{STATION_BY_ID[a.stationId]?.name||a.destination||'Stop'}</span><b>{eta(a.at,now)===0?'Due':eta(a.at,now)+' min'}</b></div>)}</div>}
        {focused.currentStop&&<div className="vehicle-history">Last reported stop: <strong>{focused.currentStop}</strong></div>}
        {vehicleAlerts.length>0&&<div className="vehicle-alerts"><div className="section-label">LINE ALERTS</div>{vehicleAlerts.map(a=><details key={a.id}><summary>{a.title}</summary><p>{a.description}</p></details>)}</div>}
        <p className="vehicle-disclosure">{focused.positionKind==='estimated'?'Position is calculated from available stop predictions. ':'Position is reported by SEPTA. '}{focused.group==='metro'?'Underground trains are projected on the city surface. ':''}Ride view uses building cutaways and reduced heights. Rail artwork may align to nearby mapped tracks for display. Vehicle artwork is illustrative{focused.carCount?'':'; formation not reported'}.</p>
      </section>}
      {loading&&!activeRide&&<div className="ride-loading"><span className="ride-pulse"/> Finding a live SEPTA train…</div>}
      {activeRide&&focused&&<div className="ride-dock"><div className="ride-now"><span className="ride-pulse"/><div><small>LIVE RIDE · {focused.positionKind==='estimated'?'ESTIMATED':'SEPTA REPORTED'}</small><strong>{focused.destination||focused.route}</strong><span>{focused.group==='rail'?'Regional Rail train':focused.route} · {focused.label}</span></div></div><button className="ride-next" disabled={rideFleet.length<2} onClick={nextRide}>Next train <ChevronRight size={18}/></button><button className="ride-map" onClick={exploreMap}><Layers size={17}/> Map</button></div>}
      <div className="map-credit">Independent project · SEPTA data · <a target="_blank" rel="noreferrer" href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a> · OpenFreeMap</div>
      <div className="map-caption"><span className="caption-mark"><TrainFront size={17}/></span><div><strong>{follow&&focused?'Following '+focused.label:'Philadelphia, PA'}</strong><small>{live?'Live network':'Network map'} · Eastern time</small></div></div>
    </main>
  </div>;
}
