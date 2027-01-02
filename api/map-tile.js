const HOST = 'https://tiles.openfreemap.org';
let template, expires = 0;
async function tileTemplate() {
  if (template && Date.now()<expires) return template;
  const r=await fetch(HOST+'/planet',{signal:AbortSignal.timeout(6000)});
  if(!r.ok)throw Error('Tile manifest unavailable');
  const t=(await r.json()).tiles?.[0];
  if(typeof t!=='string'||!t.startsWith(HOST+'/planet/')||!t.endsWith('/{z}/{x}/{y}.pbf'))throw Error('Invalid tile manifest');
  template=t;expires=Date.now()+3600000;return t;
}
const yAt=(lat,z)=>Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*2**z);
const xAt=(lon,z)=>Math.floor((lon+180)/360*2**z);
export function validTile(z,x,y) {
  return Number.isInteger(z)&&z>=8&&z<=14&&Number.isInteger(x)&&Number.isInteger(y)
    && x>=xAt(-77.6,z)-1&&x<=xAt(-72.7,z)+1&&y>=yAt(42,z)-1&&y<=yAt(38,z)+1;
}
export default async function handler(req,res) {
  if(req.method!=='GET'){res.statusCode=405;res.end('Method not allowed');return;}
  try{
    const query=new URL(req.url,'http://localhost').searchParams;
    let url;
    if(query.get('font')==='Noto Sans Regular' && /^(\d{1,5})-(\d{1,5})$/.test(query.get('range')||'')){
      const [a,b]=query.get('range').split('-').map(Number);
      if(a<0||a%256!==0||b!==a+255||b>65535)throw Error('Invalid glyph range');
      url=HOST+'/fonts/Noto%20Sans%20Regular/'+a+'-'+b+'.pbf';
    }else{
      if(!['z','x','y'].every(k=>/^\d+$/.test(query.get(k)||''))){res.statusCode=400;res.end('Invalid tile');return;}
      const [z,x,y]=['z','x','y'].map(k=>Number(query.get(k)));
      if(!validTile(z,x,y)){res.statusCode=400;res.end('Outside Philadelphia map bounds');return;}
      url=(await tileTemplate()).replace('{z}',z).replace('{x}',x).replace('{y}',y);
    }
    const upstream=await fetch(url,{signal:AbortSignal.timeout(7000)});
    if(!upstream.ok){res.statusCode=upstream.status===404?404:502;res.end('Map tile unavailable');return;}
    const data=Buffer.from(await upstream.arrayBuffer());
    if(data.length>3_000_000){res.statusCode=502;res.end('Tile too large');return;}
    res.setHeader('Content-Type','application/vnd.mapbox-vector-tile');
    res.setHeader('Cache-Control','public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400');
    res.statusCode=200;res.end(data);
  }catch{res.statusCode=502;res.end('Map service temporarily unavailable');}
}
