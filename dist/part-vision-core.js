// Shared by the browser worker and reference-gallery build. No camera/network APIs here.
export const VISION_VERSION='dinov2-small-q8-v1';
export function centerCaptureRect(width,height){const side=Math.min(width,height)*.7;return {x:(width-side)/2,y:(height-side)/2,width:side,height:side};}
export function normalize(vector){let n=0;for(const v of vector)n+=v*v;n=Math.sqrt(n)||1;return Float32Array.from(vector,v=>v/n);}
export function cosine(a,b){if(a.length!==b.length)return -1;let dot=0;for(let i=0;i<a.length;i++)dot+=a[i]*b[i];return dot;}
export function prepareImage({data,width,height}){
 if(!width||!height||data.length!==width*height*4)throw new Error('사진을 읽지 못했어요. 다른 사진을 선택하세요.');
 // Estimate the background from the border; remove only connected background pixels.
 const borders=[[],[],[]];let lum=0,lum2=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=(y*width+x)*4,l=(data[i]+data[i+1]+data[i+2])/3;lum+=l;lum2+=l*l;if(x<2||y<2||x>=width-2||y>=height-2)for(let c=0;c<3;c++)borders[c].push(data[i+c]);}
 const bg=borders.map(a=>a.sort((a,b)=>a-b)[a.length>>1]);
 const mask=new Uint8Array(width*height),queue=new Int32Array(width*height);let head=0,tail=0;
 const isBg=p=>{const i=p*4;return data[i+3]<40||Math.hypot(data[i]-bg[0],data[i+1]-bg[1],data[i+2]-bg[2])<52;};
 const add=p=>{if(!mask[p]&&isBg(p)){mask[p]=1;queue[tail++]=p;}};
 for(let x=0;x<width;x++){add(x);add((height-1)*width+x);}for(let y=0;y<height;y++){add(y*width);add(y*width+width-1);}
 while(head<tail){const p=queue[head++],x=p%width,y=(p/width)|0;if(x)add(p-1);if(x<width-1)add(p+1);if(y)add(p-width);if(y<height-1)add(p+width);}
 let x0=width,y0=height,x1=0,y1=0,count=0;const color=[0,0,0];
 for(let p=0;p<mask.length;p++)if(!mask[p]){const x=p%width,y=(p/width)|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);count++;for(let c=0;c<3;c++)color[c]+=data[p*4+c];}
 const ratio=count/(width*height),mean=lum/(width*height),variance=lum2/(width*height)-mean*mean;
 if(ratio<.018||variance<18)throw new Error('부품이 보이지 않아요. 무늬 없는 바탕에 블록 한 개를 놓고 더 가까이 보여 주세요.');
 if(mean<24)throw new Error('사진이 너무 어두워요. 밝은 곳에서 다시 보여 주세요.');
 if(ratio>.92)throw new Error('블록의 테두리를 구분하기 어려워요. 무늬 없는 바탕에 한 개만 놓고 여백을 남겨 주세요.');
 const side=Math.max(x1-x0+1,y1-y0+1)*1.22,cx=(x0+x1)/2,cy=(y0+y1)/2,out=new Float32Array(3*224*224),rgb=new Uint8ClampedArray(224*224*4),means=[.485,.456,.406],std=[.229,.224,.225];
 // Deterministic bilinear resize and background whitening, same for reference and query.
 for(let y=0;y<224;y++)for(let x=0;x<224;x++){const sx=cx+(x/223-.5)*side,sy=cy+(y/223-.5)*side,ix=Math.floor(sx),iy=Math.floor(sy),fx=sx-ix,fy=sy-iy,p=y*224+x;
  for(let c=0;c<3;c++){let v=0;for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){const xx=ix+dx,yy=iy+dy,k=yy*width+xx,weight=(dx?fx:1-fx)*(dy?fy:1-fy);v+=weight*(xx<0||yy<0||xx>=width||yy>=height||mask[k]?255:data[k*4+c]);}rgb[p*4+c]=v;out[c*224*224+p]=(v/255-means[c])/std[c];}rgb[p*4+3]=255;
 }
 return {tensor:out,color:color.map(v=>v/count/255),preview:rgb,ratio};
}
export function rankParts(embedding,color,references){
 const groups=new Map();for(const ref of references){const visual=cosine(embedding,ref.embedding),colorDistance=Math.hypot(...color.map((v,i)=>v-ref.color[i]));const score=visual-.09*Math.min(1,colorDistance);const result={id:ref.id,score,visual};if(!groups.has(ref.id)||score>groups.get(ref.id).score)groups.set(ref.id,result);}
 const all=[...groups.values()].sort((a,b)=>b.score-a.score),candidates=all.slice(0,3),best=all[0];
 // Similarity is not a calibrated probability. Never confirm automatically.
 const status=!best||best.visual<.57?'unknown':all[1]&&best.score-all[1].score<.035?'ambiguous':'candidates';
 return {status,candidates:status==='unknown'?[]:candidates,requiresConfirmation:true};
}
