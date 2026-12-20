// Renders every screen of public/app.js with stubbed React hooks so template typos / undefined variables show up without a browser.
import vm from 'node:vm';import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const st={i:0,ov:{}};
const ctx={React:{useState:v=>{const i=st.i++;return[i in st.ov?st.ov[i]:(typeof v==='function'?v():v),()=>{}]},useEffect:()=>{},useRef:v=>({current:v}),createElement:()=>({})},
  htm:{bind:()=>(s,...v)=>({s,v})},ReactDOM:{createRoot:()=>({render(){}})},document:{body:{classList:{toggle(){}}},getElementById:()=>({})},
  localStorage:{getItem:()=>null,setItem(){},removeItem(){}},location:{pathname:'/'},EventSource:class{close(){}},fetch:async()=>({status:200,json:async()=>({})}),console,setInterval:()=>0,clearInterval(){},setTimeout:()=>0,clearTimeout(){},confirm:()=>true,Date,Math,JSON,Array,Object,Number,String,Promise};
vm.createContext(ctx);vm.runInContext(src+'\nthis.__c={Landing,Welcome,SetScreen,Challenge,Final,Light,AudioBtn,Game,Admin,fmt};',ctx);
const C=ctx.__c;let bad=0,n=0;
const run=(name,fn,ov={})=>{st.i=0;st.ov=ov;n++;try{const r=fn();if(!r)throw new Error('empty render')}catch(e){bad++;console.log('RENDER FAIL',name,e.message)}};
const game=(o={})=>({status:'running',light:'green',remainingMs:9000,penaltySec:5,greenSec:20,redSec:8,auto:true,serverTime:Date.now(),...o});
const q={n:3,tier:1,tierName:'Medium',points:20,lang:'Python',title:'T',statement:'S',example:{input:'1',output:'2'},lines:['a = 1','b = 2','print(a)']};
const me=(o={})=>({id:'1',name:'N',reg:'R',college:'VVIT',branch:'CSE',email:'n@vvit.edu',mobile:'9876543210',status:'active',qi:2,total:10,answers:[{id:'A1',ok:true,points:10,seconds:5},{id:'A2',ok:false,points:0,seconds:9,auto:true}],score:10,correct:1,accuracy:10,seconds:14,timedOut:false,question:q,secondsLeft:1500,lockMs:0,...o});
const cp=(m,g)=>({me:m,game:g,gRecv:Date.now(),recv:Date.now(),now:Date.now(),tok:'t',apply(){},refresh(){}});
run('Landing',()=>C.Landing({onEnter(){}}));
run('Welcome',()=>C.Welcome({onRegister:async()=>''}));
for(const s of ['running','lobby','paused','closed'])run('SetScreen '+s,()=>C.SetScreen({me:me({status:'registered'}),game:game({status:s}),onStart(){}}));
run('Challenge green',()=>C.Challenge(cp(me(),game())));
run('Challenge red',()=>C.Challenge(cp(me(),game({light:'red'}))));
run('Challenge lock',()=>C.Challenge(cp(me({lockMs:4000,penaltyPendingMs:0}),game())));
run('Challenge paused',()=>C.Challenge(cp(me(),game({status:'paused'}))));
run('Challenge last q + low time',()=>C.Challenge(cp(me({qi:9,secondsLeft:5,question:{...q,n:10,tier:4,tierName:'Hardest (Final Boss)'}}),game())));
run('Final done',()=>C.Final({me:me({status:'completed'})}));run('Final timeup',()=>C.Final({me:me({status:'completed',timedOut:true})}));run('Final closed',()=>C.Final({me:me({status:'closed'})}));
run('AudioBtn on',()=>C.AudioBtn({audioOn:true,onToggle(){}}));
run('AudioBtn off',()=>C.AudioBtn({audioOn:false,onToggle(){}}));
for(const g of [game(),game({light:'red'}),game({status:'paused'}),game({status:'closed'}),game({status:'lobby'}),game({remainingMs:null})])run('Light '+g.status+g.light,()=>C.Light({game:g,gRecv:Date.now(),now:Date.now()}));
const row=(o={})=>({id:'x',rank:1,name:'A',reg:'R1',college:'VVIT',branch:'CSE',email:'a@vvit.edu',mobile:'9876543210',set:'A',status:'completed',finished:true,timedOut:false,qi:9,score:240,correct:10,accuracy:100,seconds:900,penaltySec:5,startedAt:Date.now(),completedAt:Date.now(),questions:Array.from({length:10},(_,i)=>({id:'A'+i,ok:i%2===0,points:10,seconds:5,auto:false,title:'t',lang:'Java',tierName:'Easy'})),...o});
const ov={game:game(),registered:5,played:3,completed:2,active:1,bySet:{A:2,B:1,C:0},highest:240,average:200,leaderboard:[]};
const base={0:true,3:ov,4:[row(),row({id:'y',rank:2,status:'active',finished:false,college:'',branch:'',email:'',mobile:'',questions:[],score:0}),row({id:'z',rank:3,timedOut:true,score:0})]};
run('Admin dashboard',()=>C.Admin(),base);
run('Admin detail+delete',()=>C.Admin(),{...base,7:row(),8:row()});
run('Admin login',()=>C.Admin(),{0:false});run('Admin loading',()=>C.Admin(),{});
run('Admin lobby/closed',()=>C.Admin(),{...base,3:{...ov,game:game({status:'closed'})}});
// regression: a server response that arrives just after the last clock tick (recv > now) must not show a penalty or move the timer
{const j=r=>JSON.stringify(r),now=Date.now();
 st.i=0;st.ov={};let r=C.Challenge({...cp(me({lockMs:0,secondsLeft:1500}),game()),recv:now+240,now});n++;if(j(r).includes('PENALTY FREEZE')){bad++;console.log('RENDER FAIL phantom penalty overlay')}
 n++;if(!j(r).includes('25:00')){bad++;console.log('RENDER FAIL timer jumped when response arrived after the tick')}
 st.i=0;r=C.Challenge({...cp(me({lockMs:4000}),game()),recv:now+240,now});n++;if(!j(r).includes('PENALTY FREEZE')||!j(r).includes('PENALTY +')||!j(r).includes('RED LIGHT')||!/\b5\b/.test(j(r))){bad++;console.log('RENDER FAIL real penalty not shown')}
 st.i=0;r=C.Light({game:game({remainingMs:9000}),gRecv:now+240,now});n++;if(!j(r).includes('9s')||j(r).includes('10s')){bad++;console.log('RENDER FAIL light countdown jumped')}
 st.i=0;r=C.Light({game:game({light:'green',remainingMs:19000}),gRecv:now,now,lockMs:3000});n++;if(!j(r).includes('RED LIGHT')||!j(r).includes('3s')||j(r).includes('GREEN LIGHT')){bad++;console.log('RENDER FAIL penalty did not keep red light')}}
console.log(`render smoke: ${n-bad}/${n} screens rendered`);process.exit(bad?1:0);
