// Discrete assembly actions use raw landmarks, never the smoothed cursor.
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const angle=(a,b,c)=>{
 const u=a.map((v,i)=>v-b[i]),v=c.map((x,i)=>x-b[i]);
 const length=Math.hypot(...u)*Math.hypot(...v);
 return length>1e-8?Math.acos(Math.max(-1,Math.min(1,u.reduce((n,x,i)=>n+x*v[i],0)/length)))*180/Math.PI:0;
};
export function assemblyHandPose(points,aspect=1,world=null,categories=[]){
 if(points?.length!==21||points.some(p=>![p.x,p.y].every(Number.isFinite)))return null;
 const useWorld=world?.length===21&&world.every(p=>[p.x,p.y,p.z].every(Number.isFinite));
 const p=useWorld?world.map(p=>[p.x,p.y,p.z]):points.map(p=>[p.x*aspect,p.y,0]);
 const palm=Math.max(distance(p[0],p[9]),distance(p[5],p[17]));
 if(palm<1e-5)return null;
 const joint=t=>angle(p[t-3],p[t-2],p[t]);
 const folded=t=>joint(t)<125&&distance(p[t],p[0])<distance(p[t-2],p[0])*1.12;
 // Direction must agree with image geometry; sideways thumbs and fists stay neutral.
 const imagePalm=Math.hypot((points[0].x-points[9].x)*aspect,points[0].y-points[9].y);
 const up=points[2].y-points[4].y,horizontal=Math.abs((points[4].x-points[2].x)*aspect);
 const thumbUp=up>imagePalm*.35&&horizontal<up*1.5&&points[4].y<points[5].y-imagePalm*.12;
 const down=-up;
 const thumbDown=down>imagePalm*.35&&horizontal<down*1.5&&points[4].y>points[5].y+imagePalm*.12;
 const downScore=categories.find(c=>c.categoryName==='Thumb_Down')?.score||0;
 const thumbScore=categories.find(c=>c.categoryName==='Thumb_Up')?.score||0;
 // Learned pose classification handles natural thumb bends and noisy hidden knuckles.
 // Keep a broad upright check to reject sideways gestures and obvious contradictions.
 if(thumbUp&&thumbScore>=.7)return 'next';
 if(thumbDown&&downScore>=.7)return 'previous';
 const image=points.map(p=>[p.x*aspect,p.y,0]);
 const imageFolded=t=>angle(image[t-3],image[t-2],image[t])<145&&distance(image[t],image[0])<distance(image[t-2],image[0])*1.2;
 const curled=t=>folded(t)||imageFolded(t);
 if((thumbUp||thumbDown)&&curled(8)&&[12,16,20].filter(curled).length>=2&&angle(p[2],p[3],p[4])>130&&distance(p[4],p[5])>palm*.5)return thumbUp?'next':'previous';
 // V sign: two extended fingers, two folded fingers, visibly separated tips.
 // Evaluate image geometry independently so noisy hidden world joints cannot veto it.
 const victory=geometry=>{
  const size=Math.max(distance(geometry[0],geometry[9]),distance(geometry[5],geometry[17]));
  const extended=t=>angle(geometry[t-3],geometry[t-2],geometry[t])>150&&distance(geometry[t],geometry[0])>distance(geometry[t-2],geometry[0])+size*.3;
  const bent=t=>angle(geometry[t-3],geometry[t-2],geometry[t])<145&&distance(geometry[t],geometry[0])<distance(geometry[t-2],geometry[0])*1.2;
  return extended(8)&&extended(12)&&bent(16)&&bent(20)&&distance(geometry[8],geometry[12])>size*.22&&distance(geometry[4],geometry[8])>size*.55;
 };
 const imageV=victory(image);
 // World evidence must agree with visible finger separation, avoiding projected overlap.
 if(imageV||(useWorld&&victory(p)&&distance(image[8],image[12])>imagePalm*.22&&imageFolded(16)&&imageFolded(20)&&angle(image[5],image[6],image[8])>135&&angle(image[9],image[10],image[12])>135))return 'question';
 return null;
}

export class AssemblyGestureDwell{
 constructor(){this.latched=false;this.cancel();}
 // Keep the latch through step/mode/camera resets. Only a visible release rearms.
 cancel(){this.candidate=null;this.elapsed=0;this.lastTime=null;this.neutralTime=0;this.wasNeutral=false;this.lastPoseTime=null;}
 update(pose,now,{valid=true,id=0}={}){
  if(!valid){this.cancel();return null;}
  if(this.lastTime!==null&&now<=this.lastTime)return null;
  const dt=this.lastTime===null?0:now-this.lastTime;
  if(dt>220){this.candidate=null;this.elapsed=0;this.neutralTime=0;this.wasNeutral=false;}
  this.lastTime=now;
  if(!pose){if(!this.latched&&this.candidate&&this.lastPoseTime!==null&&now-this.lastPoseTime<=160){this.wasNeutral=true;return {status:this.candidate.split(':')[0]+'-pending',progress:Math.min(1,this.elapsed/(/^(next|previous):/.test(this.candidate)?900:650))};}this.candidate=null;this.elapsed=0;if(this.wasNeutral)this.neutralTime+=dt<=220?dt:0;this.wasNeutral=true;if(this.neutralTime>=300)this.latched=false;return null;}
  const resumed=this.wasNeutral;this.neutralTime=0;this.wasNeutral=false;this.lastPoseTime=now;
  if(this.latched)return {status:'action-release',progress:null};
  const key=pose+':'+id;
  if(this.candidate!==key){this.candidate=key;this.elapsed=0;}else this.elapsed+=!resumed&&dt<=220?dt:0;
  const duration=pose==='next'||pose==='previous'?900:650,progress=Math.min(1,this.elapsed/duration);
  if(progress<1)return {status:pose+'-pending',progress};
  this.latched=true;
  return {status:pose+'-gesture',action:pose,progress:1};
 }
}
