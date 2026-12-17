import {AssemblyEmphasis} from './assembly-emphasis.js?v=3';
import * as THREE from './vendor/three/three.module.js';
import {LDrawLoader} from './vendor/three/LDrawLoader.js';
import {LDrawConditionalLineMaterial} from './vendor/three/LDrawConditionalLineMaterial.js';
export async function parseModel(text){
 const manager=new THREE.LoadingManager();manager.setURLModifier(()=>{throw new Error('부품 파일이 빠졌어요. 부품을 포함한 MPD로 다시 연결하세요.');});
 const loader=new LDrawLoader(manager);loader.setConditionalLineMaterial(LDrawConditionalLineMaterial);loader.addDefaultMaterials();
 const source=await new Promise((resolve,reject)=>loader.parse(text,resolve,reject));
 source.updateMatrixWorld(true);const units=[];
 function collect(node){if(node.isGroup&&/^(?:Unofficial_)?(?:Part|Shortcut)$/.test(node.userData.type||'')){const part=node.clone(true);node.matrixWorld.decompose(part.position,part.quaternion,part.scale);part.userData={...node.userData};units.push(part);return;}for(const child of node.children)collect(child);}
 collect(source);
 if(!units.length){disposeObject(source);throw new Error('조립할 수 있는 부품을 찾지 못했어요. LDraw 조립 모델을 선택하세요.');}
 if(units.length>2500){disposeObject(source);throw new Error('부품이 2,500개를 넘어요. 작은 모델부터 연결하세요.');}
 const numbers=[...new Set(units.map(u=>u.userData.buildingStep||0))].sort((a,b)=>a-b);
 const root=new THREE.Group();root.rotation.x=Math.PI;root.scale.setScalar(.05);units.forEach((u,i)=>{u.userData.index=i;u.userData.step=numbers.indexOf(u.userData.buildingStep||0);u.userData.fileName=(u.userData.fileName||u.name).replace(/^parts\//,'');u.userData.base=u.position.clone();root.add(u);});root.updateMatrixWorld(true);
 for(const unit of units){const b=new THREE.Box3().setFromObject(unit);if(b.isEmpty()||!Number.isFinite(b.getSize(new THREE.Vector3()).length())||b.getSize(new THREE.Vector3()).length()===0){disposeObject(root);throw new Error('일부 부품의 3D 형상이 빠졌어요. 부품 파일을 확인하세요.');}}
 const bounds=new THREE.Box3().setFromObject(root);let hasMesh=false;root.traverse(o=>{if(o.isMesh&&o.geometry?.attributes.position?.count>=3)hasMesh=true;});
 if(!hasMesh||bounds.isEmpty()||!Number.isFinite(bounds.getSize(new THREE.Vector3()).length())||bounds.getSize(new THREE.Vector3()).length()===0){disposeObject(root);throw new Error('표시할 수 있는 3D 부품 형상이 없어요. 조립 파일과 부품 파일을 확인하세요.');}
 return {root,units,stepCount:numbers.length};
}
export function disposeObject(root){const geometries=new Set(),materials=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);});for(const g of geometries)g.dispose();for(const m of materials)m.dispose();}
export class AssemblyViewer{
 constructor(canvas){this.canvas=canvas;this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false});this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#f5f5f5');this.camera=new THREE.PerspectiveCamera(38,1,.01,2000);this.scene.add(new THREE.HemisphereLight(0xffffff,0xb3bed0,2.8));const key=new THREE.DirectionalLight(0xffffff,3);key.position.set(-12,20,15);this.scene.add(key);this.emphasis=new AssemblyEmphasis(canvas,this.renderer);this.raycaster=new THREE.Raycaster();this.boxes=[];this.state={angle:-.65,pitch:.45,zoom:1,exploded:0};canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();canvas.dispatchEvent(new CustomEvent('model-error'));});}
 setModel(model){if(this.model){this.scene.remove(this.model.root);disposeObject(this.model.root);}this.model=model;this.scene.add(model.root);model.root.updateMatrixWorld(true);this.bounds=new THREE.Box3().setFromObject(model.root);this.fullSize=this.bounds.getSize(new THREE.Vector3()).length();for(const u of model.units){u.userData.center=new THREE.Box3().setFromObject(u).getCenter(new THREE.Vector3());}this.draw(0);}
 draw(step,options={}){
  if(!this.model)return;this.step=step;Object.assign(this.state,options);const{units,root}=this.model;
  for(const b of this.boxes){this.scene.remove(b);b.geometry.dispose();b.material.dispose();}this.boxes=[];
  const visible=new THREE.Box3();
  for(const unit of units){unit.visible=unit.userData.step<=step||options.complete===true;unit.position.copy(unit.userData.base);if(unit.visible){const offset=unit.userData.center.clone().sub(this.bounds.getCenter(new THREE.Vector3()));if(offset.lengthSq()<.01)offset.set(0,1,0);offset.normalize().multiplyScalar(this.state.exploded*this.fullSize*.66*20);offset.y*=-1;offset.z*=-1;unit.position.add(offset);}}
  root.updateMatrixWorld(true);
  for(const u of units)if(u.visible)visible.union(new THREE.Box3().setFromObject(u));
  if(visible.isEmpty())visible.copy(this.bounds);this.target=visible.getCenter(new THREE.Vector3());const size=visible.getSize(new THREE.Vector3()),w=this.canvas.clientWidth||600,h=this.canvas.clientHeight||500;
  this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();
  // Fit the expanded bounding sphere at every angle, including narrow screens.
  const radius=Math.max(size.length()*.5,this.fullSize*.1,.5),halfFov=Math.min(THREE.MathUtils.degToRad(19),Math.atan(Math.tan(THREE.MathUtils.degToRad(19))*this.camera.aspect)),distance=radius/Math.sin(halfFov)*1.08/this.state.zoom;
  const a=this.state.angle,p=this.state.pitch;this.camera.position.set(Math.sin(a)*Math.cos(p),Math.sin(p),Math.cos(a)*Math.cos(p)).multiplyScalar(distance).add(this.target);this.camera.near=Math.max(.01,distance/500);this.camera.far=distance+this.fullSize*20+100;this.camera.updateProjectionMatrix();this.camera.lookAt(this.target);
  for(const unit of units)if(unit.visible&&unit.userData.index===options.selected&&unit.userData.step!==step&&!options.complete){const b=new THREE.BoxHelper(unit,unit.userData.index===options.selected?0x005ad2:0x16846e);b.material.depthTest=false;b.material.transparent=true;b.material.opacity=.85;this.boxes.push(b);this.scene.add(b);}
  this.renderer.render(this.scene,this.camera);this.emphasis.draw(options.complete?[]:units.filter(u=>u.visible&&u.userData.step===step),this.camera);this.canvas.dataset.zoom=String(Math.round(this.state.zoom*100));this.canvas.setAttribute('aria-label',`3D 조립 모델, ${step+1}단계, ${units.filter(u=>u.visible).length}개 부품 표시`);
 }
 pick(x,y){if(!this.model)return null;this.raycaster.setFromCamera(new THREE.Vector2(x*2-1,1-y*2),this.camera);const hits=this.raycaster.intersectObjects(this.model.units.filter(u=>u.visible),true);for(const hit of hits){let n=hit.object;while(n&&n.userData.index===undefined)n=n.parent;if(n?.userData.index!==undefined)return n.userData.index;}return null;}
 dispose(){this.emphasis.dispose();if(this.model)disposeObject(this.model.root);for(const b of this.boxes){b.geometry.dispose();b.material.dispose();}this.renderer.dispose();}
}
