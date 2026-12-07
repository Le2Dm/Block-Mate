const $=selector=>document.querySelector(selector);
function disclosure(label,className){
 const el=document.createElement('details');el.className=className;
 const summary=document.createElement('summary');summary.textContent=label;el.append(summary);return el;
}
// Move the existing controls so their listeners, IDs and state remain intact.
export function organizeGuideLayout({library=false,hasSet=false}={}){
 document.body.classList.add('focused-guide');
 const layout=$(library?'.generic-layout':'.workspace');
 const model=$(library?'.generic-model':'.model-panel');
 const side=document.createElement('aside');side.className='guide-side';
 const steps=library?$('.generic-steps'):document.createElement('section');
 if(!library){steps.className='panel guide-step-panel';steps.append($('.step-content'));}
 side.append(steps);layout.append(side);layout.prepend(model);
 const tools=disclosure('시점 · 분해도'+(hasSet?' · 설명서':''),'guide-model-tools');
 for(const selector of ['.view-tabs','.explode-control',...(hasSet?['.guide-display-tabs']:[])]){const node=model.querySelector(selector);if(node)tools.append(node);}
 model.append(tools);
 if(library){
  const more=disclosure('전체 부품 · 완성 모습 · 설명서','guide-step-more');
  for(const selector of ['.generic-complete','.generic-steps .fine-print','#official-instructions','.generic-inventory']){const node=$(selector);if(node)more.append(node);}
  steps.append(more);
  const camera=$('.generic-camera');camera.id='guide-camera-tools';camera.classList.add('guide-camera-tools');camera.querySelector('summary').textContent='카메라 · 부품 확인';
  camera.querySelector('.panel').append($('#part-scanner'));
  side.append($('.generic-assistant'),camera);
 }else{
  const content=$('.step-content'),description=$('#step-description');
  if(hasSet){description.after($('#required-parts'));const picker=document.createElement('div');picker.className='guide-step-picker';picker.append($('#step-picker'));content.prepend(picker);}
  const more=disclosure('조립 팁 · 확인 과정','guide-step-more');
  for(const selector of ['#step-why','#step-flow','.completion-note']){const node=$(selector);if(node)more.append(node);}
  content.append(more);
  const camera=disclosure('카메라 · 부품 확인','guide-camera-tools');camera.id='guide-camera-tools';camera.append($('.camera-panel'));
  side.append($('.assistant'),camera);
  if(hasSet){const source=disclosure('설명서 정보','guide-source-tools');source.append($('#registered-set'));side.append(source);}
  const usage=$('.usage-details');if(usage)side.append(usage);
 }
 const sideTitle=document.createElement('span');sideTitle.className='sr-only';sideTitle.textContent='현재 조립 단계와 질문';side.prepend(sideTitle);
 fitGuideViewport({layout,model,side,steps,library});
}
export function revealGuideCamera({expanded=null}={}){
 const preview=$('#guide-camera-preview');if(!preview)return;
 document.body.dataset.guidePane='model';document.querySelectorAll('[data-guide-pane-target]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.guidePaneTarget==='model')));
 if(expanded!==null){preview.classList.toggle('expanded',expanded);const button=preview.querySelector('[data-camera-expand]');button.textContent=expanded?'작게':'크게';button.setAttribute('aria-expanded',String(expanded));if(expanded)document.querySelectorAll('dialog.guide-dialog[open]').forEach(dialog=>dialog.close());}
}
export function openGuideCameraTools(){revealGuideCamera();const details=$('#guide-camera-tools');if(details)details.open=true;}
function inlineGuideCamera(model,library){
 const stage=$(library?'.generic-video':'.camera-stage'),modelStage=model.querySelector(library?'.generic-stage':'.model-stage');if(!stage||!modelStage)return;
 const preview=document.createElement('aside');preview.id='guide-camera-preview';preview.className='guide-camera-preview';preview.setAttribute('aria-label','가이드 안의 실시간 카메라');
 const heading=document.createElement('div');heading.className='guide-camera-heading';const title=document.createElement('strong');title.textContent='내 카메라';const expand=document.createElement('button');expand.type='button';expand.dataset.cameraExpand='';expand.textContent='크게';expand.setAttribute('aria-label','카메라 화면 크기 변경');expand.setAttribute('aria-expanded','false');expand.onclick=()=>revealGuideCamera({expanded:!preview.classList.contains('expanded')});heading.append(title,expand);
 const placeholder=document.createElement('div');placeholder.className='guide-camera-empty';placeholder.textContent='카메라를 켜면 손이 여기에 보여요.';stage.append(placeholder);
 const controls=document.createElement('div');controls.className='guide-camera-actions';controls.append($('#camera-toggle'));preview.append(heading,stage,controls);modelStage.append(preview);
 const video=$('#video'),sync=()=>{const active=!!video.srcObject&&!video.hidden;preview.dataset.active=String(active);placeholder.hidden=active;};
 new MutationObserver(sync).observe(video,{attributes:true,attributeFilter:['hidden','src']});for(const event of ['loadedmetadata','playing','emptied','ended'])video.addEventListener(event,sync);sync();
 new ResizeObserver(()=>{if(!library)window.dispatchEvent(new Event('resize'));}).observe(stage);
 const details=$('#guide-camera-tools');details.querySelector(':scope > summary').textContent='카메라 설정 · 부품 확인';
 const note=document.createElement('p');note.className='guide-camera-note';note.textContent='실시간 영상은 연결 구조 가이드 안에서 계속 볼 수 있어요.';const panel=details.querySelector('.camera-panel,.panel');panel?.prepend(note);
}


function guideDialog(details){
 if(!details||details.dataset.guideDialog)return;details.dataset.guideDialog='true';
 const summary=details.querySelector(':scope > summary'),label=summary.textContent.trim(),dialog=document.createElement('dialog');dialog.className='guide-dialog';dialog.setAttribute('aria-label',label);
 const header=document.createElement('div');header.className='guide-dialog-heading';const title=document.createElement('h2');title.textContent=label;const close=document.createElement('button');close.type='button';close.className='secondary';close.textContent='닫기';close.onclick=()=>dialog.close();header.append(title,close);
 const body=document.createElement('div');body.className='guide-dialog-body';for(const node of [...details.childNodes])if(node!==summary)body.append(node);dialog.append(header,body);details.append(dialog);
 details.addEventListener('toggle',()=>{if(details.open&&!dialog.open)dialog.showModal();else if(!details.open&&dialog.open)dialog.close();});
 dialog.addEventListener('close',()=>{details.open=false;});dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});
}
function fitGuideViewport({layout,model,side,steps,library}){
 document.body.classList.add('fit-guide');if(library)document.querySelector('#step-picker').setAttribute('aria-label','조립 단계 선택');document.body.dataset.guidePane='model';
 const main=document.querySelector('main'),assistant=side.querySelector('.assistant');main.append(assistant);
 const toolrow=document.createElement('div');toolrow.className='guide-tool-row';
 for(const selector of ['.guide-model-tools','.guide-step-more','.guide-camera-tools','.guide-source-tools','.usage-details','.generic-source']){const node=document.querySelector(selector);if(node)toolrow.append(node);}
 model.append(toolrow);
 inlineGuideCamera(model,library);
 const live=document.createElement('div');live.className='guide-live-status';live.setAttribute('aria-live','off');const liveText=document.createElement('span');liveText.textContent='엄지 올리기: 다음 단계 · 검지 굽히기: 음성 질문';const liveMeter=document.createElement('progress');liveMeter.max=1;liveMeter.hidden=true;liveMeter.setAttribute('aria-label','손동작 확인 진행도');live.append(liveText,liveMeter);model.insertBefore(live,toolrow);
 const source=document.querySelector(library?'#hand-status':'#gesture-state');if(source)new MutationObserver(()=>{const text=source.textContent.trim();if(text&&liveText.textContent!==text)liveText.textContent=text;const meter=source.parentElement.querySelector('progress');liveMeter.hidden=!meter||meter.hidden;liveMeter.value=meter?.value||0;}).observe(source.parentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['value','hidden']});
 const tabs=document.createElement('div');tabs.className='guide-mobile-tabs';tabs.setAttribute('role','group');tabs.setAttribute('aria-label','조립 화면 전환');
 for(const [id,label]of [['model','3D 모델'],['step','조립 단계']]){const button=document.createElement('button');button.type='button';button.textContent=label;button.dataset.guidePaneTarget=id;button.setAttribute('aria-pressed',String(id==='model'));button.onclick=()=>{document.body.dataset.guidePane=id;tabs.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));};tabs.append(button);}main.insertBefore(tabs,layout);
 for(const details of document.querySelectorAll('.guide-tool-row > details,.dock-settings,.assistant > .input-options'))guideDialog(details);
 const answer=document.querySelector('#feedback');if(answer){const trigger=document.createElement('button');trigger.type='button';trigger.className='guide-answer-more';trigger.textContent='답변 더보기';trigger.hidden=true;document.querySelector('.assistant-label').append(trigger);const dialog=document.createElement('dialog');dialog.className='guide-dialog';dialog.setAttribute('aria-label','현재 답변');const head=document.createElement('div');head.className='guide-dialog-heading';const title=document.createElement('h2');title.textContent='현재 답변';const close=document.createElement('button');close.type='button';close.textContent='닫기';close.onclick=()=>dialog.close();head.append(title,close);const text=document.createElement('p');text.className='guide-dialog-body';dialog.append(head,text);document.body.append(dialog);trigger.onclick=()=>{text.textContent=answer.textContent;dialog.showModal();};const check=()=>{trigger.hidden=answer.scrollHeight<=answer.clientHeight+1;};new MutationObserver(check).observe(answer,{childList:true,subtree:true,characterData:true});new ResizeObserver(check).observe(answer);}
 const parts=document.querySelector(library?'#step-parts':'#required-part-list');
 if(parts&&(library||!document.querySelector('#required-parts')?.hidden)){let page=0,key='',scheduled=false;const pager=document.createElement('div');pager.className='guide-parts-pager';const prev=document.createElement('button'),next=document.createElement('button'),count=document.createElement('span');prev.type=next.type='button';prev.textContent='앞 부품';next.textContent='다음 부품';prev.className=next.className='quiet';count.setAttribute('aria-live','polite');pager.append(prev,count,next);parts.after(pager);
  const holder=parts.parentElement,anchor=document.createComment('part list position');parts.before(anchor);const partDialog=document.createElement('dialog');partDialog.className='guide-dialog guide-parts-dialog';partDialog.setAttribute('aria-label','이번 단계의 부품');const ph=document.createElement('div');ph.className='guide-dialog-heading';const pt=document.createElement('h2');pt.textContent='이번 단계의 부품';const pc=document.createElement('button');pc.type='button';pc.textContent='닫기';pc.onclick=()=>partDialog.close();ph.append(pt,pc);const pb=document.createElement('div');pb.className='guide-dialog-body';partDialog.append(ph,pb);document.body.append(partDialog);const partButton=document.createElement('button');partButton.type='button';partButton.className='secondary guide-parts-open';partButton.textContent='필요한 부품 보기';if(library)parts.before(partButton);else holder.before(partButton);partButton.onclick=()=>{pb.append(parts,pager);partDialog.showModal();refresh();};partDialog.addEventListener('close',()=>{anchor.after(parts);parts.after(pager);refresh();});
  const refresh=()=>{scheduled=false;document.body.classList.toggle('compact-step',layout.clientHeight<440);const current=document.querySelector('#step-title')?.textContent;if(current!==key){key=current;page=0;}const items=[...parts.children],size=layout.clientHeight>=560?4:2,pages=Math.max(1,Math.ceil(items.length/size));page=Math.min(page,pages-1);items.forEach((item,index)=>item.hidden=index<page*size||index>=(page+1)*size);pager.hidden=pages<=1;prev.disabled=page===0;next.disabled=page===pages-1;count.textContent=`${page+1} / ${pages}`;};
  const queue=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(refresh);}};prev.onclick=()=>{page--;refresh();};next.onclick=()=>{page++;refresh();};new MutationObserver(queue).observe(parts,{childList:true});new ResizeObserver(queue).observe(layout);refresh();
 }
}
