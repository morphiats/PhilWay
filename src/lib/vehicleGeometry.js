// Display dimensions are representative, not a claim of exact equipment model.
export function vehicleDimensions(v){
  const type=v.group==='rail'?'rail':v.group==='metro'?'metro':v.group==='bus'?'bus':'trolley';
  return {type,length:type==='rail'?25:type==='metro'?20:type==='bus'?12:18,width:type==='rail'?3.2:type==='metro'?3:type==='bus'?2.6:2.7,height:type==='bus'?3.1:3.7,count:Math.max(1,Math.min(Math.floor(Number(v.carCount)||1),12))};
}
export function carCenter(v,i,d=vehicleDimensions(v)){
  const rad=v.bearing*Math.PI/180, dist=-i*(d.length+1.2);
  return [v.coords[0]+dist*Math.sin(rad)/(111320*Math.cos(v.coords[1]*Math.PI/180)),v.coords[1]+dist*Math.cos(rad)/111320];
}
export function rideCamera(v,narrow=false){
  const d=vehicleDimensions(v),center=carCenter(v,(d.count-1)/2,d);
  return {center,bearing:(v.bearing+360-58)%360,pitch:58,zoom:Math.max(17.2,19.63-Math.log2(d.count)*.57-(narrow?.8:0))};
}

// Only use vehicles delivered by SEPTA. Prefer a reported position near Center
// City and a rail/metro train over a trolley at a similar distance.
export function rankRideVehicles(vehicles, center=[-75.1636,39.9522]){
  const distance=v=>Math.hypot((v.coords[0]-center[0])*Math.cos(center[1]*Math.PI/180),v.coords[1]-center[1]);
  return vehicles.filter(v=>v.group!=='bus'&&v.coords?.length===2&&v.coords.every(Number.isFinite)&&['reported','estimated'].includes(v.positionKind))
    .sort((a,b)=>Number(a.positionKind!=='reported')-Number(b.positionKind!=='reported') || distance(a)+(a.group==='trolley'?.018:0)-distance(b)-(b.group==='trolley'?.018:0) || a.id.localeCompare(b.id));
}
// Smooth only between valid observed points; never extrapolate live positions.
export function interpolateVehicle(previous,next,fraction){
  if(!previous||previous.id!==next.id||Math.hypot(next.coords[0]-previous.coords[0],next.coords[1]-previous.coords[1])>.02)return next;
  const t=Math.max(0,Math.min(1,fraction));
  const turn=((next.bearing-previous.bearing+540)%360)-180;
  return {...next,coords:next.coords.map((v,i)=>previous.coords[i]+(v-previous.coords[i])*t),bearing:(previous.bearing+turn*t+360)%360};
}
