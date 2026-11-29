// A bounded catalogue of authored builds; no photo identification or generated geometry.
export const STOCK={
 plate6:{name:'회색 2 × 6 판',color:'#9ba6b2',w:6,d:2,h:.4,kind:'plate',count:2},
 plate8:{name:'회색 2 × 8 판',color:'#9ba6b2',w:8,d:2,h:.4,kind:'plate',count:2},
 axle:{name:'축이 달린 회색 2 × 4 판',color:'#687583',w:2,d:4,h:.4,kind:'axle',count:2},
 wheel:{name:'축에 끼우는 바퀴 묶음',color:'#30343b',count:4},
 red2:{name:'빨간색 2 × 2 블록',color:'#e85b60',w:2,d:2,h:1.2,kind:'brick',count:4},
 red4:{name:'빨간색 2 × 4 블록',color:'#e85b60',w:4,d:2,h:1.2,kind:'brick',count:2},
 blue:{name:'파란색 2 × 2 블록',color:'#5974ff',w:2,d:2,h:1.2,kind:'brick',count:1},
 roof:{name:'흰색 2 × 2 판',color:'#ecedf3',w:2,d:2,h:.4,kind:'plate',count:2},
};
export const INITIAL_STOCK=Object.fromEntries(Object.entries(STOCK).map(([id,p])=>[id,p.count]));
export const GROUPS={chassis:'차체',cabin:'운전석',roof:'지붕',wheels:'바퀴'};
export const CANDIDATES=[
 {id:'city',name:'작은 시티카',description:'짧은 차체와 지붕이 있는 기본 자동차',config:{long:false,roof:true}},
 {id:'tour',name:'긴 투어링카',description:'차체를 늘려 뒤쪽에 넓은 공간을 만든 자동차',config:{long:true,roof:true}},
 {id:'open',name:'오픈 미니카',description:'지붕을 덜어내 가볍게 시작하는 자동차',config:{long:false,roof:false}},
];
export function pieces(config){
 const body=config.long?'red4':'red2',rear=-1,front=config.long?2:1,ax=config.long?3:2;
 const list=[];
 const add=(part,group,position,step)=>list.push({id:part+'-'+list.length,part,group,position,step,shape:STOCK[part]});
 for(const x of[-ax,ax])add('axle','chassis',[x,0,0],0);
 for(const z of[-1,1])add(config.long?'plate8':'plate6','chassis',[0,.4,z],1);
 if(config.long&&config.splitBody){for(const x of[-2,0])for(const z of[-1,1])add('red2','chassis',[x,.8,z],2);}
 else for(const z of[-1,1])add(body,'chassis',[rear,.8,z],2);
 add('blue','cabin',[front,.8,0],3);
 if(config.roof)add('roof','roof',[front,2,0],4);
 for(const x of[-ax,ax])for(const z of[-2.5,2.5])add('wheel','wheels',[x,.4,z],config.roof?5:4);
 return list;
}
export function requirements(config){const r={};for(const p of pieces(config))r[p.part]=(r[p.part]||0)+1;return r;}
export function shortages(config,inventory){return Object.entries(requirements(config)).flatMap(([id,qty])=>{const have=Number.isFinite(inventory[id])?Math.max(0,inventory[id]):0;return have<qty?[{id,qty:qty-have,have,need:qty}]:[];});}
export function inventoryDelta(before,after){const a=requirements(before),b=requirements(after);return Object.keys(STOCK).map(id=>({id,delta:(b[id]||0)-(a[id]||0)})).filter(p=>p.delta);}
export function availableAlternatives(desired,current,inventory){
 const options=[{config:{...desired,splitBody:true},label:'작은 블록 네 개로 같은 길이 만들기',note:'빨간색 2 × 4 블록 두 개 대신 2 × 2 블록 네 개를 사용해요.'},
 {config:{...desired,roof:false},label:'지붕 없이 만들기',note:'지붕 판을 사용하지 않고 운전석을 열어둬요.'},
 {config:{long:false,roof:desired.roof},label:'짧은 차체로 만들기',note:'긴 판 대신 2 × 6 판을 사용해요.'},
 {config:{long:false,roof:false},label:'짧은 오픈 자동차로 만들기',note:'짧은 판을 사용하고 지붕은 생략해요.'}];
 const signature=c=>JSON.stringify(requirements(c)),seen=new Set([signature(current),signature(desired)]);
 return options.filter(o=>{if(o.config.splitBody&&!o.config.long)return false;const sig=signature(o.config);if(seen.has(sig)||shortages(o.config,inventory).length)return false;seen.add(sig);return true;}).slice(0,3);
}
export function rankCandidates(request,inventory){
 const s=String(request||'');
 return CANDIDATES.map(c=>({...c,missing:shortages(c.config,inventory),score:(/길|넓|긴/.test(s)&&c.config.long?3:0)+(/지붕없|오픈|가볍|낮/.test(s)&&!c.config.roof?4:0)})).sort((a,b)=>Number(!!a.missing.length)-Number(!!b.missing.length)||b.score-a.score);
}
export function propose(config,target,action,inventory){
 if(!target)return{ok:false,reason:'target'};
 if(action==='long'&&target!=='chassis'||action==='short'&&target!=='chassis'||['remove-roof','add-roof'].includes(action)&&!['roof','cabin'].includes(target))return{ok:false,reason:'unsupported'};
 const next={...config};
 if(action==='long')next.long=true;else if(action==='short')next.long=false;else if(action==='remove-roof')next.roof=false;else if(action==='add-roof')next.roof=true;else return{ok:false,reason:'unsupported'};
 if(next.long===config.long&&next.roof===config.roof)return{ok:false,reason:'same'};
 const missing=shortages(next,inventory);
 return{ok:!missing.length,reason:missing.length?'stock':null,config:next,missing,delta:inventoryDelta(config,next)};
}
export function buildSteps(config){
 const length=config.long?8:6;
 return[
 {title:'두 축을 나란히 놓아요',text:`축이 달린 판 두 개를 가로로 놓으세요. 중심 사이를 돌기 ${length-2}칸 간격으로 맞추고 축은 양옆으로 향하게 해요.`},
 {title:'긴 판으로 두 축을 연결해요',text:`2 × ${length} 판 두 개를 나란히 얹어 폭 4칸의 바닥을 만드세요. 윗면에서 돌기 위치를 확인해요.`},
 {title:'뒤쪽 차체를 올려요',text:config.long&&config.splitBody?'빨간색 2 × 2 블록 네 개를 뒤쪽에 2개씩 두 줄로 연결하세요. 긴 블록 대신 작은 블록을 이어 같은 차체를 만들어요.':`빨간색 2 × ${config.long?4:2} 블록 두 개를 뒤쪽에 나란히 연결하세요. 앞쪽에는 운전석 자리를 남겨요.`},
 {title:'운전석을 연결해요',text:'파란색 2 × 2 블록을 앞쪽 중앙에 놓으세요. 양옆으로 돌기가 한 줄씩 남아요.'},
 ...(config.roof?[{title:'운전석에 지붕을 덮어요',text:'흰색 2 × 2 판을 파란색 블록 위에 맞춰 연결하세요.'}]:[]),
 {title:'바퀴 네 개를 연결해요',text:'앞뒤 축 양쪽에 바퀴를 하나씩 끼우세요. 바퀴가 돌아가는지 실물로 확인해주세요.'},
 ];
}
export function parseCreateCommand(value){
 const s=String(value||'').replace(/\s+/g,'');
 if(/취소|닫아/.test(s))return{type:'cancel'};
 if(/적용|이대로바꿔|변경확정/.test(s))return{type:'apply'};
 if(/음성꺼|듣기종료|마이크꺼/.test(s))return{type:'mic-off'};
 if(/잠깐|잠시멈|일시정지/.test(s))return{type:'pause'};
 if(/계속할|다시계속|이어할|다시진행/.test(s))return{type:'resume'};
 if(/되돌|변경전/.test(s))return{type:'undo'};
 if(/조립할게|조작끝|다시조립|돌리지마|회전하지마/.test(s))return{type:'assembly'};
 if(/모델돌|가이드조작|회전할|조작모드/.test(s))return{type:'control'};
 if(/이전단계/.test(s))return{type:'previous'};
 if(/다음|다했|연결했|완료/.test(s))return{type:'next'};
 if(/조립시작|만들기시작|이걸로만들/.test(s))return{type:'build'};
 if(/추천|후보|자동차만들|차를만들/.test(s))return{type:'recommend'};
 if(/분해|벌려/.test(s))return{type:'explode'};
 if(/합쳐|다시모아/.test(s))return{type:'collapse'};
 if(/위에서|윗면/.test(s))return{type:'view',view:'top'};
 if(/옆에서|측면/.test(s))return{type:'view',view:'side'};
 if(/앞에서|정면/.test(s))return{type:'view',view:'front'};
 if(/뒤에서|뒷면/.test(s))return{type:'view',view:'back'};
 if(/입체|전체모양/.test(s))return{type:'view',view:'free'};
 let target=/차체|바닥/.test(s)?'chassis':/지붕/.test(s)?'roof':/운전석/.test(s)?'cabin':/바퀴/.test(s)?'wheels':null;
 let action=/지붕.*(빼|없|제거)|오픈/.test(s)?'remove-roof':/지붕.*(달|추가|덮|붙)/.test(s)?'add-roof':/길게|늘려|긴차체/.test(s)?'long':/짧게|줄여/.test(s)?'short':null;
 if(action)return{type:'modify',target,action};
 if(target)return{type:'select',target};
 return{type:'unknown'};
}
