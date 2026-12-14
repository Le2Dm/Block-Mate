import test from 'node:test';
import assert from 'node:assert/strict';
import {frameHandPose,framePair} from '../dist/frame-zoom.js';
import {GestureController,handFeatures,pointingHand} from '../dist/mode1-core.js';
import {gestureFeedback} from '../dist/gesture-feedback.js';
import {frameHand,framePairPoints,openHand,pinchHand} from './frame-zoom-fixtures.mjs';
function harness(options={}){const g=new GestureController();let zoom=options.zoom||1,now=-50;return {g,get zoom(){return zoom;},get now(){return now;},tick(points=framePairPoints(),extra={}){now+=50;const r=g.update(points,{...options,mode:options.mode||'control',zoom,now,...extra});if(r.pose?.zoom!==undefined)zoom=r.pose.zoom;return r;},hold(points=framePairPoints(),count=10,extra={}){let r;for(let i=0;i<count;i++)r=this.tick(points,extra);return r;}};}
test('L-frame pose accepts mirrored, inverted and rotated hands with curled spare fingers',()=>{
 const p=frameHand();for(const transform of [p=>p,p=>({...p,x:1-p.x}),p=>({...p,x:1-p.x,y:1-p.y}),p=>({x:1-p.y,y:p.x,z:0})])assert.ok(frameHandPose(p.map(transform)));
 assert.ok(frameHandPose(p.map(p=>({...p,x:p.x/2})),2));assert.ok(frameHandPose(p,1,p.map(p=>({x:p.x*.25,y:p.y*.25,z:0}))));
 assert.equal(frameHandPose(openHand()),null);assert.equal(frameHandPose(pinchHand()),null);assert.equal(frameHandPose([]),null);
 const indexOnly=frameHand();indexOnly[4]={...indexOnly[5]};assert.equal(frameHandPose(indexOnly),null);
});
test('a frame requires two opposite L hands; one hand and parallel Ls are insufficient',()=>{
 const hands=framePairPoints().map((p,id)=>({...handFeatures(p),id}));assert.ok(framePair(hands));assert.equal(framePair([hands[0]]),null);
 assert.equal(framePair([hands[0],{...hands[1],frame:hands[0].frame}]),null);
});
test('activation takes 400ms and starts from current zoom without a jump',()=>{
 const h=harness({zoom:1.2});for(let i=0;i<8;i++){const r=h.tick();assert.equal(r.status,'frame-pending');assert.equal(r.pose,undefined);}
 const ready=h.tick();assert.equal(ready.status,'frame-zoom');assert.equal(ready.pose,undefined);assert.equal(ready.zoomPercent,120);
});
test('spreading enlarges and closing shrinks, including while rotation is locked',()=>{
 for(const mode of ['control','assembly']){const h=harness({mode});h.hold();const larger=h.hold(framePairPoints(.52),18);assert.equal(larger.status,'frame-zoom');assert.ok(h.zoom>1.25);assert.equal(larger.pose?.angle,undefined);assert.equal(pointingHand(larger,{mode}),null);h.hold(framePairPoints(.25),24);assert.ok(h.zoom<.9);}
});
test('a frame never changes rotation, separation, selected part or assembly step',()=>{
 const h=harness({mode:'assembly',angle:.9,pitch:.3,exploded:.5,zones:[{id:'all',part:'brick4',x:0,y:0,w:1,h:1}]});
 for(let i=0;i<30;i++){const r=h.tick(framePairPoints(i>10?.48:.36));assert.equal(r.selected,undefined);assert.equal(r.action,undefined);assert.ok(!r.pose||Object.keys(r.pose).every(k=>k==='zoom'));assert.equal(pointingHand(r),null);}
});
test('small jitter is ignored and uniform camera approach does not become zoom',()=>{
 const h=harness();h.hold();for(let i=0;i<20;i++)h.tick(framePairPoints(.36+(i%2?.002:-.002)));assert.ok(Math.abs(h.zoom-1)<.015);
 const hands=framePairPoints(),base=framePair(hands.map((p,id)=>({...handFeatures(p),id}))).metric;
 const closer=hands.map(hand=>hand.map(p=>({...p,x:.5+(p.x-.5)*1.15,y:.5+(p.y-.5)*1.15})));
 const metric=framePair(closer.map((p,id)=>({...handFeatures(p),id}))).metric;assert.ok(Math.abs(base-metric)<1e-10);
});
test('zoom respects each viewer limit and feedback reports the applied percentage',()=>{
 const h=harness({minZoom:.7,maxZoom:1.3});h.hold();let r;for(let gap=.37;gap<=.6;gap+=.01)r=h.tick(framePairPoints(gap));r=h.hold(framePairPoints(.6),15);assert.ok(h.zoom<=1.3);assert.ok(h.zoom>1.29);for(let gap=.59;gap>=.18;gap-=.01)r=h.tick(framePairPoints(gap));r=h.hold(framePairPoints(.18),15);assert.ok(h.zoom>=.7);assert.ok(h.zoom<.71);assert.match(gestureFeedback(r).text,new RegExp(String(r.zoomPercent)+'%'));
});
test('loss freezes zoom briefly, then a fresh pinch can rotate without a global release lock',()=>{
 const h=harness();h.hold();h.hold(framePairPoints(.45),15);const value=h.zoom;
 assert.equal(h.tick(framePairPoints(.45).slice(0,1)).status,'frame-hold');
 for(let i=0;i<4;i++)assert.equal(h.tick([pinchHand(.3)]).pose,undefined);
 const results=[];for(let i=0;i<15;i++)results.push(h.tick([pinchHand(.3)]));
 assert.equal(h.zoom,value);assert.ok(results.some(r=>r.status==='rotate'));assert.equal(results.some(r=>r.status==='frame-release'),false);
 const first=results.find(r=>r.status==='rotate');assert.equal(first.pose,undefined);
 assert.ok(h.hold([pinchHand(.4)],5).pose?.angle!==undefined);
});
test('reset, pause, stale time, tracking gaps, and camera loss cannot resume an old frame',()=>{
 for(const kind of ['reset','pause','stale','gap','loss']){const h=harness();h.hold();if(kind==='reset')h.g.reset();if(kind==='pause')h.tick(undefined,{blocked:true});if(kind==='stale')h.g.update(framePairPoints(),{now:h.now});if(kind==='gap')h.g.update(framePairPoints(),{now:h.now+500});if(kind==='loss')h.tick([]);const r=h.tick();assert.equal(r.pose,undefined,kind);assert.ok(['control-ready','stale',...(kind==='loss'?['frame-zoom']:[])].includes(r.status),kind);}
});
test('disallowed, clipped, two open palms and calibration never zoom',()=>{
 for(const options of [{blocked:true},{allowZoom:false}]){const h=harness(options);for(let i=0;i<20;i++)assert.equal(h.tick().pose,undefined);}
 const h=harness();h.g.startPinchCalibration();for(let i=0;i<20;i++)assert.equal(h.tick().pose,undefined);
 const clipped=framePairPoints();clipped[0][8].x=.999;const c=harness();for(let i=0;i<20;i++)assert.equal(c.tick(clipped).pose,undefined);
});
test('swapping detector order keeps the same two-hand session',()=>{
 const h=harness();h.hold();assert.equal(h.tick(framePairPoints().reverse()).status,'frame-zoom');assert.equal(h.hold(framePairPoints(.45).reverse(),18).status,'frame-zoom');assert.ok(h.zoom>1.1);
});
test('one L hand plus another gripping hand does not capture the input as frame zoom',()=>{
 const h=harness({mode:'assembly'});for(let i=0;i<15;i++){const r=h.tick([framePairPoints()[0],pinchHand(.2)]);assert.equal(r.frameZoom,undefined);assert.equal(r.pose,undefined);}
});
test('button or voice zoom during a held frame becomes the new baseline',()=>{
 const h=harness();h.hold();let r=h.tick(undefined,{zoom:1.3});assert.equal(r.pose,undefined);assert.equal(r.zoomPercent,130);
 r=h.tick(undefined,{zoom:1.3});assert.equal(r.pose,undefined);assert.equal(r.zoomPercent,130);
});
test('two open palms never start the frame route',()=>{
 const h=harness();for(let i=0;i<20;i++){const r=h.tick([openHand(),openHand().map(p=>({...p,x:1-p.x}))]);assert.equal(r.frameZoom,undefined);assert.equal(r.pose,undefined);}
});

test('a brief missing hand freezes then resumes zoom from the current value without rearming',()=>{const h=harness();h.hold();h.hold(framePairPoints(.45),10);const value=h.zoom;h.tick(framePairPoints(.45).slice(0,1));h.tick([]);const r=h.tick(framePairPoints(.45));assert.equal(r.status,'frame-zoom');assert.equal(r.pose,undefined);assert.equal(h.zoom,value);assert.equal(h.hold(framePairPoints(.5),12).status,'frame-zoom');assert.ok(h.zoom>value);});
test('lowering both hands for 700ms rearms a stopped zoom without requiring a visible palm',()=>{const h=harness();h.hold();h.hold([],24);assert.equal(h.hold(framePairPoints(),10).status,'frame-zoom');});
test('registered part pointing wins over an accidental frame pose before zoom begins',()=>{const pair=framePairPoints();const tip=pair[0][8],zones=[{id:'wanted',part:'brick2',x:tip.x-.03,y:tip.y-.03,w:.06,h:.06}];const h=harness({mode:'assembly',zones});let hits=0;for(let i=0;i<22;i++){const r=h.tick(pair);assert.equal(r.frameZoom,undefined);if(r.selected){hits++;assert.equal(r.selected.part,'brick2');}}assert.equal(hits,1);});

test('explicit zoom practice can start over a registered part without removing ordinary selection priority',()=>{const pair=framePairPoints(),tip=pair[0][8],zones=[{id:'part',x:tip.x-.03,y:tip.y-.03,w:.06,h:.06}];const h=harness({mode:'assembly',zones});h.g.setZoomCoaching(true);assert.equal(h.hold(pair,10).status,'frame-zoom');assert.equal(h.zoom,1);h.g.setZoomCoaching(false);});


test('a cancelled frame candidate never blocks a holding hand or the start of another input',()=>{
 const h=harness();h.hold(undefined,4);const r=h.tick([pinchHand(.3)]);
 assert.equal(r.status,'pinch-start');assert.equal(r.frameZoom,undefined);
 assert.equal(h.hold([pinchHand(.3)],5).status,'rotate');
});
test('zoom rearms when its frame pose ends, even while another hand keeps holding a block',()=>{
 const h=harness();h.hold();h.g.reset();h.hold([openHand(),pinchHand(.7)],10);
 assert.equal(h.g.frameZoom.release,false);assert.equal(h.hold(undefined,10).status,'frame-zoom');
});
test('a frozen held frame stays disarmed without swallowing other inputs or repeating zoom',()=>{
 const h=harness();h.hold();h.g.reset();
 for(let i=0;i<40;i++){const r=h.tick();assert.equal(r.frameZoom,undefined);assert.equal(r.pose,undefined);}
 assert.equal(h.g.frameZoom.release,true);
});


test('part pointing with a holding hand works after zoom ends without a two-hand release ritual',()=>{
 const points=framePairPoints()[0],tip=points[8],zones=[{id:'target',part:'brick2',x:tip.x-.03,y:tip.y-.03,w:.06,h:.06}];
 const h=harness({mode:'assembly'});h.hold();const results=[];
 for(let i=0;i<35;i++)results.push(h.tick([points,pinchHand(.7)],{zones}));
 assert.equal(results.filter(r=>r.selected?.id==='target').length,1);
 assert.equal(results.some(r=>r.status==='frame-release'||r.pose),false);
});
