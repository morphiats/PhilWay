import { useEffect, useMemo, useRef, useState } from 'react';
import { cityGeometry, world, tileAt } from '../lib/cityTiles.js';
import { rideCamera, interpolateVehicle } from '../lib/vehicleGeometry.js';
import { CENTER,clamp,projectFactory,paintCityFrame } from '../lib/cityPainter.js';
export default function CityCanvas({vehicles,group,route,selectedId,command,mode,followId,onVehicle,onStation,onReleaseFollow,loading}){
 const canvas=useRef(null),container=useRef(null),hit=useRef([]),drag=useRef(null);
 const [size,setSize]=useState([900,600]),[view,setView]=useState({center:CENTER,zoom:14.15,bearing:-16,pitch:48});
 const [tiles,setTiles]=useState({}),[pending,setPending]=useState(true);
 const camera=useRef(view), liveRef=useRef({vehicles,selectedId,size});
 const [displayVehicles,setDisplayVehicles]=useState(vehicles),displayRef=useRef(vehicles);
 useEffect(()=>{const prior=new Map(displayRef.current.map(v=>[v.id,v]));const start=performance.now();let frame,last=0;const draw=now=>{const t=Math.min(1,(now-start)/1700);if(t===1||now-last>=55){last=now;const points=vehicles.map(v=>interpolateVehicle(prior.get(v.id),v,t*t*(3-2*t)));displayRef.current=points;setDisplayVehicles(points)}if(t<1)frame=requestAnimationFrame(draw)};frame=requestAnimationFrame(draw);return()=>cancelAnimationFrame(frame)},[vehicles]);
 useEffect(()=>{liveRef.current={vehicles,selectedId,size}},[vehicles,selectedId,size]);
 useEffect(()=>{camera.current=view;},[view]);
 useEffect(()=>{const ro=new ResizeObserver(e=>{const r=e[0].contentRect;setSize([Math.max(1,r.width),Math.max(1,r.height)])});if(container.current)ro.observe(container.current);return()=>ro.disconnect()},[]);
 useEffect(()=>{if(!command)return;setView(v=>{
   if(command.type==='city')return {center:CENTER,zoom:14.15,bearing:mode==='3d'?-16:0,pitch:mode==='3d'?48:0};
   if(command.type==='region')return {center:world([-75.29,40.09]),zoom:9.6,bearing:0,pitch:0};
   if(command.type==='zoom')return {...v,zoom:clamp(v.zoom+command.delta,8.5,20)};
   if(command.coords){
     const vData=liveRef.current,vehicle=vData.vehicles.find(v=>v.id===vData.selectedId),pose=command.type==='vehicle'&&vehicle?rideCamera(vehicle,vData.size[0]<760):{center:command.coords,zoom:16,pitch:48,bearing:v.bearing};
     return {...v,...pose,center:world(pose.center),pitch:mode==='3d'?pose.pitch:0,bearing:mode==='3d'?pose.bearing:0};
   }
   return v;
 })},[command,mode]);
 useEffect(()=>{setView(v=>({...v,pitch:mode==='3d'?(followId?58:48):0,bearing:mode==='3d'?v.bearing:0}))},[mode,followId]);
 useEffect(()=>{const follow=displayVehicles.find(v=>v.id===followId);if(follow){const pose=rideCamera(follow,size[0]<760);setView(v=>({...v,center:world(pose.center),bearing:mode==='3d'?pose.bearing:0,pitch:mode==='3d'?pose.pitch:0}));}},[displayVehicles,followId,mode,size]);
 const tz=clamp(Math.floor(view.zoom),8,14),[tx,ty]=tileAt(view.center,tz),cx=Math.floor(tx),cy=Math.floor(ty);
 const tileKeys=useMemo(()=>{
   const radius=1;const keys=[];
   for(let x=cx-radius;x<=cx+radius;x++)for(let y=cy-radius;y<=cy+radius;y++)keys.push([tz,x,y]);
   return keys.sort((a,b)=>Math.hypot(a[1]-cx,a[2]-cy)-Math.hypot(b[1]-cx,b[2]-cy));
 },[tz,cx,cy]); // refresh only on tile boundary
 useEffect(()=>{
  let active=true;const controller=new AbortController();
  const core=[[14,4770,6205],[14,4771,6205]];
  for(const t of core){cityGeometry(...t,controller.signal).then(features=>{if(active)setTiles(v=>({...v,[t.join('/')]:features}))}).catch(()=>{});}
  return()=>{active=false;controller.abort();};
 },[]);
 useEffect(()=>{
  let active=true;const controller=new AbortController();const timer=setTimeout(()=>{
    setPending(true);
    Promise.allSettled(tileKeys.map(t=>cityGeometry(...t,controller.signal).then(features=>{if(active)setTiles(v=>({...v,[t.join('/')]:features}))}))).then(()=>{if(active)setPending(false)});
  },140);
  return()=>{active=false;clearTimeout(timer);controller.abort();};
 },[tileKeys]);
 useEffect(()=>{
   const c=canvas.current;if(!c)return;const [w,h]=size,dpr=Math.min(window.devicePixelRatio||1,1.6);
   c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);const ctx=c.getContext('2d');if(!ctx)return;ctx.scale(dpr,dpr);
   hit.current=paintCityFrame(ctx,{size,view,tiles,tileKeys,tz,displayVehicles,group,route,selectedId});
 },[size,view,tiles,tileKeys,tz,displayVehicles,group,route,selectedId]);
 function down(e){drag.current={x:e.clientX,y:e.clientY,view:camera.current,moved:false};e.currentTarget.setPointerCapture(e.pointerId);}
 function move(e){
   const d=drag.current;if(!d)return;const dx=e.clientX-d.x,dy=e.clientY-d.y;if(Math.hypot(dx,dy)<4&&!d.moved)return;if(!d.moved)onReleaseFollow();d.moved=true;
   const project=projectFactory(d.view,...size,!!selectedId),delta=project.unprojectDelta(dx,dy);
   setView(v=>({...v,center:[d.view.center[0]-delta[0],d.view.center[1]-delta[1]]}));
 }
 function up(e){
   const d=drag.current;drag.current=null;if(!d||d.moved)return;
   const rect=e.currentTarget.getBoundingClientRect(),point=[e.clientX-rect.left,e.clientY-rect.top];
   const candidates=hit.current.filter(h=>Math.hypot(h.p[0]-point[0],h.p[1]-point[1])<h.r).sort((a,b)=>Number(b.type==='vehicle')-Number(a.type==='vehicle')||Math.hypot(a.p[0]-point[0],a.p[1]-point[1])-Math.hypot(b.p[0]-point[0],b.p[1]-point[1]));
   if(candidates[0]){if(candidates[0].type==='vehicle')onVehicle(candidates[0].id);else onStation(candidates[0].id);}
 }
 useEffect(()=>{const el=canvas.current;const wheel=e=>{e.preventDefault();onReleaseFollow();setView(v=>({...v,zoom:clamp(v.zoom-e.deltaY*.004,8.5,20)}));};el?.addEventListener('wheel',wheel,{passive:false});return()=>el?.removeEventListener('wheel',wheel)},[onReleaseFollow]);
 const realTiles=tileKeys.some(t=>Boolean(tiles[t.join('/')]));
 return <div ref={container} className="city-canvas-layer"><canvas ref={canvas} aria-label="Philadelphia city map with real geographic data and transit vehicles" className="city-canvas" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={()=>{drag.current=null;}}/><div className="canvas-status"><span className="canvas-status-dot"/>{loading?'Philadelphia · loading interactive map':realTiles?'Philadelphia · local city renderer':'Transit geometry · city tiles unavailable'}{pending&&!loading&&' · loading tiles'}</div></div>;
}
