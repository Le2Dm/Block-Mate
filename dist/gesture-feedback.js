export function gestureFeedback(result,{mode='assembly',creative=false}={}){
 const hands=result.hands||[];
 const messages={
  paused:'입력이 잠시 멈춰 있어요. “계속할게”라고 말해주세요.',
  lost:'손바닥과 손끝이 카메라에 함께 보이도록 손을 보여주세요.',
  'pinch-start':'집기를 확인하고 있어요. 잠깐 유지해주세요.',
  rotate:'집기 인식됨 · 손을 움직이면 회전하고, 손끝을 떼면 멈춰요.',
  explode:'양손 집기 인식됨 · 두 손을 벌리거나 모아 분해도를 조절해요.',
  pointing:'가리키는 중 · 원이 채워질 때까지 잠깐 유지해주세요.',
  selected:'부품 선택 완료 · 손을 다른 곳으로 옮기면 다시 선택할 수 있어요.',
  'point-outside':'검지 끝을 등록한 부품 자리 안으로 옮겨주세요.',
  'no-zones':creative?'검지 끝으로 3D 모델의 부분을 가리켜주세요.':'먼저 “실제 부품 자리 등록”에서 가리킬 자리를 정해주세요.',
  'many-pointers':'검지는 한 손만 펴서 가리켜주세요.'
 };
 let text=messages[result.status];
 if(!text&&mode==='control')text=hands.some(h=>h.nearPinch)?'엄지와 검지 끝을 조금 더 가까이 붙여주세요.':'엄지와 검지 끝을 맞대고 움직여주세요. 다른 손가락은 편하게 두세요.';
 if(!text)text=hands.some(h=>h.pinching)?'지금은 회전 잠금 상태예요. “모델 돌릴게”로 전환해주세요.':'검지를 펴고 다른 손가락은 가볍게 구부려 가리켜주세요.';
 const progress=result.status==='pinch-start'?result.activation:result.status==='pointing'?result.progress:null;
 return {text,progress,active:['rotate','explode','selected'].includes(result.status)};
}
export function updateGestureMeter(element,result,options){
 const feedback=gestureFeedback(result,options);element.dataset.active=String(feedback.active);
 let meter=element.querySelector('progress');
 if(!meter){meter=document.createElement('progress');meter.className='gesture-progress';meter.max=1;meter.setAttribute('aria-label','동작 확인 진행도');element.append(meter);}
 meter.hidden=feedback.progress===null;meter.value=feedback.progress||0;
 return feedback.text;
}
