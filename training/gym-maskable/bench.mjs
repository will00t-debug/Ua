// Transport contrast. Spawn-per-step is measured so it can be rejected with a
// number. The env itself keeps one resident process.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {connect} from 'node:net';
import {performance} from 'node:perf_hooks';
import {fileURLToPath} from 'node:url';

const SESSION=fileURLToPath(new URL('./session.mjs',import.meta.url));

function frame(payload){
 const body=Buffer.from(JSON.stringify(payload));
 const head=Buffer.alloc(4);
 head.writeUInt32BE(body.length);
 return Buffer.concat([head,body]);
}
function client(input,output){
 let buf=Buffer.alloc(0);
 const waiters=[];
 function pump(){
  while(waiters.length&&buf.length>=4){
   const size=buf.readUInt32BE(0);
   if(buf.length<4+size)return;
   const body=buf.subarray(4,4+size).toString('utf8');
   buf=buf.subarray(4+size);
   waiters.shift()(JSON.parse(body));
  }
 }
 input.on('data',chunk=>{buf=Buffer.concat([buf,chunk]);pump();});
 return payload=>new Promise(resolve=>{
  waiters.push(resolve);
  output.write(frame(payload));
  pump();
 });
}
function firstLegal(view){
 const mask=Buffer.from(view.mask,'base64');
 const index=mask.indexOf(1);
 if(index<0)throw Error('no legal action');
 return index;
}

async function play(ask,steps,seed){
 await ask({cmd:'ping'});
 const ping0=performance.now();
 for(let i=0;i<40;i++)await ask({cmd:'ping'});
 const pingMs=(performance.now()-ping0)/40;
 let view=await ask({cmd:'reset',seed,first:0,seat:0,policySeed:5,maxSteps:steps+20,advance:true,policy:'rule'});
 const t0=performance.now();
 let engineMs=view.engineMs||0;
 let taken=0;
 let bytes=JSON.stringify(view).length;
 while(taken<steps&&!view.endReason){
  view=await ask({cmd:'turn',index:firstLegal(view),policy:'rule'});
  engineMs+=view.engineMs||0;
  bytes+=JSON.stringify(view).length;
  taken++;
 }
 return {pingMs,wall:performance.now()-t0,engineMs,steps:taken,bytes,endReason:view.endReason||null};
}

async function resident(mode,steps,seed){
 if(mode==='stdio'){
  const child=spawn(process.execPath,[SESSION,'--stdio'],{stdio:['pipe','pipe','inherit']});
  const result=await play(client(child.stdout,child.stdin),steps,seed);
  child.kill();
  return {kind:'stdio',...result};
 }
 const child=spawn(process.execPath,[SESSION,'--tcp'],{stdio:['ignore','ignore','pipe']});
 let stderr='';
 child.stderr.on('data',chunk=>{stderr+=chunk;});
 const started=performance.now();
 while(!/PORT (\d+)/.test(stderr)){
  if(performance.now()-started>8000)throw Error('tcp did not listen');
  await new Promise(resolve=>setTimeout(resolve,20));
 }
 const socket=connect(Number(/PORT (\d+)/.exec(stderr)[1]),'127.0.0.1');
 await once(socket,'connect');
 const result=await play(client(socket,socket),steps,seed);
 socket.end();
 child.kill();
 return {kind:'tcp',...result};
}

async function spawnPing(count){
 const t0=performance.now();
 for(let i=0;i<count;i++){
  const child=spawn(process.execPath,[SESSION,'--once'],{stdio:['pipe','pipe','ignore']});
  const ask=client(child.stdout,child.stdin);
  await ask({cmd:'ping'});
  child.kill();
  await once(child,'exit');
 }
 return {kind:'spawn-ping',count,wall:performance.now()-t0};
}

const steps=Number(process.argv[2]||30);
const stdio=await resident('stdio',steps,194200);
const tcp=await resident('tcp',steps,194201);
const spawned=await spawnPing(8);
console.log(JSON.stringify({stdio,tcp,spawned},null,2));
