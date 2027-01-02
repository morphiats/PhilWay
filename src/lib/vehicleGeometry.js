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
  return {center,bearing:(v.bearing+360-37)%360,pitch:56,zoom:Math.max(17.6,19.2-Math.log2(d.count)*.37-(narrow?.5:0))};
}
