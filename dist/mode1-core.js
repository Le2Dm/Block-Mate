import {frameHandPose,FrameZoomController} from './frame-zoom.js?v=2';
import {OneEuroPointFilter} from './one-euro-filter.js';
import {worldHandFeatures,handQuality,handednessLabel,matchHands} from './hand-tracking-core.js?v=1';
import {pinchContact,PinchCalibration,validPinchProfile} from './pinch-contact.js?v=1';
import {assemblyHandPose,AssemblyGestureDwell} from './assembly-gestures.js?v=4';
export const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export const PRACTICE_STEPS=[
 {title:'긴 블록을 바닥에 놓아요',part:'brick4',qty:1,text:'2 × 4 블록의 돌기가 위를 향하도록 가로로 놓아주세요.',view:'top',why:'바닥에 있는 돌기 여덟 개가 다음 부품을 연결할 기준이에요.'},
 {title:'왼쪽에 짧은 블록을 연결해요',part:'brick2',qty:1,text:'바닥 블록의 왼쪽 돌기 네 개에 2 × 2 블록을 연결해주세요.',view:'top',why:'윗면에서 보면 왼쪽 절반을 채우는 위치를 확인하기 쉬워요.'},
 {title:'오른쪽도 같은 높이로 맞춰요',part:'brick2',qty:1,text:'남아 있는 오른쪽 돌기 네 개에 2 × 2 블록을 연결해주세요.',view:'front',why:'정면에서 두 블록의 높이가 같은지 비교해보세요.'},
 {title:'긴 블록으로 두 부품을 연결해요',part:'brick4',qty:1,text:'두 짧은 블록 위에 2 × 4 블록을 올려 한 번에 연결해주세요.',view:'side',why:'분해도를 벌리면 긴 블록이 아래 두 부품을 함께 연결하는 구조가 보여요.'},
 {title:'맨 위 중앙에 짧은 블록을 올려요',part:'brick2',qty:1,text:'맨 위 긴 블록의 가운데 돌기 네 개에 2 × 2 블록을 연결해주세요.',view:'top',why:'양쪽 끝의 돌기 두 개씩을 남기고 가운데에 올려주세요.'},
];
export function parseGuideCommand(value){
 const s=String(value||'').replace(/\s+/g,'');
 if(/음성꺼|음성끄|마이크꺼|듣기종료/.test(s))return 'mic-off';
 if(/잠깐|잠시멈|일시정지/.test(s))return 'pause';
 if(/계속할|다시계속|이어할|다시진행/.test(s))return 'resume';
 if(/^(?:부품)?가리(?:킬게|킬래|키기(?:모드|켜)?)$/.test(s))return 'assembly';
 if(/(?:부품|블록).*(?:보여|표시)|^(?:다시|한번더)보여(?:줘|주세요)?$/.test(s))return 'show-parts';
 if(/(?:현재|이번|지금|이)단계.*(?:설명|어떻게|뭐|무엇|왜|알려|필요)|어떻게(?:해|하|조립|연결)|뭐해야|무엇을해야/.test(s))return 'explain';
 if(/이(?:거|건).*뭐|(?:어떤|무슨)부품|부품.*(?:뭐|찾아|알려)|블록.*(?:뭐|찾아)|잘모르|헷갈|다른부품|다시확인/.test(s))return 'identify';
 if(/닫|취소/.test(s))return 'cancel';
 if(/처음부터|다시시작|초기화/.test(s))return 'restart';
 if(/이전|앞단계|뒤로/.test(s))return 'previous';
 if(/다음|다했|연결했|끼웠|조립했|완료/.test(s))return 'next';
 if(/다시조립|조립모드|조립할게|조작끝|조작종료|조작멈춰|돌리지마|회전하지마|그만/.test(s))return 'assembly';
 if(/모델돌|회전할|가이드조작|조작모드|조작시작|가이드보기/.test(s))return 'control';
 if(/합쳐|모아|원래구조|분해하지마/.test(s))return 'collapse';
 if(/분해|벌려|펼쳐|안쪽|내부/.test(s))return 'explode';
 if(/윗면|위에서|위쪽에서/.test(s))return 'top';
 if(/정면|앞에서|앞쪽에서/.test(s))return 'front';
 if(/뒷면|뒤에서|뒤쪽에서/.test(s))return 'back';
 if(/측면|옆면|옆에서/.test(s))return 'side';
 if(/자유회전|입체|기본시점|전체모양/.test(s))return 'free';
 if(/크게|확대/.test(s))return 'zoom-in';
 if(/작게|축소/.test(s))return 'zoom-out';
 if(/어디|위치|방향|끼워|연결/.test(s))return 'where';
 if(/맞|차이|비교|부품/.test(s))return 'compare';
 if(/다시읽|읽어|설명해/.test(s))return 'explain';
 return 'unknown';
}
// MediaPipe x/y use different image dimensions. Measure gestures in image-height units.
const dist=(a,b,aspect=1)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
function jointAngle(a,b,c,aspect=1){const u=[(a.x-b.x)*aspect,a.y-b.y],v=[(c.x-b.x)*aspect,c.y-b.y];return Math.acos(clamp((u[0]*v[0]+u[1]*v[1])/(Math.hypot(...u)*Math.hypot(...v)||1),-1,1))*180/Math.PI;}
export function handFeatures(points,wasPinching=false,aspect=1,worldPoints=null,pinchProfile=null,categories=[]){
 if(!points||points.length!==21||points.some(p=>![p.x,p.y].every(Number.isFinite)))return null;
 const palm=Math.max(.025,dist(points[0],points[9],aspect),dist(points[5],points[17],aspect));
 // Estimated 3D depth supports the image evidence instead of always vetoing it.
 const pinchRatio=dist(points[4],points[8],aspect)/palm;
 const world=worldHandFeatures(worldPoints);
 const contact=pinchContact(pinchRatio,world?.pinchRatio,wasPinching,pinchProfile);
 const assemblyPose=assemblyHandPose(points,aspect,world?worldPoints:null,categories);
 const pinching=contact.pinching&&!['next','previous'].includes(assemblyPose);
 const extended=t=>jointAngle(points[t-3],points[t-2],points[t],aspect)>135&&dist(points[t],points[0],aspect)>dist(points[t-2],points[0],aspect)*1.06;
 const indexExtended=jointAngle(points[5],points[6],points[8],aspect)>132&&dist(points[8],points[0],aspect)>dist(points[6],points[0],aspect)*1.04;
 const othersRelaxed=[12,16,20].filter(t=>!extended(t)).length>=2;
 return {frame:frameHandPose(points,aspect,world?worldPoints:null),assemblyPose:pinching?null:assemblyPose,pinching,pinchRatio,worldPinchRatio:world?.pinchRatio,openPalm:indexExtended&&!othersRelaxed&&pinchRatio>.8,depthMismatch:contact.depthMismatch,nearPinch:pinchRatio<.85,pointing:(world?world.indexExtended&&world.othersRelaxed:indexExtended&&othersRelaxed)&&!pinching,
  center:{x:(points[4].x+points[8].x)/2,y:(points[4].y+points[8].y)/2},tip:points[8],wrist:points[0],palm};
}
// Brief tracking gaps preserve accumulated dwell, but never count as visible dwell time.
export class TargetDwell{
 constructor(){this.reset();}
 reset(){this.id=null;this.elapsed=0;this.lastSeen=null;this.lastUpdate=null;this.latched=false;}
 update(id,now){
  if(this.lastSeen!==null&&now-this.lastSeen>180)this.reset();
  if(id===null||id===undefined||id===''){this.lastUpdate=null;return {progress:this.elapsed/700,selected:false,selectedId:null,latched:this.latched};}
  if(id!==this.id){this.reset();this.id=id;}
  if(this.lastUpdate!==null)this.elapsed=Math.min(700,this.elapsed+Math.max(0,now-this.lastUpdate));
  this.lastSeen=now;this.lastUpdate=now;
  const selected=this.elapsed>=700&&!this.latched;if(selected)this.latched=true;
  return {progress:this.elapsed/700,selected,selectedId:selected?this.id:null,latched:this.latched};
 }
}
// Selection is a separate route. Raw finger shape is never permission to select
// while manipulating the model, pinching, paused, or receiving unreliable frames.
export function pointingHand(result,{mode='assembly',blocked=false,zones=[]}={}){
 if(blocked||mode!=='assembly'||result.pose)return null;
 if(result.status&&!['assembly','pointing','selected','point-outside','no-zones','many-pointers'].includes(result.status))return null;
 const hands=result.hands||[];const pointers=hands.filter(h=>h.pointing&&!h.pinching&&!h.nearPinch);
 if(pointers.length===1)return pointers[0];const targets=pointers.filter(h=>zoneAtPoint(h.tip,zones));return targets.length===1?targets[0]:null;
}
export function zoneAtPoint(point,zones){
 const hits=zones.filter(z=>point.x>=z.x&&point.x<=z.x+z.w&&point.y>=z.y&&point.y<=z.y+z.h);
 return hits.length===1?hits[0]:null;
}
export function containedVideoRect(width,height,videoWidth,videoHeight){
 const scale=Math.min(width/videoWidth,height/videoHeight);
 return {x:(width-videoWidth*scale)/2,y:(height-videoHeight*scale)/2,w:videoWidth*scale,h:videoHeight*scale};
}
export function screenToVideo(x,y,r,mirror){
 if(x<r.x||y<r.y||x>r.x+r.w||y>r.y+r.h)return null;
 const u=(x-r.x)/r.w;return {x:mirror?1-u:u,y:(y-r.y)/r.h};
}
export class GestureController{
 constructor(){this.zoomCoaching=false;this.pinchProfile=null;this.assemblyActions=new AssemblyGestureDwell();this.frameZoom=new FrameZoomController();this.reset();}
 setZoomCoaching(value){this.zoomCoaching=!!value;}
 setPinchProfile(profile){this.pinchProfile=validPinchProfile(profile)?profile:null;this.reset();}
 startPinchCalibration(){this.reset();this.calibration=new PinchCalibration();}
 cancelPinchCalibration(){this.reset();}
 reset(){this.frameZoom.cancel();this.assemblyActions.cancel();this.calibration=null;this.previous=[];this.baseline=null;this.candidate=null;this.candidateSince=0;this.lastTime=null;this.nextId=0;this.needsRelease=false;this.dwell=new TargetDwell();}
 update(landmarks,{mode='assembly',angle=-.7,pitch=.48,exploded=0,zoom=1,minZoom=.6,maxZoom=1.6,allowZoom=true,zones=[],mirror=true,now=0,blocked=false,aspect=1,worldLandmarks=[],handedness=[],gestureCategories=[],allowNext=true,allowPrevious=true,allowQuestion=true}={}){
  if(this.lastTime!==null&&now<=this.lastTime){this.frameZoom.cancel();return {hands:[],status:'stale'};}
  const gap=this.lastTime===null?0:now-this.lastTime;
  if(gap>250){if(this.baseline?.kind==='explode')this.needsRelease=true;this.previous=[];this.baseline=null;this.candidate=null;}
  const hands=[],rejected=[],observations=[];
  for(const [index,points] of landmarks.entries()){const quality=handQuality(points,aspect);if(quality){rejected.push(quality);continue;}observations.push({points,world:worldLandmarks[index],categories:gestureCategories[index],label:handednessLabel(handedness[index]),wrist:points[0]});}
  const matches=matchHands(observations,this.previous,aspect);
  for(const [index,observation] of observations.entries()){
   const {points,world,label,categories}=observation;let previous=matches[index];
   const raw=handFeatures(points,false,aspect,world);
   // A one-frame jump must re-arm, rather than being amplified into model rotation.
   if(previous&&gap>0&&gap<120&&Math.max(dist(raw.center,previous.rawCenter,aspect),dist(points[0],previous.wrist,aspect))>Math.max(.08,gap/1000*3.5))previous=null;
   const hand=handFeatures(points,previous?.pinching,aspect,world,this.pinchProfile,categories);hand.id=previous?.id??++this.nextId;hand.label=label;hand.rawCenter=raw.center;
   // Classify the raw pose above so releasing a pinch never waits for a filter.
   // Each tracked hand/point owns its filter: no shared history across hands or reacquisition.
   hand.filters=previous?.filters||{center:new OneEuroPointFilter(),tip:new OneEuroPointFilter(),corner:new OneEuroPointFilter()};
   for(const key of ['center','tip'])hand[key]=hand.filters[key].update(hand[key],now,aspect);
   if(hand.frame)hand.frameCorner=hand.filters.corner.update(hand.frame.corner,now,aspect);else hand.filters.corner.reset();
   hands.push(hand);
  }
  this.lastTime=now;
  if(hands.length)this.previous=hands;else this.previous=[];
  const targetPointer=mode==='assembly'&&!blocked&&!this.calibration?pointingHand({hands},{mode,zones}):null;
  const selectingRegistered=!this.zoomCoaching&&!!targetPointer&&!!zoneAtPoint(targetPointer.tip,zones)&&!this.frameZoom.active;
  if(selectingRegistered){this.frameZoom.cancel();this.frameZoom.release=false;}
  const frame=this.frameZoom.update(hands,now,{valid:!blocked&&!this.calibration&&!rejected.length,allow:allowZoom&&!selectingRegistered,zoom,minZoom,maxZoom,aspect});
  if(frame){this.baseline=null;this.candidate=null;this.dwell.reset();this.assemblyActions.cancel();return {hands,...frame};}
  // A neutral/holding second hand does not cancel an intentional command.
  // Two command hands are ambiguous and cannot fall through into model rotation.
  const commandHands=hands.filter(h=>h.assemblyPose),actionHand=commandHands[0],actionPose=actionHand?.assemblyPose;
  const shortcutValid=!blocked&&!this.calibration&&!rejected.length&&hands.length>0&&commandHands.length<=1;
  const actionEnabled=actionPose==='next'?allowNext:actionPose==='previous'?allowPrevious:actionPose==='question'?allowQuestion:false;
  const shortcut=this.assemblyActions.update(actionPose,now,{valid:shortcutValid&&(!actionPose||actionEnabled),id:actionHand?.id});
  const commandBlocked=!blocked&&!this.calibration&&!rejected.length&&commandHands.length>0;
  if(shortcut&&actionEnabled){this.baseline=null;this.candidate=null;this.dwell.reset();return {hands,...shortcut,assemblyAction:true};}
  if(commandBlocked){this.baseline=null;this.candidate=null;this.dwell.reset();return {hands,status:commandHands.length>1?'many-commands':actionPose+'-unavailable',assemblyAction:true};}
  if(blocked){this.baseline=null;this.candidate=null;this.dwell.reset();return {hands,status:'paused'};}
  if(this.calibration){const calibration=this.calibration.update(rejected.length?[]:hands,now);if(calibration.profile){this.pinchProfile=calibration.profile;this.calibration=null;this.previous=[];this.baseline=null;this.candidate=null;this.dwell.reset();}return {hands,status:calibration.profile?'calibrated':'calibrating',calibration};}
  if(!hands.length){if(this.baseline?.kind==='explode')this.needsRelease=true;this.baseline=null;this.candidate=null;this.dwell.update(null,now);return {hands,status:rejected[0]||'lost'};}
  if(mode==='control'){
   if(rejected.length){if(this.baseline?.kind==='explode')this.needsRelease=true;this.baseline=null;this.candidate=null;this.dwell.reset();return {hands,status:rejected[0]};}
   this.dwell.reset();const pinches=hands.filter(h=>h.pinching).sort((a,b)=>a.id-b.id);
   if(this.baseline?.kind==='explode'&&pinches.length===1)this.needsRelease=true;
   if(this.needsRelease){this.baseline=null;this.candidate=null;if(pinches.length)return {hands,status:'release-required'};this.needsRelease=false;}
   const kind=pinches.length>=2?'explode':pinches.length===1?'rotate':'idle';
   const key=kind+':'+pinches.map(h=>h.id).join(',');
   if(key!==this.candidate){this.candidate=key;this.candidateSince=now;this.baseline=null;}
   const activation=clamp((now-this.candidateSince)/100,0,1);
   if(kind==='idle'||activation<1)return {hands,activation,status:kind==='idle'?(hands.some(h=>h.depthMismatch)?'pinch-depth':'control-ready'):'pinch-start'};
   if(kind==='rotate'){
    const p={x:mirror?1-pinches[0].center.x:pinches[0].center.x,y:pinches[0].center.y};
    if(this.baseline?.kind!=='rotate'){this.baseline={kind,p,angle,pitch};return {hands,status:'rotate'};}
    const dx=p.x-this.baseline.p.x,dy=p.y-this.baseline.p.y;
    return {hands,status:'rotate',pose:{angle:this.baseline.angle+(Math.abs(dx)>.0025?dx*5:0),pitch:clamp(this.baseline.pitch+(Math.abs(dy)>.0025?dy*2.1:0),-1.45,1.48),view:'free'}};
   }
   const d=dist(pinches[0].center,pinches[1].center,aspect);
   if(this.baseline?.kind!=='explode'){this.baseline={kind,d,exploded};return {hands,status:'explode'};}
   return {hands,status:'explode',pose:{exploded:clamp(this.baseline.exploded+(d-this.baseline.d)*3.2,0,1)}};
  }
  this.baseline=null;this.candidate=null;this.needsRelease=false;
  const pointers=hands.filter(h=>h.pointing);
  const pointer=pointingHand({hands},{mode,blocked,zones});
  if(!pointer){if(hands.some(h=>h.pinching||h.nearPinch))this.dwell.reset();else this.dwell.update(null,now);return {hands,status:pointers.length>1?'many-pointers':'assembly'};}
  const point=pointer.tip,zone=zoneAtPoint(point,zones);
  if(!zone){this.dwell.update(null,now);return {hands,point,status:zones.length?'point-outside':'no-zones'};}
  const dwell=this.dwell.update(zone.id,now);
  return {hands,point,zone,progress:dwell.progress,...(dwell.selected?{selected:zone}:{}),status:dwell.latched?'selected':'pointing'};
 }
}
