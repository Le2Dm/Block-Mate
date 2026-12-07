import test from 'node:test';
import assert from 'node:assert/strict';
import {PartsVisibility} from '../dist/parts-visibility.js';
function setup(){let now=0,id=0;const timers=new Map(),changes=[];const clock=new PartsVisibility(v=>changes.push(v),{setTimer(fn,delay){timers.set(++id,{fn,at:now+delay});return id;},clearTimer(id){timers.delete(id);}});return {clock,changes,advance(ms){now+=ms;for(const [id,t]of [...timers])if(t.at<=now){timers.delete(id);t.fn();}},timers};}
test('parts appear on a new step and disappear at exactly one minute, even with repeated renders',()=>{
 const {clock,advance}=setup();clock.setStep('0');assert.equal(clock.visible,true);advance(30000);clock.setStep('0');advance(29999);assert.equal(clock.visible,true);advance(1);assert.equal(clock.visible,false);clock.setStep('0');assert.equal(clock.visible,false);
});
test('voice/button restore gives a fresh minute and a new step cancels the old expiry',()=>{
 const {clock,advance,timers}=setup();clock.setStep('0');advance(60000);clock.show();advance(45000);assert.equal(clock.visible,true);clock.setStep('1');assert.equal(timers.size,1);advance(15000);assert.equal(clock.visible,true);advance(45000);assert.equal(clock.visible,false);
});
test('manual hide and disposal cancel timers, and a completed guide cannot be restored',()=>{
 const {clock,advance,timers}=setup();clock.setStep('0');clock.hide();assert.equal(timers.size,0);advance(60000);assert.equal(clock.visible,false);clock.show();clock.setStep(null);assert.equal(clock.show(),false);assert.equal(timers.size,0);clock.setStep('1');clock.dispose();assert.equal(clock.show(),false);assert.equal(timers.size,0);
});
