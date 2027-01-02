import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { ROUTES, STATIONS, ROUTE_BY_ID, visibleRoute, visibleVehicle } from '../data/network.js';
import { CITY_STYLE } from '../lib/cityStyle.js';
import { mapProtocol } from '../lib/cityTiles.js';
import { vehicleDimensions, rideCamera } from '../lib/vehicleGeometry.js';
import CityCanvas from './CityCanvas.jsx';

const {Map: LibreMap,addProtocol}=maplibregl;
addProtocol('pwcity',mapProtocol);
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
  for (const source of ['routes','stations','vehicles','cars','landmarks']) map.addSource('pw-'+source,{ type:'geojson',data:fc([]) });
  const add = (id,type,source,paint,opts={}) => map.addLayer({id,type,source:'pw-'+source,paint,...opts});
  const rounded = {'line-cap':'round','line-join':'round'};
  add('pw-route-glow','line','routes',{'line-color':['get','color'],'line-width':8,'line-opacity':.16,'line-blur':2},{layout:rounded});
  add('pw-route-lines','line','routes',{'line-color':['get','color'],'line-width':['interpolate',['linear'],['zoom'],9,1.3,14,2.6,18,4.5],'line-opacity':['interpolate',['linear'],['zoom'],13,.85,16.7,.48,19,.20]},{layout:rounded});
  add('pw-stations','circle','stations',{'circle-radius':['interpolate',['linear'],['zoom'],9,2,15,3,18,4],'circle-color':'#18262f','circle-stroke-color':['get','color'],'circle-stroke-width':1.5});
  add('pw-station-names','symbol','stations',{'text-color':'#d4dddf','text-halo-color':'#111a21','text-halo-width':1.5},{minzoom:13.7,layout:{'text-field':['get','name'],'text-font':['Noto Sans Regular'],'text-size':['interpolate',['linear'],['zoom'],14,11,18,14],'text-offset':[0,1.25],'text-anchor':'top','text-max-width':12}});
  add('pw-cars','fill-extrusion','cars',{'fill-extrusion-color':['get','color'],'fill-extrusion-height':['get','height'],'fill-extrusion-base':['get','base'],'fill-extrusion-opacity':1},{minzoom:15});
  add('pw-vehicle-glow','circle','vehicles',{'circle-color':['get','color'],'circle-radius':['interpolate',['linear'],['zoom'],13,['case',['get','selected'],19,15],16.7,0],'circle-opacity':.23});
  add('pw-vehicles','circle','vehicles',{'circle-radius':['interpolate',['linear'],['zoom'],13,['case',['get','selected'],13,10],16.7,0],'circle-color':['case',['get','estimated'],'#13232e',['get','color']],'circle-stroke-color':['get','color'],'circle-stroke-width':['interpolate',['linear'],['zoom'],15,2,16.7,0]});
  const c=document.createElement('canvas');c.width=24;c.height=24;const g=c.getContext('2d');g.fillStyle='#142833';g.beginPath();g.roundRect(5,2,14,20,4);g.fill();g.fillStyle='#f4f6f1';g.fillRect(8,5,8,6);g.fillRect(8,15,3,3);g.fillRect(13,15,3,3);map.addImage('pw-train-icon',g.getImageData(0,0,24,24));
  add('pw-vehicle-symbols','symbol','vehicles',{}, {maxzoom:16.7,layout:{'icon-image':'pw-train-icon','icon-size':.85,'icon-allow-overlap':true,'icon-rotate':['get','bearing'],'icon-rotation-alignment':'map'}});
  map.getSource('pw-landmarks').setData(fc([
    feat('Point',[-75.1636,39.9524],{name:'City Hall'}),feat('Point',[-75.1815,39.9557],{name:'30th Street Station'}),
    feat('Point',[-75.1655,39.9528],{name:'LOVE Park'}),feat('Point',[-75.1503,39.9489],{name:'Independence Hall'}),
    feat('Point',[-75.1808,39.9656],{name:'Philadelphia Museum of Art'})
  ]));
  add('pw-landmarks','symbol','landmarks',{'text-color':'#eff5e0','text-halo-color':'#1b252c','text-halo-width':1.8},{minzoom:13.9,maxzoom:17.5,layout:{'text-field':['get','name'],'text-font':['Noto Sans Regular'],'text-size':13,'text-anchor':'top','text-offset':[0,.5],'text-max-width':8}});
  add('pw-vehicle-labels','symbol','vehicles',{'text-color':'#eef3f4','text-halo-color':'#0c171e','text-halo-width':1.8},{minzoom:10.5,layout:{'text-field':['step',['zoom'],['get','label'],17.4,['concat','SEPTA · ',['get','label']]],'text-font':['Noto Sans Regular'],'text-size':11,'text-offset':[0,-1.8],'text-anchor':'bottom','text-optional':true}});
}
function refresh(map, { vehicles, group, route, selectedId }) {
  const routes = ROUTES.filter(r => visibleRoute(r,group,route));
  map.getSource('pw-routes')?.setData(fc(routes.flatMap(r => r.paths.map(p => feat('LineString',p.coords,{id:r.id,color:r.color})))));
  map.getSource('pw-stations')?.setData(fc(filteredStations(group,route).map(s => feat('Point',s.coords,{id:s.id,name:s.name,color:ROUTE_BY_ID[s.routes[0]]?.color || '#cab5f5'}))));
  refreshVehicles(map,vehicles,group,route,selectedId);
}
function refreshVehicles(map,vehicles,group,route,selectedId) {
  const visible = vehicles.filter(v => visibleVehicle(v,group,route));
  map.getSource('pw-vehicles')?.setData(fc(visible.map(v => feat('Point',v.coords,{id:v.id,label:v.group==='rail'?'RR '+v.label:v.route,bearing:v.bearing,color:v.color,estimated:v.positionKind==='estimated',selected:v.id===selectedId}))));
  map.getSource('pw-cars')?.setData(fc(visible.flatMap(v => {
    const d=vehicleDimensions(v);
    return Array.from({length:d.count},(_,i)=>{
      const offset=-i*(d.length+1.2);
      return [
        feat('Polygon',rectangle(v.coords,v.bearing,offset,d.length,d.width),{id:v.id,color:'#adbac2',base:.3,height:d.height-.2}),
        feat('Polygon',rectangle(v.coords,v.bearing,offset,d.length-.3,d.width+.045),{id:v.id,color:v.color,base:.85,height:1.45}),
        feat('Polygon',rectangle(v.coords,v.bearing,offset,d.length-.5,d.width*.9),{id:v.id,color:'#728792',base:d.height-.2,height:d.height+.04}),
      ];
    }).flat();
  })));
}
function WebGLMap(props) {
  const {vehicles,group,route,selectedId,command,mode,followId}=props;
  const element=useRef(null), mapRef=useRef(null), modelRef=useRef(null), current=useRef(props), last=useRef([]), frame=useRef(null);
  const [state,setState]=useState('loading');
  useEffect(()=>{current.current=props;},[props]);
  useEffect(()=>{
    let map, timer, checkTimer, resize, disposed=false, layerAttached=false;
    try {
      map=new LibreMap({container:element.current,style:CITY_STYLE,center:CENTER,zoom:14.15,pitch:48,bearing:-16,maxPitch:70,minZoom:8,maxBounds:[[-76.75,38.9],[-73.6,41.2]],attributionControl:{compact:true},antialias:false,fadeDuration:120});
      mapRef.current=map;
      const failure=()=>{if(!disposed)setState('fallback')};
      timer=setTimeout(failure,10000);
      const checkRendered=()=>{
        if(disposed || !layerAttached) return;
        try {
          const geographic = map.queryRenderedFeatures({layers:['roads','building-footprints','water','place-names']}).length;
          const network = map.queryRenderedFeatures({layers:['pw-route-lines','pw-stations','pw-vehicles']}).length;
          if(geographic && network) { clearTimeout(timer); clearInterval(checkTimer); setState('ready'); }
        } catch { /* Tile and worker loading may not have completed. */ }
      };
      checkTimer=setInterval(checkRendered,500);
      const initializeLayers=()=>{
        if(disposed||layerAttached)return;
        try{attachLayers(map);layerAttached=true;refresh(map,current.current);last.current=current.current.vehicles;
          import('../lib/trainModels.js').then(({createTrainLayer})=>{
            if(disposed)return;const layer=createTrainLayer(maplibregl);modelRef.current=layer;map.addLayer(layer,'pw-vehicle-labels');layer.setVehicles(current.current.vehicles.filter(v=>visibleVehicle(v,current.current.group,current.current.route)));
          }).catch(e=>console.warn('Optional detailed train layer:',e.message));
        }catch(e){console.warn('Transit map layers:',e.message);if(!layerAttached)return;}
        checkRendered();
        map.on('click','pw-vehicles',e=>{const id=e.features?.[0]?.properties.id;if(id)current.current.onVehicle(id)});
        map.on('click','pw-vehicle-symbols',e=>{const id=e.features?.[0]?.properties.id;if(id)current.current.onVehicle(id)});
        map.on('click','pw-cars',e=>{const id=e.features?.[0]?.properties.id;if(id)current.current.onVehicle(id)});
        map.on('click','pw-stations',e=>{const id=e.features?.[0]?.properties.id;if(id)current.current.onStation(id)});
        for(const id of ['pw-vehicles','pw-vehicle-symbols','pw-cars','pw-stations']) {
          map.on('mouseenter',id,()=>map.getCanvas().style.cursor='pointer');
          map.on('mouseleave',id,()=>map.getCanvas().style.cursor='');
        }
      };
      map.once('style.load',initializeLayers);map.once('load',initializeLayers);
      map.on('error',e=>{if(!map.isStyleLoaded())console.warn('Map source:',e.error?.message)});
      map.on('webglcontextlost',failure);
      map.on('dragstart',()=>current.current.onReleaseFollow());
      resize=new ResizeObserver(()=>map.resize());resize.observe(element.current);
    }catch(e){console.warn('Map initialization:',e.message);queueMicrotask(()=>{if(!disposed)setState('fallback')})}
    return()=>{disposed=true;clearTimeout(timer);clearInterval(checkTimer);resize?.disconnect();cancelAnimationFrame(frame.current);map?.remove();mapRef.current=null;modelRef.current=null;};
  },[]);
  useEffect(()=>{
    const map=mapRef.current;if(state!=='ready'||!map)return;
    refresh(map,current.current);modelRef.current?.setVehicles(current.current.vehicles.filter(v=>visibleVehicle(v,group,route)));
  },[state,group,route,selectedId]);
  useEffect(()=>{
    const map=mapRef.current;if(state!=='ready'||!map)return;
    cancelAnimationFrame(frame.current);
    const previous=new Map(last.current.map(v=>[v.id,v])), start=performance.now();let lastDraw=0;
    const draw=now=>{
      const t=Math.min(1,(now-start)/1400);if(t<1&&now-lastDraw<40){frame.current=requestAnimationFrame(draw);return;}lastDraw=now;
      const eased=t*t*(3-2*t);
      const entries=vehicles.map(v=>{const p=previous.get(v.id);if(!p||Math.hypot(v.coords[0]-p.coords[0],v.coords[1]-p.coords[1])>.015)return v;return {...v,coords:v.coords.map((c,i)=>p.coords[i]+(c-p.coords[i])*eased)}});
      refreshVehicles(map,entries,current.current.group,current.current.route,current.current.selectedId);modelRef.current?.setVehicles(entries.filter(v=>visibleVehicle(v,current.current.group,current.current.route)));
      last.current=entries;
      if(t<1)frame.current=requestAnimationFrame(draw);
    };
    frame.current=requestAnimationFrame(draw);
    return()=>cancelAnimationFrame(frame.current);
  },[vehicles,state]);
  useEffect(()=>{
    const map=mapRef.current;if(state!=='ready'||!map||!command)return;
    if(command.type==='region')map.fitBounds([[-75.89,39.79],[-74.72,40.43]],{padding:55,duration:1100,pitch:0,bearing:0});
    else if(command.type==='city')map.flyTo({center:CENTER,zoom:14.15,pitch:mode==='3d'?48:0,bearing:mode==='3d'?-16:0,duration:1100});
    else if(command.type==='zoom')map.easeTo({zoom:map.getZoom()+command.delta,duration:280});
    else if(command.coords){
      const v=current.current.vehicles.find(v=>v.id===current.current.selectedId);
      const pose=command.type==='vehicle'&&v?rideCamera(v,map.getContainer().clientWidth<600):{center:command.coords,zoom:16,pitch:48,bearing:map.getBearing()};
      map.flyTo({...pose,pitch:mode==='3d'?pose.pitch:0,bearing:mode==='3d'?pose.bearing:0,offset:command.type==='vehicle'?(map.getContainer().clientWidth<760?[0,100]:[-115,12]):[0,0],duration:1050});
    }
  },[command,state,mode]);
  useEffect(()=>{const map=mapRef.current;if(state==='ready'&&map)map.easeTo({pitch:mode==='3d'?(followId?56:48):0,bearing:mode==='3d'?map.getBearing():0,duration:650})},[mode,state,followId]);
  useEffect(()=>{
    const m=mapRef.current;if(state!=='ready'||!m)return;
    // Ride view simplifies vertical massing while retaining actual building footprints.
    m.setPaintProperty('city-blocks','fill-extrusion-height',selectedId?['min',2.6,['*',.24,['coalesce',['get','render_height'],10]]]:['coalesce',['get','render_height'],10]);
    m.setPaintProperty('city-blocks','fill-extrusion-base',selectedId?0:['coalesce',['get','render_min_height'],0]);
  },[selectedId,state]);
  useEffect(()=>{const v=vehicles.find(v=>v.id===followId);const m=mapRef.current;if(state==='ready'&&m&&v){const pose=rideCamera(v,m.getContainer().clientWidth<600);m.easeTo({center:pose.center,bearing:mode==='3d'?pose.bearing:0,pitch:mode==='3d'?pose.pitch:0,offset:m.getContainer().clientWidth<760?[0,100]:[-115,12],duration:1400});}},[vehicles,followId,state,mode]);
  return <div className="map-stage"><div ref={element} className="map-canvas" style={{opacity:state==='ready'?1:0,pointerEvents:state==='ready'?'auto':'none'}} aria-label="Interactive Philadelphia transit map"/>
    {state!=='ready'&&<CityCanvas {...props} loading={state==='loading'}/>}

  </div>;
}

// The CPU-backed renderer is the first view. Some compositors report a valid
// WebGL scene and rendered features while visibly presenting a blank frame.
// Keep the detailed GPU renderer available with a direct switch back to Canvas.
export default function MapView(props) {
  const [enhanced,setEnhanced]=useState(false);
  return <>
    {enhanced?<WebGLMap {...props}/>:<div className="map-stage"><CityCanvas {...props} loading={false}/></div>}
    <div className="view-toggle" style={{position:'absolute',right:17,bottom:44,zIndex:6}}>
      <button aria-pressed={enhanced} title={enhanced?'Return to the compatibility map':'Try the enhanced GPU city renderer'} onClick={()=>setEnhanced(v=>!v)}>{enhanced?'Standard map':'Enhanced 3D'}</button>
    </div>
  </>;
}
