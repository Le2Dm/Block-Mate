import {BASE_COLOR_LINES} from './ldraw-colors.js';
// Parse and validate model data before the renderer sees it. No URL from a model is fetched.
export const MODEL_LIMITS={bytes:12*1024*1024,files:4000,references:50000,instances:2500};
export const MODEL_CATALOG=[
 {number:'60482',name:'시티 소방차',kind:'authored'},
 {number:'30051',name:'미니 X-wing 파이터',file:'./assets/ldraw/30051.mpd',credit:'모델: Jude Parrill · LDraw Parts Library · CC BY 2.0 · Three.js r187 공개 예제 파일'},
 {number:'30054',name:'미니 AT-ST',file:'./assets/ldraw/30054.mpd',credit:'모델: Jude Parrill · LDraw Parts Library · CC BY 2.0 · Three.js r187 공개 예제 파일'},
 {number:'4915',name:'미니 건설 차량',file:'./assets/ldraw/4915.mpd',credit:'모델: Ken Drew · LDraw Parts Library · CC BY 2.0 · Three.js r187 공개 예제 파일'},
 {number:'4918',name:'미니 헬리콥터',file:'./assets/ldraw/4918.mpd',credit:'모델: Ken Drew · LDraw Parts Library · CC BY 2.0 · Three.js r187 공개 예제 파일'}
];
export function officialInstructions(number){if(!/^[1-9]\d{3,6}$/.test(String(number)))throw new Error('세트 번호를 확인하세요.');return `https://www.lego.com/ko-kr/service/building-instructions/${number}`;}
export function modelRoute(model){return model.kind==='authored'?`./mode1.html?set=${model.number}`:`./model-guide.html?set=${model.number}`;}
export function fileKey(value){
 const name=String(value||'').trim().replace(/\\/g,'/').replace(/^\.\//,'').toLowerCase();
 if(!name||name.length>180||/[\x00-\x1f<>:"|?#]/.test(name)||name.startsWith('/')||name.split('/').some(p=>p==='..'||p===''))throw new Error('파일 안에 올바르지 않은 부품 경로가 있어요.');
 return name;
}
function readDocument(text,fallback){
 text=String(text).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 if(new TextEncoder().encode(text).length>MODEL_LIMITS.bytes)throw new Error('조립 파일은 12MB 이하로 선택하세요.');
 const files=new Map(),chunks=text.split(/^0\s+FILE\s+(.+)\n/gmi),prefix=chunks[0];
 function add(name,body){const key=fileKey(name);if(files.has(key))throw new Error('같은 이름의 부품 파일이 중복돼요. 파일 구성을 확인하세요.');files.set(key,{name:key,text:body});}
 for(let i=1;i<chunks.length;i+=2)add(chunks[i],chunks[i+1]);
 let root;
 if(/^[1-5]\s/m.test(prefix)||chunks.length===1){root=fileKey(fallback||'model.ldr');add(root,prefix);}else root=files.keys().next().value;
 if(!root)throw new Error('3D 부품이 들어 있는 LDR·MPD 파일을 선택하세요.');
 return {files,root,colors:[...text.matchAll(/^0\s+!COLOUR\s+.+$/gm)].map(m=>m[0])};
}
function references(text){
 const refs=[];for(const raw of text.split('\n')){
  const line=raw.trim();if(line&&!/^[0-5](?:\s|$)/.test(line))throw new Error('3D 부품 형식이 아니에요. LDraw로 내보낸 조립 파일을 선택하세요.');
  if(!/^[1-5]\s/.test(line))continue;
  const tokens=line.trim().split(/\s+/),type=Number(tokens[0]),count={1:12,2:6,3:9,4:12,5:12}[type];
  if(tokens.length<(type===1?15:count+2))throw new Error('조립 파일의 좌표가 불완전해요. 다시 내보낸 파일을 선택하세요.');
  if(tokens.slice(2,2+count).some(v=>!Number.isFinite(Number(v))||Math.abs(Number(v))>1000000))throw new Error('조립 파일에 올바르지 않은 좌표가 있어요.');
  if(type===1)refs.push(fileKey(tokens.slice(14).join(' ')));
 }
 return refs;
}
export function prepareModel(documents,library=''){
 if(!documents.length)throw new Error('3D 조립 파일을 선택하세요.');
 const total=documents.reduce((n,d)=>n+new TextEncoder().encode(d.text).length,0);if(total>MODEL_LIMITS.bytes)throw new Error('조립 파일은 합계 12MB 이하로 선택하세요.');
 documents=[...documents].sort((a,b)=>({mpd:0,ldr:1,txt:2,dat:3}[a.name.split('.').at(-1).toLowerCase()]??4)-({mpd:0,ldr:1,txt:2,dat:3}[b.name.split('.').at(-1).toLowerCase()]??4));
 const first=readDocument(documents[0].text,documents[0].name),files=new Map(first.files),root=first.root,colors=[...first.colors];
 for(const d of documents.slice(1)){const doc=readDocument(d.text,d.name);for(const[k,v]of doc.files){if(files.has(k)&&files.get(k).text!==v.text)throw new Error('서로 다른 부품 파일이 같은 이름을 사용하고 있어요.');files.set(k,v);}colors.push(...doc.colors);}
 if(library){const lib=readDocument(library,'library.ldr');for(const[k,v]of lib.files)if(!files.has(k))files.set(k,v);colors.unshift(...lib.colors);}
 if(files.size>MODEL_LIMITS.files)throw new Error('부품 파일이 너무 많아요. 작은 모델부터 연결하세요.');
 const resolve=name=>[name,'parts/'+name,'p/'+name,'models/'+name,name.replace(/^(parts|p|models)\//,'')].find(k=>files.has(k));
 const used=new Set(),visiting=new Set(),missing=new Set(),graph=new Map();let refCount=0;
 function visit(key,depth=0){
  if(visiting.has(key)||depth>64)throw new Error('부품이 자기 자신을 반복해서 참조해요. 조립 파일을 확인하세요.');
  if(used.has(key))return;visiting.add(key);
  const refs=references(files.get(key).text);refCount+=refs.length;if(refCount>MODEL_LIMITS.references)throw new Error('너무 복잡한 모델이에요. 작은 모델부터 연결하세요.');
  const children=[];for(const ref of refs){const target=resolve(ref);if(!target)missing.add(ref);else{children.push(target);visit(target,depth+1);}}
  graph.set(key,children);visiting.delete(key);used.add(key);
 }
 visit(root);
 if(missing.size){const error=new Error(`부품 파일 ${missing.size}개가 빠졌어요: ${[...missing].slice(0,5).join(', ')}. 해당 DAT 파일을 함께 선택하거나 부품을 포함한 MPD로 다시 내보내세요.`);error.code='missing-parts';error.missing=[...missing];throw error;}
 const memo=new Map();function instances(key){if(memo.has(key))return memo.get(key);const isPiece=/^0\s+!LDRAW_ORG\s+(?:Unofficial_)?(?:Part|Shortcut)\b/m.test(files.get(key).text);const value=isPiece?1:graph.get(key).length?graph.get(key).reduce((n,k)=>n+instances(k),0):0;if(value>MODEL_LIMITS.instances)throw new Error('이 모델은 표시할 부품이 너무 많아요. 작은 모델부터 연결하세요.');memo.set(key,value);return value;}instances(root);
 const rootText=files.get(root).text;
 const declared=[...rootText.matchAll(/^0\s+Name:\s*(\d{4,7})(?:\D|$)/gmi)].map(m=>m[1]).at(-1)||root.match(/^(\d{4,7})(?:\D|$)/)?.[1]||null;
 const colorMap=new Map();for(const line of [...BASE_COLOR_LINES,...colors]){const code=line.match(/\bCODE\s+(\S+)/)?.[1];if(code)colorMap.set(code,line);}
 const rewrite=body=>body.split('\n').map(line=>{
  if(!/^1\s/.test(line))return line;const tokens=line.trim().split(/\s+/),target=resolve(fileKey(tokens.slice(14).join(' ')));return tokens.slice(0,14).join(' ')+' '+target;
 }).join('\n');
 const pack=[root,...[...used].filter(k=>k!==root)].map(k=>`0 FILE ${k}\n${k===root?[...colorMap.values()].join('\n')+'\n':''}${rewrite(files.get(k).text)}\n0 NOFILE`).join('\n');
 return {text:pack,declaredSet:declared,root,fileCount:used.size,sourceStepCount:[...rootText.matchAll(/^0\s+(?:STEP|ROTSTEP)\b/gm)].length};
}
export function assertSetMatch(number,model){if(model.declaredSet&&model.declaredSet!==number)throw new Error(`파일에는 세트 ${model.declaredSet}가 표시돼요. 세트 번호를 바꾸거나 ${number}의 조립 파일을 선택하세요.`);}
