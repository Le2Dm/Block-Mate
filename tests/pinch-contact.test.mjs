import test from 'node:test';
import assert from 'node:assert/strict';
import {pinchContact,PinchCalibration,loadPinchProfile,savePinchProfile,PINCH_PROFILE_KEY} from '../dist/pinch-contact.js';
import {GestureController,handFeatures} from '../dist/mode1-core.js';
import {gestureFeedback} from '../dist/gesture-feedback.js';
const opened={openPalm:true,pinchRatio:1.2,worldPinchRatio:1.1};
const closed={openPalm:false,pinchRatio:.44,worldPinchRatio:.6};
function complete(c=new PinchCalibration()){
 for(let t=0;t<=700;t+=50)c.update([opened],t);
 let result;for(let t=750;t<=1450;t+=50)result=c.update([closed],t);
 return result;
}
function hand(open=false){
 const p=Array.from({length:21},()=>({x:.5,y:.5,z:0}));
 p[0]={x:.5,y:.85,z:0};p[9]={x:.5,y:.6,z:0};
 p[4]={x:open?.8:.51,y:.3,z:0};p[8]={x:.5,y:.3,z:0};
 if(open)for(const t of [8,12,16,20]){p[t-3]={x:.5,y:.65,z:0};p[t-2]={x:.5,y:.45,z:0};p[t]={x:.5,y:.2,z:0};}
 return p;
}
test('noisy depth no longer vetoes strong screen contact, while relaxed and contradictory poses stay rejected',()=>{
 for(const [image,depth]of[[.15,.6],[.34,.28],[.1,undefined]])assert.equal(pinchContact(image,depth).pinching,true);
 for(const [image,depth]of[[.368,.272],[.05,1.1],[.7,.1]])assert.equal(pinchContact(image,depth).pinching,false);
});
test('contact stays active across modest depth noise and immediately releases on visible opening',()=>{
 assert.equal(pinchContact(.4,.5,false).pinching,false);
 assert.equal(pinchContact(.4,.5,true).pinching,true);
 assert.equal(pinchContact(.6,.1,true).pinching,false);
 assert.equal(pinchContact(.1,1.1,true).pinching,false);
});
test('calibration learns a stable user-confirmed closed pose that default criteria reject',()=>{
 assert.equal(pinchContact(closed.pinchRatio,closed.worldPinchRatio).pinching,false);
 const result=complete();assert.equal(result.phase,'done');
 assert.equal(pinchContact(closed.pinchRatio,closed.worldPinchRatio,false,result.profile).pinching,true);
 assert.equal(pinchContact(opened.pinchRatio,opened.worldPinchRatio,true,result.profile).pinching,false);
});
test('missing or two hands and observation gaps cannot count toward calibration hold',()=>{
 const c=new PinchCalibration();for(let t=0;t<=600;t+=50)c.update([opened],t);
 assert.equal(c.update([],650).progress,0);assert.equal(c.update([opened,opened],700).progress,0);
 assert.equal(c.update([opened],750).progress,0);assert.equal(c.update([opened],1000).progress,0);
 assert.equal(c.phase,'open');assert.equal(c.update([opened],900).progress,0);
});
test('unstable closed samples cannot silently finish calibration',()=>{
 const c=new PinchCalibration();for(let t=0;t<=700;t+=50)c.update([opened],t);
 for(let t=750;t<=1800;t+=50){const result=c.update([{...closed,pinchRatio:t%100===0?.22:.62}],t);assert.equal(result.profile,undefined);}
});
test('calibration suppresses model rotation and pointing until completion; cancellation preserves old profile',()=>{
 const g=new GestureController(),profile=complete().profile;g.setPinchProfile(profile);g.startPinchCalibration();
 const p=hand(true);assert.equal(handFeatures(p).openPalm,true);
 for(let now=0;now<=700;now+=50){const result=g.update([p],{mode:'control',now});assert.equal(result.status,'calibrating');assert.equal(result.pose,undefined);assert.equal(result.selected,undefined);}
 for(let now=750;now<1000;now+=50){const result=g.update([hand()],{mode:'assembly',now,zones:[{id:'a',x:0,y:0,w:1,h:1}]});assert.equal(result.selected,undefined);assert.equal(result.pose,undefined);}
 g.cancelPinchCalibration();assert.equal(g.calibration,null);assert.deepEqual(g.pinchProfile,profile);
});
test('controller completes calibration and retains it across ordinary gesture resets',()=>{
 const g=new GestureController();g.startPinchCalibration();let result;
 for(let now=0;now<=700;now+=50)result=g.update([hand(true)],{now,mode:'assembly'});
 for(let now=750;now<=1450;now+=50)result=g.update([hand()],{now,mode:'control'});
 assert.equal(result.status,'calibrated');assert.equal(g.calibration,null);assert.ok(g.pinchProfile);const profile=g.pinchProfile;g.reset();assert.equal(g.pinchProfile,profile);
});
test('local persistence keeps only numeric criteria and handles corrupt or unavailable storage',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 const profile=complete().profile;assert.equal(savePinchProfile(storage,{...profile,image:'do not store'}),true);
 assert.deepEqual(JSON.parse(values.get(PINCH_PROFILE_KEY)),profile);assert.deepEqual(loadPinchProfile(storage),profile);
 for(const value of ['not json','null','{"version":1,"imageEnter":9}']){values.set(PINCH_PROFILE_KEY,value);assert.equal(loadPinchProfile(storage),null);}
 assert.equal(savePinchProfile({setItem(){throw Error('quota');}},profile),false);assert.equal(loadPinchProfile({getItem(){throw Error('blocked');}}),null);
});
test('depth uncertainty feedback does not assert that physically touching fingertips are apart',()=>{
 const text=gestureFeedback({hands:[],status:'pinch-depth'},{mode:'control'}).text;
 assert.ok(text.includes('손끝 인식 맞추기'));assert.ok(!text.includes('떨어져'));
 assert.equal(gestureFeedback({hands:[],status:'calibrating',calibration:{message:'손을 펴 주세요.',progress:.4}}).progress,.4);
});
