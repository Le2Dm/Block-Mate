import test from 'node:test';
import assert from 'node:assert/strict';
import {contextParts,spokenPart} from '../dist/guide-assist.js';
import {SET_60482} from '../dist/set-60482.js';
import {PART_SHAPES} from '../dist/assembly-60482.js';
import {parseGuideCommand} from '../dist/mode1-core.js';
import {parseCreateCommand,availableAlternatives,INITIAL_STOCK,requirements,shortages,pieces,buildSteps} from '../dist/create-core.js';
test('every assembly step keeps required parts before contextual reference alternatives',()=>{
 for(const step of SET_60482.steps){const ids=contextParts(SET_60482.parts,step.needs,PART_SHAPES);assert.equal(ids.length,new Set(ids).size);assert.deepEqual(ids.slice(0,step.needs.length),step.needs.map(n=>n.part));for(const id of ids)assert.ok(SET_60482.parts[id]);}
});
test('spoken part selection follows currently visible order and official element numbers',()=>{
 const parts=SET_60482.parts,ids=contextParts(parts,SET_60482.steps[1].needs,PART_SHAPES);
 assert.equal(spokenPart('첫 번째 부품',ids,parts),ids[0]);assert.equal(spokenPart('2번 부품 선택',ids,parts),ids[1]);
 assert.equal(spokenPart('부품번호 302221',[],parts),'302221');assert.equal(spokenPart('9번 부품',ids,parts),null);assert.equal(spokenPart('첫 번째 부품',[],parts),null);
});
test('both modes agree on hands-free controls and reject rotation negation',()=>{
 for(const[text,type]of[['모델 돌릴게','control'],['조립할게','assembly'],['다 했어','next'],['잠깐 멈춰','pause'],['계속할게','resume'],['뒤에서 보여줘','back'],['모델 돌리지마','assembly']]){
  assert.equal(parseGuideCommand(text),type,text);const c=parseCreateCommand(text);assert.equal(c.type==='view'?c.view:c.type,type,text);
 }
});
test('smaller blocks replace long body blocks only when the complete alternative is feasible',()=>{
 const current={long:false,roof:true},desired={long:true,roof:true},stock={...INITIAL_STOCK,red4:0};
 const options=availableAlternatives(desired,current,stock),split=options.find(o=>o.config.splitBody);
 assert.ok(split);const req=requirements(split.config);assert.equal(req.red2,4);assert.equal(req.red4,undefined);assert.deepEqual(shortages(split.config,stock),[]);
 assert.match(buildSteps(split.config)[2].text,/네 개/);assert.equal(pieces(split.config).filter(p=>p.step===2).length,4);
 assert.equal(availableAlternatives(desired,current,{...stock,red2:3}).some(o=>o.config.splitBody),false);
 assert.deepEqual(availableAlternatives(desired,current,{...stock,wheel:0}),[]);
 assert.deepEqual(current,{long:false,roof:true});
});
test('alternatives never duplicate original requirements and all their parts fit inventory',()=>{
 const current={long:false,roof:false},desired={long:true,roof:true};
 for(const missing of Object.keys(INITIAL_STOCK)){
  const stock={...INITIAL_STOCK,[missing]:0},alts=availableAlternatives(desired,current,stock),seen=new Set([JSON.stringify(requirements(current)),JSON.stringify(requirements(desired))]);
  for(const a of alts){assert.deepEqual(shortages(a.config,stock),[]);const sig=JSON.stringify(requirements(a.config));assert.equal(seen.has(sig),false);seen.add(sig);}
 }
});
