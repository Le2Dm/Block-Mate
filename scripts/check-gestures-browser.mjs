// Isolated headless-browser integration checks. No camera, microphone or user profile is used.
import http from 'node:http';
import path from 'node:path';
import {readFile,writeFile,stat,mkdtemp,rm,mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const root=fileURLToPath(new URL('../',import.meta.url));
const output=path.join(root,'browser-checks');await mkdir(output,{recursive:true});
const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
await stat(chrome);
const mockHands=`export class HandService{constructor(onResult,onStatus){Object.assign(this,{onResult,onStatus,ready:true});}async prepare(){this.onStatus('ready');}async start(){this.onStatus('ready');}stop(){}dispose(){}}`;
const server=http.createServer(async(req,res)=>{
 try{
  const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const file=path.resolve(root,'dist','.'+(name==='/'?'/index.html':name));
  if(!file.startsWith(path.join(root,'dist')+path.sep)){res.writeHead(403);res.end();return;}
  let body=await readFile(file);
  if(name==='/hand-service.js')body=Buffer.from(mockHands);
  if(['/mode1.js','/mode2.js','/model-guide.js'].includes(name))body=Buffer.concat([body,Buffer.from(`\nwindow.__guide={state,command,gestures,feed:(hands,time)=>service.onResult(hands,time,{}),stopMic,startMic};`)]);
  const types={'.mjs':'text/javascript','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.wasm':'application/wasm','.svg':'image/svg+xml','.webp':'image/webp'};
  res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(body);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base=`http://127.0.0.1:${server.address().port}`;
const profile=await mkdtemp(path.join(root,'.gesture-browser-'));
const child=spawn(chrome,['--headless=new','--remote-debugging-port=0','--no-first-run','--no-default-browser-check','--use-angle=swiftshader','--enable-unsafe-swiftshader',`--user-data-dir=${profile}`,'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
let socket;
try{
 let chromeLog='';child.stderr.on('data',chunk=>chromeLog+=chunk);
 const debug=await (async()=>{
  const until=Date.now()+15000;
  while(Date.now()<until){
   try{const port=(await readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];return `http://127.0.0.1:${port}`;}catch{}
   if(child.exitCode!==null)throw new Error(`Chrome exited (${child.exitCode}): ${chromeLog}`);
   await new Promise(r=>setTimeout(r,100));
  }
  throw new Error('Chrome startup timed out: '+chromeLog);
 })();
 const tabs=await (await fetch(debug+'/json')).json();
 socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await once(socket,'open');
 let serial=0;const pending=new Map(),errors=[];
 socket.onmessage=event=>{const m=JSON.parse(event.data);if(m.id){const p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(new Error(m.error.message)):p.resolve(m.result);}}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value;};
 await send('Page.enable');await send('Runtime.enable');
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await send('Page.addScriptToEvaluateOnNewDocument',{source:`
  window.__speechStarts=0;window.__speechMode='ok';window.__utterances=[];
  class FakeSpeech{start(){window.__speechStarts++;window.__speech=this;if(window.__speechMode==='throw')throw new Error('Unavailable microphone');setTimeout(()=>{if(window.__speechMode==='denied')this.onerror?.({error:'not-allowed'});else this.onstart?.();},0);}abort(){}stop(){this.onend?.();}}
  window.SpeechRecognition=FakeSpeech;
  navigator.mediaDevices.getUserMedia=async()=>{const c=document.createElement('canvas');c.width=640;c.height=480;c.getContext('2d').fillRect(0,0,640,480);return c.captureStream(15);};
  speechSynthesis.cancel=()=>{};speechSynthesis.speak=u=>window.__utterances.push(u.text);
 `});
 const wait=async(expr)=>{const until=Date.now()+15000;while(Date.now()<until){if(await evaluate(expr))return;await new Promise(r=>setTimeout(r,100));}throw new Error('Browser condition timed out: '+expr);};
 const poseSource=`
  function fist(){const p=Array.from({length:21},()=>({x:.5,y:.65,z:0}));p[0]={x:.5,y:.88,z:0};for(const [m,x]of [[5,.39],[9,.48],[13,.57],[17,.65]]){p[m]={x,y:.65,z:0};p[m+1]={x,y:.51,z:0};p[m+2]={x:x+.035,y:.58,z:0};p[m+3]={x:x+.015,y:.70,z:0};}p[1]={x:.39,y:.79,z:0};p[2]={x:.31,y:.69,z:0};p[3]={x:.35,y:.64,z:0};p[4]={x:.42,y:.63,z:0};return p;}
  function openPalm(){const p=fist();for(const j of [5,9,13,17]){p[j+2].y=.4;p[j+3].y=.3}p[4]={x:.19,y:.58,z:0};return p}
  function thumb(){const p=fist();p[3]={x:.30,y:.53,z:0};p[4]={x:.29,y:.36,z:0};return p;}
  function question(){const p=fist();p[6]={x:.39,y:.48,z:0};p[7]={x:.36,y:.34,z:0};p[8]={x:.32,y:.23,z:0};p[10]={x:.48,y:.46,z:0};p[11]={x:.51,y:.33,z:0};p[12]={x:.55,y:.22,z:0};return p;}
  window.__time=0;window.feedPose=(kind,duration)=>{const p=kind==='palm'?openPalm():kind==='next'?thumb():kind==='question'?question():fist();for(let i=0;i<=duration;i+=50){window.__time+=50;__guide.feed([p],window.__time);}};
 `;
 const report=[];
 for(const [page,ready]of [['mode1.html?set=60482',`document.querySelector('#step-count')?.textContent==='1 / 28'`],['mode1.html',`document.querySelector('#step-count')?.textContent==='1 / 5'`],['model-guide.html?set=30051',`document.querySelector('#camera-toggle')?.disabled===false`],['mode2.html',`!!window.__guide`]]){
  console.log('Checking '+page);
  await send('Page.navigate',{url:base+'/'+page});await wait('!!window.__guide');await wait(ready);
  if(page==='mode2.html'){
   await evaluate(`document.querySelector('#confirm-stock').click();document.querySelector('#recommend').click();`);
   await wait(`!!document.querySelector('[data-choose]')`);
   await evaluate(`document.querySelector('[data-choose]').click();document.querySelector('#start-build').click();`);
  }
  assert.equal(await evaluate(`document.querySelector('.dock-settings').open`),false,page+' settings start collapsed');
  if(page!=='mode2.html'){
   assert.equal(await evaluate(`document.querySelector('.guide-model-tools').open`),false,page+' model tools start collapsed');
   assert.equal(await evaluate(`document.querySelector('#guide-camera-tools').open`),false,page+' camera tools start collapsed');
   assert.ok(await evaluate(`document.querySelector('canvas[tabindex]').getBoundingClientRect().top<360`),page+' model visible near top');
  }
  await evaluate(`document.querySelector('#camera-toggle').click()`);await wait(`!!document.querySelector('#video').srcObject`);
  if(page.includes('60482')){
   await evaluate("document.querySelector('.scene-parts-hide').click()");
   assert.ok(await evaluate("document.querySelector('.guide-side').offsetHeight===0"));
   await evaluate("document.querySelector('.scene-parts-reopen').click()");
   assert.ok(await evaluate("document.querySelector('.guide-side').offsetHeight>0"));
  }
  await evaluate(poseSource);
  // Simulate the raw 640x480 image coordinates, correcting x for its aspect ratio.
  await evaluate(`const raw=window.__guide.feed;window.__guide.feed=(hands,t)=>raw(hands.map(h=>h.map(p=>({...p,x:.5+(p.x-.5)*.75}))),t);`);
  if(page!=='mode2.html'){
   await evaluate(`if(!document.querySelector('.bm-help').open)document.querySelector('.bm-center>button').click();feedPose('next',1200)`);
   assert.equal(await evaluate('__guide.state.step'),0,'practice keeps current step');
   assert.ok(await evaluate("document.querySelector('.bm-help p').textContent.includes('성공')"));
   await evaluate("new Promise(resolve=>{const d=document.querySelector('.bm-help'); d.addEventListener('close',()=>resolve(true),{once:true});d.close()})");
   await wait("localStorage.getItem('bm-guide-seen-1')==='yes'");
   await evaluate("feedPose('neutral',500)");
  }
  if(page.includes('60482')){
   await evaluate("__guide.feed([],__time+=50);__guide.feed([],__time+=50)");
   await new Promise(resolve=>setTimeout(resolve,2550));
   await evaluate("__guide.feed([],__time+=50)");
   assert.ok(await evaluate("!document.querySelector('.bm-center section').hidden"),'recovery options after hand loss');
   await evaluate("feedPose('palm',500)");
   assert.ok(await evaluate("document.querySelector('.bm-center section').hidden && document.querySelector('.bm-center strong').textContent.includes('다시 인식')"),'automatic recovery without a tap');
   assert.equal(await evaluate('__guide.state.step'),0,'returning hand preserves step');
  }
  if(await evaluate("__guide.state.mode!=='control'"))await evaluate(`document.querySelector('#model-rotation-lock').click()`);
  assert.equal(await evaluate('__guide.state.mode'),'control',page+' unlock rotation');
  await evaluate(`feedPose('next',1200)`);assert.equal(await evaluate('__guide.state.step'),1,page+' next');
  assert.equal(await evaluate('__guide.state.mode'),'control',page+' gesture next preserves rotation');
  await evaluate(`feedPose('next',1200)`);assert.equal(await evaluate('__guide.state.step'),1,page+' held latch');
  await evaluate(`document.querySelector('#previous').click();document.querySelector('#next').click()`);
  assert.equal(await evaluate('__guide.state.mode'),'control',page+' button navigation preserves rotation');
  await evaluate(`__guide.command('이전 단계');__guide.command('연결했어')`);
  assert.equal(await evaluate('__guide.state.mode'),'control',page+' voice navigation preserves rotation');
  assert.equal(await evaluate('__guide.state.step'),1,page+' navigation returns to second step');
  if(page==='mode1.html?set=60482'||page.startsWith('model')){
   await evaluate(`const picker=document.querySelector('#step-picker');for(const value of ['0','1']){picker.value=value;picker.dispatchEvent(new Event('change'));}`);
   assert.equal(await evaluate('__guide.state.mode'),'control',page+' picker preserves rotation');
  }
  // Model manipulation must still work after navigating, not just the button label.
  const angleBefore=await evaluate('__guide.state.pose.angle');
  await evaluate(`for(let i=0;i<9;i++){const p=Array.from({length:21},()=>({x:.4+i*.005,y:.5,z:0}));p[0]={x:.4+i*.005,y:.8,z:0};p[9]={x:.4+i*.005,y:.6,z:0};p[4]={x:.41+i*.005,y:.4,z:0};p[8]={x:.4+i*.005,y:.4,z:0};__time+=50;__guide.feed([p],__time);}`);
  assert.notEqual(await evaluate('__guide.state.pose.angle'),angleBefore,page+' hand rotates after navigation');
  await evaluate(`document.querySelector('#next').click()`);
  assert.equal(await evaluate('__guide.state.mode'),'control',page+' navigating while pinching stays unlocked');
  const continuedAngle=await evaluate('__guide.state.pose.angle');
  await evaluate(`for(let i=0;i<9;i++){const x=.445+i*.005,p=Array.from({length:21},()=>({x,y:.5,z:0}));p[0]={x,y:.8,z:0};p[9]={x,y:.6,z:0};p[4]={x:x+.01,y:.4,z:0};p[8]={x,y:.4,z:0};__time+=50;__guide.feed([p],__time);}`);
  assert.notEqual(await evaluate('__guide.state.pose.angle'),continuedAngle,page+' continued pinch rotates next step without toggling');
  await evaluate(`document.querySelector('#previous').click()`);
  await evaluate(`document.querySelector('#model-rotation-lock').click();document.querySelector('#previous').click();document.querySelector('#next').click()`);
  assert.equal(await evaluate('__guide.state.mode'),'assembly',page+' locked navigation stays locked');
  await evaluate(`document.querySelector('#model-rotation-lock').click()`);
  await evaluate(`feedPose('neutral',400);feedPose('question',1200)`);await wait('__speechStarts===1');
  assert.equal(await evaluate('__guide.state.mic'),true,page+' mic');
  assert.match(await evaluate(`document.querySelector('#feedback').textContent`),/2단계/,page+' current step');
  await evaluate(`__speech.onresult({resultIndex:0,results:[Object.assign([{transcript:'이 단계 어떻게 해?'}],{isFinal:true})]})`);
  assert.equal(await evaluate('__guide.state.step'),1,page+' question preserves step');
  assert.ok((await evaluate(`document.querySelector('#feedback').textContent`)).length>20);
  await evaluate(`feedPose('neutral',400);feedPose('question',1200)`);assert.equal(await evaluate('__speechStarts'),1,page+' no duplicate mic');
  await evaluate(`window.scrollTo(0,0);document.querySelector('#guide-camera-tools')?.removeAttribute('open');`);
  await new Promise(r=>setTimeout(r,100));
  const desktop=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  const name=page==='mode1.html'?'practice':page.split('.')[0];await writeFile(path.join(output,name+'-desktop.png'),Buffer.from(desktop.data,'base64'));
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await evaluate('window.scrollTo(0,0)');await new Promise(r=>setTimeout(r,100));
  assert.ok(await evaluate(`document.documentElement.scrollWidth<=window.innerWidth+1`),page+' mobile has no horizontal overflow');
  const screenshot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  const imageName=page==='mode1.html'?'practice.png':page.split('.')[0]+'.png';await writeFile(path.join(output,imageName),Buffer.from(screenshot.data,'base64'));
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  // Expanding settings and calibration must leave their real controls reachable.
  await evaluate(`document.querySelector('.dock-settings').open=true;document.querySelector('.pinch-settings').open=true;`);
  assert.ok(await evaluate(`document.querySelector('#pinch-calibrate').getBoundingClientRect().height>0`),page+' calibration reachable');
  await evaluate(`document.querySelector('.dock-settings').open=false`);
  await evaluate(`__guide.stopMic();__speechMode='denied';feedPose('neutral',400);feedPose('question',1200)`);await wait('__guide.state.mic===false');
  assert.match(await evaluate(`document.querySelector('#toast')?.textContent||document.querySelector('#feedback').textContent`),/마이크|음성/,page+' denied fallback');
  await evaluate(`__speechMode='throw';feedPose('neutral',400);feedPose('question',1200)`);assert.equal(await evaluate('__guide.state.mic'),false,page+' failed start fallback');
  await evaluate(`window.SpeechRecognition=undefined;window.webkitSpeechRecognition=undefined;feedPose('neutral',400);feedPose('question',1200)`);assert.equal(await evaluate('__guide.state.mic'),false,page+' unsupported fallback');
  // Paused input and final completion must not emit repeated navigation.
  await evaluate(`__guide.state.paused=true;feedPose('neutral',400);feedPose('next',1200)`);assert.equal(await evaluate('__guide.state.step'),1,page+' paused');
  await evaluate(`__guide.state.paused=false;__guide.gestures.reset();feedPose('neutral',400);`);
  if(page==='mode1.html?set=60482')await evaluate(`document.querySelector('#step-picker').value='27';document.querySelector('#step-picker').dispatchEvent(new Event('change'));`);
  else if(page==='mode1.html')await evaluate(`for(let i=0;i<3;i++)document.querySelector('#next').click();`);
  else if(page.startsWith('model'))await evaluate(`const p=document.querySelector('#step-picker');p.value=String(p.options.length-1);p.dispatchEvent(new Event('change'));`);
  else await evaluate(`for(let i=0;i<4;i++)document.querySelector('#next').click();`);
  await evaluate(`feedPose('neutral',400);feedPose('next',1200)`);
  assert.equal(await evaluate(`__guide.state.completed??__guide.state.finished`),true,page+' completion');
  await evaluate(`feedPose('next',1200)`);assert.equal(await evaluate(`__guide.state.completed??__guide.state.finished`),true,page+' no restart');
  assert.equal(await evaluate('__guide.state.mode'),'control',page+' completion preserves rotation');
  report.push({page,checks:['next','held latch','question microphone','current step response','no duplicate microphone','denied fallback','failed start fallback','unsupported fallback','pause','final completion','rotation after gesture navigation','rotation after button navigation','rotation after voice navigation','actual hand rotation after navigation','continued pinch across navigation without toggling','locked state preserved','rotation after completion','collapsed settings','calibration reachable','mobile no overflow'],screenshot:imageName,desktop:name+'-desktop.png'});
 }
 assert.deepEqual(errors,[],'browser exceptions');
 await writeFile(path.join(output,'report.json'),JSON.stringify({pages:report,exceptions:errors},null,2));
 console.log(`Browser checks passed: ${report.length} pages; rotation persistence, compact layout and existing gesture scenarios passed; no runtime exceptions.`);
}finally{
 socket?.close();child.kill();await Promise.race([once(child,'exit'),new Promise(r=>setTimeout(r,3000))]);server.closeAllConnections();server.close();
 if(!path.resolve(profile).startsWith(path.resolve(root)+path.sep))throw new Error('Unexpected test profile path');
 await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:300});
}
