const finite3=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const distance3=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const angle3=(a,b,c)=>{const u=[a.x-b.x,a.y-b.y,a.z-b.z],v=[c.x-b.x,c.y-b.y,c.z-b.z];return Math.acos(Math.max(-1,Math.min(1,u.reduce((n,x,i)=>n+x*v[i],0)/(Math.hypot(...u)*Math.hypot(...v)||1))))*180/Math.PI;};
// Handedness confidence describes left/right classification, not landmark accuracy.
export function handednessLabel(categories){const c=categories?.[0];return c&&c.score>=.8?c.categoryName:null;}
export function worldHandFeatures(points){
 if(!points||points.length!==21||!points.every(finite3))return null;
 const palm=Math.max(distance3(points[0],points[9]),distance3(points[5],points[17]));if(palm<.015||palm>.3)return null;
 const extended=t=>angle3(points[t-3],points[t-2],points[t])>135&&distance3(points[t],points[0])>distance3(points[t-2],points[0])*1.04;
 return {pinchRatio:distance3(points[4],points[8])/palm,indexExtended:extended(8),othersRelaxed:[12,16,20].filter(t=>!extended(t)).length>=2};
}
export function handQuality(points,aspect=1){
 if(!points||points.length!==21||points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))return 'uncertain';
 const d=(a,b)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y),palm=Math.max(d(points[0],points[9]),d(points[5],points[17]));
 if(palm<.055)return 'too-small';
 if([0,4,8,12,16,20].some(i=>points[i].x<.005||points[i].x>.995||points[i].y<.005||points[i].y>.995))return 'edge';
 if(palm>.85)return 'too-close';return null;
}
// With two hands, evaluate both possible assignments instead of greedily stealing a match.
export function matchHands(current,previous,aspect=1){
 const d=(a,b)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
 const cost=(a,b)=>{const travel=d(a.wrist,b.wrist);if(travel>Math.max(.12,b.palm*1.8))return Infinity;return travel+(a.label&&b.label&&a.label!==b.label?.18:0);};
 let best=null,bestCost=Infinity;
 function visit(i,used,matches,total){if(i===current.length){if(total<bestCost){bestCost=total;best=matches;}return;}visit(i+1,used,[...matches,null],total+.46);for(let j=0;j<previous.length;j++){if(used.has(j))continue;const c=cost(current[i],previous[j]);if(!Number.isFinite(c))continue;visit(i+1,new Set([...used,j]),[...matches,previous[j]],total+c);}}
 visit(0,new Set(),[],0);return best||current.map(()=>null);
}
export const freshHandFrame=(captureTime,now,generation,currentGeneration)=>generation===currentGeneration&&Number.isFinite(captureTime)&&now>=captureTime&&now-captureTime<=220;
