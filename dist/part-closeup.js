import * as T from './vendor/three/three.module.js';
import {makePartMesh} from './guide-3d.js?v=7';
import {PART_SHAPES} from './assembly-60482.js';

let dialog,available,index=0,release,draw,pose,drag;
export function inspecting(){return !!dialog?.open}
export function inspectHands(result){
 if(!inspecting())return false;
 if(result.pose&&draw){
  for(const k of ['angle','pitch','zoom'])if(Number.isFinite(result.pose[k]))pose[k]=result.pose[k];
  draw();
 }
 return true;
}
export function inspectionPose(){return inspecting()?pose:null}
function facts(part,s){
 const list=[part.detail,part.info];
 if(s){
  const n=({brick:s.w*s.d,plate:s.w*s.d,recess:8,arch:8,axle:8,jumper:1,roof:4,tile:0})[s.kind];
  if(n!=null&&!part.info?.includes('돌기'))list.push('윗면 돌기 '+n+'개');
  if(n&& !part.name.includes('×'))list.push(s.d+' × '+s.w);
  if(part.practice)list.push('파란색');
 }
 return list.filter(Boolean).join(' · ');
}
function display(i){
 release?.();draw=null;drag=null;
 index=(i+available.length)%available.length;
 const part=available[index],s=part.practice||PART_SHAPES[part.id];
 const q=x=>dialog.querySelector(x);
 q('h2').textContent=part.name+' × '+part.qty;
 q('p').textContent=facts(part,s);
 q('output').textContent=(index+1)+' / '+available.length;
 q('nav').hidden=available.length<2;
 pose={angle:-.55,pitch:.55,zoom:1,view:'free',exploded:0};
 const canvas=q('canvas'),fallback=q('img');
 canvas.hidden=false;fallback.hidden=true;
 q('small').textContent='드래그로 회전하고 휠로 확대해 보세요.';
 let renderer,object;
 release=()=>{
  if(!part.unit)object?.traverse(n=>{n.geometry?.dispose();n.material?.dispose()});
  renderer?.dispose();
 };
 try{
  object=part.unit?part.unit.clone(true):makePartMesh(s);
  object.position.set(0,0,0);object.matrixAutoUpdate=true;object.updateMatrix();
  object.traverse(n=>n.visible=true);
  const scene=new T.Scene(),holder=new T.Group(),pivot=new T.Group();
  if(part.unit)holder.rotation.x=Math.PI;
  holder.add(object);pivot.add(holder);scene.add(pivot);
  const bounds=new T.Box3().setFromObject(holder),size=bounds.getSize(new T.Vector3()).length();
  if(!size||!Number.isFinite(size))throw Error();
  holder.position.sub(bounds.getCenter(new T.Vector3()));
  renderer=new T.WebGLRenderer({canvas,antialias:true});
  renderer.setClearColor(0xf4f7fa);
  const light=new T.DirectionalLight(0xffffff,2.5);light.position.set(-4,8,6);
  scene.add(new T.HemisphereLight(0xffffff,0xc2cfdf,2.1),light);
  const camera=new T.OrthographicCamera(-1,1,1,-1,.01*size,8*size);
  camera.position.z=size*3;
  draw=()=>{
   const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
   const k=Math.min(2,devicePixelRatio);
   if(canvas.width!==Math.floor(w*k)||canvas.height!==Math.floor(h*k))renderer.setSize(w*k,h*k,false);
   const r=size*.56/pose.zoom;
   camera.left=-r*Math.max(1,w/h);camera.right=-camera.left;
   camera.top=r*Math.max(1,h/w);camera.bottom=-camera.top;camera.updateProjectionMatrix();
   pivot.rotation.set(pose.pitch,pose.angle,0,'XYZ');renderer.render(scene,camera);
  };draw();
 }catch{
  canvas.hidden=true;fallback.hidden=!part.image;if(part.image)fallback.src=part.image;
  q('small').textContent='3D 보기를 열 수 없어 부품 정보만 표시해요.';
 }
 q('section').hidden=canvas.hidden;
}
function adjust(key){
 if(key==='close'){dialog.close();return}
 if(key==='prev'||key==='next'){display(index+(key==='prev'?-1:1));return}
 if(key==='in'||key==='out')pose.zoom=Math.min(3,Math.max(.55,pose.zoom*(key==='in'?1.18:1/1.18)));
 else Object.assign(pose,{angle:key==='side'?Math.PI/2:key==='reset'?-.55:0,pitch:({top:Math.PI/2,bottom:-Math.PI/2,reset:.55})[key]||0,zoom:1});
 draw?.();
}
export function openPart(parts,i){
 if(!parts.length)return;
 if(!dialog){
  dialog=document.createElement('dialog');dialog.className='part-large';dialog.setAttribute('aria-labelledby','large-title');
  dialog.innerHTML='<header><h2 id="large-title"></h2><button data-do="close">닫기</button></header><p></p><canvas></canvas><img hidden alt="부품 확대"><section><button data-do="top">윗면</button><button data-do="bottom">아랫면</button><button data-do="side">옆면</button><button data-do="reset">기본</button><button data-do="out" aria-label="축소">−</button><button data-do="in" aria-label="확대">+</button></section><small></small><nav><button data-do="prev">이전 부품</button><output></output><button data-do="next">다음 부품</button></nav>';
  document.body.append(dialog);
  dialog.onclick=e=>{if(e.target.dataset.do)adjust(e.target.dataset.do)};
  dialog.onclose=()=>{release?.();release=draw=drag=available=null};
  const c=dialog.querySelector('canvas');
  c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,pose.angle,pose.pitch]};
  c.onpointermove=e=>{if(drag){pose.angle=drag[2]+(e.clientX-drag[0])*.012;pose.pitch=drag[3]+(e.clientY-drag[1])*.012;draw?.()}};
  c.onlostpointercapture=()=>drag=null;
  c.onwheel=e=>{e.preventDefault();adjust(e.deltaY<0?'in':'out')};
  new ResizeObserver(()=>draw?.()).observe(c);
 }
 available=parts;if(!dialog.open)dialog.showModal();display(i);
}
export function partCommand(text,show){
 const t=text.replace(/\s/g,'');
 if(inspecting()){
  const match=[[/닫|취소|돌아|조립화면/,'close'],[/다음부품/,'next'],[/이전부품/,'prev'],[/위쪽|윗면|위에서/,'top'],[/아래|아랫면|밑면/,'bottom'],[/옆/,'side'],[/기본|원래/,'reset'],[/크게|확대/,'in'],[/작게|축소/,'out']].find(([re])=>re.test(t));
  if(match)adjust(match[1]);return true;
 }
 if(/(부품|블록|블럭).*(크게|확대)|(확대|크게).*(부품|블록|블럭)/.test(t))return show();
 return false;
}
