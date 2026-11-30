// Only extract identifiers; never navigate to or retain the scanned URL/token.
export function parseSetInput(value) {
  const text=String(value??'').trim();
  if(!text||text.length>2048)return {ok:false,reason:'invalid'};
  if(/^[1-9]\d{3,6}$/.test(text))return {ok:true,setNumber:text,source:'number'};
  let url;
  try{url=new URL(text);}catch{return {ok:false,reason:'invalid'};}
  if(!['https:','http:'].includes(url.protocol)||!['lego.com','www.lego.com'].includes(url.hostname.toLowerCase())||url.username||url.password||url.port)return {ok:false,reason:'not-lego'};
  if(/^\/productfeedback(?:-qr)?\/?$/i.test(url.pathname))return {ok:false,reason:'survey'};
  const qr=url.pathname.match(/^\/go\/\d+\/0*([1-9]\d{3,6})\/(\d{7})(?:\/[^/]+)?\/?$/i);
  if(qr)return {ok:true,setNumber:qr[1],manualId:qr[2],source:'qr'};
  const instruction=url.pathname.match(/^\/(?:[a-z]{2}-[a-z]{2}\/)?service\/building-?instructions\/([1-9]\d{3,6})\/?$/i);
  if(instruction)return {ok:true,setNumber:instruction[1],source:'instructions'};
  return {ok:false,reason:'not-instructions'};
}
export const IMPORT_ERRORS={
  invalid:'설명서를 찾지 못했어요. 세트 번호 4~7자리를 입력하거나 설명서의 QR을 다시 찍으세요.',
  'not-lego':'조립 설명서 QR이 아니에요. 설명서에 있는 LEGO Builder QR을 찍으세요.',
  survey:'설문 참여용 QR이에요. 조립하려면 LEGO Builder 아이콘 옆의 설명서 QR을 찍으세요.',
  'not-instructions':'설명서로 연결되는 QR이 아니에요. LEGO Builder 아이콘 옆의 QR을 찍으세요.',
};
