import {freshHandFrame} from './hand-tracking-core.js?v=1';
export class HandService{
 constructor(onResult,onStatus){Object.assign(this,{onResult,onStatus,ready:false,busy:false,video:null,stopped:true,lastFrame:-1,lastSent:0,frameErrors:0,generation:0,serial:0,disposed:false,frameWidth:960,latencyAverage:0});}
 async prepare(){
  if(this.ready)return;if(this.preparing)return this.preparing;if(this.disposed)return;
  this.onStatus('loading');
  this.preparing=new Promise((resolve,reject)=>{
   const worker=this.worker=new Worker(new URL('./hand-worker.js?v=4',import.meta.url),{type:'module'});let settled=false;
   const fail=error=>{if(this.worker!==worker)return;clearTimeout(timeout);this.stop();worker.terminate();this.worker=null;this.ready=false;this.preparing=null;this.onStatus('error',error.message);if(!settled){settled=true;reject(error);}};
   this.abortPrepare=()=>{if(!settled){settled=true;clearTimeout(timeout);reject(new Error('손 인식 준비를 취소했어요.'));}};
   const timeout=setTimeout(()=>fail(new Error('손 인식 준비가 오래 걸려요. 연결을 확인하고 다시 준비해 주세요.')),45000);
   worker.onerror=error=>fail(new Error(error.message||'손 인식 파일을 불러오지 못했어요.'));
   worker.onmessage=({data:m})=>{
    if(this.worker!==worker)return;
    if(m.type==='ready'){clearTimeout(timeout);settled=true;this.ready=true;this.onStatus('ready');resolve();return;}
    if(m.type==='error'){fail(new Error(m.message));return;}
    if(m.id!==this.inflight)return;
    clearTimeout(this.frameTimeout);this.busy=false;
    if(m.type==='frame-error'){if(++this.frameErrors>=3)fail(new Error('영상 분석이 멈췄어요. 손 인식 준비를 다시 눌러 주세요.'));else if(!this.stopped)this.onResult([],performance.now(),{});return;}
    if(m.type==='result'){
     this.frameErrors=0;if(Number.isFinite(m.inferenceMs)){this.latencyAverage=this.latencyAverage?this.latencyAverage*.8+m.inferenceMs*.2:m.inferenceMs;this.frameWidth=this.latencyAverage>200?640:this.latencyAverage>145?720:this.latencyAverage<80?960:this.frameWidth;}if(this.stopped||m.generation!==this.generation||document.hidden)return;
     const received=performance.now();
     if(!freshHandFrame(m.time,received,m.generation,this.generation)){this.onResult([],received,{stale:true});return;}
     this.onResult(m.landmarks,m.time,{worldLandmarks:m.worldLandmarks,handedness:m.handedness,gestures:m.gestures,semantic:m.semantic,inferenceMs:m.inferenceMs});
    }
   };
   worker.postMessage({type:'init'});
  });
  return this.preparing;
 }
 async start(video){this.stop();const generation=this.generation;await this.prepare();if(this.disposed||generation!==this.generation||!video?.srcObject)return;this.video=video;this.lastFrame=-1;this.lastSent=0;this.stopped=false;this.tick();}
 schedule(){if(this.stopped||!this.video)return;this.frameVideo=this.video;if(typeof this.video.requestVideoFrameCallback==='function'){this.videoFrame=true;this.frameId=this.video.requestVideoFrameCallback(()=>this.tick());}else{this.videoFrame=false;this.frameId=requestAnimationFrame(()=>this.tick());}}
 async tick(){
  if(this.stopped)return;const video=this.video,now=performance.now(),generation=this.generation;
  if(!document.hidden&&!this.busy&&video?.readyState>=2&&video.currentTime!==this.lastFrame&&now-this.lastSent>=40){
   this.lastFrame=video.currentTime;this.lastSent=now;this.busy=true;const id=++this.serial;this.inflight=id;
   try{
    const scale=Math.min(1,this.frameWidth/video.videoWidth),image=await createImageBitmap(video,{resizeWidth:Math.max(1,Math.round(video.videoWidth*scale)),resizeHeight:Math.max(1,Math.round(video.videoHeight*scale))});
    if(this.stopped||generation!==this.generation||!this.worker){image.close();if(this.inflight===id)this.busy=false;return;}
    this.frameTimeout=setTimeout(()=>{if(this.inflight!==id||this.stopped)return;this.stop();this.worker?.terminate();this.worker=null;this.ready=false;this.preparing=null;this.onStatus('error','손 인식이 멈췄어요. 손 인식 준비를 다시 눌러 주세요.');},5000);
    this.worker.postMessage({type:'frame',image,time:now,id,generation},[image]);
   }catch(error){if(generation===this.generation){this.stop();this.onStatus('error','영상 프레임을 읽지 못했어요. 카메라를 껐다 다시 켜 주세요.');}return;}
  }
  if(generation===this.generation)this.schedule();
 }
 stop(){this.generation++;this.stopped=true;this.busy=false;this.inflight=null;clearTimeout(this.frameTimeout);if(this.videoFrame)this.frameVideo?.cancelVideoFrameCallback?.(this.frameId);else cancelAnimationFrame(this.frameId);this.video=null;}
 dispose(){this.disposed=true;this.stop();this.abortPrepare?.();this.worker?.terminate();this.worker=null;this.ready=false;this.preparing=null;}
}
