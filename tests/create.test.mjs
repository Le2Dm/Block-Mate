import test from 'node:test';
import assert from 'node:assert/strict';
import {STOCK,INITIAL_STOCK,CANDIDATES,pieces,requirements,shortages,rankCandidates,propose,buildSteps,parseCreateCommand} from '../dist/create-core.js';

test('every authored configuration fits demo stock and has complete, sequential build steps',()=>{
 for(const long of[false,true])for(const roof of[false,true]){
  const config={long,roof},parts=pieces(config),steps=buildSteps(config),req=requirements(config);
  assert.deepEqual(shortages(config,INITIAL_STOCK),[]);assert.equal(new Set(parts.map(p=>p.id)).size,parts.length);
  assert.equal(Object.values(req).reduce((a,b)=>a+b,0),parts.length);assert.equal(req.wheel,4);
  for(let i=0;i<steps.length;i++)assert.ok(parts.some(p=>p.step===i));
  assert.equal(Math.max(...parts.map(p=>p.step)),steps.length-1);
  for(const p of parts){assert.ok(STOCK[p.part]);assert.ok(p.position.every(Number.isFinite));}
 }
});
test('missing inventory prevents candidate selection and length changes without mutating originals',()=>{
 const config={long:false,roof:true},inventory={...INITIAL_STOCK,plate8:1};
 const result=propose(config,'chassis','long',inventory);
 assert.equal(result.ok,false);assert.equal(result.reason,'stock');assert.deepEqual(result.missing.map(p=>[p.id,p.qty]),[['plate8',1]]);
 assert.deepEqual(config,{long:false,roof:true});assert.equal(inventory.plate8,1);
 assert.ok(shortages(config,{...INITIAL_STOCK,wheel:3}).some(p=>p.id==='wheel'&&p.qty===1));
 assert.ok(shortages(config,{...INITIAL_STOCK,wheel:NaN}).some(p=>p.qty===4));
});
test('target and request are both required; unsupported changes cannot alter a model',()=>{
 const c={long:false,roof:true};assert.equal(propose(c,null,'long',INITIAL_STOCK).reason,'target');
 assert.equal(propose(c,'wheels','long',INITIAL_STOCK).reason,'unsupported');
 assert.equal(propose(c,'roof','remove-roof',INITIAL_STOCK).ok,true);
 assert.equal(propose(c,'chassis','short',INITIAL_STOCK).reason,'same');
 const change=propose(c,'chassis','long',INITIAL_STOCK);assert.equal(change.ok,true);
 assert.deepEqual(change.delta.filter(d=>d.delta>0).map(d=>d.id),['plate8','red4']);
 assert.deepEqual(change.delta.filter(d=>d.delta<0).map(d=>d.id),['plate6','red2']);
});
test('recommendation favours feasible candidates before matching preference',()=>{
 let r=rankCandidates('길고 넓은 자동차',{...INITIAL_STOCK,plate8:0});assert.notEqual(r[0].id,'tour');assert.equal(r.at(-1).id,'tour');
 assert.equal(rankCandidates('길고 넓은 자동차',INITIAL_STOCK)[0].id,'tour');
 assert.equal(rankCandidates('지붕 없는 오픈 자동차',INITIAL_STOCK)[0].id,'open');
 assert.ok(rankCandidates('자동차',{...INITIAL_STOCK,wheel:0}).every(c=>c.missing.length));
 assert.equal(CANDIDATES.length,3);
});
test('voice changes distinguish intended part, operation and assembly controls',()=>{
 assert.deepEqual(parseCreateCommand('여기를 더 길게 해줘'),{type:'modify',target:null,action:'long'});
 assert.deepEqual(parseCreateCommand('지붕을 빼줘'),{type:'modify',target:'roof',action:'remove-roof'});
 for(const[text,type]of[['적용해','apply'],['모델 돌릴게','control'],['조립할게','assembly'],['연결했어','next'],['이전 단계','previous'],['조립 시작','build'],['취소','cancel']])assert.equal(parseCreateCommand(text).type,type);
});
test('body blocks are supported on plates, roof is supported on cabin, and wheels clear the floor plates',()=>{
 for(const long of[false,true])for(const roof of[false,true]){
  const ps=pieces({long,roof});
  for(const p of ps.filter(p=>['red2','red4','blue','roof'].includes(p.part))){
   const supports=ps.filter(q=>q.part!=='wheel'&&Math.abs(q.position[1]+q.shape.h-p.position[1])<1e-6);
   assert.ok(supports.some(q=>Math.abs(q.position[0]-p.position[0])<(q.shape.w+p.shape.w)/2&&Math.abs(q.position[2]-p.position[2])<(q.shape.d+p.shape.d)/2));
  }
  for(const p of ps.filter(p=>p.part==='wheel'))assert.ok(Math.abs(p.position[2])-.65/2>=2);
 }
});
