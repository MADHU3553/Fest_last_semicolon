import {spawn} from 'node:child_process';
import {rmSync,readFileSync} from 'node:fs';
import {SETS} from '../server/questions.js';
const PORT=3911,B='http://localhost:'+PORT,DATA='/tmp/fs_test_db.json',LIMIT_MS=2700*1000*0.02;
rmSync(DATA,{force:true});
let srv;const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function boot(){srv=spawn('node',['server/server.js'],{env:{...process.env,PORT,DATA_FILE:DATA,TIME_SCALE:'0.02'},stdio:'ignore'});for(let i=0;i<50;i++){try{await fetch(B+'/api/state');return}catch{await sleep(100)}}throw new Error('no boot')}
let pass=0,fail=0;const ok=(c,m)=>{c?pass++:(fail++,console.log('FAIL:',m))};
let cookie='';
const api=async(m,p,b,tok,adm)=>{const r=await fetch(B+p,{method:m,headers:{'Content-Type':'application/json',...(tok?{Authorization:'Bearer '+tok}:{}),...(adm?{Cookie:cookie}:{})},body:b?JSON.stringify(b):undefined});const t=await r.text();let j;try{j=JSON.parse(t)}catch{j=t}return{s:r.status,j,h:r.headers}};
const A=(m,p,b)=>api(m,p,b,null,true);
async function arrange(tok,me,set){const q=SETS[set][me.qi];let order=me.question.lines.slice();
  for(let i=0;i<q.lines.length;i++){const j=order.indexOf(q.lines[i],i);if(j!==i){const r=await api('POST','/api/move',{from:j,to:i},tok);if(r.s!==200)return r;order=r.j.question.lines}}return{s:200}}
async function play(tok,set,{wrongFirst=false,slow=0}={}){
  let r=await api('POST','/api/start',null,tok),me=r.j;if(r.s!==200)return 'START'+r.s;
  for(let n=0;n<10;n++){if(slow)await sleep(slow);
    if(!(wrongFirst&&n===0)){const a=await arrange(tok,me,set);if(a.s!==200)return 'ARR'+a.s}
    r=await api('POST','/api/submit',{n},tok);if(r.s!==200)return 'SUB'+r.s+JSON.stringify(r.j);me=r.j}
  return 'done'}
await boot();
ok((await api('GET','/api/admin/overview')).s===401,'admin overview public');
ok((await api('GET','/api/admin/export.csv')).s===401,'csv public');
ok((await api('POST','/api/admin/login',{password:'nope'})).s===401,'bad pw accepted');
const D={college:'VVIT',branch:'CSE',email:'player@vvit.edu',mobile:'9876543210'};
for(const [p,err] of [[{name:'Bhvay',reg:'dd',...D},'INVALID_REG'],[{name:'Bhvay',reg:'---',...D},'INVALID_REG'],[{name:'B',reg:'22CS999',...D},'INVALID_NAME'],[{name:'Bhvay',reg:'a b!c',...D},'INVALID_REG'],[{name:'Bhvay',reg:'22CS999',...D,college:'X'},'INVALID_COLLEGE'],[{name:'Bhvay',reg:'22CS999',...D,branch:''},'INVALID_BRANCH'],[{name:'Bhvay',reg:'22CS999',...D,email:'not-an-email'},'INVALID_EMAIL'],[{name:'Bhvay',reg:'22CS999',...D,mobile:'12345'},'INVALID_MOBILE']]){const x=await api('POST','/api/register',p);ok(x.s===400&&x.j.error===err,'validation '+JSON.stringify(p)+' '+JSON.stringify(x.j))}
for(const [u,code,type] of [['/healthz',200,'json'],['/',200,'html'],['/admin',200,'html'],['/loader.js',200,'javascript'],['/audio/green-light.mp3',200,'audio/mpeg'],['/audio/red-light.mp3',200,'audio/mpeg'],['/audio/theme-chant.mp3',200,'audio/mpeg'],['/vendor/nothing.js',404,''],['/..%2fserver%2fquestions.js',404,'']]){const x=await fetch(B+u);ok(x.status===code||(u.includes('..')&&x.status===200&&(x.headers.get('content-type')||'').includes('html')),'static '+u+' '+x.status);if(type)ok(code===404||(x.headers.get('content-type')||'').includes(type),'type '+u)}
ok((await fetch(B+'/api/stream')).headers.get('x-accel-buffering')==='no','sse buffering header');
let r=await api('POST','/api/admin/login',{password:'VVIT2K26'});ok(r.s===200,'login');
cookie=r.h.get('set-cookie').split(';')[0];ok(/HttpOnly/.test(r.h.get('set-cookie')),'cookie flags');
const P=[];for(let i=0;i<6;i++){const reg='22CS00'+(i+1),x=await api('POST','/api/register',{name:'Player '+i,reg,college:'VVIT College',branch:i%2?'ECE':'CSE',email:`p${i}@vvit.edu`,mobile:`987654321${i}`});ok(x.s===201,'register '+reg);P.push({reg,tok:x.j.token});ok(!JSON.stringify(x.j).includes('"set"'),'set leaked in register response');ok(x.j.me.college==='VVIT College'&&x.j.me.email===`p${i}@vvit.edu`,'profile echoed')}
{await sleep(400);const d=JSON.parse(readFileSync(DATA,'utf8')).participants;P.forEach(p=>p.set=Object.values(d).find(r=>r.reg===p.reg).set)}
const sc={A:0,B:0,C:0};P.forEach(p=>sc[p.set]++);ok(sc.A===2&&sc.B===2&&sc.C===2,'sets not balanced '+JSON.stringify(sc));
{const x=await api('POST','/api/register',{name:'Someone Else',reg:'22cs004',college:'VVIT',branch:'ECE',email:'p3@vvit.edu',mobile:'9876543213'});ok(x.s===200&&x.j.resumed===true&&x.j.token===P[3].tok,'unstarted duplicate must be able to enter')}
ok((await api('POST','/api/register',{name:'player 0',reg:'22CS001',college:'VVIT College',branch:'CSE',email:'p0@vvit.edu',mobile:'9876543210'})).j.resumed===true,'resume failed');
ok((await api('POST','/api/start',null,P[0].tok)).s===409,'start before event');
r=await A('POST','/api/admin/game',{action:'start'});ok(r.s===200&&r.j.game.status==='running','start event');
await A('POST','/api/admin/game',{action:'config',auto:false});
// P3 starts now and then idles: the shared clock must end its game
const t3=Date.now();let s3=await api('POST','/api/start',null,P[3].tok);ok(s3.s===200&&!!s3.j.question&&s3.j.qi===0,'question available immediately');
ok(!JSON.stringify(s3.j).includes(SETS[P[3].set][0].lines.join('","'))&&!('set' in s3.j),'answer data or set leaked');
ok(s3.j.question.title===SETS[P[3].set][0].title&&s3.j.question.tierName==='Easy','question metadata');
const results=await Promise.all([play(P[0].tok,P[0].set),play(P[1].tok,P[1].set,{wrongFirst:true}),play(P[2].tok,P[2].set,{slow:600})]);
ok(results.every(x=>x==='done'),'games failed '+JSON.stringify(results));
for(const [n,rg] of [['Player 0','22CS001'],['Intruder','22CS001'],['player 0','22-cs-001'],['PLAYER  0!','22 cs 001']]){const x=await api('POST','/api/register',{name:n,reg:rg,...D});ok(x.s===409&&x.j.error==='ALREADY_PLAYED','played number could register again: '+n+' '+rg+' '+x.s)}
const fin=await Promise.all(P.slice(0,3).map(p=>api('GET','/api/me',null,p.tok)));
const [e0,e1,e2]=fin.map(x=>x.j);
ok(e0.status==='completed'&&e0.score===240&&e0.correct===10&&e0.accuracy===100&&!e0.question,'P0 '+e0.score+e0.status);
ok(e0.timedOut===false&&e0.seconds<Math.round(LIMIT_MS/1000),'finishing early must end the game before the limit '+e0.seconds);
ok(e1.score===230&&e1.correct===9&&e1.answers[0].ok===false,'P1 '+e1.score);
ok(e2.score===240&&e2.seconds>e0.seconds,'tie-break '+e2.seconds+' vs '+e0.seconds);
ok((await api('POST','/api/submit',{n:9},P[0].tok)).s===409,'submit after game ended');
ok((await api('POST','/api/move',{from:0,to:1},P[0].tok)).s===409,'move after game ended');
await sleep(Math.max(0,LIMIT_MS+1500-(Date.now()-t3)));
const e3=(await api('GET','/api/me',null,P[3].tok)).j;ok(e3.status==='completed'&&e3.timedOut===true&&e3.answers.length===1&&e3.answers[0].auto&&e3.score===0&&e3.seconds===Math.round(LIMIT_MS/1000),'time-up game '+JSON.stringify([e3.status,e3.timedOut,e3.answers.length,e3.seconds]));
// P5: lights, pause, stale/duplicate submit, refresh
let m5=(await api('POST','/api/start',null,P[5].tok)).j;
{const x=await api('POST','/api/register',{name:' PLAYER 5! ',reg:'22-cs-006',...D});ok(x.s===200&&x.j.resumed&&x.j.token===P[5].tok,'active player cannot resume '+x.s);const y=await api('POST','/api/register',{name:'Intruder',reg:'22CS006',...D});ok(y.s===409&&y.j.error==='REG_ALREADY_REGISTERED','active hijack allowed')}
await A('POST','/api/admin/game',{action:'light',light:'red'});
ok((await api('POST','/api/move',{from:0,to:1},P[5].tok)).j.error==='RED_LIGHT','move on red');
ok((await api('POST','/api/submit',{n:0},P[5].tok)).j.error==='RED_LIGHT','submit on red');
await A('POST','/api/admin/game',{action:'light',light:'green'});
ok((await api('POST','/api/move',{from:0,to:1},P[5].tok)).s===200,'move on green');
const o1=(await api('GET','/api/me',null,P[5].tok)).j.question.lines.join('|');ok(o1===(await api('GET','/api/me',null,P[5].tok)).j.question.lines.join('|'),'order unstable');
const l1=(await api('GET','/api/me',null,P[5].tok)).j.secondsLeft;await A('POST','/api/admin/game',{action:'pause'});
ok((await api('POST','/api/move',{from:0,to:1},P[5].tok)).j.error==='EVENT_PAUSED','move while paused');
await sleep(1500);ok((await api('GET','/api/me',null,P[5].tok)).j.secondsLeft===l1,'clock ran while paused');
await A('POST','/api/admin/game',{action:'resume'});
const ac=new AbortController();const sse=await fetch(B+'/api/stream',{signal:ac.signal});const rd=sse.body.getReader();await rd.read();
await A('POST','/api/admin/game',{action:'light',light:'red'});ok(/"light":"red"/.test(new TextDecoder().decode((await rd.read()).value)),'SSE red');ac.abort();
await A('POST','/api/admin/game',{action:'light',light:'green'});
await A('POST','/api/admin/game',{action:'light',light:'red'});await sleep(2300);
const pv=await api('POST','/api/move',{from:0,to:1},P[5].tok);ok(pv.s===423&&pv.j.error==='RED_LIGHT'&&pv.j.penalty===true&&pv.j.penaltyMs===5000&&pv.j.penaltyAddedSec===5,'penalty not applied '+JSON.stringify(pv.j));
ok((await api('POST','/api/move',{from:0,to:1},P[5].tok)).j.penalty===false,'penalty spam within 1s');
await A('POST','/api/admin/game',{action:'light',light:'green'});
const pv3=await api('POST','/api/move',{from:0,to:1},P[5].tok);ok(pv3.s===423&&pv3.j.error==='PENALTY'&&pv3.j.lockMs>3000,'not frozen after red '+JSON.stringify(pv3.j));
ok((await api('GET','/api/me',null,P[5].tok)).j.lockMs>0,'lockMs missing');
await sleep(5300);ok((await api('POST','/api/move',{from:0,to:1},P[5].tok)).s===200,'still frozen after penalty');
await A('POST','/api/admin/game',{action:'config',auto:true,redSec:8,greenSec:20});
await A('POST','/api/admin/game',{action:'light',light:'red'});await sleep(2300);
const pva=await api('POST','/api/move',{from:0,to:1},P[5].tok);ok(pva.s===423&&pva.j.penalty===true&&pva.j.penaltyAddedSec===5&&pva.j.penaltyMs>9500&&pva.j.penaltyMs<11500,'penalty did not stack onto remaining red time '+JSON.stringify(pva.j));
await A('POST','/api/admin/game',{action:'config',auto:false});
await A('POST','/api/admin/game',{action:'light',light:'green'});
ok((await api('GET','/api/me',null,P[5].tok)).j.lockMs>8000,'remaining red+penalty lost after green');
await sleep(Math.max(0,pva.j.penaltyMs+300));ok((await api('POST','/api/move',{from:0,to:1},P[5].tok)).s===200,'still frozen after red+penalty');
let q5=await arrange(P[5].tok,(await api('GET','/api/me',null,P[5].tok)).j,P[5].set);ok(q5.s===200,'arrange');
const s1=await api('POST','/api/submit',{n:0},P[5].tok);ok(s1.s===200&&s1.j.qi===1&&s1.j.question.n===2&&s1.j.answers.length===1,'advance after submit');
ok((await api('POST','/api/submit',{n:0},P[5].tok)).s===409,'double submit of same question accepted');
// admin views (P5 active)
const ov=(await A('GET','/api/admin/overview')).j;
ok(ov.registered===6&&ov.played===5&&ov.completed===4&&ov.active===1&&ov.highest===240,'overview '+JSON.stringify([ov.registered,ov.played,ov.completed,ov.active,ov.highest]));
const lb=(await A('GET','/api/admin/participants')).j.participants;
ok(lb[0].reg==='22CS001'&&lb[1].reg==='22CS003'&&lb[2].reg==='22CS002','leaderboard '+lb.slice(0,3).map(x=>x.reg+':'+x.score+':'+x.seconds));
ok((await A('GET','/api/admin/participants?q=22cs002')).j.participants.length===1,'search');
ok((await A('GET','/api/admin/participants?q=p2@vvit.edu')).j.participants.length===1,'search email');
ok((await A('GET','/api/admin/participants?q=9876543210')).j.participants.length===1,'search mobile');
ok((await A('GET','/api/admin/participants?set='+P[0].set)).j.participants.every(x=>x.set===P[0].set),'set filter');
const det=(await A('GET','/api/admin/participants/'+e0.id)).j.participant;ok(det.questions.length===10&&det.questions[9].tierName==='Hardest (Final Boss)'&&det.rank===1&&['A','B','C'].includes(det.set)&&det.college==='VVIT College'&&det.branch==='CSE'&&det.email==='p0@vvit.edu'&&det.mobile==='9876543210','detail');
{const ev=await api('POST','/api/register',{name:"=cmd|'/C calc'!A0",reg:'EVIL1',...D});await api('POST','/api/start',null,ev.j.token)}
const csv=(await A('GET','/api/admin/export.csv')).j;ok(typeof csv==='string'&&csv.split('\n').length===7&&csv.includes('"\'=cmd')&&csv.includes('"College","Branch","Email","Mobile"')&&csv.includes('"VVIT College"'),'csv');
srv.kill('SIGTERM');await sleep(500);await boot();
r=await api('POST','/api/admin/login',{password:'VVIT2K26'});cookie=r.h.get('set-cookie').split(';')[0];
const ov2=(await A('GET','/api/admin/overview')).j;ok(ov2.registered===7&&ov2.completed===4&&ov2.highest===240&&ov2.game.status==='paused','persistence '+JSON.stringify(ov2.game.status));
ok((await api('GET','/api/me',null,P[0].tok)).j.score===240,'token lost after restart');
await A('POST','/api/admin/game',{action:'resume'});
ok((await api('GET','/api/admin/participants',null,P[0].tok)).s===401,'participant reached admin API');
ok((await A('DELETE','/api/admin/participants/'+e1.id)).s===200,'delete');
ok((await api('GET','/api/me',null,P[1].tok)).s===401,'deleted participant valid');
await A('POST','/api/admin/game',{action:'close'});
ok((await api('GET','/api/me',null,P[5].tok)).j.status==='closed'&&(await A('GET','/api/admin/overview')).j.active===0,'close');
ok((await A('POST','/api/admin/game',{action:'reopen'})).j.game.status==='lobby','reopen');
{
  // Full greenSec (20s) must start AFTER remaining red + penalty finishes, without affecting non-penalized global cycle
  const regP=await api('POST','/api/register',{name:'Shift Player',reg:'22CS888',...D});
  const tokP=regP.j.token;
  await A('POST','/api/admin/game',{action:'config',auto:true,redSec:4,greenSec:20,penaltySec:5});
  await A('POST','/api/admin/game',{action:'start'});
  await api('POST','/api/start',null,tokP);
  await A('POST','/api/admin/game',{action:'light',light:'red'});
  await sleep(2300);
  const pvS=await api('POST','/api/move',{from:0,to:1},tokP);
  ok(pvS.s===423&&pvS.j.penalty===true&&pvS.j.penaltyMs>5800&&pvS.j.penaltyMs<7600,'shifted penaltyMs wrong '+JSON.stringify(pvS.j));
  await sleep(pvS.j.penaltyMs+200);
  const meAfter=(await api('GET','/api/me',null,tokP)).j;
  ok(meAfter.game.personal===true&&meAfter.game.light==='green'&&meAfter.game.remainingMs>18500,'green did not restart at full 20s '+JSON.stringify(meAfter.game));
  ok((await api('POST','/api/move',{from:0,to:1},tokP)).s===200,'move rejected during shifted full 20s green');
  await A('POST','/api/admin/game',{action:'close'});
  await A('POST','/api/admin/game',{action:'reopen'});
  // A participant who starts while the global light is RED must still begin on a fresh full greenSec (20s)
  const regL=await api('POST','/api/register',{name:'Late Starter',reg:'22CS889',...D});
  const tokL=regL.j.token;
  await A('POST','/api/admin/game',{action:'config',auto:true,redSec:4,greenSec:20,penaltySec:5});
  await A('POST','/api/admin/game',{action:'start'});
  await A('POST','/api/admin/game',{action:'light',light:'red'});
  const sL=(await api('POST','/api/start',null,tokL)).j;
  ok(sL.game.personal===true&&sL.game.light==='green'&&sL.game.remainingMs>18500,'late starter did not begin on full 20s green '+JSON.stringify(sL.game));
  ok((await api('POST','/api/move',{from:0,to:1},tokL)).s===200,'late starter move rejected on initial green');
  await A('POST','/api/admin/game',{action:'close'});
  await A('POST','/api/admin/game',{action:'reopen'});
}
{const x=await api('POST','/api/register',{name:'Dotted Reg',reg:'22.cs.777',...D});ok(x.s===201,'dots in reg rejected '+x.s)}
ok((await A('POST','/api/admin/logout')).s===200&&(await A('GET','/api/admin/overview')).s===401,'logout');
console.log(`passed ${pass}, failed ${fail}`);srv.kill();process.exit(fail?1:0);
