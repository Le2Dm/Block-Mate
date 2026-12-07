// Contextual reference choices, not a visual classifier.
export function contextParts(parts,needs,shapes={},limit=4){
 const required=needs.map(n=>n.part),targets=required.map(id=>({id,part:parts[id],shape:shapes[id]}));
 const extras=Object.keys(parts).filter(id=>!required.includes(id)&&!parts[id].virtual).map(id=>{
  const p=parts[id],s=shapes[id];let score=-100;
  for(const t of targets){let v=0;if(s&&t.shape){v+=(s.kind===t.shape.kind?20:0);v-=Math.abs(s.w-t.shape.w)+Math.abs(s.d-t.shape.d)+Math.abs(s.h-t.shape.h)*2;v+=s.color===t.shape.color?3:0;}else{const words=t.part?.name.split(/\s+/)||[];v=words.filter(w=>p.name.includes(w)).length;}
   score=Math.max(score,v);
  }return{id,score};
 }).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
 return [...new Set([...required,...extras.map(x=>x.id)])].slice(0,Math.max(limit,required.length));
}
export function spokenPart(text,choices,parts){
 const s=String(text).replace(/\s+/g,'');
 const numbered=s.match(/(?:부품번호|번호)?(\d{5,8})/);if(numbered){const id=Object.keys(parts).find(id=>id===numbered[1]||parts[id].elementId===numbered[1]);if(id)return id;}
 const ordinal=s.match(/(첫번째|첫째|1번|두번째|둘째|2번|세번째|셋째|3번|네번째|넷째|4번)(?:부품|블록|선택|이야|맞아|$)/);
 if(!ordinal)return null;const i=/첫|1/.test(ordinal[1])?0:/두|둘|2/.test(ordinal[1])?1:/세|셋|3/.test(ordinal[1])?2:3;return choices[i]||null;
}
// A gesture opens the existing microphone without toggling an active session off.
// Show this prompt as text so speech output cannot become the user's question.
export function listenForStepQuestion({step,cancelSpeech,startListening,isListening,showPrompt}){
 cancelSpeech();
 if(!isListening())startListening();
 if(isListening())showPrompt(`${step}단계에 대해 질문해 주세요. “이 단계 어떻게 해?”, “어디에 끼워?”처럼 말하면 돼요.`);
}
