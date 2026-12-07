import test from 'node:test';
import assert from 'node:assert/strict';
import {partArrowLayout} from '../dist/assembly-emphasis.js';
const box={left:200,right:300,top:180,bottom:260};
const overlaps=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
test('part arrows stay on screen and avoid camera / guide overlays',()=>{
 const obstacles=[{left:180,right:320,top:100,bottom:190}];
 const arrows=partArrowLayout([box],600,400,obstacles);assert.equal(arrows.length,1);
 for(const a of arrows){assert.equal(obstacles.some(o=>overlaps(a.area,o)),false);assert.ok(a.area.left>=4&&a.area.right<=596&&a.area.top>=4&&a.area.bottom<=396);}
});
test('crowded arrows are suppressed rather than pointing through another part',()=>{
 const head={left:210,right:290,top:130,bottom:215};
 const arrows=partArrowLayout([box,head],600,400);
 for(const a of arrows)assert.equal(arrows.some(b=>b!==a&&overlaps(a.area,b.area)),false);
 assert.ok(arrows.length>=1);
 const bodyArrow=arrows.find(a=>a.tip.x<210||a.tip.x>290||a.tip.y>215);
 if(bodyArrow)assert.equal(overlaps(bodyArrow.area,head),false);
});
test('off-screen, fully blocked and invalid targets never produce dangling arrows',()=>{
 assert.deepEqual(partArrowLayout([{left:-300,right:-200,top:50,bottom:150}],600,400),[]);
 assert.deepEqual(partArrowLayout([box],600,400,[{left:0,right:600,top:0,bottom:400}]),[]);
 assert.deepEqual(partArrowLayout([{left:NaN,right:NaN,top:NaN,bottom:NaN}],600,400),[]);
 assert.deepEqual(partArrowLayout([],600,400),[]);
});
test('many current parts produce at most four non-overlapping arrows',()=>{
 const boxes=Array.from({length:10},(_,i)=>({left:60+i*100,right:100+i*100,top:180,bottom:240}));
 const arrows=partArrowLayout(boxes,1200,500);assert.equal(arrows.length,4);
 for(const a of arrows)assert.equal(arrows.some(b=>b!==a&&overlaps(a.area,b.area)),false);
});
