import { world,lngLat,pixelsPerMeter } from './cityTiles.js';
import { ROUTES,STATIONS,ROUTE_BY_ID,visibleRoute,visibleVehicle } from '../data/network.js';
import { vehicleDimensions } from './vehicleGeometry.js';
export const CENTER=world([-75.1636,39.9522]);
const NETWORK=ROUTES.map(r=>({...r,paths:r.paths.map(p=>p.coords.map(world))}));
const STOPS=STATIONS.map(s=>({...s,p:world(s.coords)}));
const PALETTE={water:'#173849',land:'#24332f',park:'#2c443b',industrial:'#354044'};
const LANDMARKS=[['City Hall',[-75.1636,39.9524]],['30th Street Station',[-75.1815,39.9557]],['LOVE Park',[-75.1655,39.9528]],['Independence Hall',[-75.1503,39.9489]],['Philadelphia Museum of Art',[-75.1808,39.9656]]].map(([label,p])=>({label,p:world(p)}));
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function projectFactory(view,w,h,focus=false){
 const s=pixelsPerMeter(view.zoom),theta=view.bearing*Math.PI/180,pitch=view.pitch*Math.PI/180,c=Math.cos(theta),b=Math.sin(theta),cp=Math.cos(pitch),sp=Math.sin(pitch);
 const offset=focus?(w<760?[0,-Math.min(95,h*.15)]:[-Math.min(145,w*.135),-5]):[0,0];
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
function carPoint(center,bearing,x,y){
 const a=bearing*Math.PI/180;return [center[0]+x*Math.cos(a)+y*Math.sin(a),center[1]+x*Math.sin(a)-y*Math.cos(a)];
}
function carRing(center,bearing,offset,l,w,bevel=.3){
 const x=w/2,y=l/2,b=Math.min(bevel,w*.35,l*.12);
 return [[-x+b,-y],[x-b,-y],[x,-y+b],[x,y-b],[x-b,y],[-x+b,y],[-x,y-b],[-x,-y+b],[-x+b,-y]].map(([x,y])=>carPoint(center,bearing,x,y+offset));
}
function segment(ctx,a,b,color,width=1){ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}
// Visual-only track alignment for Regional Rail: keep the reported geographic
// position in the feed and use nearby mapped rail geometry when it is available.
export function alignRailArtwork(v,features){
 if(v.group!=='rail')return v;const p=world(v.coords);let best=null;
 for(const f of features){if(f.name!=='transportation'||f.kind!=='rail')continue;
  if(f.bounds[0]>p[0]+24||f.bounds[2]<p[0]-24||f.bounds[1]>p[1]+24||f.bounds[3]<p[1]-24)continue;
  for(const line of f.paths)for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i],dx=b[0]-a[0],dy=b[1]-a[1],length2=dx*dx+dy*dy;if(length2<4)continue;
   const t=clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/length2,0,1),q=[a[0]+t*dx,a[1]+t*dy],distance=Math.hypot(p[0]-q[0],p[1]-q[1]);if(distance>24)continue;
   let bearing=(Math.atan2(dx,-dy)*180/Math.PI+360)%360;let turn=Math.abs(((bearing-v.bearing+540)%360)-180);if(turn>90){bearing=(bearing+180)%360;turn=180-turn;}
   const score=distance+turn*.08;if(!best||score<best.score)best={score,q,bearing};
  }
 }
 return best?{...v,coords:lngLat(best.q),bearing:best.bearing}:v;
}
function drawTrain(ctx,v,project,z,s,selected){
 const d=vehicleDimensions(v),center=world(v.coords),{length:l,width:w,height:h}=d,cars=[];
 const rail=d.type==='rail'||d.type==='metro',blue='#1266b2',red='#cf3547';
 for(let i=0;i<d.count;i++){
  const off=-i*(l+1.2),ring=carRing(center,v.bearing,off,l,w,.7),p=project(carPoint(center,v.bearing,0,off));
  cars.push({ring,off,depth:p[1],index:i});
 }
 // Soft contact shadows, then the car bodies in screen depth order.
 for(const {off} of cars){const ring=carRing(center,v.bearing,off,l+.5,w+1,.5);ctx.save();ctx.shadowBlur=Math.min(10,s*.8);ctx.shadowColor='#03070b99';polygon(ctx,ring.map(p=>project(p)), '#10191d99');ctx.restore();}
 cars.sort((a,b)=>a.depth-b.depth);
 for(const {ring,off,index} of cars){
   const local=(x,y,z=0)=>project(carPoint(center,v.bearing,x,y+off),z);
   const face=(side,y1,y2,z1,z2,fill,stroke)=>polygon(ctx,[local(side*(w/2+.018),y1,z1),local(side*(w/2+.018),y2,z1),local(side*(w/2+.018),y2,z2),local(side*(w/2+.018),y1,z2)],fill,stroke);
   const endFace=(end,x1,x2,z1,z2,fill,stroke)=>polygon(ctx,[local(x1,end*(l/2-.05),z1),local(x2,end*(l/2-.05),z1),local(x2,end*(l/2-.05),z2),local(x1,end*(l/2-.05),z2)],fill,stroke);
   // Trucks and couplers under a brushed-metal body.
   for(const y of [-l*.31,l*.31])extrude(ctx,carRing(center,v.bearing,off+y,2.5,w*.86,.15),project,.72,.12,'#26343b');
   if(index<d.count-1)extrude(ctx,carRing(center,v.bearing,off-l/2-.6,1.7,w*.35,.1),project,.85,.3,'#20292d');
   extrude(ctx,ring,project,h-.24,.67,rail?'#c2cdd1':'#e0e6e4');
   const side=local(1,0,0)[1]>local(-1,0,0)[1]?1:-1;
   const end=local(0,1,0)[1]>local(0,-1,0)[1]?1:-1;
   face(side,-l/2+.6,l/2-.6,.77,h-.26,'#aabac3','#73848c');
   face(side,-l/2+.65,l/2-.65,.79,1.06,red);
   face(side,-l/2+.65,l/2-.65,1.06,1.48,blue);
   face(side,-l/2+.7,l/2-.7,h-1.76,h-.86,'#354957');
   const n=d.type==='bus'?5:d.type==='trolley'?6:8,spacing=(l-3.2)/n;
   for(let k=0;k<n;k++){
     const y=(k-(n-1)/2)*spacing;
     face(side,y-spacing*.35,y+spacing*.35,h-1.64,h-.98,'#132d3e','#9baab1');
     segment(ctx,local(side*(w/2+.022),y-spacing*.25,h-1.05),local(side*(w/2+.022),y+spacing*.2,h-1.05),'#547487',Math.max(.6,s*.07));
   }
   for(const y of [-l*.31,l*.31]){
     face(side,y-.78,y+.78,.79,h-.45,'#93a5af','#445562');
     face(side,y-.58,y+.58,h-1.69,h-1.0,'#193849','#627c89');
     segment(ctx,local(side*(w/2+.026),y,.8),local(side*(w/2+.026),y,h-.45),'#283d49',Math.max(.7,s*.075));
   }
   // Cab windows and the recognizable blue/red agency livery.
   endFace(end,-w*.43,w*.43,.72,h-.35,'#aebcc4','#657884');
   endFace(end,-w*.37,w*.37,h-1.51,h-.72,'#152f41','#546d7b');
   endFace(end,-w*.36,w*.36,1.04,1.42,blue);endFace(end,-w*.36,w*.36,.86,1.04,red);
   if(index===0||index===d.count-1){
     for(const x of [-w*.30,w*.30]){const p=local(x,end*l/2,1.59);ctx.save();ctx.shadowBlur=Math.min(9,s*.65);ctx.shadowColor=end===1?'#fff2af':'#ff4150';ctx.fillStyle=end===1?'#fff9d7':'#ff495a';ctx.beginPath();ctx.arc(...p,Math.max(1.1,s*.15),0,Math.PI*2);ctx.fill();ctx.restore();}
   }
   extrude(ctx,carRing(center,v.bearing,off,l-.65,w*.92,.5),project,h+.08,h-.25,'#d3dce0');
   for(const y of [-l*.30,l*.30])extrude(ctx,carRing(center,v.bearing,off+y,l*.14,w*.56,.15),project,h+.22,h+.07,'#637785');
   if(s*l>34){
    // Legible roof lettering has a contrasting original decal; the vehicle is illustrative.
    let a=local(0,-l*.21,h+.11),b=local(0,l*.21,h+.11),rot=Math.atan2(b[1]-a[1],b[0]-a[0]);if(rot>Math.PI/2||rot<-Math.PI/2)rot+=Math.PI;
    ctx.save();ctx.translate((a[0]+b[0])/2,(a[1]+b[1])/2);ctx.rotate(rot);const font=clamp(s*w*.7,8,19);ctx.font='900 '+font+'px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#16364d';ctx.fillText('SEPTA',0,0);ctx.restore();
    const q=local(side*(w/2+.035),0,1.22),u=local(side*(w/2+.035),1,1.22);let theta=Math.atan2(u[1]-q[1],u[0]-q[0]);if(theta>Math.PI/2||theta<-Math.PI/2)theta+=Math.PI;
    ctx.save();ctx.translate(...q);ctx.rotate(theta);ctx.font='900 '+clamp(s*.6,5,12)+'px Arial';ctx.fillStyle='#f2f6f7';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('SEPTA',0,0);ctx.restore();
   }
 }
 // A tight label identifies the active live vehicle without obscuring its model.
 if(selected){const p=project(carPoint(center,v.bearing,0,-(d.count-1)*(l+1.2)/2),h+1.25);label(ctx,(v.group==='rail'?'SEPTA TRAIN ':'SEPTA · ')+v.label,[p[0],p[1]-18],'#e4f8ac',12);}
}
function overviewMarker(ctx,v,project,selected){
 const center=world(v.coords),p=project(center,3),head=project(carPoint(center,v.bearing,0,15),3);
 const angle=Math.atan2(head[1]-p[1],head[0]-p[0])+Math.PI/2;
 ctx.save();ctx.translate(...p);ctx.rotate(angle);ctx.shadowBlur=selected?14:7;ctx.shadowColor=v.color;ctx.beginPath();ctx.roundRect(-8,-13,16,26,6);ctx.fillStyle=v.positionKind==='estimated'?'#1a2a34':v.color;ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle=v.positionKind==='estimated'?v.color:'#f6f8ef';ctx.lineWidth=selected?2.4:1.6;ctx.stroke();
 ctx.fillStyle='#142833';ctx.beginPath();ctx.roundRect(-5,-8,10,7,2);ctx.fill();ctx.fillRect(-5,2,10,5);ctx.fillStyle='#fff8c4';ctx.fillRect(-5,-11,3,2);ctx.fillRect(2,-11,3,2);ctx.restore();return p;
}
function label(ctx,text,p,color,size=11){
 ctx.font='600 '+size+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.strokeStyle='#16232a';ctx.lineWidth=3;ctx.strokeText(text,p[0],p[1]);ctx.fillStyle=color;ctx.fillText(text,p[0],p[1]);
}

export function paintCityFrame(ctx,{size,view,tiles,tileKeys,tz,displayVehicles,group,route,selectedId}){
   const [w,h]=size;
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
   for(const f of features)if(f.name==='transportation'&&f.kind==='rail'){if(view.zoom>=16.7){drawLines(ctx,f,project,'#8b9296',clamp(s*3.3,2,28));drawLines(ctx,f,project,'#303b43',clamp(s*1.8,1,19));}else drawLines(ctx,f,project,'#9a98a8',clamp(s*3,.8,7));}
   // Near the followed consist, use a transparent cutaway of real building
   // footprints (including station roofs) rather than drawing trains on roofs.
   const focus=displayVehicles.find(v=>v.id===selectedId);
   const focusCenter=focus?world(focus.coords):null;
   const focusSpan=focus?vehicleDimensions(focus).count*(vehicleDimensions(focus).length+1.2):0;
   const focusTail=focus?carPoint(focusCenter,focus.bearing,0,-focusSpan):null;
   const cutBounds=focus?[Math.min(focusCenter[0],focusTail[0])-18,Math.min(focusCenter[1],focusTail[1])-18,Math.max(focusCenter[0],focusTail[0])+18,Math.max(focusCenter[1],focusTail[1])+18]:null;
   if(view.zoom>=12.6){
     const rings=[];
     for(const f of features)if(f.name==='building')for(const ring of f.paths){
       if(ring.length<4)continue;const p=project(ring[0]);if(p[0]<-150||p[0]>w+150||p[1]<-180||p[1]>h+180)continue;
       const cut=!!cutBounds&&f.bounds[0]<=cutBounds[2]&&f.bounds[2]>=cutBounds[0]&&f.bounds[1]<=cutBounds[3]&&f.bounds[3]>=cutBounds[1];
       const height=view.pitch>0?(focus?Math.min(20,f.height*.65):f.height):0;
       rings.push({ring,cut,height,base:view.pitch>0&&!focus?Math.min(f.base,f.height):0,depth:p[1]});
     }
     rings.sort((a,b)=>a.depth-b.depth);
     for(const b of rings){const color=b.height>18?'#63737d':'#485b65';if(b.cut){ctx.save();ctx.globalAlpha=.28;polygon(ctx,b.ring.map(p=>project(p)),color,'#a6b6bd');ctx.restore();}else if(b.height>0)extrude(ctx,b.ring,project,b.height,b.base,color);else polygon(ctx,b.ring.map(p=>project(p)),color,'#34434e');}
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
   for(const v of displayVehicles.filter(v=>visibleVehicle(v,group,route))){
     const artwork=view.zoom>=16.7?alignRailArtwork(v,features):v;
     const p=project(world(artwork.coords),3);if(p[0]<-70||p[0]>w+70||p[1]<-70||p[1]>h+70)continue;
     const selected=v.id===selectedId;
     if(view.zoom>=16.7){drawTrain(ctx,artwork,project,view.zoom,s,selected);if(view.zoom<18)place(v.group==='rail'?v.label:v.route,[p[0],p[1]-15],'#f3f7f8',11);}
     else{overviewMarker(ctx,v,project,selected);label(ctx,v.group==='rail'?'RR '+v.label:v.route,[p[0],p[1]+22],'#f4f8f9',11);}
     const dims=vehicleDimensions(v);if(view.zoom>=16.7){for(let i=0;i<dims.count;i++)hits.push({id:v.id,type:'vehicle',p:project(carPoint(world(artwork.coords),artwork.bearing,0,-i*(dims.length+1.2)),dims.height/2),r:Math.max(20,s*dims.length*.44)});}else hits.push({id:v.id,type:'vehicle',p,r:20});
   }
   return hits;
}
