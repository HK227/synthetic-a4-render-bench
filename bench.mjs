import {createServer} from 'node:http';
import {createHash, timingSafeEqual} from 'node:crypto';
import {execFile} from 'node:child_process';
import {mkdtemp, readFile, rm, rmdir, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {promisify} from 'node:util';
import {performance} from 'node:perf_hooks';

const exec=promisify(execFile);
export const variants=Object.freeze({
 light:{targetBytes:240000,p:300,uses:340,points:65,text:120,curves:8,title:'Light'},
 medium:{targetBytes:280000,p:350,uses:370,points:65,text:80,curves:10,title:'Medium'},
 heavy:{targetBytes:450000,p:520,uses:500,points:72,text:100,curves:14,title:'Heavy'}
});
export function fixture(name){
 if(!Object.hasOwn(variants,name))throw new Error('UNKNOWN_VARIANT');
 const v=variants[name];
 const entries=[];
 for(let j=0;j<v.p;j++){
  let d='M0 1';
  for(let k=0;k<v.points;k++){
   const x=((j*197+k*101)%9300/1000).toFixed(3), y=((j*31+k*71)%3500/1000).toFixed(3);
   d+='L'+x+' '+y;
  }
  entries.push('<path id="p'+j+'" d="'+d+'"/>');
 }
 const body=['<rect width="595" height="842" fill="white"/>',
  '<text x="30" y="34" font-size="16">合成データ　性能検証用　'+v.title+'</text>'];
 for(let j=0;j<v.uses;j++)body.push('<use href="#p'+(j%v.p)+'" x="'+(25+(j%20)*26)+'" y="'+(62+Math.floor(j/20)*22)+'" fill="none" stroke="#222" stroke-width=".3"/>');
 for(let j=0;j<v.text;j++)body.push('<text x="'+(25+(j%6)*90)+'" y="'+(75+Math.floor(j/6)*18)+'" font-size="9">項目'+(j+1)+' '+((j*1531)%9500/100).toFixed(2)+'</text>');
 for(let j=0;j<17;j++)body.push('<line x1="30" y1="'+(62+j*23)+'" x2="555" y2="'+(62+j*23)+'" stroke="#555" stroke-width=".3"/>');
 for(let j=0;j<v.curves;j++){
  const pts=Array.from({length:16},(_,i)=>(55+i*28)+','+(735-i*12-((j*37+i*13)%43))).join(' ');
  body.push('<polyline fill="none" stroke="'+(j%2?'#1565c0':'#d84315')+'" stroke-width=".8" points="'+pts+'"/>');
 }
 return '<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 595 842"><defs>'+entries.join('')+'</defs><g font-family="Noto Serif CJK JP">'+body.join('')+'</g></svg>';
}

export function validA4(info){
 const pages=String(info).match(/^Pages:\s+(\d+)\s*$/m), size=String(info).match(/^Page size:\s+([\d.]+)\s+x\s+([\d.]+)\s+pts\b/m);
 return pages?.[1]==='1'&&!!size&&Math.abs(Number(size[1])-595.276)<3&&Math.abs(Number(size[2])-841.89)<3;
}

export async function measure(variant) {
 const svg=fixture(variant), dir=await mkdtemp(join(tmpdir(),'synthetic-a4-'));
 const svgPath=join(dir,'synthetic.svg'), pdfPath=join(dir,'synthetic.pdf');
 try{
  await writeFile(svgPath,svg,{flag:'wx',mode:0o600});
  const t=performance.now();
  await exec('/usr/bin/inkscape',[svgPath,'--export-area-page','--export-type=pdf','--export-filename='+pdfPath],
   {timeout:20000,maxBuffer:1048576,windowsHide:true});
  const ms=Math.round(performance.now()-t);
  const t2=performance.now();
  const {stdout}=await exec('/usr/bin/pdfinfo',[pdfPath],{timeout:5000,maxBuffer:65536,env:{PATH:'/usr/bin:/bin',LC_ALL:'C'},windowsHide:true});
  const infoMs=Math.round(performance.now()-t2);
  const pdf=await readFile(pdfPath);
  if(!validA4(stdout)||!pdf.subarray(0,5).equals(Buffer.from('%PDF-')))throw new Error('A4_UNVERIFIED');
  return {variant,renderMs:ms,pdfInfoMs:infoMs,a4:true,svgBytes:Buffer.byteLength(svg),pdfBytes:pdf.length};
 }finally{await rm(svgPath,{force:true});await rm(pdfPath,{force:true});await rmdir(dir).catch(()=>{});}
}

export function makeServer({token,measure:run=measure}={}){
 if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43,128}$/.test(token))throw new Error('BENCH_TOKEN_REQUIRED');
 const hash=s=>createHash('sha256').update(s).digest();
 const expected=hash('Bearer '+token);
 let busy=false;
 const server=createServer(async(req,res)=>{
  function send(status,x){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(x));}
  if(req.method==='GET'&&req.url==='/health')return send(200,{status:'ok',mode:'synthetic-render-only'});
  const m=/^\/bench\/(light|medium|heavy)$/.exec(req.url??'');
  if(!m||req.method!=='POST')return send(404,{error:'NOT_FOUND'});
  if(!timingSafeEqual(expected,hash(String(req.headers.authorization??''))))return send(401,{error:'UNAUTHENTICATED'});
  if(req.headers['transfer-encoding']||(req.headers['content-length']??'0')!=='0')return send(400,{error:'NO_INPUT_ALLOWED'});
  if(busy)return send(409,{error:'BUSY'});
  busy=true;
  try{send(200,await run(m[1]));}catch{send(503,{error:'SYNTHETIC_RENDER_FAILED'});}
  finally{busy=false;}
 });
 server.requestTimeout=10000;server.headersTimeout=6000;
 return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const port=Number(process.env.PORT??10000);
 if(!Number.isInteger(port)||port<1||port>65535)throw new Error('INVALID_PORT');
 makeServer({token:process.env.BENCH_TOKEN}).listen(port,'0.0.0.0',()=>console.log('SYNTHETIC_A4_BENCH_READY'));
}
