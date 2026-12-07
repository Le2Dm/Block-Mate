import {FilesetResolver,HandLandmarker,GestureRecognizer} from './vendor/vision_bundle.mjs';
let detector,semantic=false;
self.onmessage=async event=>{
 const m=event.data;
 if(m.type==='init'){
  try{
   const base=new URL('./vendor/',self.location.href);
   const vision=await FilesetResolver.forVisionTasks(new URL('wasm',base).href);
   // Module workers must use the SDK's ES-module loader and matching binary.
   vision.wasmLoaderPath=new URL('wasm/vision_wasm_module_internal.js',base).href;
   vision.wasmBinaryPath=new URL('wasm/vision_wasm_module_internal.wasm',base).href;
   const common={runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.5,minHandPresenceConfidence:.5,minTrackingConfidence:.5};
   try{detector=await GestureRecognizer.createFromOptions(vision,{...common,baseOptions:{modelAssetPath:new URL('models/gesture_recognizer.task',base).href,delegate:'CPU'},cannedGesturesClassifierOptions:{maxResults:1,scoreThreshold:.45}});semantic=true;}catch{detector=await HandLandmarker.createFromOptions(vision,{...common,baseOptions:{modelAssetPath:new URL('models/hand_landmarker.task',base).href,delegate:'CPU'}});semantic=false;}
   const blank=new OffscreenCanvas(96,96);const ctx=blank.getContext('2d');ctx.fillStyle='#f5f5f5';ctx.fillRect(0,0,96,96);
   const probe=blank.transferToImageBitmap();
   try{semantic?detector.recognizeForVideo(probe,0):detector.detectForVideo(probe,0);}finally{probe.close();}
   self.postMessage({type:'ready',semantic});
  }catch(error){self.postMessage({type:'error',message:String(error.message||error)});}
 }
 if(m.type==='frame'){
  try{const start=performance.now(),result=semantic?detector.recognizeForVideo(m.image,m.time):detector.detectForVideo(m.image,m.time);self.postMessage({type:'result',landmarks:result.landmarks,worldLandmarks:result.worldLandmarks,handedness:result.handedness||result.handednesses,gestures:result.gestures||[],semantic,time:m.time,id:m.id,generation:m.generation,inferenceMs:performance.now()-start});}
  catch(error){self.postMessage({type:'frame-error',id:m.id,generation:m.generation,message:String(error.message||error)});}
  finally{m.image?.close();}
 }
};
