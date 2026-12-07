const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const median=a=>{const s=[...a].sort((a,b)=>a-b);return s.length?s[s.length>>1]:null;};
export const PINCH_PROFILE_KEY='blockmate-pinch-profile-v1';
export function validPinchProfile(p){return !!p&&p.version===1&&Number.isFinite(p.imageEnter)&&Number.isFinite(p.imageExit)&&p.imageEnter>=.22&&p.imageEnter<=.65&&p.imageExit>p.imageEnter&&p.imageExit<=.9&&((p.worldEnter===null&&p.worldExit===null)||(Number.isFinite(p.worldEnter)&&Number.isFinite(p.worldExit)&&p.worldEnter>=.25&&p.worldEnter<=1.1&&p.worldExit>p.worldEnter&&p.worldExit<=1.4));}
export function pinchContact(imageRatio,worldRatio,wasPinching=false,profile=null){
 if(!Number.isFinite(imageRatio))return {pinching:false,depthMismatch:false};
 const world=Number.isFinite(worldRatio)?worldRatio:null,p=validPinchProfile(profile)?profile:null;
 const imageLimit=p?(wasPinching?p.imageExit:p.imageEnter):(wasPinching ? .56 : world===null ? .40 : .36);
 const depthLimit=p?(wasPinching?p.worldExit:p.worldEnter):(wasPinching ? .55 : .30);
 // Very close image tips can survive moderately noisy estimated depth. Gross
 // contradictions still stop input. These are gesture cues, not contact sensors.
 const strongImage=p?imageLimit*.7:(wasPinching ? .27 : .20);
 const strongDepth=p?Math.max(p.worldExit||.95,.95):(wasPinching ? .95 : .85);
 const pinching=(imageRatio<imageLimit&&(world===null||depthLimit===null||world<depthLimit))||(imageRatio<strongImage&&(world===null||world<strongDepth));
 return {pinching,depthMismatch:!pinching&&imageRatio<.4&&world!==null};
}
const cleanProfile=p=>({version:1,imageEnter:p.imageEnter,imageExit:p.imageExit,worldEnter:p.worldEnter,worldExit:p.worldExit});
export function loadPinchProfile(storage){try{const p=JSON.parse(storage.getItem(PINCH_PROFILE_KEY));return validPinchProfile(p)?cleanProfile(p):null;}catch{return null;}}
export function savePinchProfile(storage,profile){if(!validPinchProfile(profile))return false;try{storage.setItem(PINCH_PROFILE_KEY,JSON.stringify(cleanProfile(profile)));return true;}catch{return false;}}
export class PinchCalibration{
 constructor(){this.phase='open';this.samples=[];this.open=null;this.lastTime=null;}
 update(hands,now){
  const message=this.phase==='open'?'한 손을 카메라 정면으로 펴고 잠깐 유지해 주세요.':'엄지와 검지 끝을 실제로 맞대고 잠깐 유지해 주세요. 다른 손가락은 편하게 두세요.';
  const reply=(progress=0,hint=message)=>({phase:this.phase,progress,message:hint});
  if(!Number.isFinite(now)||this.lastTime!==null&&now<=this.lastTime)return reply();
  if(this.lastTime!==null&&now-this.lastTime>200)this.samples=[];this.lastTime=now;
  if(hands.length!==1){this.samples=[];return reply(0,'한 손만 보여 주세요. 손목과 손끝이 모두 보여야 해요.');}
  const h=hands[0];
  const accepted=this.phase==='open'?h.openPalm&&h.pinchRatio>.8:h.pinchRatio<Math.min(.65,this.open.image*.65);
  if(!accepted){this.samples=[];return reply();}
  this.samples.push({time:now,image:h.pinchRatio,world:h.worldPinchRatio});
  const duration=now-this.samples[0].time;if(duration<700||this.samples.length<5)return reply(Math.min(.99,duration/700));
  const images=this.samples.map(s=>s.image).sort((a,b)=>a-b),spread=images[Math.floor(images.length*.75)]-images[Math.floor(images.length*.25)];
  if(spread>.12){this.samples=this.samples.filter(s=>now-s.time<700);return reply(.8,'손끝을 맞춘 위치에서 손을 잠깐 고정해 주세요.');}
  const image=median(images),world=median(this.samples.map(s=>s.world).filter(Number.isFinite));
  this.samples=[];
  if(this.phase==='open'){this.open={image,world};this.phase='close';return reply(0,'이제 엄지와 검지 끝을 맞대고 잠깐 유지해 주세요.');}
  if(this.open.image-image<.22){this.phase='open';return reply(0,'두 동작의 차이가 작아요. 한 손을 충분히 펴고 다시 시작해 주세요.');}
  const imageEnter=clamp(image+.08,.22,.65),imageExit=Math.min(.9,Math.max(imageEnter+.12,Math.min(this.open.image-.12,imageEnter+.22))),worldEnter=world===null?null:clamp(world+.2,.25,1.1),worldExit=worldEnter===null?null:Math.min(1.4,worldEnter+.25);
  const profile={version:1,imageEnter,imageExit,worldEnter,worldExit};
  return validPinchProfile(profile)?{phase:'done',progress:1,profile,message:'내 손에 맞췄어요. 회전 잠금을 해제하고 손끝을 맞댄 채 움직여 보세요.'}:reply(0,'손끝을 확인하지 못했어요. 손을 다른 각도로 보여 주세요.');
 }
}
