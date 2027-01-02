import { useEffect, useMemo, useRef, useState } from 'react';
import { cityGeometry, world, tileAt, pixelsPerMeter } from '../lib/cityTiles.js';
import { ROUTES, STATIONS, ROUTE_BY_ID, visibleRoute, visibleVehicle } from '../data/network.js';
import { vehicleDimensions, rideCamera } from '../lib/vehicleGeometry.js';
const CENTER=world([-75.1636,39.9522]);
const NETWORK=ROUTES.map(r=>({...r,paths:r.paths.map(p=>p.coords.map(world))}));
const STOPS=STATIONS.map(s=>({...s,p:world(s.coords)}));
const PALETTE={water:'#173849',land:'#24332f',park:'#2c443b',industrial:'#354044'};
const LANDMARKS=[['City Hall',[-75.1636,39.9524]],['30th Street Station',[-75.1815,39.9557]],['LOVE Park',[-75.1655,39.9528]],['Independence Hall',[-75.1503,39.9489]],['Philadelphia Museum of Art',[-75.1808,39.9656]]].map(([label,p])=>({label,p:world(p)}));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function projectFactory(view,w,h,focus=false){
 const s=pixelsPerMeter(view.zoom),theta=view.bearing*Math.PI/180,pitch=view.pitch*Math.PI/180,c=Math.cos(theta),b=Math.sin(theta),cp=Math.cos(pitch),sp=Math.sin(pitch);
 const offset=focus?(w<760?[0,Math.min(115,h*.16)]:[-Math.min(130,w*.125),8]):[0,0];
 return {s,project:([x,y],height=0)=>{const dx=x-view.center[0],dy=y-view.center[1];return [w/2+offset[0]+s*(dx*c+dy*b),h/2+offset[1]+s*((-dx*b+dy*c)*cp-height*sp)];},unprojectDelta:(dx,dy)=>[(dx*c-dy/cp*b)/s,(dx*b+dy/cp*c)/s]};
}
function path(ctx,points,close=false){if(!points.length)return;ctx.moveTo(points[0][0],points[0][1]);for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);if(close)ctx.closePath();}
function polygon(ctx,points,fill,stroke){ctx.beginPath();path(ctx,points,true);if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.7;ctx.stroke();}}
function drawLines(ctx,feature,project,stroke,width){
 ctx.beginPath();for(const p of feature.paths)path(ctx,p.map(v=>project(v)));
 ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke();
}
function drawFill(ctx,feature,project,fill){
 ctx.beginPath();for(const p of feature.paths)path(ctx,p.map(v=>project(v)),true);ctx.fillStyle=fill;ctx.fill('evenodd');
}
function shade(hex,f){const n=parseInt(hex.slice(1),16);return '#'+[n>>16,n>>8&255,n&255].map(x=>clamp(Math.round(x*f),0,255).toString(16).padStart(2,'0')).join('');}
function extrude(ctx,ring,project,height,base,color){
 const low=ring.map(p=>project(p,base)),high=ring.map(p=>project(p,height));
 const sides=[];
 for(let i=1;i<low.length;i++){const a=low[i-1],b=low[i];sides.push({points:[a,b,high[i],high[i-1]],depth:(a[1]+b[1])/2,tone:shade(color, b[0]>a[0]?.72:.53)});}
 sides.sort((a,b)=>a.depth-b.depth);for(const side of sides)polygon(ctx,side.points,side.tone);
 polygon(ctx,high,color,shade(color,.8));
}
function carRing(center,bearing,offset,l,w){
 const a=bearing*Math.PI/180,rx=Math.cos(a),ry=Math.sin(a),fx=Math.sin(a),fy=-Math.cos(a);
 return [[-w/2,-l/2],[w/2,-l/2],[w/2,l/2],[-w/2,l/2],[-w/2,-l/2]].map(([x,y])=>[center[0]+x*rx+(y+offset)*fx,center[1]+x*ry+(y+offset)*fy]);
}
function drawTrain(ctx,v,project,z,s,selected){
 const d=vehicleDimensions(v),center=world(v.coords),angle=v.bearing*Math.PI/180, cars=[];
 for(let i=0;i<d.count;i++){
  const off=-i*(d.length+1.2);
  const ring=carRing(center,v.bearing,off,d.length,d.width),p=project(ring[0]);
  cars.push({ring,off,depth:p[1]});
 }
 cars.sort((a,b)=>a.depth-b.depth);
 for(const {ring,off} of cars){
   extrude(ctx,ring,project,d.height-.2,.35,'#b7c5cc');
   extrude(ctx,carRing(center,v.bearing,off,d.length-.25,d.width+.025),project,1.45,.85,v.color);
   const roof=carRing(center,v.bearing,off,d.length-.45,d.width*.93);extrude(ctx,roof,project,d.height+.08,d.height-.2,'#778c97');
   const steps=d.type==='bus'?5:7;
   // Dark window strip and separated windows on both sides.
   for(const side of [-1,1]){
    for(let k=0;k<steps;k++){
      const y=off+(k-(steps-1)/2)*((d.length-3)/steps), ring2=carRing([center[0]+side*Math.cos(angle)*d.width*.48,center[1]+side*Math.sin(angle)*d.width*.48],v.bearing,y,(d.length-3)/steps*.64,.13);
      extrude(ctx,ring2,project,d.height-1.0,d.height-1.77,'#172c3a');
    }
   }
   if(z>17.6 && s*d.length>23){
    const a=project([center[0]+(off-d.length*.25)*Math.sin(angle),center[1]-(off-d.length*.25)*Math.cos(angle)],d.height+.09);
    const b=project([center[0]+(off+d.length*.25)*Math.sin(angle),center[1]-(off+d.length*.25)*Math.cos(angle)],d.height+.09);
    let rot=Math.atan2(b[1]-a[1],b[0]-a[0]);if(rot>Math.PI/2||rot<-Math.PI/2)rot+=Math.PI;
    ctx.save();ctx.translate((a[0]+b[0])/2,(a[1]+b[1])/2);ctx.rotate(rot);ctx.font='800 '+clamp(s*d.width*1.3,7,16)+'px Arial';ctx.fillStyle='#f3f7f8';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('SEPTA',0,0);ctx.restore();
   }
 }
 const head=project([center[0]+Math.sin(angle)*d.length/2,center[1]-Math.cos(angle)*d.length/2],1.55);
 ctx.beginPath();ctx.arc(head[0],head[1],Math.max(1.2,s*.22),0,Math.PI*2);ctx.fillStyle='#fff6ba';ctx.fill();
 if(selected){const p=project(center,d.height+.4);ctx.strokeStyle='#d8fa76';ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(p[0],p[1],Math.max(8,s*d.width),0,Math.PI*2);ctx.stroke();}
}
function label(ctx,text,p,color,size=11){
 ctx.font='600 '+size+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.strokeStyle='#16232a';ctx.lineWidth=3;ctx.strokeText(text,p[0],p[1]);ctx.fillStyle=color;ctx.fillText(text,p[0],p[1]);
}
export default function CityCanvas({vehicles,group,route,selectedId,command,mode,followId,onVehicle,onStation,onReleaseFollow,loading}){
 const canvas=useRef(null),container=useRef(null),hit=useRef([]),drag=useRef(null);
 const [size,setSize]=useState([900,600]),[view,setView]=useState({center:CENTER,zoom:14.15,bearing:-16,pitch:48});
 const [tiles,setTiles]=useState({}),[pending,setPending]=useState(true);
 const camera=useRef(view), liveRef=useRef({vehicles,selectedId,size});
 useEffect(()=>{liveRef.current={vehicles,selectedId,size}},[vehicles,selectedId,size]);
 useEffect(()=>{camera.current=view;},[view]);
 useEffect(()=>{const ro=new ResizeObserver(e=>{const r=e[0].contentRect;setSize([Math.max(1,r.width),Math.max(1,r.height)])});if(container.current)ro.observe(container.current);return()=>ro.disconnect()},[]);
 useEffect(()=>{if(!command)return;setView(v=>{
   if(command.type==='city')return {center:CENTER,zoom:14.15,bearing:mode==='3d'?-16:0,pitch:mode==='3d'?48:0};
   if(command.type==='region')return {center:world([-75.29,40.09]),zoom:9.6,bearing:0,pitch:0};
   if(command.type==='zoom')return {...v,zoom:clamp(v.zoom+command.delta,8.5,20)};
   if(command.coords){
     const vData=liveRef.current,vehicle=vData.vehicles.find(v=>v.id===vData.selectedId),pose=command.type==='vehicle'&&vehicle?rideCamera(vehicle,vData.size[0]<600):{center:command.coords,zoom:16,pitch:48,bearing:v.bearing};
     return {...v,...pose,center:world(pose.center),pitch:mode==='3d'?pose.pitch:0,bearing:mode==='3d'?pose.bearing:0};
   }
   return v;
 })},[command,mode]);
 useEffect(()=>{setView(v=>({...v,pitch:mode==='3d'?(followId?56:48):0,bearing:mode==='3d'?v.bearing:0}))},[mode,followId]);
 useEffect(()=>{const follow=vehicles.find(v=>v.id===followId);if(follow){const pose=rideCamera(follow,size[0]<600);setView(v=>({...v,center:world(pose.center),bearing:mode==='3d'?pose.bearing:0,pitch:mode==='3d'?pose.pitch:0}));}},[vehicles,followId,mode,size]);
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
   ctx.fillStyle='#26333b';ctx.fillRect(0,0,w,h);
   const {project,s}=projectFactory(view,w,h,!!selectedId),r=Math.hypot(w,h)/(s*Math.max(.43,Math.cos(view.pitch*Math.PI/180)))*.63;
   function near(b){return b[2]>=view.center[0]-r&&b[0]<=view.center[0]+r&&b[3]>=view.center[1]-r&&b[1]<=view.center[1]+r;}
   let features=tileKeys.flatMap(t=>tiles[t.join('/')]||[]);
   if(tz===14){for(const key of ['14/4770/6205','14/4771/6205'])if(!tileKeys.some(t=>t.join('/')===key)&&tiles[key])features.push(...tiles[key]);}
   // The bundled starter tiles can be shown while neighboring tiles load.
   if(!features.length&&tz>=13)features=['14/4770/6205','14/4771/6205'].flatMap(k=>tiles[k]||[]);
   features=features.filter(f=>near(f.bounds));
   for(const f of features)if(['landuse','landcover','park','water'].includes(f.name)&&f.type===3)drawFill(ctx,f,project,f.name==='water'?PALETTE.water:f.name==='park'?PALETTE.park:f.kind==='industrial'?PALETTE.industrial:PALETTE.land);
   for(const f of features)if(f.name==='waterway')drawLines(ctx,f,project,'#28536a',clamp(s*4,.8,4));
   for(const f of features)if(f.name==='transportation'&&f.kind!=='rail'&&f.kind!=='path'){
     const main=['motorway','trunk','primary'].includes(f.kind),width=clamp(s*(main?14:8),.7,24);
     drawLines(ctx,f,project,'#1c282f',width+1);drawLines(ctx,f,project,main?'#697781':'#475760',width);
   }
   for(const f of features)if(f.name==='transportation'&&f.kind==='rail')drawLines(ctx,f,project,'#9a98a8',clamp(s*3,.8,7));
   // Actual building footprints and heights, painted from far to near. No procedural building locations.
   if(view.zoom>=12.6){
     const rings=[];
     for(const f of features)if(f.name==='building')for(const ring of f.paths){
       if(ring.length<4)continue;const p=project(ring[0]);if(p[0]<-150||p[0]>w+150||p[1]<-180||p[1]>h+180)continue;
       rings.push({ring,height:view.pitch>0?(selectedId?Math.min(3.8,.24*f.height):f.height):0,base:view.pitch>0&&!selectedId?Math.min(f.base,f.height):0,depth:p[1]});
     }
     rings.sort((a,b)=>a.depth-b.depth);
     for(const b of rings){const color=b.height>18?'#63737d':'#485b65';if(b.height>0)extrude(ctx,b.ring,project,b.height,b.base,color);else polygon(ctx,b.ring.map(p=>project(p)),color,'#34434e');}
   }
   // Surface projection for underground Metro is intentionally visible above roofs/streets.
   const routes=NETWORK.filter(r=>visibleRoute(r,group,route));
   for(const r of routes){
     ctx.beginPath();for(const points of r.paths)path(ctx,points.map(p=>project(p,.3)));ctx.strokeStyle=r.color;ctx.globalAlpha=view.zoom>17?.44:.85;ctx.lineWidth=view.zoom>17?Math.max(1,Math.min(4,s*.9)):2.6;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();ctx.globalAlpha=1;
   }
   const occupied=[];
   function place(text,p,color,sz=11){if(!text||p[0]<25||p[0]>w-25||p[1]<15||p[1]>h-15)return;const width=Math.min(180,text.length*sz*.55);if(occupied.some(a=>Math.abs(p[0]-a.x)<(width+a.w)/2+6&&Math.abs(p[1]-a.y)<17))return;occupied.push({x:p[0],y:p[1],w:width});label(ctx,text,p,color,sz);}
   if(view.zoom>13.1){
     for(const l of LANDMARKS)place(l.label,project(l.p,1),'#edf5db',13);
     for(const f of features)if(['transportation_name','water_name','place'].includes(f.name)&&f.label&&(view.zoom>15||f.name!=='transportation_name'||['primary','trunk','motorway'].includes(f.kind))){
       const points=f.paths[0];if(points?.length)place(f.label,project(points[Math.floor(points.length/2)],.3),'#bccbd1',view.zoom>16?12:10);
     }
   }
   const hits=[];
   for(const st of STOPS){
     if((group!=='all'&&!st.groups.includes(group))||(route&&!st.routes.includes(route)))continue;
     const p=project(st.p,.6);if(p[0]<0||p[0]>w||p[1]<0||p[1]>h)continue;
     ctx.beginPath();ctx.arc(p[0],p[1],view.zoom>16?3.7:2.5,0,Math.PI*2);ctx.fillStyle='#17252d';ctx.fill();ctx.strokeStyle=ROUTE_BY_ID[st.routes[0]]?.color||'#cdb4f3';ctx.lineWidth=1.5;ctx.stroke();hits.push({id:st.id,type:'station',p,r:9});
     if(view.zoom>14.5)place(st.name,[p[0],p[1]+15],'#e6eef0',view.zoom>17?13:11);
   }
   for(const v of vehicles.filter(v=>visibleVehicle(v,group,route))){
     const p=project(world(v.coords),3);if(p[0]<-70||p[0]>w+70||p[1]<-70||p[1]>h+70)continue;
     const selected=v.id===selectedId;
     if(view.zoom>=16.7){drawTrain(ctx,v,project,view.zoom,s,selected);if(view.zoom<18)place(v.group==='rail'?v.label:v.route,[p[0],p[1]-15],'#f3f7f8',11);}
     else{ctx.beginPath();ctx.arc(p[0],p[1],selected?7:4.5,0,Math.PI*2);ctx.fillStyle=v.positionKind==='estimated'?'#17252d':v.color;ctx.fill();ctx.strokeStyle=v.color;ctx.lineWidth=2;ctx.stroke();}
     hits.push({id:v.id,type:'vehicle',p,r:Math.max(12,s*vehicleDimensions(v).length/2)});
   }
   hit.current=hits;
 },[size,view,tiles,tileKeys,tz,vehicles,group,route,selectedId]);
 function down(e){onReleaseFollow();drag.current={x:e.clientX,y:e.clientY,view:camera.current,moved:false};e.currentTarget.setPointerCapture(e.pointerId);}
 function move(e){
   const d=drag.current;if(!d)return;const dx=e.clientX-d.x,dy=e.clientY-d.y;if(Math.hypot(dx,dy)<4&&!d.moved)return;d.moved=true;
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
 const realTiles=Object.keys(tiles).length;
 return <div ref={container} className="city-canvas-layer"><canvas ref={canvas} aria-label="Philadelphia city map with real geographic data and transit vehicles" className="city-canvas" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={()=>{drag.current=null;}}/><div className="canvas-status"><span className="canvas-status-dot"/>{loading?'Philadelphia · loading interactive map':realTiles?'Philadelphia · local city renderer':'Transit geometry · city tiles unavailable'}{pending&&!loading&&' · loading tiles'}</div></div>;
}
