// Optional maintenance command. Runtime uses the committed gallery; no build/install needed.
// npm install --prefix /tmp/blockmate-vision-tools sharp@0.34.2 onnxruntime-node@1.22.0
// BLOCKMATE_VISION_TOOLS=/tmp/blockmate-vision-tools/node_modules node scripts/build-part-gallery.mjs
import {pathToFileURL} from 'node:url';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {SET_60482} from '../dist/set-60482.js';
import {prepareImage,normalize,VISION_VERSION} from '../dist/part-vision-core.js';
const root=process.env.BLOCKMATE_VISION_TOOLS;if(!root)throw Error('Set BLOCKMATE_VISION_TOOLS to the temporary tools node_modules directory.');
const {default:ort}=await import(pathToFileURL(path.join(root,'onnxruntime-node/dist/index.js')));
const {default:sharp}=await import(pathToFileURL(path.join(root,'sharp/lib/index.js')));
const session=await ort.InferenceSession.create('dist/models/dinov2-small/model-q8.onnx',{executionProviders:['cpu']});
const references=[];
for(const [id,part]of Object.entries(SET_60482.parts).filter(([,p])=>!p.virtual)){
 const {data,info}=await sharp(await readFile(path.join('dist',part.image))).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const image=prepareImage({data,width:info.width,height:info.height}),output=await session.run({pixel_values:new ort.Tensor('float32',image.tensor,[1,3,224,224])});
 references.push({id,embedding:Array.from(normalize(output.last_hidden_state.data.subarray(0,384)),v=>+v.toFixed(7)),color:image.color});
 for(const value of Object.values(output))value.dispose();
}
await session.release();await writeFile('dist/assets/vision/60482-gallery.json',JSON.stringify({version:VISION_VERSION,scope:'60482',referenceType:'official-inventory-images',references}));console.log(`Built ${references.length} image references.`);
