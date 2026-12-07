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
}
export function revealGuideCamera(){const details=$('#guide-camera-tools');if(details)details.open=true;}
