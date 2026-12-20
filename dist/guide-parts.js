import {openPart} from './part-closeup.js';
import {PartsVisibility} from './parts-visibility.js?v=1';
const CSS=String.raw`
.scene-guide.fit-guide main[data-parts-visible="true"]{grid-template-rows:36px 90px minmax(0,1fr) 88px}
.scene-current-parts{min-width:0;height:90px;display:flex;align-items:center;gap:12px;padding:8px 12px;border:1px solid #d8e1ed;border-radius:10px;background:white;overflow:hidden}
.scene-current-parts[hidden],.scene-parts-reopen[hidden]{display:none!important}
.scene-parts-heading{width:136px;flex:none}.scene-parts-heading strong{display:block;font-size:14px;color:#172334}.scene-parts-heading small{display:block;margin-top:3px;font-size:11px;color:#64748b;line-height:1.4}
.scene-parts-items{display:flex;gap:8px;flex:1;min-width:0}.scene-parts-item{display:flex;align-items:center;gap:8px;flex:1;min-width:0;max-width:300px;height:68px;padding:6px 10px;border:1px solid #e0e6ee;border-radius:7px;background:#f5f7fa;text-align:left}.scene-parts-item img,.scene-parts-item canvas{flex:none;width:50px;height:50px;object-fit:contain}.scene-parts-item span{min-width:0}.scene-parts-item strong{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:13px;line-height:1.35}.scene-parts-item small{display:block;font-size:11px;color:#53657b;line-height:1.4;margin-top:2px}.scene-parts-item[aria-pressed="true"]{border-color:#005ad2;background:#eaf2ff}.scene-parts-nav{display:flex;align-items:center;gap:5px;flex:none}.scene-parts-nav[hidden]{display:none}.scene-parts-nav button{font-size:14px;min-width:30px;min-height:34px;padding:4px}.scene-parts-nav span{font-size:11px;color:#64748b}.scene-parts-hide{align-self:flex-start;font-size:12px;min-height:26px;padding:3px 5px;color:#53657b}.scene-parts-reopen{position:absolute;top:12px;left:50%;transform:translateX(-50%);z-index:5;min-height:32px;padding:5px 12px;font-size:13px;color:#005ad2;border:1px solid #d8e1ed;border-radius:999px;background:#fffffff5}
.scene-guide .guide-side #required-parts,.scene-guide .guide-side #step-parts,.scene-guide .guide-side .guide-parts-pager,.scene-guide .guide-side .generic-steps>h3{display:none!important}
@media(max-height:700px) and (min-width:701px){.scene-guide.fit-guide main[data-parts-visible="true"]{grid-template-rows:32px 82px minmax(0,1fr) 76px}.scene-current-parts{height:82px}.scene-parts-item{height:62px}}
@media(max-width:700px){.scene-guide.fit-guide main[data-parts-visible="true"]{grid-template-rows:34px 90px minmax(0,1fr) 124px}.scene-current-parts{gap:6px;padding:7px}.scene-parts-heading{width:76px}.scene-parts-heading strong{font-size:12px}.scene-parts-heading small{font-size:10px}.scene-parts-item{padding:4px;gap:4px}.scene-parts-item img,.scene-parts-item canvas{width:38px;height:38px}.scene-parts-item strong{font-size:12px}.scene-parts-item small{font-size:10px}.scene-parts-hide{padding:2px;font-size:11px;min-width:24px}.scene-parts-nav{gap:2px}.scene-parts-nav button{min-width:24px;padding:2px}.scene-parts-reopen{top:48px;font-size:12px}}
`;
let view;
export function installGuideParts({main,layout,stage}){
 if(view)return;
 const style=document.createElement('style');style.textContent=CSS;document.head.append(style);
 const bar=document.createElement('section');bar.className='scene-current-parts';bar.hidden=true;bar.setAttribute('aria-label','이번 단계에 사용하는 부품');
 const heading=document.createElement('div');heading.className='scene-parts-heading';const title=document.createElement('strong');title.textContent='이번 단계 부품';const hint=document.createElement('small');hint.textContent='1분 뒤 자동으로 숨겨져요';heading.append(title,hint);
 const items=document.createElement('div');items.className='scene-parts-items';const nav=document.createElement('div');nav.className='scene-parts-nav';const prev=document.createElement('button'),next=document.createElement('button'),count=document.createElement('span');prev.type=next.type='button';prev.textContent='‹';next.textContent='›';prev.setAttribute('aria-label','앞 부품 보기');next.setAttribute('aria-label','다음 부품 보기');nav.append(prev,count,next);
 const hide=document.createElement('button');hide.type='button';hide.className='scene-parts-hide';hide.textContent='접기';bar.append(heading,items,nav,hide);layout.before(bar);
 const reopen=document.createElement('button');reopen.type='button';reopen.className='scene-parts-reopen';reopen.textContent='조립 안내 펼치기';reopen.hidden=true;stage.append(reopen);
 let parts=[],page=0,stepKey=null,signature='';
 const visibility=new PartsVisibility(visible=>{bar.hidden=!visible;bar.closest(".guide-side")?.toggleAttribute("data-folded",!visible&&stepKey!==null);reopen.hidden=visible||stepKey===null;if(visible)requestAnimationFrame(render);});
 const render=()=>{
  const size=innerWidth<=850?1:2,pages=Math.max(1,Math.ceil(parts.length/size));page=Math.min(page,pages-1);items.replaceChildren();
  for(const part of parts.slice(page*size,(page+1)*size)){
   const button=document.createElement('button');button.type='button';button.className='scene-parts-item';button.setAttribute('aria-pressed',String(!!part.selected));button.onclick=()=>{const list=parts,i=list.indexOf(part);part.select?.();if(!document.querySelector('dialog[open]'))openPart(list,i)};
   if(part.image){const image=document.createElement('img');image.src=part.image;image.alt=part.name;button.append(image);}else if(part.draw){const canvas=document.createElement('canvas');canvas.width=canvas.height=100;canvas.setAttribute('aria-label',part.name);button.append(canvas);requestAnimationFrame(()=>{if(canvas.isConnected&&!bar.hidden)part.draw(canvas);});}
   const copy=document.createElement('span'),name=document.createElement('strong'),detail=document.createElement('small');name.textContent=part.name;detail.textContent=[part.detail,`${part.qty}개`].filter(Boolean).join(' · ');const big=document.createElement('em');big.textContent=part.qty+'개 · 크게 보기';detail.textContent=part.detail||'';copy.append(name,big,detail);button.append(copy);items.append(button);
  }
  nav.hidden=pages<=1;prev.disabled=page===0;next.disabled=page===pages-1;count.textContent=`${page+1}/${pages}`;
 };
 prev.onclick=()=>{page--;render();};next.onclick=()=>{page++;render();};hide.onclick=()=>visibility.hide();reopen.onclick=()=>visibility.show();window.addEventListener('resize',render);
 view={set(key,value){const nextSignature=JSON.stringify(value.map(({id,name,detail,qty,image,selected})=>({id,name,detail,qty,image,selected})));const changed=key!==stepKey;stepKey=key;parts=value;if(changed)page=0;if(changed||nextSignature!==signature){signature=nextSignature;render();}visibility.setStep(key);},zoom:()=>{if(!parts.length)return false;const i=parts.findIndex(p=>p.selected);openPart(parts,i<0?page*(innerWidth<=850?1:2):i);return true},show:()=>visibility.show()};
 window.addEventListener('pagehide',()=>{visibility.dispose();window.removeEventListener('resize',render);},{once:true});
}
export function setGuideParts(key,parts){view?.set(parts.length?key:null,parts);}
export function showGuideParts(){return view?.show()||false;}

export function enlargeParts(){return view?.zoom()||false}
