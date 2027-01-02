import { useEffect, useRef, useState } from 'react';
import { Map as LibreMap, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { ROUTES, STATIONS, ROUTE_BY_ID, visibleRoute, visibleVehicle } from '../data/network.js';
import { CITY_STYLE } from '../lib/cityStyle.js';

setWorkerUrl(workerUrl);
const CENTER = [-75.1636,39.9522];
const fc = features => ({ type:'FeatureCollection', features });
const feat = (type, coordinates, properties) => ({ type:'Feature', geometry:{type,coordinates},properties });
const filteredStations = (group,route) => STATIONS.filter(s => (group==='all' || s.groups.includes(group)) && (!route || s.routes.includes(route)));
function rectangle(p, bearing, offset, length, width) {
  const rad = bearing*Math.PI/180, lngScale = 111320*Math.cos(p[1]*Math.PI/180);
  const corners = [[-width/2,length/2],[width/2,length/2],[width/2,-length/2],[-width/2,-length/2],[-width/2,length/2]];
  return [corners.map(([x,y]) => [p[0]+(x*Math.cos(rad)+(y+offset)*Math.sin(rad))/lngScale,p[1]+(-x*Math.sin(rad)+(y+offset)*Math.cos(rad))/111320])];
}
function attachLayers(map) {
  for (const source of ['routes','stations','vehicles','cars']) map.addSource('pw-'+source,{ type:'geojson',data:fc([]) });
  const add = (id,type,source,paint,opts={}) => map.addLayer({id,type,source:'pw-'+source,paint,...opts});
  const rounded = {'line-cap':'round','line-join':'round'};
  add('pw-route-glow','line','routes',{'line-color':['get','color'],'line-width':8,'line-opacity':.16,'line-blur':2},{layout:rounded});
  add('pw-route-lines','line','routes',{'line-color':['get','color'],'line-width':['interpolate',['linear'],['zoom'],9,1.3,14,2.6,18,4.5],'line-opacity':.85},{layout:rounded});
  add('pw-stations','circle','stations',{'circle-radius':['interpolate',['linear'],['zoom'],9,2,15,4,18,6],'circle-color':'#18262f','circle-stroke-color':['get','color'],'circle-stroke-width':1.5});
  add('pw-station-names','symbol','stations',{'text-color':'#d4dddf','text-halo-color':'#111a21','text-halo-width':1.5},{minzoom:13.8,layout:{'text-field':['get','name'],'text-font':['Noto Sans Regular'],'text-size':11,'text-offset':[0,1.25],'text-anchor':'top','text-max-width':12}});
  add('pw-cars','fill-extrusion','cars',{'fill-extrusion-color':['get','color'],'fill-extrusion-height':['get','height'],'fill-extrusion-base':.5,'fill-extrusion-opacity':.98},{minzoom:15});
  add('pw-vehicle-glow','circle','vehicles',{'circle-color':['get','color'],'circle-radius':['case',['get','selected'],15,9],'circle-opacity':.23});
  add('pw-vehicles','circle','vehicles',{'circle-radius':['case',['get','selected'],7,4.5],'circle-color':['case',['get','estimated'],'#13232e',['get','color']],'circle-stroke-color':['get','color'],'circle-stroke-width':2});
  add('pw-vehicle-labels','symbol','vehicles',{'text-color':'#eef3f4','text-halo-color':'#0c171e','text-halo-width':1.8},{minzoom:14.4,layout:{'text-field':['get','label'],'text-font':['Noto Sans Regular'],'text-size':11,'text-offset':[0,-1.2],'text-anchor':'bottom','text-optional':true}});
}
function refresh(map, { vehicles, group, route, selectedId }) {
  const routes = ROUTES.filter(r => visibleRoute(r,group,route));
  map.getSource('pw-routes')?.setData(fc(routes.flatMap(r => r.paths.map(p => feat('LineString',p.coords,{id:r.id,color:r.color})))));
  map.getSource('pw-stations')?.setData(fc(filteredStations(group,route).map(s => feat('Point',s.coords,{id:s.id,name:s.name,color:ROUTE_BY_ID[s.routes[0]]?.color || '#cab5f5'}))));
  refreshVehicles(map,vehicles,group,route,selectedId);
}
function refreshVehicles(map,vehicles,group,route,selectedId) {
  const visible = vehicles.filter(v => visibleVehicle(v,group,route));
  map.getSource('pw-vehicles')?.setData(fc(visible.map(v => feat('Point',v.coords,{id:v.id,label:v.group==='rail'?v.label:v.route,color:v.color,estimated:v.positionKind==='estimated',selected:v.id===selectedId}))));
  map.getSource('pw-cars')?.setData(fc(visible.flatMap(v => {
    const long = v.group==='rail'||v.group==='metro', count = Math.min(v.carCount || 1,12), len = long?23:v.group==='bus'?12:18;
    return Array.from({length:count},(_,i) => feat('Polygon',rectangle(v.coords,v.bearing,-i*(len+2),len,long?3.2:2.7),{id:v.id,color:v.color,height:long?4.5:3.4}));
  })));
}
function Fallback({vehicles,group,route,onVehicle,onStation,loading}) {
  const ref = useRef(null), [view,setView] = useState('city');
  const [size,setSize] = useState([800,600]);
  useEffect(() => {
    const ro = new ResizeObserver(entries => {const r=entries[0].contentRect;setSize([r.width,r.height]);});
    if(ref.current) ro.observe(ref.current);
    return () => ro.disconnect();
  },[]);
  const [w,h]=size, scale=Math.min(w/(view==='city'?.19:.85),h/(view==='city'?.13:.63));
  const project = p => [w/2+(p[0]-CENTER[0])*scale,h/2-(p[1]-CENTER[1])*scale*1.28];
  return <div className="fallback" ref={ref}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-label="Geographic transit network fallback">
      <defs><pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#293941" strokeWidth=".6"/></pattern></defs>
      <rect width={w} height={h} fill="url(#grid)"/>
      {ROUTES.filter(r=>visibleRoute(r,group,route)).flatMap(r=>r.paths.map((p,i)=><polyline key={r.id+i} points={p.coords.map(c=>project(c).join(',')).join(' ')} stroke={r.color} strokeWidth="2.5" strokeOpacity=".8" fill="none"/>))}
      {filteredStations(group,route).map(s=>{const [x,y]=project(s.coords);return <circle key={s.id} cx={x} cy={y} r="3" fill="#12212b" stroke="#a9b7bc" onClick={()=>onStation(s.id)}><title>{s.name}</title></circle>})}
      {vehicles.filter(v=>visibleVehicle(v,group,route)).map(v=>{const [x,y]=project(v.coords);return <circle key={v.id} cx={x} cy={y} r="5" fill={v.color} stroke="#fff" onClick={()=>onVehicle(v.id)}><title>{v.route} {v.label}</title></circle>})}
    </svg>
    <div className="fallback-note">{loading?'Official route geometry · loading basemap':'Base map unavailable · official route geometry'} <button onClick={()=>setView(v=>v==='city'?'region':'city')}>{view==='city'?'Region':'City'}</button></div>
  </div>;
}
export default function MapView(props) {
  const {vehicles,group,route,selectedId,command,mode,followId,onVehicle,onStation}=props;
  const element=useRef(null), mapRef=useRef(null), current=useRef(props), last=useRef([]), frame=useRef(null);
  const [state,setState]=useState('loading');
  useEffect(()=>{current.current=props;},[props]);
  useEffect(()=>{
    let map, timer, checkTimer, resize, disposed=false, layerAttached=false;
    try {
      map=new LibreMap({container:element.current,style:CITY_STYLE,center:CENTER,zoom:13.5,pitch:48,bearing:-18,maxPitch:70,minZoom:8,attributionControl:{compact:true},antialias:true});
      mapRef.current=map;
      const failure=()=>{if(!disposed)setState('fallback')};
      timer=setTimeout(failure,12000);
      const checkRendered=()=>{
        if(disposed || !layerAttached) return;
        try {
          const geographic = map.queryRenderedFeatures({layers:['roads','building-footprints','water','place-names']}).length;
          const network = map.queryRenderedFeatures({layers:['pw-route-lines','pw-stations','pw-vehicles']}).length;
          if(geographic && network) { clearTimeout(timer); clearInterval(checkTimer); setState('ready'); }
        } catch { /* Tile and worker loading may not have completed. */ }
      };
      checkTimer=setInterval(checkRendered,500);
      map.on('load',()=>{
        if(disposed)return;
        attachLayers(map);layerAttached=true;refresh(map,current.current);last.current=current.current.vehicles;checkRendered();
        map.on('click','pw-vehicles',e=>{const id=e.features?.[0]?.properties.id;if(id)current.current.onVehicle(id)});
        map.on('click','pw-cars',e=>{const id=e.features?.[0]?.properties.id;if(id)current.current.onVehicle(id)});
        map.on('click','pw-stations',e=>{const id=e.features?.[0]?.properties.id;if(id)current.current.onStation(id)});
        for(const id of ['pw-vehicles','pw-cars','pw-stations']) {
          map.on('mouseenter',id,()=>map.getCanvas().style.cursor='pointer');
          map.on('mouseleave',id,()=>map.getCanvas().style.cursor='');
        }
      });
      map.on('error',e=>{if(!map.isStyleLoaded())console.warn('Map source:',e.error?.message)});
      map.on('webglcontextlost',failure);
      map.on('dragstart',()=>current.current.onReleaseFollow());
      resize=new ResizeObserver(()=>map.resize());resize.observe(element.current);
    }catch(e){console.warn('Map initialization:',e.message);queueMicrotask(()=>{if(!disposed)setState('fallback')})}
    return()=>{disposed=true;clearTimeout(timer);clearInterval(checkTimer);resize?.disconnect();cancelAnimationFrame(frame.current);map?.remove();mapRef.current=null;};
  },[]);
  useEffect(()=>{
    const map=mapRef.current;if(state!=='ready'||!map)return;
    refresh(map,current.current);
  },[state,group,route,selectedId]);
  useEffect(()=>{
    const map=mapRef.current;if(state!=='ready'||!map)return;
    cancelAnimationFrame(frame.current);
    const previous=new Map(last.current.map(v=>[v.id,v])), start=performance.now();
    const draw=now=>{
      const t=Math.min(1,(now-start)/1400);
      const eased=t*t*(3-2*t);
      const entries=vehicles.map(v=>{const p=previous.get(v.id);if(!p||Math.hypot(v.coords[0]-p.coords[0],v.coords[1]-p.coords[1])>.015)return v;return {...v,coords:v.coords.map((c,i)=>p.coords[i]+(c-p.coords[i])*eased)}});
      refreshVehicles(map,entries,current.current.group,current.current.route,current.current.selectedId);
      last.current=entries;
      if(t<1)frame.current=requestAnimationFrame(draw);
    };
    frame.current=requestAnimationFrame(draw);
    return()=>cancelAnimationFrame(frame.current);
  },[vehicles,state]);
  useEffect(()=>{
    const map=mapRef.current;if(state!=='ready'||!map||!command)return;
    if(command.type==='region')map.fitBounds([[-75.89,39.79],[-74.72,40.43]],{padding:55,duration:1100,pitch:0,bearing:0});
    else if(command.type==='city')map.flyTo({center:CENTER,zoom:13.5,pitch:mode==='3d'?48:0,bearing:mode==='3d'?-18:0,duration:1100});
    else if(command.type==='zoom')map.easeTo({zoom:map.getZoom()+command.delta,duration:280});
    else if(command.coords)map.flyTo({center:command.coords,zoom:command.type==='vehicle'?16.7:15.7,pitch:mode==='3d'?52:0,duration:1300});
  },[command,state,mode]);
  useEffect(()=>{const map=mapRef.current;if(state==='ready'&&map)map.easeTo({pitch:mode==='3d'?48:0,bearing:mode==='3d'?map.getBearing():0,duration:650})},[mode,state]);
  useEffect(()=>{const v=vehicles.find(v=>v.id===followId);if(state==='ready'&&v)mapRef.current?.easeTo({center:v.coords,duration:1400})},[vehicles,followId,state]);
  return <div className="map-stage"><div ref={element} className="map-canvas" style={{visibility:state==='ready'?'visible':'hidden'}} aria-label="Interactive Philadelphia transit map"/>
    {state!=='ready'&&<Fallback {...{vehicles,group,route,onVehicle,onStation}} loading={state==='loading'}/>}

  </div>;
}
