import test from 'node:test';
import assert from 'node:assert/strict';
import {assemblyHandPose,AssemblyGestureDwell} from '../dist/assembly-gestures.js';
import {GestureController,pointingHand,parseGuideCommand} from '../dist/mode1-core.js';
import {framePairPoints,pinchHand} from './frame-zoom-fixtures.mjs';
import {gestureFeedback} from '../dist/gesture-feedback.js';
import {listenForStepQuestion} from '../dist/guide-assist.js';

function fist(){
 const p=Array.from({length:21},()=>({x:.5,y:.65,z:0}));
 p[0]={x:.5,y:.88,z:0};
 for(const [mcp,x]of [[5,.39],[9,.48],[13,.57],[17,.65]]){
  p[mcp]={x,y:.65,z:0};p[mcp+1]={x,y:.51,z:0};
  p[mcp+2]={x:x+.035,y:.58,z:0};p[mcp+3]={x:x+.015,y:.70,z:0};
 }
 p[1]={x:.39,y:.79,z:0};p[2]={x:.31,y:.69,z:0};p[3]={x:.35,y:.64,z:0};p[4]={x:.42,y:.63,z:0};return p;
}
function thumbsUp(){const p=fist();p[3]={x:.30,y:.53,z:0};p[4]={x:.29,y:.36,z:0};return p;}
function thumbsDown(){return thumbsUp().map(p=>({x:1-p.x,y:1-p.y,z:0}));}
function hooked(){const p=fist();p[6]={x:.39,y:.43,z:0};p[7]={x:.48,y:.38,z:0};p[8]={x:.52,y:.41,z:0};p[4]={x:.28,y:.70,z:0};return p;}
function question(){const p=hooked();p[6]={x:.39,y:.48,z:0};p[7]={x:.36,y:.34,z:0};p[8]={x:.32,y:.23,z:0};p[10]={x:.48,y:.46,z:0};p[11]={x:.51,y:.33,z:0};p[12]={x:.55,y:.22,z:0};return p;}
function pointer(){const p=hooked();p[7]={x:.39,y:.33,z:0};p[8]={x:.39,y:.23,z:0};return p;}
function open(){const p=pointer();for(const t of [12,16,20]){p[t-1]={...p[t-2],y:.40};p[t]={...p[t-2],y:.29};}return p;}
const run=(g,points,start,end,options={})=>{const out=[];for(let now=start;now<=end;now+=50)out.push(g.update([points],{now,...options}));return out;};

test('thumbs-up and a V sign are distinct from ordinary pointing, a palm and a fist',()=>{
 assert.equal(assemblyHandPose(thumbsUp()),'next');assert.equal(assemblyHandPose(question()),'question');
 for(const p of [pointer(),open(),fist(),hooked()])assert.equal(assemblyHandPose(p),null);
 const sideways=thumbsUp().map(p=>({x:1-p.y,y:p.x,z:0}));assert.equal(assemblyHandPose(sideways),null);
});
test('both hands, video aspect ratios and valid world coordinates preserve the question pose',()=>{
 for(const p of [question(),thumbsUp()]){
  const expected=assemblyHandPose(p);
  assert.equal(assemblyHandPose(p.map(p=>({...p,x:1-p.x}))),expected);
  assert.equal(assemblyHandPose(p.map(p=>({...p,x:p.x/2})),2),expected);
  const world=p.map(p=>({x:(p.x-.5)*.25,y:(p.y-.65)*.25,z:0}));
  assert.equal(assemblyHandPose(p,1,world),expected);
 }
});
test('a held thumbs-up advances once even after step reset, camera loss or hiding and resuming',()=>{
 const g=new GestureController();const results=run(g,thumbsUp(),0,950);
 assert.equal(results.filter(r=>r.action==='next').length,1);
 g.reset();assert.equal(run(g,thumbsUp(),1000,2500).some(r=>r.action),false);
 g.update([],{now:2600});assert.equal(run(g,thumbsUp(),2700,4000).some(r=>r.action),false);
 run(g,open(),4100,4450);
 assert.equal(run(g,thumbsUp(),4500,5450).filter(r=>r.action==='next').length,1);
});
test('a V sign opens questions once and owns input ahead of part selection',()=>{
 const g=new GestureController(),zones=[{id:'part',part:'brick2',x:0,y:0,w:1,h:1}];
 const results=run(g,question(),0,1200,{zones});
 assert.equal(results.filter(r=>r.action==='question').length,1);
 for(const result of results){assert.equal(result.selected,undefined);assert.equal(result.pose,undefined);assert.equal(pointingHand(result),null);}
});
test('pause, calibration, disabled actions, two hands and clipped hands never run shortcuts',()=>{
 for(const options of [{blocked:true},{allowNext:false,allowQuestion:false}]){
  for(const p of [thumbsUp(),question()])assert.equal(run(new GestureController(),p,0,1500,options).some(r=>r.action),false);
 }
 for(const kind of ['two','edge','calibration']){const g=new GestureController();if(kind==='calibration')g.startPinchCalibration();
  const p=question();if(kind==='edge')p[8].x=.999;
  for(let now=0;now<=1500;now+=50){const r=g.update(kind==='two'?[p,p]:[p],{now});assert.equal(r.action,undefined);}
 }
});
test('next and question gestures work with rotation unlocked without moving or selecting the model',()=>{
 for(const [points,action]of [[thumbsUp(),'next'],[question(),'question']]){
  const results=run(new GestureController(),points,0,1200,{mode:'control'});
  assert.equal(results.filter(r=>r.action===action).length,1);
  for(const r of results){assert.equal(r.pose,undefined);assert.equal(r.selected,undefined);assert.equal(pointingHand(r,{mode:'control'}),null);}
 }
});
test('brief poses, tracking gaps and backwards timestamps do not complete a shortcut',()=>{
 const g=new GestureController();assert.equal(run(g,thumbsUp(),0,600).some(r=>r.action),false);
 assert.equal(g.update([thumbsUp()],{now:1000}).progress,0);
 assert.equal(g.update([thumbsUp()],{now:999}).status,'stale');
 assert.equal(run(g,thumbsUp(),1050,1800).some(r=>r.action),false);
});
test('a short neutral flicker cannot rearm or switch directly from next to question',()=>{
 const d=new AssemblyGestureDwell();for(let t=0;t<=900;t+=50)d.update('next',t);
 d.update(null,950);d.update(null,1000);assert.equal(d.update('question',1050).action,undefined);
 d.update(null,1100);d.update(null,1250);d.update(null,1400);
 assert.equal(d.update('question',1450).status,'question-pending');
});
test('question gesture cancels speech and starts only one microphone, preserving failure messages',()=>{
 let listening=false,starts=0,cancels=0,prompt='';
 const options={step:7,cancelSpeech:()=>cancels++,startListening:()=>{starts++;listening=true;},isListening:()=>listening,showPrompt:t=>prompt=t};
 listenForStepQuestion(options);listenForStepQuestion(options);
 assert.equal(starts,1);assert.equal(cancels,2);assert.match(prompt,/7단계/);
 listening=false;prompt='마이크 권한을 확인하세요';
 listenForStepQuestion({...options,startListening:()=>{}});assert.equal(prompt,'마이크 권한을 확인하세요');
});
test('current-step questions resolve to explanation rather than moving or scanning',()=>{
 for(const s of ['이 단계 어떻게 해?','현재 단계 설명해줘','이번 단계에 필요한 부품은 뭐야?','지금 단계 왜 이렇게 연결해?','어떻게 조립해?'])assert.equal(parseGuideCommand(s),'explain',s);
 assert.equal(parseGuideCommand('다음 단계'),'next');assert.equal(parseGuideCommand('어디에 끼워?'),'where');
});


test('learned thumb pose handles bent or occluded joints with upright evidence, without accepting side or down',()=>{
 const p=thumbsUp();p[3]={x:.39,y:.49,z:0};p[12]={x:.48,y:.43,z:0};p[16]={x:.57,y:.40,z:0};
 const categories=[{categoryName:'Thumb_Up',score:.91}];
 assert.equal(assemblyHandPose(p,1,null,categories),'next');
 for(const transform of [p=>({x:1-p.y,y:p.x,z:0}),p=>({...p,y:1-p.y})])assert.notEqual(assemblyHandPose(p.map(transform),1,null,categories),'next');
 assert.notEqual(assemblyHandPose(open(),1,null,categories),'next');
});
test('brief classification flicker preserves earned hold but never accumulates unseen time',()=>{
 const d=new AssemblyGestureDwell();for(let now=0;now<=600;now+=50)d.update('next',now);
 assert.equal(d.update(null,650).status,'next-pending');assert.equal(d.update(null,700).progress,600/900);
 assert.equal(d.update('next',750).progress,600/900);
 assert.equal(d.update('next',1000).progress,0);
 assert.equal(d.update('next',1900).action,undefined);
});
test('semantic results are paired with each observation before hand identity assignment',()=>{
 const g=new GestureController(),p=thumbsUp();p[3]={x:.39,y:.49,z:0};p[12]={x:.48,y:.43,z:0};p[16]={x:.57,y:.40,z:0};
 const results=run(g,p,0,1000,{gestureCategories:[[{categoryName:'Thumb_Up',score:.92}]],mode:'control'});
 assert.equal(results.filter(r=>r.action==='next').length,1);
 assert.equal(results.some(r=>r.pose),false);
});


test('thumbs-down identifies previous on either hand, with world coordinates or learned evidence',()=>{
 const points=thumbsDown();
 for(const p of [points,points.map(p=>({...p,x:1-p.x}))]){
  assert.equal(assemblyHandPose(p),'previous');
  assert.equal(assemblyHandPose(p,1,p.map(p=>({x:p.x*.25,y:p.y*.25,z:0}))),'previous');
  assert.equal(assemblyHandPose(p.map(p=>({...p,x:p.x/2})),2),'previous');
 }
 const noisy=points.map(p=>({...p}));noisy[3]={x:.61,y:.51,z:0};noisy[12]={x:.52,y:.57,z:0};
 assert.equal(assemblyHandPose(noisy,1,null,[{categoryName:'Thumb_Down',score:.9}]),'previous');
 assert.notEqual(assemblyHandPose(thumbsUp(),1,null,[{categoryName:'Thumb_Down',score:.99}]),'previous');
 const side=points.map(p=>({x:1-p.y,y:p.x,z:0}));assert.equal(assemblyHandPose(side,1,null,[{categoryName:'Thumb_Down',score:.99}]),null);
});
test('previous waits 900ms, runs once, and requires a visible release after next',()=>{
 const g=new GestureController();assert.equal(run(g,thumbsDown(),0,850,{mode:'control'}).some(r=>r.action),false);
 assert.equal(g.update([thumbsDown()],{now:900,mode:'control'}).action,'previous');
 g.reset();assert.equal(run(g,thumbsDown(),950,2100).some(r=>r.action),false);
 const next=new GestureController();run(next,thumbsUp(),0,950);assert.equal(run(next,thumbsDown(),1000,2100).some(r=>r.action),false);
 run(next,open(),2150,2550);assert.equal(run(next,thumbsDown(),2600,3550).filter(r=>r.action==='previous').length,1);
});
test('previous obeys first-step availability, pause and two-hand guards without rotating',()=>{
 for(const options of [{allowPrevious:false},{blocked:true}])assert.equal(run(new GestureController(),thumbsDown(),0,1500,options).some(r=>r.action),false);
 const g=new GestureController();for(let now=0;now<=1500;now+=50)assert.equal(g.update([thumbsDown(),thumbsDown()],{now}).action,undefined);
 const results=run(new GestureController(),thumbsDown(),0,1000,{mode:'control'});assert.equal(results.filter(r=>r.action==='previous').length,1);assert.equal(results.some(r=>r.pose||r.selected),false);
});
test('show-parts requests preserve navigation, identification and connection questions',()=>{
 for(const text of ['부품 다시 보여줘','필요한 블록 보여줘','지금 사용하는 부품 보여줘','다시 보여줘'])assert.equal(parseGuideCommand(text),'show-parts',text);
 for(const [text,intent]of [['다음 단계','next'],['이전 단계','previous'],['이 부품 뭐야','identify'],['어디에 끼워','where'],['위에서 보여줘','top']])assert.equal(parseGuideCommand(text),intent,text);
});


test('one V or thumb command works while the other hand holds a block, regardless of hand ordering',()=>{
 for(const [command,action] of [[question(),'question'],[thumbsUp(),'next'],[thumbsDown(),'previous']])for(const reverse of [false,true]){
  const g=new GestureController(),holding=pinchHand(.76),out=[];
  for(let now=0;now<=1300;now+=50){const pair=[command,holding];out.push(g.update(reverse?pair.reverse():pair,{now,mode:'control'}));}
  assert.equal(out.filter(r=>r.action===action).length,1,action);
  assert.equal(out.some(r=>r.pose||r.selected),false);
 }
});
test('competing commands and unavailable actions never fall through to rotating a held block',()=>{
 for(const pair of [[thumbsUp(),question()],[question(),question()]]){
  const g=new GestureController();for(let now=0;now<1200;now+=50){const r=g.update(pair,{now,mode:'control'});assert.equal(r.status,'many-commands');assert.equal(r.action,undefined);assert.equal(r.pose,undefined);}
 }
 const g=new GestureController();for(let now=0;now<1200;now+=50){const r=g.update([thumbsDown(),pinchHand(.76)],{now,mode:'control',allowPrevious:false});assert.equal(r.status,'previous-unavailable');assert.equal(r.pose,undefined);assert.match(gestureFeedback(r).text,/첫 단계/);}
});
test('V question requires separated extended fingers and does not accept old hook, flat palm or pinch',()=>{
 for(const p of [hooked(),pointer(),open(),fist(),pinchHand()])assert.notEqual(assemblyHandPose(p),'question');
 const touching=question();touching[12]={...touching[8]};assert.notEqual(assemblyHandPose(touching),'question');
 const three=question();three[15]={x:.57,y:.34,z:0};three[16]={x:.57,y:.23,z:0};assert.notEqual(assemblyHandPose(three),'question');
 const p=question(),noisy=p.map(p=>({...p}));noisy[7]={x:.6,y:.7,z:.2};noisy[8]={x:.65,y:.75,z:.2};assert.equal(assemblyHandPose(p,1,noisy),'question');
});


test('next, previous and V question work directly after frame zoom without showing two neutral hands',()=>{
 for(const [command,action] of [[question(),'question'],[thumbsUp(),'next'],[thumbsDown(),'previous']]){
  const g=new GestureController();for(let now=0;now<=500;now+=50)g.update(framePairPoints(),{now,mode:'control'});
  const out=[];for(let now=550;now<=2300;now+=50)out.push(g.update([command,pinchHand(.76)],{now,mode:'control'}));
  assert.equal(out.filter(r=>r.action===action).length,1,action);
  assert.equal(out.some(r=>r.pose||r.status==='frame-release'),false);
 }
});
