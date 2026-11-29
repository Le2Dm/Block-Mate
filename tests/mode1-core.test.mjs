import test from 'node:test';
import assert from 'node:assert/strict';
import {parseGuideCommand,GestureController,zoneAtPoint,screenToVideo,containedVideoRect,handFeatures,TargetDwell,PRACTICE_STEPS} from '../dist/mode1-core.js';
function pinch(x){const p=Array.from({length:21},()=>({x,y:.5,z:0}));p[0]={x,y:.8,z:0};p[9]={x,y:.6,z:0};p[4]={x:x+.01,y:.4,z:0};p[8]={x,y:.4,z:0};return p;}
function pointing(){const p=pinch(.4);p[0]={x:.5,y:.9,z:0};p[9]={x:.5,y:.65,z:0};p[4]={x:.65,y:.6,z:0};p[5]={x:.4,y:.65,z:0};p[6]={x:.4,y:.45,z:0};p[8]={x:.4,y:.2,z:0};for(const t of[12,16,20]){p[t-2]={x:.55,y:.55,z:0};p[t]={x:.55,y:.74,z:0};}return p;}
test('Korean commands distinguish intent and exit commands',()=>{for(const[s,e]of[['가이드 조작할게','control'],['가이드 조작 끝','assembly'],['분해해서 보여줘','explode'],['분해도 모아줘','collapse'],['분해하지마','collapse'],['옆에서 보여줘','side'],['위에서 보여줘','top'],['연결했어','next'],['이거 맞아?','compare'],['어디에 끼워?','where']])assert.equal(parseGuideCommand(s),e,s);});
test('assembly gestures never rotate a model',()=>{const g=new GestureController();for(let i=0;i<8;i++)assert.equal(g.update([pinch(.3+i*.025)],{mode:'assembly',now:i*100}).pose,undefined);});
test('pinch needs stable frames and is mirror aware',()=>{const g=new GestureController();assert.equal(handFeatures(pinch(.3)).pinching,true);for(let i=0;i<3;i++)g.update([pinch(.3)],{mode:'control',angle:0,now:i*100});assert.ok(g.update([pinch(.5)],{mode:'control',angle:0,now:400}).pose.angle<0);});
test('loss and recovery rebase rather than jumping',()=>{const g=new GestureController();for(let i=0;i<4;i++)g.update([pinch(.3)],{mode:'control',now:i*100});assert.equal(g.update([],{mode:'control',now:500}).status,'lost');assert.equal(g.update([pinch(.8)],{mode:'control',now:600}).pose,undefined);});
test('two stable pinches control separation, not rotation',()=>{const g=new GestureController();for(let i=0;i<3;i++)g.update([pinch(.3),pinch(.6)],{mode:'control',exploded:0,now:i*100});const result=g.update([pinch(.2),pinch(.8)],{mode:'control',exploded:0,now:400});assert.ok(result.pose.exploded>.8);assert.equal(result.pose.angle,undefined);});
test('pointing dwells on one registered zone and latches once',()=>{const g=new GestureController(),zones=[{id:'one',part:'brick2',x:.3,y:.1,w:.2,h:.3}];assert.equal(handFeatures(pointing()).pointing,true);for(let now=0;now<700;now+=50)assert.equal(g.update([pointing()],{zones,now}).selected,undefined);assert.equal(g.update([pointing()],{zones,now:700}).selected.part,'brick2');assert.equal(g.update([pointing()],{zones,now:750}).selected,undefined);});
test('ambiguous zones and competing pointers are not guessed',()=>{const z={id:'a',x:.3,y:.1,w:.2,h:.3};assert.equal(zoneAtPoint({x:.4,y:.2},[z,{...z,id:'b'}]),null);const g=new GestureController();assert.equal(g.update([pointing(),pointing()],{zones:[z],now:900}).selected,undefined);});
test('registration maps mirrored video and excludes letterboxing',()=>{const r=containedVideoRect(400,300,1280,720);assert.equal(r.y,37.5);assert.equal(screenToVideo(0,0,r,true),null);assert.deepEqual(screenToVideo(100,150,r,true),{x:.75,y:.5});});
test('dialog and registration block all hand effects',()=>{const g=new GestureController();for(let i=0;i<5;i++){const r=g.update([pinch(.3+i*.1)],{mode:'control',now:i*100,blocked:true});assert.equal(r.pose,undefined);assert.equal(r.status,'paused');}});
test('practice plan uses the advertised five standard bricks',()=>{assert.equal(PRACTICE_STEPS.length,5);assert.equal(PRACTICE_STEPS.filter(s=>s.part==='brick4').length,2);assert.equal(PRACTICE_STEPS.filter(s=>s.part==='brick2').length,3);});

function ratioPinch(ratio){const p=pinch(.4);p[4]={...p[8],x:p[8].x+ratio*.2};return p;}
test('pinch allows a small visible gap and has distinct release hysteresis',()=>{
 assert.equal(handFeatures(ratioPinch(.38)).pinching,true);
 assert.equal(handFeatures(ratioPinch(.52)).pinching,false);
 assert.equal(handFeatures(ratioPinch(.52),true).pinching,true);
 assert.equal(handFeatures(ratioPinch(.60),true).pinching,false);
 const p=ratioPinch(.38);p[4].z=1;assert.equal(handFeatures(p).pinching,true,'overlapping fingertips must not depend on noisy inferred depth');
});
test('gesture distances are invariant to video aspect ratio',()=>{
 const original=ratioPinch(.38),wide=original.map(p=>({...p,x:p.x/2}));
 assert.ok(Math.abs(handFeatures(original).pinchRatio-handFeatures(wide,false,2).pinchRatio)<1e-9);
 assert.equal(handFeatures(pointing()).pointing,handFeatures(pointing().map(p=>({...p,x:p.x/2})),false,2).pointing);
});
test('partly bent index is accepted but an open palm is not a pointer',()=>{
 const p=pointing();p[8]={x:.51,y:.28,z:0};assert.equal(handFeatures(p).pointing,true);
 for(const t of [12,16,20]){p[t-3]={x:.55,y:.65,z:0};p[t-2]={x:.55,y:.45,z:0};p[t]={x:.55,y:.20,z:0};}
 assert.equal(handFeatures(p).pointing,false);
});
test('activation measures time rather than requiring the same frame count',()=>{
 for(const interval of [16,65,100]){const g=new GestureController();for(let now=0;now<100;now+=interval)assert.equal(g.update([pinch(.4)],{mode:'control',now}).pose,undefined);assert.equal(g.update([pinch(.4)],{mode:'control',now:130}).status,'rotate');}
});
test('brief pointer gaps preserve visible dwell but do not count unseen time',()=>{
 const dwell=new TargetDwell();for(let t=0;t<=500;t+=50)dwell.update('a',t);
 dwell.update(null,550);assert.equal(dwell.update('a',650).progress,500/700);
 assert.equal(dwell.update('a',700).selected,false);assert.equal(dwell.update('a',800).selected,false);assert.equal(dwell.update('a',850).selected,true);
 dwell.update(null,900);assert.equal(dwell.update('a',1000).selected,false,'brief loss must not select the same target twice');
 dwell.update(null,1250);assert.equal(dwell.update('a',1300).progress,0,'long absence requires a new dwell');
});
test('switching targets, dialogs and long observation gaps cannot complete a stale selection',()=>{
 const d=new TargetDwell();for(let t=0;t<=600;t+=100)d.update('a',t);assert.equal(d.update('b',650).progress,0);assert.equal(d.update('b',1400).progress,0);
 const g=new GestureController(),zones=[{id:'a',x:.3,y:.1,w:.2,h:.3}];for(let now=0;now<=600;now+=100)g.update([pointing()],{zones,now});g.update([pointing()],{zones,now:650,blocked:true});assert.equal(g.update([pointing()],{zones,now:700}).progress,0);
});
test('pinch release stops motion and reacquisition starts at the current pose',()=>{
 const g=new GestureController();g.update([pinch(.3)],{mode:'control',now:0});g.update([pinch(.3)],{mode:'control',now:100});
 assert.ok(g.update([pinch(.4)],{mode:'control',now:200}).pose);
 assert.equal(g.update([pointing()],{mode:'control',now:250}).pose,undefined);
 assert.equal(g.update([pinch(.6)],{mode:'control',now:300}).pose,undefined);
 const r=g.update([pinch(.6)],{mode:'control',now:450,angle:1});assert.equal(r.pose,undefined);assert.equal(r.status,'rotate');
});
test('changing hand result order does not reset an ongoing two-hand gesture',()=>{
 const g=new GestureController();g.update([pinch(.3),pinch(.7)],{mode:'control',now:0});g.update([pinch(.7),pinch(.3)],{mode:'control',now:100});
 assert.equal(g.update([pinch(.72),pinch(.28)],{mode:'control',now:180}).status,'explode');
});
