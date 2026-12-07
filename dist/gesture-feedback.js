export function gestureFeedback(result,{mode='assembly',creative=false}={}){
 if(result.calibration)return {text:result.calibration.message,progress:result.calibration.progress,active:result.status==='calibrated'};
 const hands=result.hands||[];
 const messages={
  paused:'입력을 멈췄어요. “계속할게”라고 말하면 다시 시작해요.',
  'previous-pending':'엄지만 아래로 내리고 잠깐 유지하세요. 진행 표시가 차면 이전 단계로 돌아가요.',
  'previous-gesture':'이전 단계로 돌아왔어요. 손을 편 뒤 다시 동작해 주세요.',
  'next-pending':'엄지만 위로 세우고 잠깐 유지하세요. 진행 표시가 차면 다음 단계로 이동해요.',
  'next-gesture':'다음 단계로 이동했어요. 손을 편 뒤 다시 동작해 주세요.',
  'question-pending':'검지를 물음표처럼 살짝 굽힌 채 잠깐 유지하면 질문할 수 있어요.',
  'question-gesture':'현재 단계의 질문을 위해 음성 입력을 요청했어요. 마이크 상태를 확인해 주세요.',
  'action-release':'같은 동작은 한 번만 실행돼요. 손을 약 0.3초 편 뒤 다시 해 주세요.',
  'too-small':'손이 작게 보여요. 카메라에 조금 더 가까이 가져와 주세요.',
  'too-close':'손이 너무 가까워요. 손 전체가 보이도록 조금 뒤로 옮겨 주세요.',
  edge:'손끝이나 손목이 화면 가장자리에 있어요. 가운데로 옮겨 주세요.',
  uncertain:'손 모양이 불분명해요. 손 전체가 보이도록 다시 보여 주세요.',
  stale:'영상 처리가 늦어져 조작을 멈췄어요. 잠시 손을 고정해 주세요.',
  'pinch-depth':'손끝 위치를 확인하기 어려워요. 손의 각도를 바꾸거나 ‘손끝 인식 맞추기’를 사용해 주세요.',
  'release-required':'양손 조작을 멈췄어요. 손끝을 모두 뗀 뒤 다시 집어 주세요.',
  lost:'손이 보이지 않아요. 손바닥과 손끝이 모두 보이게 비춰 주세요.',
  'pinch-start':'엄지와 검지 끝을 맞댄 채 잠깐 기다리세요.',
  rotate:'모델을 돌릴 준비가 됐어요. 손을 움직여 보세요. 손끝을 떼면 멈춰요.',
  explode:'양손을 인식했어요. 손을 벌리면 부품이 펼쳐지고, 모으면 다시 모여요.',
  pointing:'가리킨 곳을 확인 중이에요. 원이 찰 때까지 유지하세요.',
  selected:'부품을 선택했어요. 다른 부품을 고르려면 손을 옮기세요.',
  'point-outside':'검지 끝을 등록한 부품 자리 안으로 옮겨주세요.',
  'no-zones':creative?'검지 끝으로 3D 모델의 부분을 가리켜주세요.':'부품은 화면에서 골라도 좋아요. 모델을 돌리려면 ‘회전 잠금 해제’를 눌러 주세요.',
  'many-pointers':'한 손의 검지로 가리키세요. 다른 손은 내려 주세요.'
 };
 let text=messages[result.status];
 if(!text&&mode==='control')text=hands.some(h=>h.nearPinch)?'엄지와 검지 끝을 맞대 주세요. 이미 맞댔다면 ‘손끝 인식 맞추기’를 열어 주세요.':'엄지와 검지 끝을 맞대고 움직여주세요. 다른 손가락은 편하게 두세요.';
 if(!text)text=hands.some(h=>h.pinching)?'회전이 잠겨 있어요. ‘회전 잠금 해제’를 누르면 손으로 돌릴 수 있어요.':'지금은 조립 상태예요. 모델을 돌리려면 ‘회전 잠금 해제’를 눌러 주세요.';
 const progress=result.status==='pinch-start'?result.activation:result.status==='pointing'||result.status==='next-pending'||result.status==='previous-pending'||result.status==='question-pending'?result.progress:null;
 return {text,progress,active:['rotate','explode','selected','previous-gesture','next-gesture','question-gesture'].includes(result.status)};
}
export function updateGestureMeter(element,result,options){
 const feedback=gestureFeedback(result,options);element.dataset.active=String(feedback.active);
 let meter=element.querySelector('progress');
 if(!meter){meter=document.createElement('progress');meter.className='gesture-progress';meter.max=1;meter.setAttribute('aria-label','동작 확인 진행도');element.append(meter);}
 meter.hidden=feedback.progress===null;meter.value=feedback.progress||0;
 return feedback.text;
}
