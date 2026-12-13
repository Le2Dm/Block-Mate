import * as THREE from './vendor/three/three.module.js';
const intersects=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
// Arrow direction is a visual pointer to a part, not an inferred insertion path.
export function partArrowLayout(boxes,width,height,obstacles=[]){
 const occupied=[...obstacles],arrows=[];
 for(const box of boxes.slice().sort((a,b)=>(b.right-b.left)*(b.bottom-b.top)-(a.right-a.left)*(a.bottom-a.top))){
  if(arrows.length>=4)break;
  const x=(box.left+box.right)/2,y=(box.top+box.bottom)/2,length=width<600?36:48;
  const tips=[{x,y:box.top+5,dx:0,dy:1},{x:box.right-5,y,dx:-1,dy:0},{x:box.left+5,y,dx:1,dy:0},{x,y:box.bottom-5,dx:0,dy:-1}];
  for(const tip of tips){
   if(![tip.x,tip.y].every(Number.isFinite)||tip.x<12||tip.x>width-12||tip.y<12||tip.y>height-12)continue;
   const start={x:tip.x-tip.dx*length,y:tip.y-tip.dy*length};
   const area={left:Math.min(start.x,tip.x)-16,right:Math.max(start.x,tip.x)+16,top:Math.min(start.y,tip.y)-16,bottom:Math.max(start.y,tip.y)+16};
   if(area.left<4||area.top<4||area.right>width-4||area.bottom>height-4||[...occupied,...boxes.filter(other=>other!==box)].some(o=>intersects(area,o)))continue;
   arrows.push({start,tip:{x:tip.x,y:tip.y},area});occupied.push(area);break;
  }
 }
 return arrows;
}
function projectBox(object,camera,width,height){
 const box=new THREE.Box3().setFromObject(object);if(box.isEmpty())return null;
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
 for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
  const point=new THREE.Vector3(x,y,z).project(camera);if(point.z<-1||point.z>1)return null;
  const sx=(point.x+1)*width/2,sy=(1-point.y)*height/2;left=Math.min(left,sx);right=Math.max(right,sx);top=Math.min(top,sy);bottom=Math.max(bottom,sy);
 }
 return {left,right,top,bottom};
}
export class AssemblyEmphasis{
 constructor(canvas,renderer){
  this.canvas=canvas;this.renderer=renderer;this.copies=new Map();this.maskScene=new THREE.Scene();this.maskScene.background=new THREE.Color(0x000000);
  this.maskMaterial=new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide,toneMapped:false});
  this.target=new THREE.WebGLRenderTarget(1,1,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,depthBuffer:true});this.target.texture.generateMipmaps=false;
  this.material=new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,toneMapped:false,uniforms:{mask:{value:this.target.texture},pixel:{value:new THREE.Vector2()},color:{value:new THREE.Color('#005ad2')}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',fragmentShader:`
   uniform sampler2D mask;uniform vec2 pixel;uniform vec3 color;varying vec2 vUv;
   void main(){
    float center=texture2D(mask,vUv).r;float edge=0.0;float halo=0.0;
    for(int i=0;i<12;i++){
     float a=float(i)*0.523598776;vec2 direction=vec2(cos(a),sin(a))*pixel;
     edge=max(edge,texture2D(mask,vUv+direction*3.0).r);
     halo=max(halo,texture2D(mask,vUv+direction*4.5).r);
    }
    float alpha=(1.0-center)*halo;if(alpha<0.01)discard;
    gl_FragColor=vec4(mix(vec3(1.0),color,step(0.1,edge)),alpha);
    #include <colorspace_fragment>
   }`});
  this.quadScene=new THREE.Scene();this.quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.material);this.quad.frustumCulled=false;this.quadScene.add(this.quad);this.quadCamera=new THREE.Camera();
  this.overlay=document.createElement('canvas');this.overlay.className='assembly-emphasis-arrows';this.overlay.setAttribute('aria-hidden','true');Object.assign(this.overlay.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none',zIndex:'2'});canvas.after(this.overlay);
 }
 draw(parts,camera){
  const rect=this.canvas.getBoundingClientRect(),width=rect.width,height=rect.height;if(!width||!height)return;
  const active=parts.filter(p=>p.visible);this.overlay.style.display=active.length?'block':'none';this.canvas.dataset.emphasizedParts=String(active.length);this.canvas.dataset.partArrows='0';
  if(!active.length){this.maskScene.clear();this.copies.clear();return;}
  const ratio=Math.min(devicePixelRatio||1,2),w=Math.round(width*ratio),h=Math.round(height*ratio);
  if(this.overlay.width!==w||this.overlay.height!==h){this.overlay.width=w;this.overlay.height=h;}
  const ctx=this.overlay.getContext('2d');ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);
  // Reuse source geometry, but never alter its material, visibility or parent.
  const needed=new Set();for(const root of active)root.traverseVisible(source=>{if(!source.isMesh)return;needed.add(source);let copy=this.copies.get(source);if(!copy){copy=new THREE.Mesh(source.geometry,this.maskMaterial);copy.matrixAutoUpdate=false;copy.frustumCulled=false;this.copies.set(source,copy);this.maskScene.add(copy);}copy.matrix.copy(source.matrixWorld);});
  for(const [source,copy]of this.copies)if(!needed.has(source)){this.maskScene.remove(copy);this.copies.delete(source);}
  camera.updateMatrixWorld(true);this.maskScene.updateMatrixWorld(true);
  if(this.target.width!==w||this.target.height!==h)this.target.setSize(w,h);
  this.material.uniforms.pixel.value.set(ratio/w,ratio/h);
  const renderer=this.renderer,oldTarget=renderer.getRenderTarget(),auto=renderer.autoClear,xr=renderer.xr.enabled;
  try{renderer.xr.enabled=false;renderer.autoClear=true;renderer.setRenderTarget(this.target);renderer.render(this.maskScene,camera);renderer.setRenderTarget(oldTarget);renderer.autoClear=false;renderer.render(this.quadScene,this.quadCamera);}
  finally{renderer.setRenderTarget(oldTarget);renderer.autoClear=auto;renderer.xr.enabled=xr;}
  const obstacles=[];const stage=this.canvas.parentElement;
  for(const el of stage.querySelectorAll('.guide-side,#guide-camera-preview,.scene-model-controls,.model-zoom,.reference-card,.scene-parts-reopen,.focus-toolbar,.assembly-tools')){
   if(!el.getClientRects().length)continue;const r=el.getBoundingClientRect();obstacles.push({left:r.left-rect.left-5,right:r.right-rect.left+5,top:r.top-rect.top-5,bottom:r.bottom-rect.top+5});
  }
  const boxes=active.map(p=>projectBox(p,camera,width,height)).filter(Boolean),arrows=partArrowLayout(boxes,width,height,obstacles);
  ctx.lineCap='round';ctx.lineJoin='round';
  for(const {start,tip}of arrows){
   const dx=tip.x-start.x,dy=tip.y-start.y,l=Math.hypot(dx,dy),ux=dx/l,uy=dy/l;
   ctx.beginPath();ctx.moveTo(start.x,start.y);ctx.lineTo(tip.x-ux*6,tip.y-uy*6);ctx.strokeStyle='#ffffff';ctx.lineWidth=9;ctx.stroke();ctx.strokeStyle='#005ad2';ctx.lineWidth=5;ctx.stroke();
   ctx.beginPath();ctx.moveTo(tip.x,tip.y);ctx.lineTo(tip.x-ux*14-uy*8,tip.y-uy*14+ux*8);ctx.lineTo(tip.x-ux*14+uy*8,tip.y-uy*14-ux*8);ctx.closePath();ctx.strokeStyle='#ffffff';ctx.lineWidth=4;ctx.stroke();ctx.fillStyle='#005ad2';ctx.fill();
   ctx.beginPath();ctx.arc(start.x,start.y,4,0,Math.PI*2);ctx.fill();
  }
  this.canvas.dataset.partArrows=String(arrows.length);
 }
 dispose(){this.overlay.remove();this.target.dispose();this.maskMaterial.dispose();this.material.dispose();this.quad.geometry.dispose();this.maskScene.clear();this.copies.clear();}
}
