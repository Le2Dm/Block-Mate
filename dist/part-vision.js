import {centerCaptureRect} from './part-vision-core.js?v=2';
export class PartVision {
 constructor(){this.worker=null;this.pending=new Map();this.serial=0;this.gallery=null;this.epoch=0;}
 request(image,references,onProgress=()=>{}){if(!this.worker){this.worker=new Worker(new URL('./part-vision-worker.js?v=2',import.meta.url),{type:'module'});this.worker.onmessage=({data})=>{const job=this.pending.get(data.id);if(!job)return;if(data.progress){job.progress(data.progress);return;}clearTimeout(job.timer);this.pending.delete(data.id);data.error?job.reject(new Error(data.error)):job.resolve(data.result);};this.worker.onerror=()=>this.cancel('사진 분석기를 실행하지 못했어요. 최신 브라우저에서 다시 시도하세요.');}
  const id=++this.serial;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>this.cancel('사진 분석이 오래 걸려요. 다른 앱을 닫고 다시 시도하세요.'),180000);this.pending.set(id,{resolve,reject,progress:onProgress,timer});this.worker.postMessage({id,image,references});});
 }
 async identify(image,{galleryUrl,createReferences,onProgress}){
  const epoch=this.epoch,check=()=>{if(epoch!==this.epoch)throw new Error('사진 확인을 취소했어요.');};
  if(!this.gallery){if(galleryUrl){onProgress('이 세트의 부품 목록을 불러오고 있어요.');const r=await fetch(galleryUrl);if(!r.ok)throw new Error('부품 목록을 불러오지 못했어요. 다시 시도하세요.');const data=await r.json();check();this.gallery=data.references;}
   else{const refs=await createReferences(),gallery=[];check();for(let i=0;i<refs.length;i++){onProgress(`부품 비교 사진 준비 중 · ${i+1} / ${refs.length}`);const ref=refs[i],pixels=await pixelsFromSource(ref.image);check();const vector=await this.request(pixels,null,msg=>onProgress(i?`부품 비교 사진 준비 중 · ${i+1} / ${refs.length}`:msg));check();gallery.push({id:ref.id,...vector});}this.gallery=gallery;}}
  check();return this.request(image,this.gallery,onProgress);
 }
 cancel(message='사진 확인을 취소했어요.'){this.epoch++;this.worker?.terminate();this.worker=null;for(const job of this.pending.values()){clearTimeout(job.timer);job.reject(new Error(message));}this.pending.clear();}
 dispose(){this.cancel();this.gallery=null;}
}
export async function pixelsFromSource(source,{crop=false}={}){
 let image=source,owned=false;if(typeof source==='string'||source instanceof Blob){const blob=typeof source==='string'?await(await fetch(source)).blob():source;try{image=await createImageBitmap(blob,{imageOrientation:'from-image'});}catch{throw new Error('이 사진 형식을 읽지 못했어요. JPG, PNG 또는 WebP 사진을 선택해 주세요.');}owned=true;}
 try{const w=image.videoWidth||image.width,h=image.videoHeight||image.height;if(!w||!h)throw new Error('카메라 화면을 준비하고 있어요. 잠시 후 다시 보여 주세요.');const rect=crop?centerCaptureRect(w,h):{x:0,y:0,width:w,height:h},scale=Math.min(1,512/Math.max(rect.width,rect.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(rect.width*scale));canvas.height=Math.max(1,Math.round(rect.height*scale));const c=canvas.getContext('2d',{willReadFrequently:true});c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(image,rect.x,rect.y,rect.width,rect.height,0,0,canvas.width,canvas.height);return c.getImageData(0,0,canvas.width,canvas.height);}finally{if(owned)image.close();}
}
