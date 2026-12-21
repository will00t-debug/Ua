// Independent from personal coach records. Only counters leave the write path.
// Receipts and quota keys expire after one day and have no match dimensions.
import {createHash} from 'node:crypto';
import {ApiError} from './domain.mjs';

export const WHITE_SWORD_STATS_PATH='/api/coach/white-sword-stats';
const KEYS=['version','optIn','policy','bucket','aiFirst','aiWon','cover','receipt'];
const BUCKETS=new Set(['white-sword','reject-blue','renruki','bleach-other','aot',
 'sword-art-online','solo-leveling','steins-gate','rezero','other']);
const LIMIT=512;
const DAY=24*60*60*1000;
const MAX_PER_DAY=20;
const invalid=()=>new ApiError(400,'白劍統計格式不正確或未同意分享。');
const tooLarge=()=>new ApiError(413,'統計資料過大。');
const digest=data=>createHash('sha256').update(data).digest('hex');

function validate(body){
 if(!body||typeof body!=='object'||Array.isArray(body)||
    Object.keys(body).length!==KEYS.length||!KEYS.every(k=>Object.hasOwn(body,k))||
    body.version!==1||body.optIn!==true||!['ws697','ws113'].includes(body.policy)||!BUCKETS.has(body.bucket)||
    typeof body.aiFirst!=='boolean'||typeof body.aiWon!=='boolean'||typeof body.cover!=='boolean'||
    typeof body.receipt!=='string'||!/^[0-9a-f]{32}$/.test(body.receipt))throw invalid();
 return body;
}

// Bound streamed uploads as well as requests with a declared length. Do not
// forward arbitrary extra fields, coach headers, or replays to AccountBook.
export async function readWhiteSwordStats(stream,headers,expectedOrigin,query){
 const site=headers.get('sec-fetch-site');
 if(!expectedOrigin||headers.get('origin')!==expectedOrigin||(site&&site!=='same-origin'))
  throw new ApiError(403,'只能從本站分享統計。');
 if(query)throw invalid();
 if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(headers.get('content-type')||''))
  throw new ApiError(415,'請用 JSON 送出資料。');
 if(Number(headers.get('content-length'))>LIMIT)throw tooLarge();
 const bytes=new Uint8Array(LIMIT);
 let size=0;
 for await(const chunk of stream||[]){
  if(size+chunk.byteLength>LIMIT)throw tooLarge();
  bytes.set(chunk,size);
  size+=chunk.byteLength;
 }
 const raw=new TextDecoder().decode(bytes.subarray(0,size));
 // Valid bodies are flat and none of the allowed scalar values includes a
 // colon. This also rejects duplicate keys before JSON.parse can merge them.
 if(raw.split(':').length!==KEYS.length+1)throw invalid();
 let body;
 try{body=JSON.parse(raw);}catch{throw invalid();}
 return validate(body);
}

export function recordWhiteSwordStats(repos,user,input,now){
 const {policy,bucket,aiFirst,cover,aiWon,receipt}=validate(input);
 // An authenticated account has a random server-side ID. A fresh login or
 // multiple open tabs share the quota. Never store a username or raw receipt.
 const quotaKey=digest('ws-limit/'+user.id);
 const receiptKey=digest('ws-receipt/'+user.id+'/'+receipt);
 repos.expireWhiteSwordReceipts(now);
 if(repos.hasWhiteSwordReceipt(receiptKey))return {ok:true};
 if(repos.whiteSwordUsage(quotaKey)>=MAX_PER_DAY)
  throw new ApiError(429,'24 小時內最多分享 20 場，請稍後再試。');
 // Node and Durable Objects both put this whole dispatch in a transaction.
 repos.insertWhiteSwordReceipt(receiptKey,quotaKey,now+DAY);
 repos.addWhiteSwordResult(policy,bucket,Number(aiFirst),Number(cover),Number(aiWon));
 return {ok:true};
}
