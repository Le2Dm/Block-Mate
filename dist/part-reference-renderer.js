import * as THREE from './vendor/three/three.module.js';
// One short-lived renderer for all references; never dispose the assembly's shared geometry.
export async function renderPartReferences(entries,{ldraw=false}={}){
 const canvas=document.createElement('canvas'),renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});renderer.setSize(256,256);renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;
 const scene=new THREE.Scene();scene.background=new THREE.Color('#fff');scene.add(new THREE.HemisphereLight(0xffffff,0xbbc6d1,2.3));const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(-8,12,10);scene.add(light);const camera=new THREE.PerspectiveCamera(32,1,.001,10000),references=[];
 try{for(const entry of entries){const source=entry.object||entry.create(),object=source.clone(true);object.position.set(0,0,0);object.matrixAutoUpdate=true;object.updateMatrix();object.traverse(o=>o.visible=true);const holder=new THREE.Group();holder.rotation.x=ldraw?Math.PI:0;holder.add(object);scene.add(holder);holder.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(holder),center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3()).length();if(!size||!Number.isFinite(size))throw new Error('이 부품의 비교 모델을 만들지 못했어요. 전체 부품에서 직접 골라 주세요.');
  for(const [x,y,z]of[[1.3,1.2,1.7],[-1.5,.9,1.5]]){camera.position.copy(center).add(new THREE.Vector3(x,y,z).normalize().multiplyScalar(size*2.25));camera.lookAt(center);camera.near=size/100;camera.far=size*20;camera.updateProjectionMatrix();renderer.render(scene,camera);const image=canvas.toDataURL('image/png');entry.image||=image;references.push({id:entry.id,image});}scene.remove(holder);if(entry.dispose)entry.dispose(source);await new Promise(resolve=>setTimeout(resolve,0));}
  return references;
 }finally{renderer.dispose();renderer.forceContextLoss();}
}
