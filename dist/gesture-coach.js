const thumb='M9 28H19L29 16L31 5Q39 3 39 13L36 23H51Q58 23 55 32L49 51Q48 55 42 55H19L9 52ZM19 28V54';
const pinch='M5 32L19 16Q23 12 28 12H42Q48 12 51 17L57 27Q59 34 52 34L43 23H31L26 31H37L46 36L52 34Q57 36 54 42L43 50H30L24 55H13L5 48ZM26 31L20 37';
const corner='M4 31L35 4Q42 10 31 21V26H55Q64 26 64 32Q64 38 56 38H41L36 57H15L4 51Z';
const palm='V27Q28 20 36 25L38 28Q43 23 47 30Q55 27 55 36V42L48 56H25L9 36Q7 28 14 29L20 34Z';
const point='M20 34V9Q20 1 28 9V32'+palm;
const victory='M20 34L12 11Q11 4 19 6L28 25L35 6Q42 1 43 10L37 28Q44 22 47 30Q55 27 55 36V42L48 56H25L9 36Q7 28 14 29L20 34ZM37 28L35 36M47 30L45 38';
export function handArt(key){
 const path=(d,tr='')=>'<path d="'+d+'" transform="'+tr+'"/>';
 const pair=['zoom','shrink','split','join'].includes(key);
 let art;
 if(key==='zoom'||key==='shrink'){
  art=path(corner,'translate(3 42)')+path(corner,'translate(141 62) rotate(180)');
  const arrow='M46 20H20V45M20 20L48 48';
  art+='<g fill="none" stroke-width="3" opacity=".65">'+path(arrow,key==='zoom'?'':'translate(68 68) rotate(180)')+path(arrow,key==='zoom'?'translate(144 104) rotate(180)':'translate(76 36)')+'</g>';
 }else if(pair){
  art=path(pinch,'translate(1 23)')+path(pinch,'translate(143 23) scale(-1 1)')+path(key==='split'?'M84 52H60M66 46L60 52L66 58M78 46L84 52L78 58':'M58 52H86M60 46L67 52L60 58M84 46L77 52L84 58');
 }else art=path(({next:thumb,prev:thumb,turn:pinch,ask:victory,point})[key],key==='prev'?'translate(64 60) rotate(180)':'');
 return '<svg aria-hidden="true" viewBox="'+(pair?'0 0 144 104':'0 0 64 62')+'" fill="white" stroke="#075dd4" stroke-width="'+(pair?4:3.3)+'" stroke-linejoin="round" stroke-linecap="round">'+art+'</svg>';
}
const tips=[
 ['prev',/이전|뒤로|전단계|되돌/,'이전 단계','엄지를 아래로 내려 주세요','잠시 유지하면 한 단계 뒤로 돌아가요.'],
 ['next',/다음|넘기|넘겨|넘어/,'다음 단계','엄지를 위로 세워 주세요','진행 막대가 차면 다음 단계로 넘어가요.'],
 ['shrink',/축소|줄이|줄여|작게/,'축소','양손을 대각선으로 모아 주세요','엄지와 검지로 만든 네모를 좁히면 모델이 작아져요.'],
 ['zoom',/확대|키우|키워|크게|줌/,'확대','두 손을 대각선으로 벌려 주세요','양손의 엄지와 검지로 네모를 만든 뒤 벌리면 모델이 커져요.'],
 ['join',/결합|합치|합쳐|모으/,'다시 모으기','양손으로 집은 채 손을 모아 주세요','양쪽 엄지와 검지를 각각 맞대고 모으면 부품이 다시 합쳐져요.'],
 ['split',/분해|펼치|분리|벌리/,'분해','양손으로 집은 채 벌려 주세요','양쪽 엄지와 검지를 각각 맞대고 벌리면 부품이 펼쳐져요.'],
 ['turn',/회전|돌리|돌려|돌아/,'회전','엄지와 검지를 맞대고 움직여 주세요','회전 잠금을 풀고 손을 움직이면 모델이 돌아가요.'],
 ['ask',/질문|마이크|물어|음성/,'음성 질문','검지와 중지로 V를 만들어 주세요','잠시 유지한 뒤 마이크가 켜지면 질문하세요.'],
 ['point',/가리|선택|지목|포인팅/,'부품 선택','한 손의 검지로 가리켜 주세요','회전을 잠그고 등록한 부품 자리나 모델의 부품을 가리켜요.']
];
let card,timer;
export function gestureQuestion(text,say){
 const t=text.replace(/[\s?.!？]/g,'');
 const dismiss=()=>{clearTimeout(timer);card?.remove();card=null};
 const closing=card&&/^(닫기|닫아줘|그만|취소|가이드닫기)$/.test(t);
 dismiss();
 if(closing)return true;
 const explicit=/제스처|제스쳐|손동작|손모양|손짓|조작법/.test(t);
 if(!explicit&&!/어떻|어떡|어떤손|무슨손|어떤동작|무슨동작|어떡해야|어케|어찌|방법|하는법|하려면|시키려면|할수있|알려줘|하나요/.test(t))return false;
 if(document.querySelector('dialog[open]'))return false;
 const tip=tips.find(([,re])=>re.test(t));
 if(!tip){
  if(!explicit)return false;
  document.querySelector('.bm-center>button')?.click();return true;
 }
 const [key,,title,action,detail]=tip;
 card=document.createElement('aside');card.className='gesture-tip';card.setAttribute('role','status');
 card.innerHTML='<button type="button" aria-label="동작 안내 닫기">×</button><strong>'+title+' 제스처</strong>'+handArt(key)+'<b>'+action+'</b><span>'+detail+'</span><i></i>';
 card.querySelector('button').onclick=dismiss;
 document.body.append(card);
 timer=setTimeout(dismiss,8500);
 say(action+'. '+detail);
 return true;
}
