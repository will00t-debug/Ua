import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {registerHooks} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHandler} from '../server/http.mjs';
import {openDatabase} from '../server/sqlite.mjs';
import {createService} from '../server/domain.mjs';

const path='/api/coach/white-sword-stats';
const inputs={version:1,optIn:true,policy:'ws697',bucket:'aot',aiFirst:true,
 aiWon:false,cover:true,receipt:'0123456789abcdef0123456789abcdef'};
const sample=n=>({...inputs,receipt:n.toString(16).padStart(32,'0')});
const user=n=>({username:'wsAggregate'+n,password:'offline-sample-1'});
const op=body=>({op:'whiteSwordStats',body});
const stats='SELECT policy,bucket,ai_first,cover,wins,losses FROM white_sword_stats';
const plain=rows=>rows.map(x=>({...x}));

// Load the actual Worker router and AccountBook with only host-specific
// bindings replaced. SQL, origin checks, login and transactions all run.
async function workerFixture(t){
 const bindings=new Map([
  ['cloudflare:workers','export class DurableObject {constructor(ctx,env){this.ctx=ctx;this.env=env}}'],
  ['virtual:online-release','export const ONLINE_UI_RELEASE={version:"test",script:"test"}']
 ]);
 const hooks=registerHooks({resolve(name,context,next){
  if(bindings.has(name))return {shortCircuit:true,url:'data:text/javascript,'+encodeURIComponent(bindings.get(name))};
  return next(name,context);
 }});
 const {default:worker,AccountBook}=await import('../worker/index.mjs').finally(()=>hooks.deregister());
 const db=new DatabaseSync(':memory:');
 t.after(()=>db.close());
 const storage={
  sql:{exec(query,...args){
   if(query.includes('CREATE TABLE')){db.exec(query);return;}
   const rows=db.prepare(query).all(...args);
   return {toArray:()=>rows};
  }},
  transactionSync(fn){
   db.exec('BEGIN IMMEDIATE');
   try{fn();db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}
  }
 };
 const accounts=new AccountBook({storage},{});
 const env={ACCOUNTS:{getByName(name){assert.equal(name,'accounts');return accounts;}}};
 return {db,accounts,origin:'https://test.invalid',fetch:(url,options)=>worker.fetch(new Request(url,options),env)};
}

async function nodeFixture(t){
 const dir=await mkdtemp(join(tmpdir(),'ws-stats-'));
 const file=join(dir,'accounts.sqlite');
 const handler=await createHandler({dataFile:file});
 const server=createServer(handler);
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
 const db=new DatabaseSync(file,{readOnly:true});
 t.after(async()=>{
  await new Promise(resolve=>server.close(resolve));
  db.close();
  handler.close();
  await rm(dir,{recursive:true,force:true});
 });
 return {db,origin:'http://127.0.0.1:'+server.address().port,fetch};
}

for(const fixture of [nodeFixture,workerFixture])test(fixture.name+' requires same-origin opt-in, validates and aggregates only',async t=>{
 const ctx=await fixture(t);
 const rows=q=>plain(ctx.db.prepare(q).all());
 async function call({url=path,method='POST',body=inputs,token,cookie,origin=ctx.origin,type='application/json',site,raw}={}){
  const headers={'content-type':type};
  if(token)headers.authorization='Bearer '+token;
  if(cookie)headers.cookie='ua_session='+cookie;
  if(origin!==null)headers.origin=origin;
  if(site)headers['sec-fetch-site']=site;
  const response=await ctx.fetch(ctx.origin+url,{method,headers,
   body:method==='GET'?undefined:raw??JSON.stringify(body)});
  return {status:response.status,data:await response.json()};
 }
 assert.equal((await call()).status,401);
 assert.equal((await call({token:'a'.repeat(64)})).status,401);
 const created=await call({url:'/api/register',body:user(1)});
 assert.equal(created.status,201);
 const token=created.data.token;
 const other=(await call({url:'/api/register',body:user(2)})).data.token;
 assert.equal((await call({token,method:'GET'})).status,404);
 assert.equal((await call({token,method:'DELETE'})).status,404);
 for(const origin of [null,'null','https://other.invalid',ctx.origin+'.invalid']){
  assert.equal((await call({token,origin})).status,403);
 }
 assert.equal((await call({token,site:'cross-site'})).status,403);
 assert.equal((await call({token,type:'text/plain'})).status,415);
 assert.equal((await call({token,url:path+'?save=true'})).status,400);
 assert.equal((await call({token,raw:' '.repeat(513)})).status,413);
 assert.equal((await call({token,raw:'{"optIn":false,'+JSON.stringify(inputs).slice(1)})).status,400);
 for(const field of Object.keys(inputs)){
  const body={...inputs};
  delete body[field];
  assert.equal((await call({token,body})).status,400);
 }
 for(const patch of [{optIn:false},{optIn:1},{optIn:'true'},{version:'1'},{policy:'v16'},
  {aiFirst:1},{aiWon:'false'},{cover:null},{bucket:'my private deck'},{bucket:['other']},
  {receipt:'1234'},{receipt:'A'.repeat(32)},{receipt:'0'.repeat(33)},{seed:1},{hand:[]},
  {matchId:'private'},{winner:1},{username:'private'},{cards:['private']},{replay:{}}]){
  const res=await call({token,body:{...inputs,...patch}});
  assert.equal(res.status,400);
  assert.doesNotMatch(JSON.stringify(res.data),/private/);
 }
 assert.deepEqual(rows(stats),[]);
 assert.deepEqual(rows('SELECT * FROM white_sword_receipts'),[]);
 const accepted={status:200,data:{ok:true}};
 const burst=await Promise.all([call({token}),call({cookie:token}),call({token})]);
 for(const res of burst)assert.deepEqual(res,accepted);
 // A changed payload with a previously accepted key cannot rewrite counts.
 assert.deepEqual(await call({token,body:{...inputs,aiWon:true}}),accepted);
 assert.deepEqual(await call({token:other,body:{...inputs,aiWon:true}}),accepted);
 assert.deepEqual(rows(stats),[{policy:'ws697',bucket:'aot',ai_first:1,cover:1,wins:1,losses:1}]);
 assert.deepEqual(await call({cookie:token,body:{...sample(21),cover:false,aiFirst:false,bucket:'other'}}),accepted);
 assert.equal(rows(stats).length,2);
 assert.deepEqual(rows('SELECT * FROM white_sword_stats WHERE bucket=\'other\''),
  [{policy:'ws697',bucket:'other',ai_first:0,cover:0,wins:0,losses:1}]);
 assert.deepEqual(rows('PRAGMA table_info(white_sword_stats)').map(x=>x.name),
  ['policy','bucket','ai_first','cover','wins','losses']);
 assert.deepEqual(rows('PRAGMA table_info(white_sword_receipts)').map(x=>x.name),
  ['receipt_hash','quota_hash','expires_at']);
 const receipts=rows('SELECT * FROM white_sword_receipts');
 assert.equal(receipts.length,3);
 for(const row of receipts){
  assert.match(row.receipt_hash,/^[0-9a-f]{64}$/);
  assert.match(row.quota_hash,/^[0-9a-f]{64}$/);
 }
 const dump=JSON.stringify([receipts,rows(stats)]);
 for(const id of [token,other,inputs.receipt,...rows('SELECT id,username FROM users').flatMap(r=>[r.id,r.username])])
  assert.equal(dump.includes(id),false);
 if(ctx.accounts){
  assert.deepEqual(plain(ctx.accounts.whiteSwordTotals()),rows(stats+' ORDER BY policy,bucket,ai_first,cover'));
  assert.equal((await call({url:path+'/export',method:'GET',token})).status,404);
 }
 for(const name of ['coach_identities','coach_matches','coach_steps','coach_demos','coach_debug_replays','coach_policies'])
  assert.deepEqual(rows('SELECT * FROM '+name),[]);
 for(let i=1;i<=18;i++)assert.deepEqual(await call({token,body:sample(i)}),accepted);
 assert.equal((await call({token,body:sample(19)})).status,429);
 assert.deepEqual(await call({token}),accepted);
 assert.deepEqual(await call({token:other,body:sample(19)}),accepted);
 assert.equal(rows('SELECT sum(wins+losses) AS n FROM white_sword_stats')[0].n,22);
 assert.equal((await call({token,url:'/api/logout',body:{}})).status,200);
 assert.equal((await call({token,body:sample(20)})).status,401);
 // Versions share the same rate limit, but never the same result row.
 assert.deepEqual(await call({token:other,body:{...sample(40),policy:'ws113'}}),accepted);
 assert.deepEqual(rows(stats+" WHERE policy='ws113'"),
  [{policy:'ws113',bucket:'aot',ai_first:1,cover:1,wins:0,losses:1}]);
 assert.equal(rows(stats+" WHERE policy='ws697'").reduce((n,r)=>n+r.wins+r.losses,0),22);

});

test('rolling limit survives sign-in and restart, expires separately from totals and rolls back failures',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-stats-reopen-'));
 const file=join(dir,'test.sqlite');
 let now=1770000000000,sql=openDatabase(file);
 t.after(async()=>{sql.close();await rm(dir,{recursive:true,force:true});});
 let service=createService({sql,now:()=>now});
 const {token}=await service.register(user(3),{ip:'127.0.0.1'});
 for(let i=0;i<20;i++)await service.coach(token,op(sample(i)));
 sql.close();
 sql=openDatabase(file);
 service=createService({sql,now:()=>now});
 const fresh=await service.login(user(3),{ip:'127.0.0.1'});
 now+=86400000-1;
 await assert.rejects(service.coach(fresh.token,op(sample(20))),{status:429});
 assert.deepEqual(await service.coach(fresh.token,op(sample(0))),{ok:true});
 now+=1;
 await service.coach(fresh.token,op(sample(20)));
 assert.equal(sql.get('SELECT count(*) AS n FROM white_sword_receipts').n,1);
 assert.equal(sql.get(stats).losses,21);
 // Abort the second write. Retrying after recovery must not lose the vote.
 let fault=true;
 const wrapped={...sql,run(q,...args){
  if(fault&&q.includes('INSERT INTO white_sword_stats'))throw Error('test-only write failure');
  return sql.run(q,...args);
 }};
 const broken=createService({sql:wrapped,now:()=>now});
 await assert.rejects(broken.coach(token,op(sample(21))),/test-only write failure/);
 assert.equal(sql.get('SELECT count(*) AS n FROM white_sword_receipts').n,1);
 fault=false;
 await broken.coach(token,op(sample(21)));
 assert.equal(sql.get(stats).losses,22);
});
