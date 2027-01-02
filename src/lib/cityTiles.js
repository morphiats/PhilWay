import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';

const HOST='https://tiles.openfreemap.org';
const CORE=new Set(['14/4770/6205','14/4771/6205']);
const bytes=new Map(), parsed=new Map(), pending=new Map();
let manifest=null, manifestAt=0, directUnavailableUntil=0;
async function fetchLimited(url,signal,ms=2800){
  const ctrl=new AbortController(), abort=()=>ctrl.abort();
  if(signal?.aborted)ctrl.abort();else signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,ms);
  try{const r=await fetch(url,{signal:ctrl.signal});if(!r.ok)throw Error('Map HTTP '+r.status);return r;}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
async function getTemplate(signal){
  if(manifest&&Date.now()-manifestAt<3600000)return manifest;
  const r=await fetchLimited(HOST+'/planet',signal);
  const t=(await r.json()).tiles?.[0];
  if(typeof t!=='string'||!t.startsWith(HOST+'/planet/')||!t.endsWith('/{z}/{x}/{y}.pbf'))throw Error('Unexpected tile manifest');
  manifest=t;manifestAt=Date.now();return t;
}
function trim(map,max=70){while(map.size>max)map.delete(map.keys().next().value);}
async function loadCityTile(z,x,y,key) {
  const signal=undefined;
  let data;
  if(CORE.has(key)){
    try{data=await (await fetchLimited('/maps/'+key+'.pbf',signal,4500)).arrayBuffer();}catch{/* live tiles remain available */}
  }
  if(!data&&Date.now()>directUnavailableUntil){
    try{const t=await getTemplate(signal);const u=t.replace('{z}',z).replace('{x}',x).replace('{y}',y);data=await(await fetchLimited(u,signal,3500)).arrayBuffer();}
    catch{if(signal?.aborted)throw Error('Tile canceled');directUnavailableUntil=Date.now()+30000;}
  }
  if(!data)data=await(await fetchLimited('/api/map-tile?z='+z+'&x='+x+'&y='+y,signal,14000)).arrayBuffer();
  bytes.set(key,data);trim(bytes);return data;
}
export async function fetchCityTile(z,x,y,signal) {
  const key=[z,x,y].join('/');
  if(signal?.aborted)throw Error('Tile canceled');
  if(bytes.has(key))return bytes.get(key);
  // Both renderers can request the same tile during initialization; share the
  // network response. One consumer aborting must not abort the other renderer.
  if(!pending.has(key)){
    const request=loadCityTile(z,x,y,key).finally(()=>pending.delete(key));
    pending.set(key,request);
  }
  const data=await pending.get(key);
  if(signal?.aborted)throw Error('Tile canceled');
  return data;
}
export async function mapProtocol(req,controller){
  const path=req.url.replace('pwcity://','');
  if(path.startsWith('glyph/')){
    const [,font,range]=path.split('/');
    const decoded=decodeURIComponent(font);
    if(decoded!=='Noto Sans Regular'||!/^\d+-\d+\.pbf$/.test(range))throw Error('Unsupported font');
    if(range==='0-255.pbf'){try{return {data:await(await fetchLimited('/maps/fonts/0-255.pbf',controller.signal,4000)).arrayBuffer()};}catch{/* provider fallback */}}
    try{return {data:await(await fetchLimited(HOST+'/fonts/'+font+'/'+range,controller.signal,2500)).arrayBuffer()};}
    catch{return {data:await(await fetchLimited('/api/map-tile?font='+encodeURIComponent(decoded)+'&range='+range.replace('.pbf',''),controller.signal,14000)).arrayBuffer()};}
  }
  const [z,x,y]=path.split('/').map(Number);
  return {data:(await fetchCityTile(z,x,y,controller.signal)).slice(0)};
}
// The fallback draws the same actual OpenStreetMap data on a 2D canvas, without a map worker.
const R=40075016.686*Math.cos(39.9522*Math.PI/180);
const mx=lon=>(lon+180)/360;
const my=lat=>(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2;
export const ORIGIN=[mx(-75.1636),my(39.9522)];
export const world=([lon,lat])=>[(mx(lon)-ORIGIN[0])*R,(my(lat)-ORIGIN[1])*R];
export const lngLat=([x,y])=>[(x/R+ORIGIN[0])*360-180,Math.atan(Math.sinh(Math.PI*(1-2*(y/R+ORIGIN[1]))))*180/Math.PI];
export const tileAt=(p,z)=>[(p[0]/R+ORIGIN[0])*2**z,(p[1]/R+ORIGIN[1])*2**z];
export const pixelsPerMeter=z=>512*2**z/R;
const layerNames=['landuse','landcover','park','water','waterway','transportation','building','transportation_name','place','water_name'];
export async function cityGeometry(z,x,y,signal){
  const key=[z,x,y].join('/');
  if(parsed.has(key))return parsed.get(key);
  const tile=new VectorTile(new PbfReader(new Uint8Array(await fetchCityTile(z,x,y,signal))));
  const features=[];
  for(const name of layerNames){
    const l=tile.layers[name];if(!l)continue;
    for(let i=0;i<l.length;i++){
      const f=l.feature(i),p=f.properties;
      const paths=f.loadGeometry().map(r=>r.map(t=>[((x+t.x/f.extent)/2**z-ORIGIN[0])*R,((y+t.y/f.extent)/2**z-ORIGIN[1])*R]));
      let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
      for(const r of paths)for(const [px,py] of r){xmin=Math.min(xmin,px);xmax=Math.max(xmax,px);ymin=Math.min(ymin,py);ymax=Math.max(ymax,py);}
      features.push({name,kind:p.class,type:f.type,paths,bounds:[xmin,ymin,xmax,ymax],label:p['name:en']||p.name||'',height:p.hide_3d?0:Math.max(3,Math.min(225,Number(p.render_height)||8)),base:Math.max(0,Math.min(225,Number(p.render_min_height)||0))});
    }
  }
  parsed.set(key,features);trim(parsed,35);return features;
}
