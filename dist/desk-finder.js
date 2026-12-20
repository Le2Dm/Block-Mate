import {PartVision,pixelsFromSource} from './part-vision.js?v=2';
import {pointingHand,zoneAtPoint,containedVideoRect} from './mode1-core.js?v=21';

// Segment isolated objects on a plain mat. Keep all coordinates in camera space.
export function regions({data,width:w,height:h}){
 const samples=[[],[],[]];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(!x||!y||x===w-1||y===h-1)
  samples.forEach((c,i)=>c.push(data[4*(y*w+x)+i]));
 const bg=samples.map(c=>c.sort((a,b)=>a-b)[c.length>>1]);
 const mask=new Uint8Array(w*h),queue=new Int32Array(w*h),boxes=[];
 for(let i=0;i<w*h;i++)mask[i]=Math.hypot(...bg.map((v,k)=>data[i*4+k]-v))>58;
 for(let i=0;i<mask.length;i++){
  if(!mask[i])continue;
  let l=w,t=h,r=0,b=0,n=1;
  queue[0]=i;mask[i]=0;
  for(let q=0;q<n;q++){
   const j=queue[q],x=j%w,y=Math.floor(j/w);
   l=Math.min(x,l);r=Math.max(x,r);t=Math.min(y,t);b=Math.max(y,b);
   for(const k of [j-w,j+w,x?j-1:-1,x<w-1?j+1:-1])if(mask[k]){mask[k]=0;queue[n++]=k}
  }
  const W=r-l+1,H=b-t+1;
  if(l<2||t<2||r>w-3||b>h-3||Math.min(W,H)<10||n<160||n<W*H*.19||W*H>w*h*.45)continue;
  boxes.push({x:l/w,y:t/h,w:W/w,h:H/h,area:n});
 }
 return boxes.sort((a,b)=>b.area-a.area).filter((z,i,all)=>!all.slice(0,i).some(a=>z.x>=a.x&&z.y>=a.y&&z.x+z.w<=a.x+a.w&&z.y+z.h<=a.y+a.h)).sort((a,b)=>a.x-b.x);
}
export function installDesk({video,startCamera,parts,galleryUrl,createReferences,isNeeded,isBlocked,onSay},state,choose,reset){
 const vision=new PartVision(),button=document.createElement('button'),dialog=document.createElement('dialog');
 button.className='desk-open';button.textContent='책상 부품 찾기';
 document.querySelector('.guide-camera-heading').append(button);
 dialog.className='desk-dialog';
 dialog.innerHTML='<header><h2>책상 위 부품 찾기</h2><button data-close>닫기</button></header><p>카메라를 고정하고 밝은 단색 바닥에 블록을 겹치지 않게 놓아 주세요. 한 번에 8개까지 찾을 수 있어요.</p><video muted autoplay playsinline></video><div class="desk-photo"><canvas></canvas><div></div></div><p role="status"></p><div class="desk-list"></div><footer><button data-clear>위치 지우기</button><button data-scan>촬영하기</button><button data-save>위치 저장</button></footer>';
 document.body.append(dialog);
 const q=s=>dialog.querySelector(s),canvas=q('canvas'),ctx=canvas.getContext('2d'),list=q('.desk-list'),msg=q('[role=status]'),scan=q('[data-scan]'),save=q('[data-save]');
 const overlay=document.createElement('div');overlay.className='desk-overlay';video.parentElement.append(overlay);
 let saved=[],draft=[],token=0,focus=null,since=0,last=null,step=-1,busy=false;
 const live=q('video');
 const mirrored=()=>state.mirror!==false;
 const items=()=>typeof parts==='function'?parts():parts;
 function outline(root,z,i,mirror){
  const mark=document.createElement('span');
  const number=document.createElement('b');number.textContent=i+1;mark.append(number);mark.className='desk-mark';
  mark.classList.toggle('needed',!!z.part&&isNeeded(z.part));
  Object.assign(mark.style,{left:100*(mirror?1-z.x-z.w:z.x)+'%',top:z.y*100+'%',width:z.w*100+'%',height:z.h*100+'%'});
  root.append(mark);
 }
 function refresh(){
  if(state.step!==step){step=state.step;focus=last=null}
  overlay.replaceChildren();
  const current=saved.filter(z=>isNeeded(z.part));
  button.textContent=saved.length?'책상 · '+current.length+'개':'책상 부품 찾기';
  if(!saved.length||!video.videoWidth||state.completed||state.finished)return;
  const rect=containedVideoRect(video.clientWidth,video.clientHeight,video.videoWidth,video.videoHeight);
  Object.assign(overlay.style,{left:video.offsetLeft+rect.x+'px',top:video.offsetTop+rect.y+'px',width:rect.w+'px',height:rect.h+'px'});
  saved.forEach((z,i)=>{if(isNeeded(z.part)||z===focus||z===last)outline(overlay,z,i,mirrored())});
 }
 const ro=new ResizeObserver(refresh);ro.observe(video);
 function clear(){saved=[];focus=last=null;reset();refresh()}
 function stop(){token++;vision.cancel();busy=false;scan.disabled=false}
 function close(){stop();dialog.close();q('.desk-photo div').replaceChildren();live.srcObject=null;draft=[];list.replaceChildren();canvas.width=1;reset()}
 function drawDraft(){
  const root=q('.desk-photo div');root.replaceChildren();draft.forEach((z,i)=>outline(root,z,i,false));
  save.disabled=busy||!draft.some(z=>z.part);
 }
 function row(z,i,data){
  const line=document.createElement('label'),sel=document.createElement('select'),num=document.createElement('b');
  num.textContent=i+1;sel.setAttribute('aria-label',(i+1)+'번 부품 확인');
  const candidates=data.candidates.map(c=>items().find(p=>p.id===c.id)).filter(Boolean);
  sel.add(new Option(data.error|| (candidates.length?'후보 확인 · '+candidates[0].name:'직접 선택하거나 제외'),''));
  for(const p of [...new Set([...candidates,...items()])])sel.add(new Option((candidates.includes(p)?'후보 · ':'')+p.name+(isNeeded(p.id)?' (이번 단계)':''),p.id));
  sel.onchange=()=>{z.part=sel.value;drawDraft()};
  line.append(num,sel);list.append(line);
 }
 async function capture(){
  if(busy||isBlocked())return;
  stop();const run=token;busy=true;scan.disabled=true;draft=[];list.replaceChildren();drawDraft();
  try{
   if(!video.srcObject){msg.textContent='카메라 연결을 허용해 주세요.';await startCamera()}
   if(run!==token)return;
   if(video.readyState<2||!video.videoWidth||!video.srcObject){msg.textContent='카메라를 켠 뒤 다시 촬영해 주세요.';return}
   const image=await pixelsFromSource(video);if(run!==token)return;
   live.hidden=true;canvas.width=image.width;canvas.height=image.height;ctx.putImageData(image,0,0);
   const boxes=regions(image);
   if(!boxes.length||boxes.length>8){msg.textContent=boxes.length?'블록을 8개 이하로 줄이고 배경을 정리해 주세요.':'블록이 잘 보이지 않아요. 배경과 다른 색의 블록을 가까이 놓아 주세요.';return}
   draft=boxes;drawDraft();
   for(const [i,z] of boxes.entries()){
    const w=z.w*image.width,h=z.h*image.height,pad=Math.ceil(Math.max(w,h)*.18);
    const crop=document.createElement('canvas');crop.width=Math.round(w)+2*pad;crop.height=Math.round(h)+2*pad;
    const c=crop.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,crop.width,crop.height);c.drawImage(canvas,z.x*image.width,z.y*image.height,w,h,pad,pad,w,h);
    msg.textContent='부품 비교 중 · '+(i+1)+' / '+boxes.length;
    let data={candidates:[]};
    try{data=await vision.identify(c.getImageData(0,0,crop.width,crop.height),{galleryUrl,createReferences,onProgress:m=>{if(token===run)msg.textContent=m}})}catch(error){if(run!==token)return;data.error=error.message}
    if(run!==token)return;row(z,i,data);
   }
   msg.textContent='사진 번호에 맞춰 목록에서 부품을 선택하세요. 선택한 위치만 저장해요.';
  }catch{if(run===token)msg.textContent='사진을 읽지 못했어요. 카메라를 확인해 주세요.'}
  finally{if(run===token){busy=false;scan.disabled=false;scan.textContent='다시 촬영';drawDraft()}}
 }
 function open(){
  if(dialog.open||isBlocked()||document.querySelector('dialog[open]'))return;
  reset();live.hidden=false;live.srcObject=video.srcObject;live.muted=true;dialog.showModal();save.disabled=true;canvas.width=1;canvas.height=1;
  q('[data-clear]').hidden=!saved.length;
  msg.textContent=saved.length?'블록이나 카메라가 움직였다면 다시 촬영해 주세요.':'손을 화면 밖으로 옮긴 뒤 촬영하세요.';
  scan.textContent=video.srcObject?'촬영하기':'카메라 켜기';
 }
 button.onclick=open;
 scan.onclick=async()=>{if(video.srcObject&&live.hidden){live.hidden=false;canvas.width=1;canvas.height=1;draft=[];list.replaceChildren();drawDraft();scan.textContent="촬영하기";msg.textContent="위치를 확인한 뒤 촬영하세요.";return}if(video.srcObject)return capture();await startCamera();live.srcObject=video.srcObject;scan.textContent=video.srcObject?'촬영하기':'카메라 켜기';msg.textContent=video.srcObject?'블록을 배치한 뒤 촬영하세요.':'카메라 권한을 확인해 주세요.'};
 q('[data-close]').onclick=close;dialog.oncancel=e=>{e.preventDefault();close()};
 q('[data-clear]').onclick=()=>{clear();close()};
 save.onclick=()=>{
  saved=draft.filter(z=>z.part);focus=last=null;close();refresh();
  onSay('이번 단계에 쓰는 부품은 카메라에 초록색으로 표시해요. 회전을 잠그고 검지로 가리켜 보세요. 블록을 옮기면 다시 촬영하세요.');
 };
 function point(result,time){
  if(!saved.length)return false;
  if(state.paused||state.drawing||state.mode!=='assembly'||result.action||document.querySelector('dialog[open]')){focus=null;return false}
  const hand=pointingHand(result,{mode:'assembly',zones:saved});
  const hit=hand&&zoneAtPoint(hand.tip,saved);
  if(hit!==focus){focus=hit;since=time;refresh()}
  if(!hit)return false;
  if(time-since>=450&&since!==Infinity){
   last=hit;since=Infinity;choose(hit.part);refresh();
  }
  return true;
 }
 function command(text){
  const t=text.replace(/\s/g,'');
  if(dialog.open){if(/마이크꺼|음성꺼|음성끄/.test(t))return false;if(/닫|취소/.test(t))close();else if(/촬영|찍어/.test(t))scan.click();return true}
  if(/책상.*(찾|보여|인식|등록)|부품위치등록/.test(t)){open();return true}
  return false;
 }
 window.addEventListener('pagehide',()=>{stop();ro.disconnect();vision.dispose()},{once:true});
 return {get pointed(){return last?.part},refresh,point,command,clear,get open(){return dialog.open}};
}
