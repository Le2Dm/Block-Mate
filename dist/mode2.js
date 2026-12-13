import {updateGestureMeter} from './gesture-feedback.js?v=11';
import {STOCK,INITIAL_STOCK,GROUPS,CANDIDATES,requirements,shortages,rankCandidates,propose,buildSteps,pieces,parseCreateCommand,availableAlternatives,inventoryDelta} from './create-core.js';
import {createInputDock} from './handsfree-ui.js?v=13';
import {CreativeModel} from './create-3d.js?v=6';
import {HandService} from './hand-service.js?v=4';
import {GestureController,TargetDwell,pointingHand,containedVideoRect,clamp,parseGuideCommand} from './mode1-core.js?v=20';
import {listenForStepQuestion} from './guide-assist.js?v=2';

const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const defaultPose=()=>({angle:-.7,pitch:.48,view:'free',exploded:0,zoom:1});
const state={inventory:{...INITIAL_STOCK},confirmed:false,phase:'stock',config:null,selected:null,proposal:null,pending:null,history:[],request:'',mode:'control',pose:defaultPose(),step:0,completed:false,mic:false,sound:false};
let model=null,candidateModels=[],candidates=[],stream=null,cameraPending=false,cameraGeneration=0,recognition=null,restartTimer,drag=null,lastCommand='',lastCommandAt=0,speaking=false,voiceGeneration=0;
const gestures=new GestureController(),targetDwell=new TargetDwell();
state.paused=false;state.recovery=[];
const dock=createInputDock({gestures,onCalibrate:()=>{if(!stream||!state.config||state.paused)return false;targetDwell.reset();$('#model-cursor').hidden=true;gestures.startPinchCalibration();return true;},creative:true,onStart:async()=>{if(!state.mic)startMic();if(!stream)await cameraStart();else if(!service.ready)await service.start($('#video'));updateDock();},onPause:()=>setPaused(!state.paused),onControl:enabled=>{if(!state.paused)setMode(enabled?'control':'assembly');},onCommand:text=>command(text)});
function updateDock(){dock.update({mode:state.config?state.mode:'assembly',mic:state.mic,camera:!!stream,hands:service.ready,paused:state.paused,canControl:!!state.config,stepActions:state.phase==='build'&&!state.completed});}
function setPaused(value){state.paused=value;gestures.reset();targetDwell.reset();$('#model-cursor').hidden=true;updateDock();say(value?'동작과 진행 명령을 잠시 멈췄어요. “계속할게”로 이어갈 수 있어요.':'입력을 다시 켰어요. 현재 모습에서 계속하세요.');}
try{model=new CreativeModel($('#creative-model'));}catch{ $('#model-tip').textContent='3D를 시작하지 못했어요. 다른 브라우저 또는 그래픽 설정을 확인해 주세요.';}
$('#creative-model').addEventListener('model-error',()=>say('3D 화면을 불러오지 못했어요. 페이지를 새로고침하세요.'));
function say(text){
 $('#feedback').textContent=text;
 if(state.sound&&'speechSynthesis'in window){const generation=++voiceGeneration;speechSynthesis.cancel();speaking=true;const u=new SpeechSynthesisUtterance(text);u.lang='ko-KR';u.rate=1;u.onend=u.onerror=()=>{if(generation===voiceGeneration)speaking=false;};speechSynthesis.speak(u);}
}
function paint(){if(state.config)model?.render({config:state.config,pose:state.pose,selected:state.selected,step:state.phase==='build'&&!state.completed?state.step:99});}
function phases(){document.body.dataset.phase=state.phase;document.querySelectorAll('[data-phase]').forEach(el=>{el.classList.toggle('active',el.dataset.phase===state.phase);if(el.dataset.phase===state.phase)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');});}
function stockView(){
 $('#stock-list').innerHTML=Object.entries(STOCK).map(([id,p])=>`<div class="stock-item" style="--part-color:${p.color}"><label for="stock-${id}">${p.name}</label><input id="stock-${id}" data-stock="${id}" type="number" min="0" max="99" step="1" inputmode="numeric" value="${state.inventory[id]}" aria-label="${p.name} 수량"></div>`).join('');stockTotal();
}
function readStock(){let valid=true;for(const input of document.querySelectorAll('[data-stock]')){if(!input.checkValidity()||input.value===''){valid=false;input.reportValidity();break;}state.inventory[input.dataset.stock]=Number(input.value);}if(!valid)say('부품 수량은 0부터 99까지의 정수로 입력해 주세요.');return valid;}
function stockTotal(){ $('#stock-total').textContent=`확인할 부품 ${Object.values(state.inventory).reduce((a,b)=>a+b,0)}개 · ${Object.keys(STOCK).length}종` ;}
function confirmStock(){if(!readStock())return;state.confirmed=true;$('#stock-panel').hidden=true;$('#edit-stock').hidden=false;recommend();}
function editStock(){state.confirmed=false;state.phase='stock';state.proposal=null;state.pending=null;state.recovery=[];$('#stock-panel').hidden=false;$('#editor').hidden=true;$('#candidate-section').hidden=true;$('#edit-stock').hidden=true;candidateModels.forEach(m=>m.dispose());candidateModels=[];phases();say('보유 블록을 수정하고 다시 확인해 주세요. 기존에 바꾼 모델은 새 후보를 선택하기 전까지 유지돼요.');}
function missingText(list){return list.map(p=>`${STOCK[p.id].name} ${p.qty}개`).join(', ');}
function recommend(){
 if(!state.confirmed){say('블록 수량을 확인하고 ‘이 블록으로 작품 찾기’를 누르세요. “부품 확인했어”라고 말해도 좋아요.');return;}
 state.request=$('#request').value.trim()||'작은 자동차';state.phase='ideas';state.proposal=null;state.pending=null;state.recovery=[];state.selected=null;$('#editor').hidden=true;$('#candidate-section').hidden=false;
 candidateModels.forEach(m=>m.dispose());candidateModels=[];candidates=rankCandidates(state.request,state.inventory);
 $('#candidates').innerHTML=candidates.map((c,i)=>`<article class="candidate" data-candidate-card="${c.id}"><canvas id="candidate-${i}" aria-label="${esc(c.name)} 3D 미리보기"></canvas><div class="candidate-copy"><h3>${esc(c.name)}</h3><p>${esc(c.description)}</p><span class="available ${c.missing.length?'missing':''}">${c.missing.length?'부족: '+esc(missingText(c.missing)):`${Object.values(requirements(c.config)).reduce((a,b)=>a+b,0)}개 사용 · 지금 블록으로 만들 수 있어요`}</span><button class="${c.missing.length?'secondary':'primary'}" data-choose="${c.id}" ${c.missing.length?'disabled':''}>${i+1}번 작품 선택</button></div></article>`).join('');
 candidates.forEach((c,i)=>{try{const m=new CreativeModel($('#candidate-'+i));m.render({config:c.config,pose:defaultPose()});candidateModels.push(m);}catch{}});phases();
 say(candidates.every(c=>c.missing.length)?'지금 확인된 부품으로는 완성할 수 있는 후보가 없어요. 각 후보의 부족한 부품을 확인해 주세요.':/로봇|집|비행기|동물/.test(state.request)?'지금은 자동차를 만들 수 있어요. 가진 블록으로 만들 자동차를 골라 보세요.':'가진 블록으로 만들 자동차를 골라 보세요. “첫 번째 작품 선택”이라고 말해도 좋아요.');
}
function choose(id){if(state.paused){say('먼저 “계속할게”라고 말해 주세요.');return;}
 const c=CANDIDATES.find(c=>c.id===id);if(!c)return;if(shortages(c.config,state.inventory).length){say('이 작품은 부품이 부족해요. 보유 목록을 수정하거나 다른 작품을 선택해 주세요.');return;}
 state.config={...c.config};state.selected=null;state.proposal=null;state.pending=null;state.recovery=[];state.history=[];state.completed=false;state.phase='edit';state.mode='control';state.pose=defaultPose();state.step=0;$('#editor').hidden=false;$('#candidate-section').hidden=true;
 document.querySelectorAll('[data-candidate-card]').forEach(el=>el.classList.toggle('selected',el.dataset.candidateCard===id));update();say(`${c.name}에서 시작해요. 돌려 보려면 손끝을 맞대세요. 부분을 고를 땐 회전을 잠근 뒤 가리키거나 화면을 눌러 주세요.`);$('#editor').scrollIntoView({block:'start',behavior:'smooth'});
}
function selectTarget(target,source='화면 선택'){if(state.paused){say('먼저 “계속할게”라고 말해 주세요.');return;}
 if(!state.config||!GROUPS[target])return;
 if(target==='roof'&&!state.config.roof){say('현재 지붕이 없어요. 운전석을 선택해 지붕을 추가할 수 있어요.');return;}
 state.selected=target;$('#target-status').textContent=`${GROUPS[target]} 선택됨 · ${source}`;update();
 if(state.pending){const pending=state.pending;state.pending=null;modify(pending.action,target);}else say(`${GROUPS[target]}을 선택했어요. 바꾸고 싶은 모습을 말해 주세요.`);
}
const changeLabel=action=>({long:'차체를 길게',short:'차체를 짧게','remove-roof':'지붕 빼기','add-roof':'지붕 더하기'}[action]);
function modify(action,target){if(state.paused){say('먼저 “계속할게”라고 말해 주세요.');return;}
 if(!state.config){say('먼저 작품 후보를 선택해 주세요.');return;}
 if(state.phase==='build'){say('조립 중에는 변경하지 않아요. “전체 모델로 돌아가기”에서 변경해 주세요.');return;}
 if(state.phase!=='edit')return;
 state.proposal=null;state.recovery=[];
 const result=propose(state.config,target,action,state.inventory);
 if(result.reason==='target'){state.pending={action};update();say('바꿀 곳을 알려 주세요. 모델을 가리키거나 “차체”, “지붕”처럼 부분 이름을 말하세요.');return;}
 state.pending=null;
 if(!result.ok){if(result.reason==='stock')state.recovery=availableAlternatives(result.config,state.config,state.inventory);update();say(result.reason==='stock'?`변경하려면 ${missingText(result.missing)}가 더 필요해요. ${state.recovery.length?'지금 부품으로 만들 수 있는 대안도 보여드릴게요.':'현재 모델은 그대로 유지할게요.'}`:result.reason==='same'?'이미 요청한 모습이에요. 다른 부분을 바꿔볼까요?':'이 부분은 요청한 방식으로 바꿀 수 없어요. 차체 길이 또는 운전석 지붕을 변경해 주세요.');return;}
 let before='',after='';if(model){paint();before=$('#creative-model').toDataURL('image/png');model.render({config:result.config,pose:state.pose});after=$('#creative-model').toDataURL('image/png');paint();}
 state.proposal={...result,action,before,after};update();say('요청한 모습으로 바꿀 수 있어요. 변경 전후와 필요한 부품을 확인하고 “적용해”라고 말하세요.');
}
function previewAlternative(index){if(state.paused){say('먼저 “계속할게”라고 말해 주세요.');return;}
 const option=state.recovery[index];if(!option||state.phase!=='edit')return;
 if(shortages(option.config,state.inventory).length){say('부품 목록을 다시 확인해 주세요.');return;}
 let before='',after='';if(model){paint();before=$('#creative-model').toDataURL('image/png');model.render({config:option.config,pose:state.pose});after=$('#creative-model').toDataURL('image/png');paint();}
 state.proposal={config:{...option.config},label:option.label,delta:inventoryDelta(state.config,option.config),before,after};state.recovery=[];update();say(option.note+' 변경 전후를 확인하고 “적용해”라고 말해 주세요.');
}
function applyChange(){if(state.paused){say('먼저 “계속할게”라고 말해 주세요.');return;}
 if(!state.proposal){say('적용할 변경안이 없어요. 원하는 변경을 먼저 요청해 주세요.');return;}
 const p=state.proposal,missing=shortages(p.config,state.inventory);if(missing.length){state.proposal=null;update();say(`부품이 부족해 적용하지 않았어요. ${missingText(missing)}를 확인해 주세요.`);return;}
 state.history.push({config:{...state.config},label:p.label||changeLabel(p.action)});state.config={...p.config};state.proposal=null;state.pending=null;state.recovery=[];if(!state.config.roof&&state.selected==='roof')state.selected='cabin';update();say('변경한 모습을 적용했어요. 마음에 들면 “조립 시작”이라고 말하세요.');
}
function cancel(){if($('#dialog').open){$('#dialog').close();return;}state.pending=null;state.proposal=null;state.recovery=[];update();say('변경 요청을 취소했어요. 현재 모델은 유지돼요.');}
function undo(){if(state.paused){say('먼저 “계속할게”라고 말해 주세요.');return;}if(!state.history.length||state.phase!=='edit'){say('되돌릴 변경이 없어요.');return;}const last=state.history.pop();state.config={...last.config};state.proposal=null;state.pending=null;state.recovery=[];if(!state.config.roof&&state.selected==='roof')state.selected=null;update();say('직전 변경을 되돌렸어요.');}
function update(){
 updateDock();phases();if(!state.config)return;
 const isBuild=state.phase==='build',req=requirements(state.config),missing=shortages(state.config,state.inventory);
 $('#editor').hidden=state.phase==='stock'||state.phase==='ideas';$('#design-controls').hidden=isBuild;$('#build-controls').hidden=!isBuild;
 $('#model-title').textContent=state.completed?'완성한 나의 자동차':isBuild?'연결 구조 가이드':`${state.config.long?'긴':'작은'} ${state.config.roof?'지붕 자동차':'오픈 자동차'}`;
 $('#piece-count').textContent=Object.values(req).reduce((a,b)=>a+b,0)+'개 부품';
 $('#part-buttons').innerHTML=Object.entries(GROUPS).filter(([id])=>id!=='roof'||state.config.roof).map(([id,name])=>`<button data-part="${id}" aria-pressed="${state.selected===id}">${name}</button>`).join('');
 if(!state.selected)$('#target-status').textContent=state.pending?'바꿀 곳을 가리키거나 부분 이름을 말하세요.':'모델의 부분을 누르거나, 카메라에 검지로 가리켜 선택하세요.';
 $('#recovery-options').hidden=!state.recovery.length;
 if(state.recovery.length)$('#recovery-options').innerHTML='<h3>가지고 있는 블록으로 바꿀 수 있어요</h3><p>원래 모델은 유지했어요. 대안도 미리 본 뒤 적용할 수 있어요.</p>'+state.recovery.map((o,i)=>`<button data-alternative="${i}">${i+1}. ${esc(o.label)}<small>${esc(o.note)}</small></button>`).join('');
 $('#proposal').hidden=!state.proposal;
 if(state.proposal){const p=state.proposal;$('#proposal').innerHTML=`<span class="change-tag">적용 전 미리보기</span><h3>${esc(p.label||changeLabel(p.action))}</h3><p>확인한 보유 블록으로 변경할 수 있어요.</p>${p.before?`<div class="before-after"><figure><img src="${p.before}" alt="변경 전 자동차"><figcaption>변경 전</figcaption></figure><figure><img src="${p.after}" alt="변경 후 자동차"><figcaption>변경 후</figcaption></figure></div>`:''}<ul>${p.delta.map(d=>`<li>${d.delta>0?'추가로 사용':'다시 남는 부품'}: ${STOCK[d.id].name} ${Math.abs(d.delta)}개</li>`).join('')}</ul><div><button id="apply-change" class="primary">이 모습 적용하기</button><button id="cancel-change" class="secondary">취소</button></div>`;}
 $('#history-text').textContent=state.history.length?state.history.map((h,i)=>`${i+1}. ${h.label}`).join(' · '):'차체 길이와 지붕을 바꿔 보세요.';$('#undo').disabled=!state.history.length;
 $('#build-availability').textContent=missing.length?'부족한 부품: '+missingText(missing):`보유 블록으로 조립 가능 · ${Object.entries(state.inventory).reduce((sum,[id,n])=>sum+n-(req[id]||0),0)}개 남아요.`;$('#start-build').disabled=!!missing.length;
 $('#control-label').textContent=state.mode==='control'?'모델 조작 중':'조립 중 · 회전 잠금';$('#toggle-control').disabled=false;$('#toggle-control').textContent=state.mode==='control'?'회전 잠그기':'회전 잠금 해제';$('#toggle-control').setAttribute('aria-pressed',String(state.mode==='control'));
 document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===state.pose.view)));$('#explode').value=Math.round(state.pose.exploded*100);$('#explode-value').textContent=Math.round(state.pose.exploded*100)+'%';
 if(isBuild){const steps=buildSteps(state.config),step=steps[state.step];$('#build-progress').textContent=state.completed?'조립 안내 완료':`${state.step+1} / ${steps.length}`;$('#build-title').textContent=state.completed?'자동차 조립 안내를 마쳤어요.':step.title;$('#build-text').textContent=state.completed?'실제 블록이 단단히 연결됐는지, 바퀴가 잘 돌아가는지 확인하세요.':step.text;$('#progress').style.width=(state.completed?100:(state.step+1)/steps.length*100)+'%';$('#build-parts').innerHTML=state.completed?'':`<ul>${Object.entries(pieces(state.config).filter(p=>p.step===state.step).reduce((r,p)=>(r[p.part]=(r[p.part]||0)+1,r),{})).map(([id,n])=>`<li>${STOCK[id].name} ${n}개</li>`).join('')}</ul>`;$('#previous').disabled=state.step===0&&!state.completed;$('#next').hidden=state.completed;$('#next').textContent=state.step===steps.length-1?'조립 마치기':'다음 단계';}
 paint();
}
function startBuild(){
 if(state.paused){say('“계속할게”로 잠시 멈춤을 해제해 주세요.');return;}
 if(state.phase==='build')return;if(!state.config||state.phase!=='edit'){say('먼저 작품 후보를 선택해 주세요.');return;}
 if(state.proposal||state.pending){say('변경 요청을 적용하거나 취소한 뒤 조립을 시작해 주세요.');return;}
 const missing=shortages(state.config,state.inventory);if(missing.length){say('부품이 부족해요. '+missingText(missing));return;}
 state.phase='build';state.step=0;state.completed=false;state.selected=null;state.mode='assembly';state.pose=defaultPose();gestures.reset();targetDwell.reset();$('#candidate-section').hidden=true;update();say(buildSteps(state.config)[0].text);$('#editor').scrollIntoView({block:'start',behavior:'smooth'});
}
function moveStep(delta){
 if(state.paused){say('“계속할게”로 잠시 멈춤을 해제해 주세요.');return;}
 if(state.phase!=='build'){say('“조립 시작”으로 단계별 가이드를 시작해 주세요.');return;}
 const steps=buildSteps(state.config);if(state.completed&&delta>0)return;
 if(state.completed){state.completed=false;state.step=steps.length-1;}else if(state.step+delta>=steps.length){state.completed=true;}else state.step=clamp(state.step+delta,0,steps.length-1);
 state.pose.exploded=0;gestures.reset();targetDwell.reset();update();say(state.completed?'자동차 조립 안내를 마쳤어요. 실제 연결 상태를 확인해 주세요.':steps[state.step].text);
}
function setMode(mode){if(!state.config){say('먼저 작품을 선택해 주세요.');return;}state.mode=mode;gestures.reset();targetDwell.reset();update();say(mode==='control'?'모델 조작을 켰어요. 엄지·검지 끝을 맞댄 채 손 전체를 움직이면 회전하고, 손끝을 떼면 멈춰요.':'실제 조립으로 돌아왔어요. 손동작이 모델을 돌리지 않아요.');}
function setView(view){state.pose.view=view;state.pose.angle=-.7;state.pose.pitch=.48;gestures.reset();targetDwell.reset();update();}
function command(value,voice=false){
 const text=String(value).trim();if(!text)return;const now=performance.now();if(voice&&text===lastCommand&&now-lastCommandAt<1800)return;lastCommand=text;lastCommandAt=now;$('#heard').textContent=text;
 if($('#dialog').open){if(/닫|취소/.test(text))$('#dialog').close();return;}
 const controlIntent=parseCreateCommand(text);
 if(controlIntent.type==='mic-off'){stopMic();say('음성 입력을 껐어요.');return;}
 if(controlIntent.type==='pause'){setPaused(true);return;}
 if(controlIntent.type==='resume'){setPaused(false);return;}
 if(state.paused){say('잠시 멈춘 상태예요. “계속할게”라고 말해 주세요.');return;}
 if(state.phase==='build'&&!state.completed&&['explain','where','compare'].includes(parseGuideCommand(text))){const step=buildSteps(state.config)[state.step];say(`${state.step+1}단계: ${step.text}`);return;}
 const alternative=text.replace(/\s/g,'').match(/(첫번째|1번|두번째|2번|세번째|3번)대안/);
 if(alternative){const index=/첫|1/.test(alternative[1])?0:/두|2/.test(alternative[1])?1:2;previewAlternative(index);return;}
 if(/부품.*확인했|목록.*확인했/.test(text)){confirmStock();return;}
 const choice=text.replace(/\s/g,'').match(/(첫번째|첫째|1번|두번째|둘째|2번|세번째|셋째|3번).*선택/);
 if(choice){if(!candidates.length){say('먼저 작품 후보를 찾아주세요.');return;}const i=/첫|1/.test(choice[1])?0:/두|둘|2/.test(choice[1])?1:2;choose(candidates[i]?.id);return;}
 const intent=parseCreateCommand(text);
 switch(intent.type){
 case 'mic-off':stopMic();say('음성 입력을 껐어요.');break;
 case 'recommend':$('#request').value=text;recommend();break;
 case 'modify':modify(intent.action,intent.target||state.selected);break;
 case 'select':selectTarget(intent.target,'음성 지정');break;
 case 'apply':applyChange();break;case 'cancel':cancel();break;case 'undo':undo();break;
 case 'build':startBuild();break;case 'next':moveStep(1);break;case 'previous':moveStep(-1);break;
 case 'control':setMode('control');break;case 'assembly':setMode('assembly');break;
 case 'view':setView(intent.view);say('요청한 시점으로 보여드릴게요.');break;
 case 'explode':state.pose.exploded=.7;if(state.pose.view==='top')state.pose.view='free';update();say('부품 사이를 벌려 연결 구조를 보여드릴게요.');break;
 case 'collapse':state.pose.exploded=0;update();say('부품을 다시 모았어요.');break;
 default:say('차체 길이와 지붕을 바꿀 수 있어요. “차체를 길게 해줘”, “지붕을 빼줘”처럼 말해 주세요.');
 }
}
// Hands act as a cursor on the 3D view. This does not identify a physical brick.
function handsResult(landmarks,time,tracking={}){
 if(document.hidden)return;
 const video=$('#video'),canvas=$('#hand-overlay'),rect=video.getBoundingClientRect();canvas.width=Math.max(1,Math.round(rect.width));canvas.height=Math.max(1,Math.round(rect.height));const ctx=canvas.getContext('2d'),r=containedVideoRect(canvas.width,canvas.height,video.videoWidth||640,video.videoHeight||480);
 for(const hand of landmarks){ctx.strokeStyle='#005ad2';ctx.lineWidth=2;for(const[a,b]of[[0,5],[5,9],[9,13],[13,17],[17,0],[5,6],[6,7],[7,8],[0,1],[1,2],[2,3],[3,4]]){ctx.beginPath();ctx.moveTo(r.x+(1-hand[a].x)*r.w,r.y+hand[a].y*r.h);ctx.lineTo(r.x+(1-hand[b].x)*r.w,r.y+hand[b].y*r.h);ctx.stroke();}}
 const cursor=$('#model-cursor');
 const blocked=state.paused||!state.config||!['edit','build'].includes(state.phase)||$('#dialog').open||!!drag;
 const inStep=state.phase==='build'&&!state.completed;
 const result=gestures.update(landmarks,{worldLandmarks:tracking.worldLandmarks,handedness:tracking.handedness,gestureCategories:tracking.gestures,mode:state.mode,...state.pose,mirror:true,now:time,aspect:(video.videoWidth||640)/(video.videoHeight||480),blocked,allowZoom:!!state.config,minZoom:.6,maxZoom:1.6,allowNext:inStep,allowPrevious:inStep&&state.step>0,allowQuestion:inStep});
 if(result.action==='previous'){targetDwell.reset();cursor.hidden=true;moveStep(-1);return;}
 if(result.action==='next'){targetDwell.reset();cursor.hidden=true;moveStep(1);return;}
 if(result.action==='question')listenForStepQuestion({step:state.step+1,cancelSpeech:()=>{++voiceGeneration;speaking=false;window.speechSynthesis?.cancel();},startListening:startMic,isListening:()=>state.mic,showPrompt:text=>$('#feedback').textContent=text});
 const pointer=pointingHand(result,{mode:state.mode,blocked});
 if(result.pose){Object.assign(state.pose,result.pose);$('#explode').value=Math.round(state.pose.exploded*100);$('#explode-value').textContent=Math.round(state.pose.exploded*100)+'%';paint();}
 dock.updateGesture(result);let feedbackResult=result;
 if(state.phase==='edit'&&pointer){const tip=pointer.tip,x=1-tip.x,y=tip.y,target=model?.pick(x,y);cursor.hidden=false;cursor.style.left=x*100+'%';cursor.style.top=y*100+'%';
  const dwell=targetDwell.update(target,time);cursor.querySelector('span').textContent=target?`${GROUPS[target]} · ${Math.round(dwell.progress*100)}%`:'모델을 가리켜주세요';
  feedbackResult={...result,status:target?(dwell.latched?'selected':'pointing'):'no-zones',progress:dwell.progress};
  if(dwell.selectedId!==null){selectTarget(dwell.selectedId,'검지로 가리키기');feedbackResult.status='selected';}
 }else{cursor.hidden=true;if(blocked||state.mode==='control'||result.assemblyAction||result.hands.some(h=>h.pinching||h.nearPinch))targetDwell.reset();else targetDwell.update(null,time);}
 $('#hand-status').textContent=updateGestureMeter($('#gesture-feedback'),feedbackResult,{mode:state.mode,creative:true});
}
const service=new HandService(handsResult,(status,message)=>{updateDock();if(status==='loading')$('#hand-status').textContent='손 인식 모델을 준비하고 있어요…';if(status==='error')$('#hand-status').textContent=message||'손 인식을 준비하지 못했어요. 카메라를 껐다 다시 켜주세요.';});
async function cameraStart(){
 if(cameraPending)return;const generation=++cameraGeneration;cameraPending=true;$('#camera-toggle').disabled=true;$('#camera-state').textContent='연결 중';
 try{if(!navigator.mediaDevices?.getUserMedia)throw new Error('카메라를 사용할 수 없는 환경이에요. 보안 연결과 브라우저 지원을 확인해 주세요.');const next=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:960}},audio:false});if(generation!==cameraGeneration){next.getTracks().forEach(t=>t.stop());return;}stream=next;const v=$('#video');v.srcObject=stream;await v.play();v.hidden=false;$('#hand-overlay').hidden=false;$('#camera-placeholder').hidden=true;$('#camera-state').textContent='카메라 켜짐';$('#camera-toggle').textContent='카메라 끄기';await service.start(v);}
 catch(error){if(generation===cameraGeneration){cameraStop();say(error.name==='NotAllowedError'?'카메라 권한을 허용하거나 화면 조작으로 진행해 주세요.':error.message||'카메라를 시작하지 못했어요.');}}
 finally{if(generation===cameraGeneration){cameraPending=false;$('#camera-toggle').disabled=false;updateDock();}}
}
function cameraStop(){++cameraGeneration;cameraPending=false;service.stop();stream?.getTracks().forEach(t=>t.stop());stream=null;$('#video').srcObject=null;$('#video').hidden=true;$('#hand-overlay').hidden=true;$('#camera-placeholder').hidden=false;$('#camera-state').textContent='카메라 꺼짐';$('#camera-toggle').textContent='카메라 켜기';$('#camera-toggle').disabled=false;$('#model-cursor').hidden=true;gestures.reset();targetDwell.reset();updateDock();$('#hand-status').textContent='카메라를 껐어요. 현재 배율은 유지해요.';$('#gesture-feedback progress')?.setAttribute('hidden','');}
function startMic(){
 if(state.mic)return;
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;if(!Speech){say('이 브라우저에서는 음성 입력을 사용할 수 없어요. ‘글로 질문하기’를 열어 입력하세요.');return;}
 state.mic=true;$('#mic-toggle').textContent='음성 끄기';$('#mic-toggle').setAttribute('aria-pressed','true');updateDock();
 const begin=()=>{if(!state.mic||document.hidden||recognition)return;const rec=recognition=new Speech();rec.lang='ko-KR';rec.continuous=true;rec.interimResults=true;
  rec.onstart=()=>$('#speech-status').textContent='계속 듣고 있어요';rec.onresult=e=>{if(speaking)return;for(let i=e.resultIndex;i<e.results.length;i++){const r=e.results[i];if(r.isFinal)command(r[0].transcript,true);else $('#heard').textContent=r[0].transcript;}};
  rec.onerror=e=>{if(['not-allowed','service-not-allowed','network','audio-capture'].includes(e.error)){stopMic();say('음성 입력이 멈췄어요. 마이크 권한과 인터넷을 확인한 뒤 다시 켜거나 글로 질문하세요.');}};
  rec.onend=()=>{if(recognition===rec)recognition=null;if(state.mic&&!document.hidden)restartTimer=setTimeout(begin,600);};try{rec.start();}catch{stopMic();say('음성을 시작하지 못했어요. 입력창으로 진행해 주세요.');}
 };begin();
}
function stopMic(){state.mic=false;clearTimeout(restartTimer);if(recognition){recognition.onend=null;recognition.abort();recognition=null;}$('#speech-status').textContent='음성 꺼짐';$('#mic-toggle').textContent='음성 켜기';$('#mic-toggle').setAttribute('aria-pressed','false');updateDock();}
$('#confirm-stock').onclick=confirmStock;$('#edit-stock').onclick=editStock;$('#recommend').onclick=recommend;$('#demo-stock').onclick=()=>{state.inventory={...INITIAL_STOCK};stockView();say('예시 수량을 채웠어요. 실제로 가진 블록 수에 맞게 수정하세요.');};
$('#stock-list').addEventListener('input',e=>{if(e.target.matches('[data-stock]')&&e.target.validity.valid&&e.target.value!==''){state.inventory[e.target.dataset.stock]=Number(e.target.value);stockTotal();}});
document.addEventListener('click',e=>{const el=e.target.closest('button');if(!el||el.disabled)return;if(el.dataset.alternative!==undefined){previewAlternative(Number(el.dataset.alternative));return;}if(el.dataset.choose)choose(el.dataset.choose);if(el.dataset.part)selectTarget(el.dataset.part);if(el.dataset.edit)modify(el.dataset.edit,el.dataset.target);if(el.dataset.view)setView(el.dataset.view);if(el.id==='apply-change')applyChange();if(el.id==='cancel-change')cancel();});
$('#other-candidates').onclick=()=>{if(state.phase==='build'){say('먼저 전체 모델로 돌아간 뒤 다른 작품을 선택해 주세요.');return;}recommend();};
$('#undo').onclick=undo;$('#start-build').onclick=startBuild;$('#previous').onclick=()=>moveStep(-1);$('#next').onclick=()=>moveStep(1);$('#return-design').onclick=()=>{state.phase='edit';state.completed=false;state.mode='control';state.pose.exploded=0;update();say('전체 모델로 돌아왔어요. 원하는 부분을 바꿀 수 있어요.');};
$('#reset-view').onclick=()=>{state.pose=defaultPose();gestures.reset();targetDwell.reset();update();};$('#explode').oninput=e=>{state.pose.exploded=Number(e.target.value)/100;if(state.pose.exploded&&state.pose.view==='top')state.pose.view='free';update();};$('#collapse').onclick=()=>{state.pose.exploded=0;update();};$('#zoom-in').onclick=()=>{state.pose.zoom=clamp(state.pose.zoom+.1,.6,1.6);paint();};$('#zoom-out').onclick=()=>{state.pose.zoom=clamp(state.pose.zoom-.1,.6,1.6);paint();};
$('#camera-toggle').onclick=()=>stream?cameraStop():cameraStart();$('#toggle-control').onclick=()=>setMode(state.mode==='control'?'assembly':'control');$('#mic-toggle').onclick=()=>state.mic?stopMic():startMic();$('#sound').onchange=e=>{state.sound=e.target.checked;if(!state.sound){++voiceGeneration;speechSynthesis?.cancel();speaking=false;}};$('#command-form').onsubmit=e=>{e.preventDefault();command($('#command').value);$('#command').value='';};
const canvas=$('#creative-model');canvas.addEventListener('pointerdown',e=>{if(state.paused||!state.config||e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,angle:state.pose.angle,pitch:state.pose.pitch,moved:false};canvas.setPointerCapture(e.pointerId);gestures.reset();targetDwell.reset();});
canvas.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>5)drag.moved=true;if(drag.moved){state.pose.angle=drag.angle+dx*.012;state.pose.pitch=clamp(drag.pitch+dy*.009,-1.45,1.48);state.pose.view='free';paint();}});
canvas.addEventListener('pointerup',e=>{if(!drag)return;const click=!drag.moved;drag=null;if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);if(click&&state.phase==='edit'){const r=canvas.getBoundingClientRect(),target=model?.pick((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);if(target)selectTarget(target);}update();});canvas.addEventListener('pointercancel',()=>drag=null);
canvas.addEventListener('keydown',e=>{if(state.paused)return;if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();state.pose.view='free';state.pose.angle+=e.key==='ArrowLeft'?-.12:e.key==='ArrowRight'?.12:0;state.pose.pitch=clamp(state.pose.pitch+(e.key==='ArrowUp'?.08:e.key==='ArrowDown'?-.08:0),-1.45,1.48);update();});
$('#scope').onclick=()=>{$('#dialog-title').textContent='내 블록으로 자유 창작';$('#dialog-body').innerHTML='<ol><li>실제로 보유한 부품 수량을 직접 확인해요.</li><li>자동차 후보를 골라 손동작으로 돌려봐요.</li><li>검지를 카메라에 보여 모델 위 커서로 부분을 가리키고 “여기를 더 길게 해줘”라고 말해요. 음성과 가리키기는 어느 순서로 해도 돼요.</li><li>변경 전후와 부품 차이를 확인한 뒤 “적용해”라고 말해요.</li><li>“조립 시작”으로 단계별 연결 안내를 따라가요. 조립 중에는 “모델 돌릴게”로 회전을 켜고 “조립할게”로 잠가요.</li></ol><p>손가락은 화면의 3D 부분을 지정하는 커서로 사용해요. 카메라가 실물 부품을 자동 식별하지 않아요. 조립안은 미리 작성한 자동차와 길이·지붕 조합이며, 임의의 AI 생성이나 실물 조립 검증 결과가 아닙니다. 부품 규격과 연결은 실물로 확인해 주세요.</p><p>카메라 영상·진행 기록은 서버에 저장하지 않아요. 음성은 브라우저 제공 인식 서비스를 사용해요. 인식이 어려우면 버튼과 입력창으로 같은 기능을 사용할 수 있어요.</p>';$('#dialog').showModal();gestures.reset();targetDwell.reset();};$('#close-dialog').onclick=()=>$('#dialog').close();
document.addEventListener('visibilitychange',()=>{gestures.reset();targetDwell.reset();$('#model-cursor').hidden=true;if(document.hidden){clearTimeout(restartTimer);if(recognition){recognition.onend=null;recognition.abort();recognition=null;}speechSynthesis?.cancel();speaking=false;}else if(state.mic){state.mic=false;startMic();}});
window.addEventListener('pagehide',()=>{cameraStop();stopMic();service.dispose();candidateModels.forEach(m=>m.dispose());model?.dispose();speechSynthesis?.cancel();});
stockView();phases();updateDock();
