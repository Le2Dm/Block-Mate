// Speed-adaptive low-pass filtering (Casiez, Roussel & Vogel, CHI 2012).
// Cutoffs are in Hz; timestamps are in milliseconds; coordinates use image-height units.
const weight=(cutoff,seconds)=>1/(1+1/(2*Math.PI*cutoff*seconds));
export class OneEuroFilter{
 constructor({minCutoff=1.5,beta=20,derivativeCutoff=1,maxGap=250}={}){
  if(![minCutoff,beta,derivativeCutoff,maxGap].every(Number.isFinite)||minCutoff<=0||beta<0||derivativeCutoff<=0||maxGap<=0)throw new RangeError('Invalid One Euro filter parameters');
  Object.assign(this,{minCutoff,beta,derivativeCutoff,maxGap});this.reset();
 }
 reset(){this.time=null;this.raw=null;this.value=null;this.velocity=0;}
 update(sample,time){
  if(!Number.isFinite(sample)||!Number.isFinite(time))return this.value;
  if(this.time===null||time-this.time>this.maxGap){this.time=time;this.raw=this.value=sample;this.velocity=0;return sample;}
  if(time<=this.time)return this.value;
  const seconds=(time-this.time)/1000;
  const velocity=(sample-this.raw)/seconds;
  this.velocity+=weight(this.derivativeCutoff,seconds)*(velocity-this.velocity);
  const cutoff=this.minCutoff+this.beta*Math.abs(this.velocity);
  this.value+=weight(cutoff,seconds)*(sample-this.value);
  this.time=time;this.raw=sample;return this.value;
 }
}
export class OneEuroPointFilter{
 constructor(options){this.x=new OneEuroFilter(options);this.y=new OneEuroFilter(options);this.aspect=null;}
 reset(){this.x.reset();this.y.reset();this.aspect=null;}
 update(point,time,aspect=1){
  if(!point||![point.x,point.y,time,aspect].every(Number.isFinite)||aspect<=0)return null;
  // A camera aspect change is a new coordinate system, not hand movement.
  if(this.aspect!==aspect){this.reset();this.aspect=aspect;}
  return {x:this.x.update(point.x*aspect,time)/aspect,y:this.y.update(point.y,time)};
 }
}
