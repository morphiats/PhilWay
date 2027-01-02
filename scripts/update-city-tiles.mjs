import {mkdirSync,writeFileSync} from 'node:fs';
import {VectorTile} from '@mapbox/vector-tile';
import {PbfReader} from 'pbf';
import {fromVectorTileJs} from '@maplibre/vt-pbf';
const wanted={building:['render_height','render_min_height','hide_3d'],transportation:['class','subclass','brunnel','layer'],transportation_name:['class','name','name:en'],water:['class'],water_name:['name','name:en'],waterway:['class'],park:['class'],landcover:['class'],landuse:['class'],place:['class','name','name:en']};
const meta=await(await fetch('https://tiles.openfreemap.org/planet')).json();
const template=meta.tiles[0];
if(!template.startsWith('https://tiles.openfreemap.org/planet/'))throw Error('Invalid template');
for(const x of [4770,4771]){
 const url=template.replace('{z}',14).replace('{x}',x).replace('{y}',6205),r=await fetch(url);if(!r.ok)throw Error('Tile HTTP '+r.status);
 const v=new VectorTile(new PbfReader(new Uint8Array(await r.arrayBuffer()))),layers={};
 for(const [name,props] of Object.entries(wanted)){const l=v.layers[name];if(!l)continue;layers[name]={version:l.version,extent:l.extent,length:l.length,name,feature(i){const f=l.feature(i);f.properties=Object.fromEntries(props.filter(k=>k in f.properties).map(k=>[k,f.properties[k]]));return f}};}
 const path='public/maps/14/'+x;mkdirSync(path,{recursive:true});writeFileSync(path+'/6205.pbf',fromVectorTileJs({layers}));console.log(path);
}
console.log('Source snapshot',template,'— update attribution README date.');
