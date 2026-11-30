import {MODEL_CATALOG} from './ldraw-core.js';
const DB='blockmate-models-v1';
function database(){return new Promise((resolve,reject)=>{const request=indexedDB.open(DB,1);request.onupgradeneeded=()=>request.result.createObjectStore('models',{keyPath:'number'});request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(new Error('이 기기에 조립 파일을 저장할 수 없어요. 브라우저 저장 공간을 확인하세요.'));});}
async function operation(mode,action){const db=await database();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('models',mode),req=action(tx.objectStore('models'));let value;req.onsuccess=()=>value=req.result;tx.oncomplete=()=>resolve(value);tx.onerror=tx.onabort=()=>reject(new Error('조립 파일을 저장하거나 불러오지 못했어요. 저장 공간을 확인하세요.'));});}finally{db.close();}}
export const savedModel=number=>operation('readonly',store=>store.get(number));
export const saveModel=model=>operation('readwrite',store=>store.put(model));
export const removeModel=number=>operation('readwrite',store=>store.delete(number));
export async function availableModels(){const saved=await operation('readonly',s=>s.getAll()).catch(()=>[]);const map=new Map(MODEL_CATALOG.map(m=>[m.number,m]));for(const model of saved)map.set(model.number,{...model,text:undefined,local:true});return [...map.values()];}
export async function resolveModel(number){const saved=await savedModel(number).catch(()=>null);return saved||MODEL_CATALOG.find(m=>m.number===number)||null;}
