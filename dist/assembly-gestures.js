// Discrete assembly actions use raw landmarks, never the smoothed cursor.
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const angle=(a,b,c)=>{
 const u=a.map((v,i)=>v-b[i]),v=c.map((x,i)=>x-b[i]);
 const length=Math.hypot(...u)*Math.hypot(...v);
 return length>1e-8?Math.acos(Math.max(-1,Math.min(1,u.reduce((n,x,i)=>n+x*v[i],0)/length)))*180/Math.PI:0;
};
export function assemblyHandPose(points,aspect=1,world=null){
 if(points?.length!==21||points.some(p=>![p.x,p.y].every(Number.isFinite)))return null;
 const useWorld=world?.length===21&&world.every(p=>[p.x,p.y,p.z].every(Number.isFinite));
 const p=useWorld?world.map(p=>[p.x,p.y,p.z]):points.map(p=>[p.x*aspect,p.y,0]);
 const palm=Math.max(distance(p[0],p[9]),distance(p[5],p[17]));
 if(palm<1e-5)return null;
 const joint=t=>angle(p[t-3],p[t-2],p[t]);
 const folded=t=>joint(t)<125&&distance(p[t],p[0])<distance(p[t-2],p[0])*1.12;
 const fingersFolded=[12,16,20].every(folded);
 // Thumb must visibly point up; a sideways thumb or ordinary fist is neutral.
 const imagePalm=Math.hypot((points[0].x-points[9].x)*aspect,points[0].y-points[9].y);
 const thumbUp=points[2].y-points[4].y>imagePalm*.65&&Math.abs((points[4].x-points[2].x)*aspect)<(points[2].y-points[4].y)*.85;
 if(fingersFolded&&folded(8)&&angle(p[2],p[3],p[4])>150&&distance(p[4],p[5])>palm*.65&&thumbUp)return 'next';
 const pip=joint(8),dip=angle(p[6],p[7],p[8]);
 const indexLength=distance(p[5],p[6])+distance(p[6],p[7])+distance(p[7],p[8]);
 const reach=distance(p[5],p[8])/Math.max(indexLength,1e-5);
 // Raised proximal index + curved tip distinguish '?' from a fist and pointing.
 const raised=distance(p[6],p[0])>distance(p[5],p[0])+palm*.25&&distance(p[8],p[0])>distance(p[5],p[0])+palm*.15;
 if(fingersFolded&&raised&&pip>=85&&pip<=150&&dip>=40&&dip<=155&&reach>=.45&&reach<=.92&&distance(p[4],p[8])>palm*.65)return 'question';
 return null;
}

export class AssemblyGestureDwell{
 constructor(){this.latched=false;this.cancel();}
 // Keep the latch through step/mode/camera resets. Only a visible release rearms.
 cancel(){this.candidate=null;this.elapsed=0;this.lastTime=null;this.neutralTime=0;this.wasNeutral=false;}
 update(pose,now,{valid=true,id=0}={}){
  if(!valid){this.cancel();return null;}
  if(this.lastTime!==null&&now<=this.lastTime)return null;
  const dt=this.lastTime===null?0:now-this.lastTime;
  if(dt>220){this.candidate=null;this.elapsed=0;this.neutralTime=0;this.wasNeutral=false;}
  this.lastTime=now;
  if(!pose){this.candidate=null;this.elapsed=0;if(this.wasNeutral)this.neutralTime+=dt<=220?dt:0;this.wasNeutral=true;if(this.neutralTime>=300)this.latched=false;return null;}
  this.neutralTime=0;this.wasNeutral=false;
  if(this.latched)return {status:'action-release',progress:null};
  const key=pose+':'+id;
  if(this.candidate!==key){this.candidate=key;this.elapsed=0;}else this.elapsed+=dt<=220?dt:0;
  const duration=pose==='next'?900:650,progress=Math.min(1,this.elapsed/duration);
  if(progress<1)return {status:pose+'-pending',progress};
  this.latched=true;
  return {status:pose+'-gesture',action:pose,progress:1};
 }
}
