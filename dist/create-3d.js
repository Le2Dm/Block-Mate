import {AssemblyEmphasis} from './assembly-emphasis.js?v=3';
import * as THREE from './vendor/three/three.module.js';
import {makePartMesh} from './guide-3d.js?v=7';
import {pieces,GROUPS} from './create-core.js';

export class CreativeModel{
 constructor(canvas){
  this.canvas=canvas;this.scene=new THREE.Scene();this.root=new THREE.Group();this.scene.add(this.root);this.camera=new THREE.OrthographicCamera();
  this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true});this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));this.renderer.setClearColor('#f5f5f5',1);this.renderer.outputColorSpace=THREE.SRGBColorSpace;
  this.scene.add(new THREE.HemisphereLight('#ffffff','#b1bdd3',2.5));const light=new THREE.DirectionalLight('#ffffff',3);light.position.set(-4,12,9);this.scene.add(light);const fill=new THREE.DirectionalLight('#d3dcff',1.5);fill.position.set(8,5,-8);this.scene.add(fill);
  const grid=new THREE.GridHelper(18,18,'#dedede','#ebebeb');grid.position.y=-.7;this.scene.add(grid);this.selectionBox=new THREE.Box3Helper(new THREE.Box3(),'#005ad2');this.selectionBox.visible=false;this.scene.add(this.selectionBox);this.ray=new THREE.Raycaster();this.meshes=[];this.emphasis=new AssemblyEmphasis(canvas,this.renderer);
  this.observer=new ResizeObserver(()=>{if(this.options)this.render(this.options);});this.observer.observe(canvas);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.lost=true;canvas.dispatchEvent(new CustomEvent('model-error'));});
  canvas.addEventListener('webglcontextrestored',()=>{this.lost=false;if(this.options)this.render(this.options);});
 }
 clear(){this.root.traverse(o=>{o.geometry?.dispose();if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose());});this.root.clear();this.meshes=[];}
 rebuild(config){
  this.clear();this.key=JSON.stringify(config);
  for(const p of pieces(config)){
   let mesh;
   if(p.part==='wheel'){
    mesh=new THREE.Group();const tire=new THREE.Mesh(new THREE.CylinderGeometry(1.03,1.03,.65,32),new THREE.MeshStandardMaterial({color:'#242a33',roughness:.85}));tire.rotation.x=Math.PI/2;mesh.add(tire);
    const cap=new THREE.Mesh(new THREE.CylinderGeometry(.53,.53,.69,24),new THREE.MeshStandardMaterial({color:'#e5e8ee',roughness:.35}));cap.rotation.x=Math.PI/2;mesh.add(cap);
   }else mesh=makePartMesh(p.shape);
   mesh.userData.piece=p;this.root.add(mesh);this.meshes.push(mesh);
  }
 }
 render(options){
  this.options=options;if(this.lost)return;
  const {config,pose={angle:-.7,pitch:.45,exploded:0,zoom:1,view:'free'},selected=null,step=99}=options;
  if(this.key!==JSON.stringify(config))this.rebuild(config);
  const bounds=new THREE.Box3(),selectedBounds=new THREE.Box3();let visible=0;
  for(const mesh of this.meshes){const p=mesh.userData.piece;mesh.visible=p.step<=step;if(!mesh.visible)continue;visible++;
   mesh.position.set(...p.position);mesh.position.y+=pose.exploded*p.step*2.4;mesh.traverse(o=>{if(o.isMesh&&o.material.emissive){o.material.emissive.set((selected===p.group||step===p.step)?'#304bb8':'#000000');o.material.emissiveIntensity=(selected===p.group||step===p.step)?.3:0;}});mesh.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(mesh);bounds.union(box);if(selected===p.group||step===p.step)selectedBounds.union(box);
  }
  const rect=this.canvas.getBoundingClientRect();if(!rect.width||!rect.height||bounds.isEmpty())return;
  this.selectionBox.visible=step===99&&!selectedBounds.isEmpty();if(this.selectionBox.visible)this.selectionBox.box.copy(selectedBounds).expandByScalar(.05);
  const center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());let yaw=pose.angle,elev=pose.pitch;
  if(pose.view==='front'){yaw=0;elev=.05;}if(pose.view==='back'){yaw=Math.PI;elev=.12;}if(pose.view==='side'){yaw=Math.PI/2;elev=.08;}if(pose.view==='top'){yaw=0;elev=Math.PI/2;}
  const aspect=rect.width/rect.height,radius=Math.max(3,size.length()/2),half=radius*1.18*Math.max(1,1/aspect)/(pose.zoom||1);
  Object.assign(this.camera,{left:-half*aspect,right:half*aspect,top:half,bottom:-half,near:.1,far:200});this.camera.position.set(center.x+Math.cos(yaw)*Math.cos(elev)*Math.max(30,radius*3),center.y+Math.sin(elev)*Math.max(30,radius*3),center.z+Math.sin(yaw)*Math.cos(elev)*Math.max(30,radius*3));this.camera.up.set(pose.view==='top'?-1:0,pose.view==='top'?0:1,0);this.camera.lookAt(center);this.camera.updateProjectionMatrix();
  this.renderer.setSize(rect.width,rect.height,false);this.renderer.render(this.scene,this.camera);this.scene.updateMatrixWorld(true);this.emphasis.draw(this.meshes.filter(m=>m.visible&&m.userData.piece.step===step),this.camera);this.canvas.dataset.pieces=String(visible);this.canvas.dataset.zoom=String(Math.round((pose.zoom||1)*100));this.canvas.dataset.renderer='webgl';this.canvas.setAttribute('aria-label',`자동차 3D 모델, ${visible}개 부품. ${selected?GROUPS[selected]+' 선택됨. ':''}드래그로 회전하고 부분을 눌러 선택하세요.`);
 }
 pick(x,y){if(this.lost)return null;this.ray.setFromCamera(new THREE.Vector2(x*2-1,1-y*2),this.camera);const hits=this.ray.intersectObjects(this.meshes,true);for(const hit of hits){let o=hit.object;while(o&&o!==this.root){if(o.userData.piece&&o.visible&&o.parent?.visible)return o.userData.piece.group;o=o.parent;}}return null;}
 dispose(){this.emphasis.dispose();this.observer.disconnect();this.clear();this.selectionBox.geometry.dispose();this.selectionBox.material.dispose();this.renderer.dispose();}
}
