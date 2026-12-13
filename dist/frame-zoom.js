const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
function angle(a,b,c){const u=a.map((v,i)=>v-b[i]),v=c.map((x,i)=>x-b[i]);return Math.acos(clamp(u.reduce((sum,x,i)=>sum+x*v[i],0)/(Math.hypot(...u)*Math.hypot(...v)||1),-1,1))*180/Math.PI;}
const unit=v=>{const n=Math.hypot(...v)||1;return v.map(x=>x/n);};
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
// A loose L shape is sufficient. No touching fingertips or exact rectangle required.
export function frameHandPose(points,aspect=1,world=null){
 if(points?.length!==21||points.some(p=>![p.x,p.y].every(Number.isFinite)))return null;
 const image=points.map(p=>[p.x*aspect,p.y,0]);
 const imagePalm=Math.max(distance(image[0],image[9]),distance(image[5],image[17]));
 if(distance(image[4],image[8])<imagePalm*.8||distance(image[8],image[5])<imagePalm*.35||distance(image[4],image[2])<imagePalm*.25)return null;
 const validWorld=world?.length===21&&world.every(p=>[p.x,p.y,p.z].every(Number.isFinite));
 const shape=p=>{
  const palm=Math.max(distance(p[0],p[9]),distance(p[5],p[17]));if(palm<1e-5)return false;
  const index=angle(p[5],p[6],p[8])>120&&distance(p[8],p[0])>distance(p[6],p[0])*1.04;
  const thumb=angle(p[2],p[3],p[4])>112&&distance(p[4],p[0])>distance(p[2],p[0])*1.08;
  const curled=[12,16,20].filter(t=>angle(p[t-3],p[t-2],p[t])<162&&distance(p[t],p[0])<distance(p[t-2],p[0])*1.2).length;
  const corner=angle(p[4],p[5],p[8]);
  return index&&thumb&&curled>=2&&distance(p[4],p[8])>palm*.85&&corner>28&&corner<153;
 };
 if(!shape(image)&&!(validWorld&&shape(world.map(p=>[p.x,p.y,p.z]))))return null;
 return {corner:{x:(points[2].x+points[5].x)/2,y:(points[2].y+points[5].y)/2},indexDirection:unit([image[8][0]-image[5][0],image[8][1]-image[5][1]]),thumbDirection:unit([image[4][0]-image[2][0],image[4][1]-image[2][1]])};
}
export function framePair(hands,aspect=1){
 if(hands.length!==2||hands.some(h=>!h.frame||h.pinching||h.nearPinch))return null;
 const [a,b]=hands;if(dot(a.frame.indexDirection,b.frame.indexDirection)>.7||dot(a.frame.thumbDirection,b.frame.thumbDirection)>.75)return null;
 const scale=(a.palm+b.palm)/2;if(Math.max(a.palm,b.palm)/Math.min(a.palm,b.palm)>2.5)return null;
 const p=a.frameCorner||a.frame.corner,q=b.frameCorner||b.frame.corner;
 const metric=Math.hypot((p.x-q.x)*aspect,p.y-q.y)/scale;
 if(!Number.isFinite(metric)||metric<.8)return null;
 return {key:hands.map(h=>h.id).sort((a,b)=>a-b).join(':'),metric};
}
export class FrameZoomController{
 constructor(){this.release=false;this.adjusting=false;this.pending=null;this.active=null;this.lastTime=null;this.neutral=0;this.wasNeutral=false;this.missingSince=null;this.recovering=false;this.absentSince=null;}
 // A reset after a step/camera/mode change must not turn the same held pose into rotation.
 cancel(){if(this.pending||this.active||this.adjusting)this.release=true;this.adjusting=false;this.pending=null;this.active=null;this.lastTime=null;this.neutral=0;this.wasNeutral=false;this.missingSince=null;this.recovering=false;this.absentSince=null;}
 update(hands,now,{valid=true,allow=true,zoom=1,minZoom=.6,maxZoom=1.6,aspect=1}={}){
  const dt=this.lastTime===null?0:now-this.lastTime;
  if(dt<0||!Number.isFinite(now)){this.cancel();return null;}
  if(dt>220)this.cancel();
  this.lastTime=now;
  if(!valid||!allow){this.cancel();return null;}
  if(this.release){
   if(!hands.length){this.absentSince??=now;if(now-this.absentSince>=700){this.release=false;this.absentSince=null;return null;}}else this.absentSince=null;
   const neutral=hands.length>0&&hands.every(h=>!h.frame&&!h.pinching&&!h.nearPinch&&!h.assemblyPose);
   if(neutral&&this.wasNeutral)this.neutral+=dt<=220?dt:0;else this.neutral=0;this.wasNeutral=neutral;
   if(this.neutral>=300){this.release=false;this.neutral=0;this.wasNeutral=false;return null;}
   return {status:'frame-release',frameZoom:true};
  }
  const pair=framePair(hands,aspect);
  if(!pair){if(this.pending||this.active){
   this.missingSince??=now;this.recovering=true;if(now-this.missingSince<=240)return {status:'frame-hold',frameZoom:true,zoomPercent:Math.round(zoom*100)};
   this.cancel();this.lastTime=now;return {status:'frame-release',frameZoom:true};}return null;}
  if(this.recovering){this.pending=null;if(this.active){this.active.key=pair.key;this.active.metric=pair.metric;this.active.zoom=this.active.value=clamp(zoom,minZoom,maxZoom);}this.recovering=false;}this.missingSince=null;
  if(this.active&&pair.key!==this.active.key){this.cancel();this.lastTime=now;return {status:'frame-release',frameZoom:true};}
  this.adjusting=false;
  if(!this.active){
   if(!this.pending||this.pending.key!==pair.key)this.pending={key:pair.key,elapsed:0};else this.pending.elapsed+=dt<=220?dt:0;
   if(this.pending.elapsed<400)return {status:'frame-pending',frameZoom:true,progress:this.pending.elapsed/400,zoomPercent:Math.round(clamp(zoom,minZoom,maxZoom)*100)};
   this.active={key:pair.key,metric:pair.metric,zoom:clamp(zoom,minZoom,maxZoom),value:clamp(zoom,minZoom,maxZoom)};this.pending=null;
   return {status:'frame-zoom',frameZoom:true,zoomPercent:Math.round(clamp(zoom,minZoom,maxZoom)*100)};
  }
  const active=this.active;
  // Respect a concurrent button/voice zoom change rather than overwriting it.
  if(Math.abs(zoom-active.value)>.04){active.metric=pair.metric;active.zoom=active.value=clamp(zoom,minZoom,maxZoom);}
  const delta=Math.log(pair.metric/active.metric),adjusted=Math.sign(delta)*Math.max(0,Math.abs(delta)-.035);
  const desired=clamp(active.zoom*Math.exp(adjusted),minZoom,maxZoom);
  active.value=clamp(active.value+(desired-active.value)*(1-Math.exp(-Math.min(dt,100)/100)),minZoom,maxZoom);
  const result={status:'frame-zoom',frameZoom:true,zoomPercent:Math.round(active.value*100)};
  if(Math.abs(active.value-zoom)>.001)result.pose={zoom:active.value};
  return result;
 }
}
