const zoom = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];
const name = ['coalesce', ['get','name:en'], ['get','name'], ''];
const layer = (id, type, sourceLayer, paint, extra = {}) => ({ id, type, source: 'city', 'source-layer': sourceLayer, paint, ...extra });
const label = (id, sourceLayer, color, size, extra = {}) => layer(id,'symbol',sourceLayer, {
  'text-color': color, 'text-halo-color': '#10171e', 'text-halo-width': 1.4,
}, { layout: { 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': size, 'text-max-width': 10 }, ...extra });
export const CITY_STYLE = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: { city: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · <a href="https://openfreemap.org/">OpenFreeMap</a> · OpenMapTiles' } },
  light: { anchor: 'map', color: '#e8f1fc', intensity: .45, position: [1.15, 210, 42] },
  layers: [
    { id:'background', type:'background', paint:{ 'background-color':'#151e25' } },
    layer('landcover','fill','landcover',{'fill-color':'#20332f','fill-opacity':.48}),
    layer('parks','fill','park',{'fill-color':'#263b32','fill-opacity':.7}),
    layer('landuse','fill','landuse',{'fill-color':['match',['get','class'],'industrial','#202b33','residential','#18232c','commercial','#212d35','cemetery','#27372f','#1a272d'],'fill-opacity':.65}),
    layer('water','fill','water',{'fill-color':'#0c2938','fill-outline-color':'#214454'}),
    layer('waterway','line','waterway',{'line-color':'#1d4554','line-width':zoom(10,.5,16,4)}),
    layer('road-casing','line','transportation',{'line-color':'#111a21','line-width':zoom(10,.6,13,3,16,9,19,25)}, {filter:['in',['get','class'],['literal',['motorway','trunk','primary','secondary','tertiary','minor','service','residential']]],layout:{'line-cap':'round','line-join':'round'}}),
    layer('roads','line','transportation',{'line-color':['match',['get','class'],'motorway','#6c6760','trunk','#5b5853','primary','#4a5257','secondary','#3d4b54','#303f48'],'line-width':zoom(10,.3,13,1.6,16,5,19,16)}, {filter:['in',['get','class'],['literal',['motorway','trunk','primary','secondary','tertiary','minor','service','residential']]],layout:{'line-cap':'round','line-join':'round'}}),
    layer('rail-context','line','transportation',{'line-color':'#80769a','line-width':zoom(9,.5,13,1.5,17,2.8),'line-opacity':.75,'line-dasharray':[2,1]},{filter:['==',['get','class'],'rail']}),
    layer('building-footprints','fill','building',{'fill-color':'#283942','fill-outline-color':'#1d2b33'},{minzoom:12.8}),
    layer('city-blocks','fill-extrusion','building',{'fill-extrusion-color':['interpolate',['linear'],['coalesce',['get','render_height'],10],0,'#35474e',35,'#43545b',150,'#59666b'],'fill-extrusion-height':['coalesce',['get','render_height'],10],'fill-extrusion-base':['coalesce',['get','render_min_height'],0],'fill-extrusion-opacity':.88},{minzoom:13.5}),
    label('road-names','transportation_name','#839398',zoom(12,10,17,12),{minzoom:12,layout:{'text-field':name,'text-font':['Noto Sans Regular'],'text-size':zoom(12,10,17,12),'symbol-placement':'line','symbol-spacing':300}}),
    label('water-names','water_name','#7195a6',12,{minzoom:10}),
    label('place-names','place','#b7c1c3',zoom(8,10,14,14),{minzoom:7}),
  ],
};
