import {test} from 'node:test';
import assert from 'node:assert/strict';
const load=()=>import('./bench.mjs');
test('all three fictitious fixtures are distinct, A4, and generated without external assets',async()=>{
 const {variants,fixture}=await load();
 assert.deepEqual(Object.keys(variants),['light','medium','heavy']);
 const files=Object.keys(variants).map(fixture);
 assert.ok(files.every(x=>x.includes('合成データ')&&x.includes('width="210mm" height="297mm"')&&!/<!DOCTYPE|<image|<script|href="https?:/i.test(x)));
 assert.ok(files.every((x,i)=>Buffer.byteLength(x)>=variants[Object.keys(variants)[i]].targetBytes));
 assert.equal(new Set(files).size,3);
 assert.throws(()=>fixture('../light'));
});
test('PDF metadata must describe exactly one portrait A4 page',async()=>{
 const {validA4}=await load();
 assert.equal(validA4('Pages:           1\nPage size:       595.276 x 841.89 pts (A4)\n'),true);
 assert.equal(validA4('Pages:           2\nPage size:       595.276 x 841.89 pts (A4)\n'),false);
 assert.equal(validA4('Pages:           1\nPage size:       841.89 x 595.276 pts (A4)\n'),false);
 assert.equal(validA4('Pages:           1\nPage size:       612 x 792 pts (letter)\n'),false);
});
test('renderer exposes only fixed authenticated and input-free routes, with no duplicate in-flight job',async()=>{
 const {makeServer}=await load();
 const token='synthetic_only_token_0123456789_0123456789_0123456789';
 let release, started=0;
 const server=makeServer({token,measure:async variant=>{
  started++;
  await new Promise(r=>{release=r;});
  return {variant,renderMs:12,pdfInfoMs:2,a4:true};
 }});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const base='http://127.0.0.1:'+server.address().port;
  assert.equal((await fetch(base+'/health')).status,200);
  assert.equal((await fetch(base+'/bench/light',{method:'POST'})).status,401);
  assert.equal((await fetch(base+'/bench/anything',{method:'POST',headers:{Authorization:'Bearer '+token}})).status,404);
  const auth={Authorization:'Bearer '+token};
  assert.equal((await fetch(base+'/bench/light',{method:'POST',headers:auth,body:'untrusted'})).status,400);
  const first=fetch(base+'/bench/light',{method:'POST',headers:auth});
  for(let i=0;started===0&&i<50;i++)await new Promise(r=>setTimeout(r,5));
  assert.equal(started,1);
  assert.equal((await fetch(base+'/bench/heavy',{method:'POST',headers:auth})).status,409);
  release();
  assert.deepEqual(await (await first).json(),{variant:'light',renderMs:12,pdfInfoMs:2,a4:true});
 }finally{release?.(); await new Promise(resolve=>server.close(resolve));}
});
test('startup rejects missing or weak benchmark credentials',async()=>{
 const {makeServer}=await load();
 for(const token of ['',undefined,'short-token'])assert.throws(()=>makeServer({token,measure:async()=>({})}));
});
