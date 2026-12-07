import {parseSetInput,IMPORT_ERRORS} from './set-import-core.js?v=3';
import {MODEL_CATALOG,prepareModel,assertSetMatch,officialInstructions,modelRoute} from './ldraw-core.js';
import {availableModels,resolveModel,saveModel,removeModel} from './model-store.js';
import {parseModel,disposeObject} from './ldraw-model.js?v=2';
const $=s=>document.querySelector(s),video=$('#qr-video');
const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
let stream=null,timer=null,generation=0,loading=false,lastInvalid='',lastInvalidAt=0,scanFrame=0;
function status(message,error=false){$('#scan-status').textContent=message;$('#scan-status').classList.toggle('error',error);}
function stop(){++generation;clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;video.hidden=true;$('#qr-placeholder').hidden=false;$('#scan-start').hidden=false;$('#scan-start').disabled=false;$('#scan-stop').hidden=true;loading=false;}
let currentSet=null,resultGeneration=0,libraryPromise;
async function refreshLibrary(){const models=await availableModels();$('#model-library-list').replaceChildren();for(const model of models){const b=document.createElement('button');b.type='button';b.textContent=`${model.number} · ${model.name}${model.local?' · 이 기기에 추가함':''}`;b.onclick=()=>accept(model.number);$('#model-library-list').append(b);}}
function renderResult(model){
 const known=!!model,number=currentSet;$('#set-result').hidden=false;$('#set-image').hidden=number!=='60482'||!known;$('#set-placeholder').hidden=number==='60482'&&known;$('#set-placeholder-number').textContent='세트 '+number;$('#set-badge').textContent=known?(model.steps===1?'3D 완성 모델':'단계별 3D 조립'):'새 세트 확인';$('#set-name').textContent=model?.name||`세트 ${number}`;$('#set-facts').textContent=number==='60482'?'60482 · 67개 부품 · 28단계':`${number}${model?.steps?' · '+model.steps+'단계':''}${model?.local||model?.text?' · 이 기기에 연결한 파일':''}`;
 $('#set-description').textContent=known?'3D 모델을 돌려 연결할 곳을 찾아보세요. 부품이 헷갈리면 가리키며 질문하세요.':'세트 번호를 확인했어요. 해당 세트의 3D 조립 파일을 연결하면 단계별로 살펴볼 수 있어요.';
 $('#start-set').hidden=!known;if(known)$('#start-set').href=modelRoute(model);else $('#start-set').removeAttribute('href');$('#official-set').href=officialInstructions(number);$('#model-import-tools').hidden=known&&!model.local&&!model.text;$('#remove-model').hidden=!model?.text;
}
async function accept(text){
 const result=parseSetInput(text);const token=++resultGeneration;$('#model-import-status').textContent='';
 if(!result.ok){currentSet=null;$('#set-result').hidden=true;status(IMPORT_ERRORS[result.reason],true);return false;}
 stop();currentSet=result.setNumber;$('#set-input').value=currentSet;status(`세트 ${currentSet}의 조립 파일을 확인하고 있어요.`);
 const model=await resolveModel(currentSet);if(token!==resultGeneration)return true;renderResult(model);
 status(model?'3D 조립을 시작할 준비가 됐어요. ‘이 세트 조립하기’를 누르세요.':'새 세트를 확인했어요. 아래에서 3D 조립 파일을 연결하세요.');
 if(model)$('#start-set').focus({preventScroll:true});else $('#choose-model').focus({preventScroll:true});return true;
}
async function importModel(files){
 if(!currentSet||!files.length)return;const target=currentSet,token=++resultGeneration,b=$('#choose-model');b.disabled=true;$('#model-import-status').classList.remove('error');$('#model-import-status').textContent='부품과 조립 단계를 확인하고 있어요. 잠시 기다리세요.';
 try{
  if([...files].reduce((n,f)=>n+f.size,0)>12*1024*1024)throw new Error('파일 합계는 12MB 이하로 선택하세요.');
  const documents=await Promise.all([...files].map(async file=>({name:file.name,text:await file.text()})));let prepared;
  try{prepared=prepareModel(documents);}catch(error){if(error.code!=='missing-parts')throw error;libraryPromise ||= fetch('./assets/ldraw/parts-library.mpd').then(r=>{if(!r.ok)throw new Error('기본 부품 파일을 열지 못했어요. 인터넷 연결을 확인하세요.');return r.text();}).catch(e=>{libraryPromise=null;throw e;});prepared=prepareModel(documents,await libraryPromise);}
  assertSetMatch(target,prepared);const parsed=await parseModel(prepared.text);const steps=parsed.stepCount,pieces=parsed.units.length;disposeObject(parsed.root);
  if(token!==resultGeneration||currentSet!==target)return;
  const model={number:target,name:`내 조립 모델 · ${target}`,text:prepared.text,steps,pieces,local:true,credit:'사용자가 이 기기에 추가한 LDraw 조립 파일입니다. 모델에 포함된 원저작자와 이용 조건을 확인하세요.',addedAt:new Date().toISOString()};
  await saveModel(model);if(token!==resultGeneration||currentSet!==target)return;renderResult(model);$('#model-import-status').textContent=steps>1?`부품 ${pieces}개 · ${steps}단계를 연결했어요. 3D 조립을 시작하세요.`:'파일을 연결했어요. 단계 구분이 없어 완성 모델로 표시해요.';status('새 세트의 3D 모델을 연결했어요.');await refreshLibrary();$('#start-set').focus({preventScroll:true});
 }catch(error){if(token===resultGeneration){$('#model-import-status').classList.add('error');$('#model-import-status').textContent=error.message;}}
 finally{b.disabled=false;$('#model-files').value='';}
}
$('#choose-model').onclick=()=>$('#model-files').click();$('#model-files').onchange=e=>importModel(e.target.files);$('#remove-model').onclick=async()=>{if(!currentSet)return;const target=currentSet;try{await removeModel(target);if(currentSet===target){renderResult(MODEL_CATALOG.find(m=>m.number===target)||null);$('#model-import-status').textContent='이 기기의 파일 연결을 해제했어요. 다시 선택하면 연결할 수 있어요.';}await refreshLibrary();}catch(error){$('#model-import-status').textContent=error.message;}};
refreshLibrary();
function decode(source,width,height,max=1280){
  const scale=Math.min(1,max/Math.max(width,height));canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);ctx.drawImage(source,0,0,canvas.width,canvas.height);const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
  return window.jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:'attemptBoth'})?.data||null;
}
async function scan(){
  stop();const token=++generation;loading=true;$('#scan-start').disabled=true;$('#scan-stop').hidden=false;status('카메라 연결 중이에요. 권한 요청이 나타나면 허용하세요.');
  try{
    if(!navigator.mediaDevices?.getUserMedia)throw new Error('HTTPS 주소나 로컬 서버에서 카메라를 사용할 수 있어요. QR 사진 선택으로도 진행할 수 있어요.');
    const acquired=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:960}},audio:false});
    if(token!==generation){acquired.getTracks().forEach(t=>t.stop());return;}
    stream=acquired;video.srcObject=stream;await video.play();if(token!==generation)return;
    video.hidden=false;$('#qr-placeholder').hidden=true;$('#scan-start').hidden=true;loading=false;
    acquired.getVideoTracks()[0].addEventListener('ended',()=>{if(stream===acquired){stop();status('카메라 연결이 끊겼어요. 다시 켜거나 ‘QR 사진 선택’을 누르세요.',true);}});
    status('QR 네 모서리가 모두 보이게 비춰 주세요. 빛이 반사되면 설명서를 살짝 기울이세요.');
    const tick=async()=>{
      if(token!==generation||!stream)return;
      if(video.readyState>=2){
        try{const text=decode(video,video.videoWidth,video.videoHeight,[900,1200,720][scanFrame++%3]);if(text){if(text!==lastInvalid||performance.now()-lastInvalidAt>4000){if(await accept(text))return;lastInvalid=text;lastInvalidAt=performance.now();}}}catch{stop();status('QR을 읽지 못했어요. ‘QR 사진 선택’을 누르거나 세트 번호를 입력하세요.',true);return;}
      }
      timer=setTimeout(tick,300);
    };tick();
  }catch(error){if(token!==generation)return;stop();status(error.name==='NotAllowedError'?'카메라를 사용할 수 없어요. 브라우저에서 카메라를 허용하거나 ‘QR 사진 선택’을 누르세요.':error.message||'카메라를 연결하지 못했어요.',true);}
}
async function readFile(file){
  stop();const token=++generation;$('#set-result').hidden=true;if(!file)return;
  if(file.size>25*1024*1024){status('사진은 25MB 이하로 선택해 주세요.',true);return;}
  status('사진에서 QR을 찾고 있어요.');let bitmap;
  try{bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});if(token!==generation)return;let text=null;for(const size of [900,1280,1800,1000,800,600]){text=decode(bitmap,bitmap.width,bitmap.height,size);if(text)break;}if(!text){status('QR을 찾지 못했어요. 설명서의 QR 네 모서리가 선명하게 보이도록 다시 찍으세요.',true);return;}await accept(text);}
  catch{if(token===generation)status('이 사진을 열지 못했어요. JPG·PNG 사진으로 다시 선택해 주세요.',true);}
  finally{bitmap?.close();$('#qr-file').value='';}
}
$('#scan-start').onclick=scan;$('#scan-stop').onclick=()=>{stop();status('촬영을 멈췄어요. 사진이나 번호로도 계속할 수 있어요.');};
$('#image-button').onclick=()=>$('#qr-file').click();$('#qr-file').onchange=e=>readFile(e.target.files[0]);
$('#set-form').onsubmit=e=>{e.preventDefault();stop();accept($('#set-input').value);};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(stream||loading)){stop();status('카메라를 멈췄어요. 돌아오면 다시 켜주세요.');}});window.addEventListener('pagehide',stop);
