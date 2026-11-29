import test from 'node:test';
import assert from 'node:assert/strict';
import {OneEuroFilter,OneEuroPointFilter} from '../dist/one-euro-filter.js';

test('constant position stays exact, including the first observation',()=>{
 const f=new OneEuroFilter();for(let i=0;i<100;i++)assert.equal(f.update(.42,i*65),.42);
});
test('zero speed adaptation matches the continuous-time low-pass coefficient',()=>{
 const f=new OneEuroFilter({minCutoff:1,beta:0});f.update(0,0);
 assert.ok(Math.abs(f.update(1,100)-1/(1+1/(2*Math.PI*.1)))<1e-12);
});
test('stationary noise is lower than the previous fixed smoothing at camera frame rate',()=>{
 const f=new OneEuroFilter();let old=.5,oldError=0,newError=0;
 for(let i=0;i<180;i++){
  const value=.5+.003*Math.sin(i*2.1)+.001*Math.sin(i*.73);
  old+=(value-old)*(1-Math.exp(-(1000/15)/45));const filtered=f.update(value,i*1000/15);
  if(i>30){oldError+=(old-.5)**2;newError+=(filtered-.5)**2;}
 }
 assert.ok(Math.sqrt(newError/oldError)<.6,'reduce stationary RMS jitter without relying on output dead zones');
});
test('fast motion opens the filter and reaches the new target promptly without overshoot',()=>{
 for(const fps of [15,30,60]){
  const f=new OneEuroFilter(),fixed=new OneEuroFilter({beta:0});
  for(let i=0;i<20;i++){f.update(.3,i*1000/fps);fixed.update(.3,i*1000/fps);}
  const first=f.update(.6,20*1000/fps),slow=fixed.update(.6,20*1000/fps);
  assert.ok(first>slow,`speed adaptation must reduce lag at ${fps} fps`);
  let value=first;for(let i=21;i<=26;i++){value=f.update(.6,i*1000/fps);assert.ok(value<=.6&&value>=first);}
  assert.ok(value>.595,`must settle near a rapidly moved target at ${fps} fps`);
 }
});
test('invalid, duplicate and out-of-order observations never corrupt filter state',()=>{
 const f=new OneEuroFilter();f.update(.3,100);assert.equal(f.update(NaN,150),.3);assert.equal(f.update(.9,100),.3);assert.equal(f.update(.9,50),.3);assert.ok(Number.isFinite(f.update(.4,170)));
});
test('tracking loss, explicit reset and aspect changes start from the observed position',()=>{
 const f=new OneEuroFilter();f.update(.3,0);assert.equal(f.update(.8,500),.8);f.reset();assert.equal(f.update(.1,510),.1);
 const a=new OneEuroPointFilter(),b=new OneEuroPointFilter();
 for(let i=0;i<20;i++){
  const x=.2+i*.01,y=.5+Math.sin(i)*.003;
  const p=a.update({x,y},i*65,1),q=b.update({x:x/2,y},i*65,2);
  assert.ok(Math.abs(p.x-q.x*2)<1e-12);assert.equal(p.y,q.y);
 }
 assert.deepEqual(a.update({x:.8,y:.7},1400,2),{x:.8,y:.7});
});
