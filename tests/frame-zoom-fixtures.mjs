export function frameHand(){
 const p=Array.from({length:21},()=>({x:.5,y:.65,z:0}));p[0]={x:.5,y:.88,z:0};
 for(const [mcp,x]of [[5,.39],[9,.48],[13,.57],[17,.65]]){p[mcp]={x,y:.65,z:0};p[mcp+1]={x,y:.51,z:0};p[mcp+2]={x:x+.035,y:.58,z:0};p[mcp+3]={x:x+.015,y:.70,z:0};}
 p[1]={x:.39,y:.79,z:0};p[2]={x:.31,y:.69,z:0};p[3]={x:.20,y:.69,z:0};p[4]={x:.06,y:.69,z:0};p[6]={x:.39,y:.51,z:0};p[7]={x:.39,y:.38,z:0};p[8]={x:.39,y:.25,z:0};return p;
}
export function framePairPoints(gap=.36,scale=.5){return [1,-1].map(side=>frameHand().map(p=>({x:.5+side*gap/2+(p.x-.35)*scale*side,y:.53+side*gap/4+(p.y-.67)*scale*side,z:0})));}
export function openHand(){const p=frameHand();for(const t of [12,16,20]){p[t-1]={...p[t-2],y:.38};p[t]={...p[t-2],y:.25};}return p.map(p=>({...p,x:.5+(p.x-.35)*.5,y:.5+(p.y-.67)*.5}));}
export function pinchHand(x=.5){const p=Array.from({length:21},()=>({x,y:.5,z:0}));p[0]={x,y:.8,z:0};p[9]={x,y:.6,z:0};p[4]={x:x+.01,y:.4,z:0};p[8]={x,y:.4,z:0};return p;}
