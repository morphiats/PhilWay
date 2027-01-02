import * as THREE from 'three';

import {vehicleDimensions} from './vehicleGeometry.js';
function textTexture(text, color='#e7edf0',bg=null){
  const c=document.createElement('canvas');c.width=512;c.height=128;const ctx=c.getContext('2d');
  if(bg){ctx.fillStyle=bg;ctx.fillRect(0,0,c.width,c.height);}
  ctx.fillStyle=color;ctx.font='800 88px Arial,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,256,69,480);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;
}
function material(color,roughness=.65){return new THREE.MeshStandardMaterial({color,roughness,metalness:.12});}
function block(parent,mat,w,l,h,x,y,z){
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,l,h),mat);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}
function textPlate(group,texture,w,h,x,y,z,side=0){
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,side:THREE.DoubleSide}));
  if(side===0)mesh.rotation.z=Math.PI/2;
  else if(Math.abs(side)===1){
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0,side,0),new THREE.Vector3(0,0,1),new THREE.Vector3(side,0,0)));
  }else mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-Math.sign(side),0,0),new THREE.Vector3(0,0,1),new THREE.Vector3(0,Math.sign(side),0)));
  mesh.position.set(x,y,z);group.add(mesh);
}
function createCar(d,color,textures){
  const g=new THREE.Group(),{length:l,width:w,height:h,type}=d, bus=type==='bus';
  const m={metal:material(bus?'#cfdbda':'#b8c4cc',.37),roof:material('#718590'),stripe:material(color,.56),black:material('#1a242d'),window:material('#182b39',.25),light:new THREE.MeshBasicMaterial({color:'#f6f6d5'}),tail:new THREE.MeshBasicMaterial({color:'#ff504c'}),rubber:material('#1b2026')};
  // Original geometry, no third-party train model or official logo.
  block(g,m.black,w*.87,l*.94,.53,0,0,.38);
  block(g,m.metal,w,l-.36,h-1.0,0,0,(h-1)/2+.72);
  block(g,m.roof,w*.91,l-.65,.28,0,0,h-.07);
  for(const side of [-1,1]){
    block(g,m.stripe,.045,l-.75,.44,side*(w/2+.025),0,1.25);
    const count=bus?5:type==='trolley'?6:8, spacing=(l-2.8)/count;
    for(let k=0;k<count;k++){
      const y=(k-(count-1)/2)*spacing;
      block(g,m.window,.055,spacing*.70,.79,side*(w/2+.035),y,h-1.22);
      if(k===1||k===count-2)block(g,m.roof,.065,.06,h-1.05,side*(w/2+.037),y+spacing*.43,(h+.1)/2);
    }
    textPlate(g,textures.side,Math.min(6.2,l*.42),.95,side*(w/2+.052),0,1.15,side);
  }
  for(const end of [-1,1]){
    block(g,m.black,w*.84,.055,1.03,0,end*(l/2-.13),h-1.05);
    block(g,m.window,w*.65,.06,.65,0,end*(l/2-.09),h-.99);
    for(const side of [-1,1])block(g,end===1?m.light:m.tail,.25,.08,.22,side*w*.31,end*(l/2-.045),1.43);
    block(g,m.stripe,w*.86,.06,.28,0,end*(l/2-.11),1.04);
    textPlate(g,textures.front,w*.57,.38,0,end*(l/2-.064),.89,end*2);
  }
  // Roof equipment and an identifiable readable roof decal from the aerial view.
  block(g,m.black,w*.55,l*.12,.13,0,l*.32,h+.13);
  block(g,m.black,w*.55,l*.12,.13,0,-l*.32,h+.13);
  textPlate(g,textures.roof,l*.39,w*.77,0,0,h+.079);
  for(const y of [-l*.31,l*.31]){
    for(const x of [-w*.36,w*.36])block(g,m.rubber,w*.18,1.35,.72,x,y,.4);
  }
  return g;
}
export function createTrainLayer(maplibregl) {
  const models=new Map(), templates=new Map(), scene=new THREE.Scene(), camera=new THREE.Camera();
  let renderer,map,active=[],origin,scale,textures,failed=false;
  const anchor=maplibregl.MercatorCoordinate.fromLngLat([-75.1636,39.9522],0);
  origin=anchor;scale=anchor.meterInMercatorCoordinateUnits();
  scene.add(new THREE.AmbientLight('#e4eef6',1.65));
  const light=new THREE.DirectionalLight('#fff1df',2.2);light.position.set(-30,-40,70);scene.add(light);
  const subtle=new THREE.DirectionalLight('#b1c8f6',.8);subtle.position.set(40,20,30);scene.add(subtle);
  function getModel(v){
    const d=vehicleDimensions(v),key=d.type+'|'+v.color+'|'+d.count;
    let model=models.get(v.id);
    if(model&&model.key!==key){scene.remove(model.group);models.delete(v.id);model=null;}
    if(!model){
      const templateKey=d.type+'|'+v.color;
      if(!templates.has(templateKey))templates.set(templateKey,createCar(d,v.color,textures));
      const group=new THREE.Group();
      for(let i=0;i<d.count;i++){const car=templates.get(templateKey).clone(true);car.position.y=-i*(d.length+1.2);group.add(car);}
      scene.add(group);model={key,group};models.set(v.id,model);
    }
    const p=maplibregl.MercatorCoordinate.fromLngLat(v.coords,0);
    model.group.position.set((p.x-origin.x)/scale,-(p.y-origin.y)/scale,.2);
    model.group.rotation.z=-v.bearing*Math.PI/180;
    model.group.visible=true;
    return model;
  }
  return {
    id:'pw-detailed-trains',type:'custom',renderingMode:'3d',
    onAdd(m,gl){
      map=m;
      try{renderer=new THREE.WebGLRenderer({canvas:map.getCanvas(),context:gl,antialias:true});renderer.autoClear=false;renderer.outputColorSpace=THREE.SRGBColorSpace;
        textures={side:textTexture('SEPTA','#f1f5f7','#34424c'),roof:textTexture('SEPTA','#edf4f5','#34424c'),front:textTexture('SEPTA','#dfe8e9','#24313a')};
      }catch(e){failed=true;console.warn('Detailed train model unavailable',e.message);}
    },
    setVehicles(v){active=v;map?.triggerRepaint();},
    render(gl,args){
      if(failed||!renderer||map.getZoom()<16.7)return;
      try{
        const center=map.getCenter(),view=active.filter(v=>Math.abs(v.coords[0]-center.lng)<.035&&Math.abs(v.coords[1]-center.lat)<.026).slice(0,80);
        for(const m of models.values())m.group.visible=false;
        for(const v of view)getModel(v);
        for(const [id,m] of models)if(!active.some(v=>v.id===id)){scene.remove(m.group);models.delete(id);}
        const matrix=args.defaultProjectionData?.mainMatrix||args;
        camera.projectionMatrix.fromArray(matrix).multiply(new THREE.Matrix4().makeTranslation(origin.x,origin.y,0)).multiply(new THREE.Matrix4().makeScale(scale,-scale,scale));
        renderer.resetState();renderer.render(scene,camera);
      }catch(e){failed=true;console.warn('Detailed train drawing unavailable',e.message);}
    },
    onRemove(){
      for(const template of templates.values()) template.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});
      for(const t of Object.values(textures||{}))t.dispose();
      renderer?.dispose();models.clear();templates.clear();scene.clear();
    }
  };
}
