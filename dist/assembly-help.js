import {handArt} from './gesture-coach.js';
import {gestureFeedback} from './gesture-feedback.js?v=12';

const actions = [
 ['next','다음 단계','엄지를 위로 세우고 막대가 찰 때까지 기다려요.'],
 ['prev','이전 단계','엄지를 아래로 내리고 잠시 유지해요.'],
 ['turn','모델 회전','엄지와 검지를 맞댄 채 손을 움직여요.'],
 ['zoom','확대 · 축소','양손의 엄지와 검지로 네모를 만들고 벌리거나 모아요.'],
 ['split','분해 · 결합','양손 모두 엄지와 검지를 맞대고 벌리거나 모아요.'],
 ['ask','음성 질문','한 손으로 V를 유지한 뒤 마이크가 켜지면 질문해요.'],
 ['point','부품 선택','회전을 잠그고 검지로 등록한 부품 자리나 모델의 부품을 가리켜요.']
];
const labels={'next-pending':'다음 단계','previous-pending':'이전 단계','question-pending':'음성 질문','pinch-start':'회전 준비','frame-pending':'확대 준비',pointing:'부품 선택',rotate:'모델 회전',explode:'분해 · 결합','frame-zoom':'확대 · 축소',selected:'부품 선택 완료','next-gesture':'다음 단계로 이동','previous-gesture':'이전 단계로 이동','question-gesture':'음성 입력 요청'};
let handle;
export function reportHands(result,count,state,reset,startMic){
 return handle?.(result,count,state,reset,startMic);
}
export function installHelp({stage,side,footer}){
 const $=s=>document.querySelector(s);
 const bar=$('.scene-current-parts'), reopen=$('.scene-parts-reopen');
 stage.append(side);
 side.querySelector('.scene-step-heading').after(bar);
 side.classList.remove('collapsed');
 side.querySelector('.scene-step-heading button').hidden=true;
 const center=document.createElement('div');
 center.className='bm-center';
 center.innerHTML='<div><strong>손동작으로 조립하기</strong><p>카메라를 켜고 엄지를 올리면 다음 단계로 이동해요.</p><progress max="1" hidden></progress></div><section hidden><button>음성으로 진행</button></section><button>손동작 가이드</button>';
 footer.querySelector('#next').before(center);
 const [label,copy,meter,choices,guide]=center.querySelectorAll('strong,p,progress,section,:scope > button');
 const badge=$('.guide-camera-heading strong');
 const dialog=document.createElement('dialog');
 dialog.className='bm-help';
 dialog.setAttribute('aria-label','손동작 가이드');
 dialog.innerHTML='<h2>손동작으로 조립해요</h2>'+actions.map(([icon,title,body])=>'<div><b aria-hidden="true">'+handArt(icon)+'</b><span><strong>'+title+'</strong>'+body+'</span></div>').join('')+'<p role="status">엄지를 올려 연습해 보세요. 조립 단계는 그대로 유지돼요.</p><footer><button>카메라 켜기</button><button>조립 시작</button></footer>';
 document.body.append(dialog);
 const [camera,done]=dialog.querySelectorAll('button');
 const practice=dialog.querySelector('p');
 let missingSince=null,recoveredUntil=0;
 let pending="",misses=[];
 let retry,voice,failedAt=0,hold=0,practiceDone=false,release=false;
 const active=()=>!!$('#video').srcObject;
 function show(){
  practiceDone=false;
  practice.textContent='엄지를 올려 연습해 보세요. 조립 단계는 그대로 유지돼요.';
  camera.hidden=active();
  dialog.showModal();
 }
 guide.onclick=show;
 camera.onclick=async()=>{
  $('#camera-toggle').click();
  practice.textContent='카메라 권한을 확인해 주세요. 연결되면 엄지를 올려 보세요.';
 };
 done.onclick=()=>dialog.close();
 dialog.onclose=()=>{
  try{localStorage.setItem('bm-guide-seen-1','yes')}catch{}
  done.textContent='닫기';
  release=practiceDone;
  retry?.();
 };
 try{if(!localStorage.getItem('bm-guide-seen-1'))show()}catch{}
 const [speak]=choices.children;
 function clear(){
  missingSince=null;recoveredUntil=0;failedAt=hold=0;pending='';misses=[];choices.hidden=meter.hidden=true;
  label.textContent='손동작으로 조립하기';copy.textContent='카메라를 켜고 엄지를 올리면 다음 단계로 이동해요.';
  badge.textContent='내 카메라';badge.style.color='';
 }
 speak.onclick=()=>{voice?.();choices.hidden=true;copy.textContent='마이크 상태를 확인한 뒤 “다음 단계” 또는 “이전 단계”라고 말해 보세요.'};
 new MutationObserver(()=>{if(!active()){clear();camera.hidden=false;release=false}}).observe($('#video'),{attributes:true,attributeFilter:['hidden']});
 handle=(r,count,state,reset,startMic)=>{
  retry=reset;voice=()=>{if(!state.mic)startMic()};
  const now=performance.now(),s=r.status,f=gestureFeedback(r,{mode:state.mode});
  if(dialog.open){
   camera.hidden=true;
   if(r.action==='next')practiceDone=true;
   practice.textContent=practiceDone?'✓ 성공했어요! 실제 조립에서는 다음 단계로 넘어가요.':s==='next-pending'?'엄지 유지 중 '+Math.round((f.progress||0)*100)+'%':count?'엄지만 위로 세우고 잠시 유지해 보세요.':'손 전체를 카메라에 보여 주세요.';
   return true;
  }
  if(release){
   if(s==='next-pending'||r.action==='next'){copy.textContent='손을 한 번 펴고 시작해 주세요.';return true}
   release=false;
  }
  badge.textContent=count?'● 손 감지':'손 찾는 중';
  badge.style.color=count?'#007448':'#754600';
  if(state.paused){clear();label.textContent='입력 일시 정지';copy.textContent='설정에서 입력을 다시 시작해 주세요.';return}
  const error=['lost','edge','too-small','too-close','uncertain','stale','pinch-depth','many-commands','point-outside','many-pointers'].includes(s);
  if(s==='lost'){
   missingSince??=now;
   recoveredUntil=0;
   pending='';
  }else if(missingSince!==null && count && !error && s!=='paused'){
   if(now-missingSince>=450){
    misses=[];pending='';hold=0;recoveredUntil=now+1800;
   }
   missingSince=null;
  }
  if(error||r.action||f.active||f.progress!=null)recoveredUntil=0;
  if(error){failedAt||=now}else failedAt=0;
  if(!error && s?.endsWith?.('-pending'))pending=s;
  else if(pending && !r.action && !f.active){
   misses=misses.filter(t=>now-t<9000);
   misses.push(now);pending='';
  }
  if(r.action||f.active){pending='';misses=[]}
  misses=misses.filter(t=>now-t<9000);
  choices.hidden=(!error||now-failedAt<2400)&&misses.length<2;
  if(now<recoveredUntil){
   choices.hidden=meter.hidden=true;
   label.textContent='✓ 손이 다시 인식됐어요';
   copy.textContent='바로 손동작을 이어가세요.';
   return;
  }
  if(now<hold&&!r.action)return;
  meter.hidden=f.progress==null;meter.value=f.progress||0;
  label.textContent=(f.active?'✓ ':'')+(labels[s]|| (error?'손 인식을 확인해 주세요':'손동작 대기 중'));
  copy.textContent=misses.length>=2&&!error&&!pending?'동작이 끝까지 유지되지 않았어요. 진행 막대가 찰 때까지 유지해 주세요.':f.text;
  if(r.action){hold=now+1500;meter.hidden=true}
 };
}
