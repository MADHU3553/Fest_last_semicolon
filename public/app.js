// THE FINAL SEMICOLON frontend. No build step. All game logic lives on the server; this file only renders and calls the API.
const {useState,useEffect,useRef}=React;
const html=htm.bind(React.createElement);
const TIER_OF=[0,0,0,1,1,1,2,2,3,4],TN=['Easy','Medium','Hard','Very Hard','Final Boss'],PTS=[10,20,30,40,50],SYM=['○','△','□','◇','✕'],MAX=240;
const fmt=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0');
const api=async(m,p,b,tok)=>{try{const r=await fetch(p,{method:m,credentials:'same-origin',headers:{'Content-Type':'application/json',...(tok?{Authorization:'Bearer '+tok}:{})},body:b?JSON.stringify(b):undefined});let j=null;try{j=await r.json()}catch(e){}return{s:r.status,j}}catch(e){return{s:0,j:null}}};
function useNow(ms){const[n,setN]=useState(Date.now());useEffect(()=>{const t=setInterval(()=>setN(Date.now()),ms||200);return()=>clearInterval(t)},[]);return n}
const Syms=()=>html`<div class="syms" aria-hidden="true"><span>○</span><span>△</span><span>□</span></div>`;

const GameAudio=(()=>{
  const URLS={green:'/audio/green-light.mp3',red:'/audio/red-light.mp3',theme:'/audio/theme-chant.mp3'};
  let ctx=null,master=null,bufs={},loading=null,seq=0,nodes=[],curActive=false,curLight=null,curMuted=false,pending=false;
  const getAC=()=>typeof window!=='undefined'&&(window.AudioContext||window.webkitAudioContext)||null;
  function ensureCtx(){
    const AC=getAC();if(!AC)return null;
    if(!ctx){ctx=new AC();master=ctx.createGain();master.connect(ctx.destination);}
    return ctx;
  }
  function preload(){
    const c=ensureCtx();if(!c)return Promise.resolve();
    if(bufs.green&&bufs.red&&bufs.theme)return Promise.resolve();
    if(loading)return loading;
    loading=Promise.all(Object.entries(URLS).map(async([k,u])=>{
      const r=await fetch(u);if(!r.ok)throw new Error('audio '+k);
      const ab=await r.arrayBuffer();
      bufs[k]=await c.decodeAudioData(ab);
    })).catch(()=>{loading=null});
    return loading;
  }
  function track(src,gain){
    const item={src,gain};nodes.push(item);
    src.onended=()=>{const i=nodes.indexOf(item);if(i>=0)nodes.splice(i,1);try{gain.disconnect()}catch{}};
  }
  function stopAll(immediate){
    seq++;pending=false;
    const old=nodes.splice(0);
    if(!old.length)return;
    const now=ctx?ctx.currentTime:0;
    for(const {src,gain} of old){
      try{
        if(!immediate&&ctx&&ctx.state==='running'){
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(gain.gain.value,now);
          gain.gain.linearRampToValueAtTime(0.0001,now+0.025);
          src.stop(now+0.03);
        }else{src.stop()}
      }catch{}
    }
  }
  async function playGreen(mySeq,skipCue){
    await preload();
    if(mySeq!==seq||!curActive||curMuted||curLight!=='green')return;
    if(!ctx||ctx.state!=='running'){pending=true;return}
    const t0=ctx.currentTime+0.01;
    let themeAt=t0;
    if(!skipCue&&bufs.green){
      const cue=ctx.createBufferSource();cue.buffer=bufs.green;
      const g=ctx.createGain();g.gain.setValueAtTime(0.95,t0);
      cue.connect(g);g.connect(master);cue.start(t0);track(cue,g);
      themeAt=t0+Math.max(0.05,bufs.green.duration);
    }
    if(bufs.theme){
      const th=ctx.createBufferSource();th.buffer=bufs.theme;th.loop=true;
      const g=ctx.createGain();g.gain.setValueAtTime(0.8,themeAt);
      th.connect(g);g.connect(master);th.start(themeAt);track(th,g);
    }
  }
  async function playRed(mySeq){
    await preload();
    if(mySeq!==seq||!curActive||curMuted||curLight!=='red')return;
    if(!ctx||ctx.state!=='running'){pending=true;return}
    const t0=ctx.currentTime+0.01;
    if(bufs.red){
      const cue=ctx.createBufferSource();cue.buffer=bufs.red;
      const g=ctx.createGain();g.gain.setValueAtTime(0.95,t0);
      cue.connect(g);g.connect(master);cue.start(t0);track(cue,g);
    }
  }
  function unlock(){
    const c=ensureCtx();preload();
    if(c&&c.state==='suspended'){
      c.resume().then(()=>{
        if(pending&&curActive&&!curMuted&&!nodes.length){
          pending=false;
          if(curLight==='green')playGreen(++seq,false);
        }
      }).catch(()=>{});
    }
  }
  function sync(active,light,muted){
    const prevA=curActive,prevL=curLight,prevM=curMuted;
    curActive=active;curLight=light;curMuted=muted;
    if(!active||muted){if(prevA&&!prevM)stopAll(false);else if(!active)stopAll(false);return}
    preload();
    if(ctx&&ctx.state==='suspended'){cResume();return}
    if(!prevA||prevL!==light){
      stopAll(false);
      const mySeq=seq;
      if(light==='green')playGreen(mySeq,false);
      else if(light==='red')playRed(mySeq);
    }else if(prevM&&!muted){
      stopAll(false);
      const mySeq=seq;
      if(light==='green')playGreen(mySeq,true);
    }
  }
  function cResume(){
    pending=true;
    if(ctx)ctx.resume().then(()=>{
      if(pending&&curActive&&!curMuted&&!nodes.length){
        pending=false;
        if(curLight==='green')playGreen(++seq,false);
      }
    }).catch(()=>{});
  }
  return {preload,unlock,sync,stopAll};
})();

function AudioBtn({audioOn=true,onToggle}){
  const on=!!audioOn;
  return html`<button type="button" class=${'sg-audio '+(on?'on':'off')} onClick=${onToggle}
    aria-pressed=${on} aria-label=${on?'Turn off background music':'Turn on background music'}
    title=${on?'Music ON — click to turn off':'Music OFF — click to turn on'}>
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
      ${on
        ?html`<path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>`
        :html`<line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>`}
    </svg>
    <span class="aud-txt disp">${on?'ON':'OFF'}</span>
  </button>`;
}

function Light({game,gRecv,now,lockMs=0,endAt=null}){
  if(!game)return null;
  const serverRem=game.remainingMs!=null
    ?(endAt!=null?Math.max(0,Math.ceil((endAt-now)/1000)):Math.max(0,Math.ceil((game.remainingMs-Math.max(0,now-gRecv))/1000)))
    :null;
  const lockSec=lockMs>0?Math.ceil(lockMs/1000):0;
  const serverRed=game.status==='running'&&game.light==='red';
  const red=game.status==='running'&&(serverRed||lockSec>0);
  const rem=game.status==='running'
    ?(serverRed?(lockSec>0?Math.max(serverRem||0,lockSec):serverRem):(lockSec>0?lockSec:serverRem))
    :null;
  const cls=game.status==='running'?(red?'r':'g'):'p';
  const txt=game.status==='running'?(red?'RED LIGHT':'GREEN LIGHT'):game.status==='paused'?'PAUSED':game.status==='closed'?'CLOSED':'LOBBY';
  // the doll itself is anchored to the tree in the arena background (.arena-doll) and swaps via body.light-red
  return html`<span class=${'sg-signal '+cls} role="status">
    <span class="sig-lamps" aria-hidden="true"><i class="lamp-r"></i><i class="lamp-g"></i></span>
    <span class="sig-txt disp">${txt}</span>
    ${rem!=null&&game.status==='running'&&html`<span class="sig-sec mono">${rem+'s'}</span>`}
  </span>`;
}

function Welcome({onRegister,audioOn=true,onToggleAudio}){
  const[name,setName]=useState(''),[reg,setReg]=useState(''),[college,setCollege]=useState(''),[branch,setBranch]=useState(''),[email,setEmail]=useState(''),[mobile,setMobile]=useState(''),[err,setErr]=useState(''),[busy,setBusy]=useState(false);
  const ready=name.trim()&&reg.trim()&&college.trim()&&branch.trim()&&email.trim()&&mobile.trim();
  const go=async()=>{GameAudio.unlock();setBusy(true);setErr(await onRegister(name,reg,college,branch,email,mobile));setBusy(false)};
  const onEnter=e=>{if(e.key==='Enter'&&ready&&!busy)go()};
  return html`<div class="wrap arena-wrap">
    <div class="play-top">
      <div class="sg-brand"><span class="sg-brand-syms" aria-hidden="true">○△□</span><h1 class="sg-brand-title disp">THE FINAL <b>SEMICOLON</b></h1></div>
      <div class="hud-right">
        <${AudioBtn} audioOn=${audioOn} onToggle=${onToggleAudio}/>
        <div class="sg-syms-chip hud-hide-sm" aria-hidden="true"><span>○</span><span>△</span><span>□</span></div>
      </div>
    </div>
    <div class="card"><h2 class="disp">Register to play</h2>
      <p class="tagl">Every Line Matters. One Right Order. Perfect Execution.</p>
      <div class="form">
        <label>Full name<input value=${name} onInput=${e=>setName(e.target.value)} maxlength="60" autocomplete="name" placeholder="Your full name" onKeyDown=${onEnter}/></label>
        <label>Registration number<input value=${reg} onInput=${e=>setReg(e.target.value)} maxlength="30" autocomplete="off" placeholder="e.g. 22CS001" onKeyDown=${onEnter}/></label>
        <label>College name<input value=${college} onInput=${e=>setCollege(e.target.value)} maxlength="100" autocomplete="organization" placeholder="e.g. VVIT" onKeyDown=${onEnter}/></label>
        <label>Branch<input value=${branch} onInput=${e=>setBranch(e.target.value)} maxlength="40" autocomplete="off" placeholder="e.g. CSE" onKeyDown=${onEnter}/></label>
        <label>Email<input type="email" value=${email} onInput=${e=>setEmail(e.target.value)} maxlength="100" autocomplete="email" placeholder="e.g. name@college.edu" onKeyDown=${onEnter}/></label>
        <label>Mobile number<input type="tel" value=${mobile} onInput=${e=>setMobile(e.target.value)} maxlength="20" autocomplete="tel" placeholder="e.g. 9876543210" onKeyDown=${onEnter}/></label>
      </div>
      ${err&&html`<div class="fb no2" role="alert">${err}</div>`}
      <button class="primary big disp" disabled=${busy||!ready} onClick=${go}>Enter the game</button>
      <p class="note">Already registered? Enter the same name and registration number with your details to continue on any device.</p>
    </div></div>`;
}

function SetScreen({me,game,onStart,audioOn=true,onToggleAudio}){
  const open=game&&game.status==='running';
  const pid=me.playerNo||'456';
  return html`<div class="wrap arena-wrap">
    <div class="play-top">
      <div class="sg-brand"><span class="sg-brand-syms" aria-hidden="true">○△□</span><span class="sg-brand-title disp">GET <b>READY</b></span><span class="pnum"><small>PLAYER</small><b>${pid}</b></span></div>
      <div class="hud-right">
        <${AudioBtn} audioOn=${audioOn} onToggle=${onToggleAudio}/>
      </div>
    </div>
    <div class="card" style=${{textAlign:'left'}}>
      <div class="id-reveal" role="status" aria-label=${'Your Player ID number is #'+pid+' for the arena'}>
        <div class="id-patch">
          <span class="id-label">PLAYER</span>
          <b class="id-digits mono">${pid}</b>
        </div>
        <div class="id-meta">
          <div class="id-title disp">Your Player ID number is <b>#${pid}</b> for the arena</div>
        </div>
      </div>
      <h2 class="disp">Rules of the game</h2>
      <ul class="rules">
        <li>Ten questions, rising from Easy to the Final Boss, in Java or Python. Your questions are assigned to you at random.</li>
        <li>You have <b>30 minutes in total</b>. The clock starts when you press Start and runs for all ten questions together.</li>
        <li>Arrange the shuffled lines of each program into the right order. Drag them, or use the arrows.</li>
        <li><b>Submitting is final.</b> You cannot return to a submitted question. If you submit all ten before time runs out, the game ends at once.</li>
        <li>When the 30 minutes end, your current arrangement is submitted and unanswered questions score nothing.</li>
        <li><b style=${{color:'var(--ok)'}}>Green light:</b> you may move lines and submit. <b style=${{color:'var(--bad)'}}>Red light:</b> do not touch anything. The clock keeps running. If you move or submit during a red light, you are penalised: you are frozen immediately for ${game&&game.penaltySec!=null?game.penaltySec:5} seconds.</li>
      </ul>
      <div class="tiers">${TN.map((n,i)=>html`<div key=${n}><b>${SYM[i]}</b>${n}</div>`)}</div>
      <button class="primary big disp" disabled=${!open} onClick=${onStart}>${open?'Start challenge':'Waiting for the organisers to start'}</button>
    </div></div>`;
}

function Challenge({me,game,gRecv,recv,now,tok,apply,refresh,onPenalty,clockEndAt=null,lightEndAt=null,lockEndAt=null,audioOn=true,onToggleAudio}){
  const q=me.question,[list,setList]=useState(q.lines),[drag,setDrag]=useState(null),[over,setOver]=useState(null),[busy,setBusy]=useState(false),[msg,setMsg]=useState(''),[toast,setToast]=useState(null),[ask,setAsk]=useState(false),[penFlash,setPenFlash]=useState(null);
  const scrollRef=useRef(null);
  useEffect(()=>{setList(q.lines);setMsg('');setAsk(false);if(scrollRef.current)scrollRef.current.scrollTop=0},[q.n]);
  useEffect(()=>{const a=me.answers[me.answers.length-1];if(!a)return;setToast(a);const t=setTimeout(()=>setToast(null),3500);return()=>clearTimeout(t)},[me.answers.length]);
  const since=game.status==='running'?Math.max(0,now-recv):0; // freeze elapsed interpolation while paused; never go negative
  const left=clockEndAt!=null
    ?(game.status==='running'?Math.max(0,Math.ceil((clockEndAt-now)/1000)):Math.max(0,Math.ceil((me.remainingMs!=null?me.remainingMs:me.secondsLeft*1000)/1000)))
    :(me.remainingMs!=null?Math.max(0,Math.ceil((me.remainingMs-since)/1000)):Math.max(0,me.secondsLeft-Math.floor(since/1000)));
  const serverRed=game.status==='running'&&game.light==='red';
  const lock=lockEndAt!=null
    ?(game.status==='running'?Math.max(0,lockEndAt-now):Math.max(0,me.lockMs||0))
    :(me.lockMs>0?Math.max(0,me.lockMs-since):0);
  const red=game.status==='running'&&(serverRed||lock>0);
  const dead=game.status!=='running'||lock>0||busy;
  const cls=left<=10?'c':left<=60?'w':'';
  useEffect(()=>{if(red)setAsk(false)},[red]);
  useEffect(()=>{if(lock<=0)setPenFlash(null)},[lock>0]);
  useEffect(()=>{if(!msg)return;const t=setTimeout(()=>setMsg(''),4000);return()=>clearTimeout(t)},[msg]);
  async function poke(body,kind){ // an attempt on red: the server rejects it and applies the penalty immediately
    const r=kind==='move'?await api('POST','/api/move',body,tok):await api('POST','/api/submit',{n:me.qi},tok);
    if(r.j&&r.j.penalty){
      const added=r.j.penaltyAddedSec||(game&&game.penaltySec)||5;
      const ms=r.j.penaltyMs||added*1000;
      setPenFlash({id:Date.now(),sec:added});
      if(onPenalty)onPenalty(ms);
      setMsg('PENALTY +'+added+'s! You moved during the red light. Red light continues for '+Math.ceil(ms/1000)+'s.');
    }else{
      setMsg('Red light. Do not move.');
    }
    refresh();
  }
  async function move(f,t){
    if(dead||f===null||t<0||t>=list.length||f===t)return;
    if(red){poke({from:f,to:t},'move');return}
    const a=list.slice();const[x]=a.splice(f,1);a.splice(t,0,x);setList(a);setBusy(true);setMsg('');
    const r=await api('POST','/api/move',{from:f,to:t},tok);setBusy(false);
    if(r.s===200&&r.j.question)setList(r.j.question.lines);
    else{setMsg(r.j&&r.j.error==='PENALTY'?'Penalty freeze. Wait for it to end.':'Move rejected.');const m=await api('GET','/api/me',null,tok);if(m.s===200&&m.j.question)setList(m.j.question.lines)}
  }
  async function submit(){
    if(dead)return;if(red){poke(null,'submit');return}
    setAsk(false);setBusy(true);const r=await api('POST','/api/submit',{n:me.qi},tok);setBusy(false);
    if(r.s===200)apply(r.j);else{setMsg(r.j&&r.j.error==='PENALTY'?'Penalty freeze. Wait for it to end.':'Submit rejected.');refresh()}
  }
  const look=red||dead;
  const penAmt=penFlash?penFlash.sec:(game&&game.penaltySec!=null?game.penaltySec:5);
  return html`<div class="wrap play-wrap">
    ${red&&lock<=0&&html`<div class="redov"><b>RED LIGHT · DO NOT MOVE</b></div>`}
    ${game.status==='running'&&lock>0&&html`<div class="redov penaltyov" style=${{background:'rgba(160,0,20,.32)',boxShadow:'inset 0 0 160px rgba(255,0,40,.75)'}}><div class="redov-stack"><b>RED LIGHT · PENALTY FREEZE · ${Math.ceil(lock/1000)}s</b><span key=${penFlash?penFlash.id:'p'} class=${'pen-badge disp'+(penFlash?' pop':'')}>PENALTY +${penAmt}s</span></div></div>`}
    ${game.status==='paused'&&html`<div class="redov" style=${{background:'rgba(60,40,0,.4)',boxShadow:'inset 0 0 160px rgba(255,176,32,.5)'}}><b>EVENT PAUSED</b></div>`}
    ${!look&&left<=10&&html`<div class="flash"></div>`}
    <div class="play-top">
      <div class="sg-brand"><span class="sg-brand-syms" aria-hidden="true">○△□</span><span class="sg-brand-title disp">THE FINAL <b>SEMICOLON</b></span></div>
      <div class="hud-right">
        <${AudioBtn} audioOn=${audioOn} onToggle=${onToggleAudio}/>
        <${Light} game=${game} gRecv=${gRecv} now=${now} lockMs=${lock} endAt=${lightEndAt}/>
        <div class=${'sg-clock '+cls} role="timer" title="Time left for the whole game">
          <span class="clk-label">TIME</span>
          <span class="clk-val mono">${fmt(left)}</span>
        </div>
      </div>
    </div>
    <div class="play-panel">
  <div class="who">
    <span class="pnum"><small>PLAYER</small><b>${me.playerNo||'456'}</b></span>
    <span class="q-badge disp">QUESTION <b>${q.n}</b> <span>/ 10</span></span>
  </div>
    <div class="play-scroll" ref=${scrollRef}>
    ${toast&&html`<div class=${'fb '+(toast.ok?'ok':'no2')} role="status">Question ${me.answers.length}: ${toast.ok?'Correct.':'Incorrect.'}</div>`}
    <div class="q"><h2 class="disp">${q.title}</h2><p>${q.statement}</p>
      <p class="mono" style=${{fontSize:13,marginTop:-6}}>Example input: ${q.example.input} → output: ${q.example.output}</p></div>
    <div class="editor">
      <div class="edbar"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span class="mono" style=${{marginLeft:6}}>Code</span></div>
      <div class="lines">${list.map((x,i)=>html`<div key=${i+x} class=${'ln'+(look?' frozen':'')+(drag===i?' drag':'')+(over===i&&drag!==i?' over':'')}
        draggable=${!dead} onDragStart=${()=>setDrag(i)} onDragOver=${e=>{e.preventDefault();setOver(i)}}
        onDrop=${e=>{e.preventDefault();move(drag,i);setDrag(null);setOver(null)}} onDragEnd=${()=>{setDrag(null);setOver(null)}}>
        <span class="no mono">${(i+1)+')'}</span><code class="code mono">${x}</code>
        <span class="mv"><button disabled=${dead||i===0} onClick=${()=>move(i,i-1)} aria-label=${'Move line '+(i+1)+' up'}>▲</button>
        <button disabled=${dead||i===list.length-1} onClick=${()=>move(i,i+1)} aria-label=${'Move line '+(i+1)+' down'}>▼</button></span></div>`)}</div>
    </div>
    ${msg&&html`<div class="fb no2" role="alert">${msg}</div>`}
    </div>
    <div class="acts">${ask&&!dead&&!red?html`<span class="note">Submit this answer? You cannot come back to this question.</span><button class="primary disp" onClick=${submit}>Yes, submit</button><button onClick=${()=>setAsk(false)}>Cancel</button>`:html`<button class="primary disp" disabled=${dead} onClick=${()=>red?submit():setAsk(true)}>${q.n===10?'Submit final answer':'Submit'}</button>`}</div>
    </div>
  </div>`;
}



function Final({me,onNext,audioOn=true,onToggleAudio}){
  const closed=me.status==='closed';
  const msg=me.accuracy===100
    ?'Flawless. Every line in its place.'
    :me.accuracy>=70
    ?'Strong run.'
    :me.accuracy>=40
    ?'Decent effort.'
    :'Tough game. Review the basics and come back stronger.';

  return html`<div class="stage">
    <div class="play-top">
      <div class="sg-brand"><span class="sg-brand-syms" aria-hidden="true">○△□</span><span class="sg-brand-title disp">THE FINAL <b>SEMICOLON</b></span></div>
      <div class="hud-right"><${AudioBtn} audioOn=${audioOn} onToggle=${onToggleAudio}/></div>
    </div>
    <div class="stage-panel">
    <${Syms}/>
    <h2 class="disp unl">${closed?'Event closed':me.timedOut?'Time is up':'Game over'}</h2>
    <div class="done"><span class="pnum" style=${{marginRight:8}}><small>PLAYER</small>${me.playerNo||'456'}</span>${me.name} · ${me.reg}${(me.branch||me.college)?' · '+[me.branch,me.college].filter(Boolean).join(' · '):''}</div>

    <div class="stats">
      <div class="stat"><b>${me.score}/${MAX}</b><span>Total score</span></div>
      <div class="stat"><b>${me.correct}/10</b><span>Correct</span></div>
      <div class="stat"><b>${me.accuracy}%</b><span>Accuracy</span></div>
      <div class="stat">
        <b class="mono" style=${{fontSize:24}}>${fmt(me.seconds)}</b>
        <span>Time taken</span>
      </div>
    </div>

    <div class="rounds">
      ${Array.from({length:10},(_,i)=>{
        const a=me.answers[i];
        const c=a?(a.ok?'var(--ok)':'var(--bad)'):'var(--line)';
        return html`<span key=${i} style=${{color:c,borderColor:c}}>${i+1}</span>`;
      })}
    </div>

    <p>${msg}</p>
    <div class="note">
      Your result is saved on the organisers' server.
      Rankings are announced by the organisers.
    </div>

    <button
      class="btn"
      type="button"
      onClick=${()=>{if(confirm('Clear this result screen and register the next participant? Your result is saved on the server.'))onNext()}}
    >
      NEXT PARTICIPANT
    </button>
  </div></div>`;
}





function Game(){
  const[tok,setTok]=useState(()=>localStorage.getItem('fs_token')||''),
       [me,setMe]=useState(null),
       [recv,setRecv]=useState(0),
       [gState,setGState]=useState({g:null,recv:0}),
       [audioOn,setAudioOn]=useState(()=>{try{return localStorage.getItem('fs_audio_muted')!=='1'}catch{return true}});
  const game=gState.g,gRecv=gState.recv;

  const toggleAudio=()=>{
    setAudioOn(prev=>{
      const next=!prev;
      try{localStorage.setItem('fs_audio_muted',next?'0':'1')}catch{}
      if(next)GameAudio.unlock();
      return next;
    });
  };

  useEffect(()=>{
    GameAudio.preload();
    const u=()=>GameAudio.unlock();
    if(typeof window!=='undefined'){
      window.addEventListener('pointerdown',u,{passive:true});
      window.addEventListener('keydown',u,{passive:true});
    }
    return()=>{
      if(typeof window!=='undefined'){
        window.removeEventListener('pointerdown',u);
        window.removeEventListener('keydown',u);
      }
      GameAudio.stopAll(true);
    };
  },[]);

  const now=useNow();
  const lastSyncRef=useRef(0);
  const clockAnchorRef=useRef({endAt:null,status:null});
  const lightAnchorRef=useRef({key:'',endAt:null});
  const personalLightAnchorRef=useRef({key:'',endAt:null});
  const lockAnchorRef=useRef({endAt:null});
  const DRIFT=800; // ignore sub-second network jitter so countdowns tick evenly every 1.000s

  const usePersonal=!!(me&&me.status==='active'&&game&&game.status==='running'&&me.game&&me.game.personal);
  const effGame=usePersonal?me.game:game;
  const effGRecv=usePersonal?recv:gRecv;
  const effLightEndAt=effGame&&effGame.status==='running'&&effGame.remainingMs!=null
    ?(usePersonal?personalLightAnchorRef.current.endAt:lightAnchorRef.current.endAt)
    :null;
  const lockEndAt=me&&me.status==='active'&&me.lockMs>0&&effGame&&effGame.status==='running'?lockAnchorRef.current.endAt:null;
  const clockEndAt=me&&me.status==='active'&&effGame&&effGame.status==='running'?clockAnchorRef.current.endAt:null;
  const lockMsNow=lockEndAt!=null?Math.max(0,lockEndAt-now):0;
  const effRemNow=effLightEndAt!=null?Math.max(0,effLightEndAt-now):(effGame&&effGame.remainingMs!=null?Math.max(0,effGame.remainingMs-Math.max(0,now-effGRecv)):null);
  const isPlaying=!!(me&&me.status==='active'&&me.question&&effGame&&effGame.status==='running');
  const isRed=!!(me&&me.status==='active'&&effGame&&effGame.status==='running'&&(effGame.light==='red'||lockMsNow>0));
  const curLight=isRed?'red':(effGame?effGame.light:'green');
  const needSync=isPlaying&&((lockMsNow===0&&me&&me.lockMs>0)||(effRemNow===0&&effGame&&effGame.remainingMs>0));
  useEffect(()=>{GameAudio.sync(isPlaying,curLight,!audioOn)},[isPlaying,curLight,audioOn]);
  useEffect(()=>{document.body.classList.toggle('light-red',isRed);return()=>document.body.classList.remove('light-red')},[isRed]);

  const pinLight=(ref,g,at)=>{
    if(g&&g.status==='running'&&g.remainingMs!=null){
      const key=g.status+':'+g.light+':'+(g.personal?'p':'g'),end=at+g.remainingMs,cur=ref.current;
      if(cur.key!==key||cur.endAt==null||Math.abs(end-cur.endAt)>DRIFT)ref.current={key,endAt:end};
    }else{ref.current={key:'',endAt:null}}
  };

  const applyLock=ms=>{
    const at=Date.now();
    lockAnchorRef.current={endAt:at+ms};
    setMe(prev=>{
      if(!prev)return prev;
      const isPers=!!(prev.game&&(prev.game.personal||prev.game.auto));
      if(isPers)personalLightAnchorRef.current={key:'running:red:p',endAt:at+ms};
      return{...prev,lockMs:ms,game:prev.game?{...prev.game,light:'red',remainingMs:ms,personal:isPers}:prev.game};
    });
    setRecv(at);
  };

  const keep=(g,at)=>{
    if(!g)return;
    const t=at||Date.now();
    setGState(prev=>{
      if(prev.g&&(g.serverTime||0)<(prev.g.serverTime||0))return prev; // reject stale response without bumping recv
      pinLight(lightAnchorRef,g,t);
      return{g,recv:t};
    });
  };

  const apply=j=>{
    const at=Date.now();
    const st=j.game?j.game.status:null;
    const remMs=j.remainingMs!=null?j.remainingMs:(j.secondsLeft!=null?j.secondsLeft*1000:null);
    if(j.status==='active'&&st==='running'&&remMs!=null){
      const end=at+remMs,cur=clockAnchorRef.current;
      if(cur.endAt==null||cur.status!=='running'||Math.abs(end-cur.endAt)>DRIFT)clockAnchorRef.current={endAt:end,status:st};
    }else{clockAnchorRef.current={endAt:null,status:st}}
    if(j.status==='active'&&st==='running'&&j.lockMs>0){
      const end=at+j.lockMs,cur=lockAnchorRef.current;
      if(cur.endAt==null||Math.abs(end-cur.endAt)>DRIFT)lockAnchorRef.current={endAt:end};
    }else{lockAnchorRef.current={endAt:null}}
    if(j.game&&j.game.personal)pinLight(personalLightAnchorRef,j.game,at);
    else personalLightAnchorRef.current={key:'',endAt:null};
    setMe(j);
    setRecv(at);
    if(j.game&&!j.game.personal)keep(j.game,at);
    else if(j.game)setGState(prev=>prev.g?{g:{...prev.g,status:j.game.status},recv:prev.recv}:{g:j.game,recv:at});
  };

  const clearParticipantSession=()=>{
    localStorage.removeItem('fs_token');
    clockAnchorRef.current={endAt:null,status:null};
    lightAnchorRef.current={key:'',endAt:null};
    personalLightAnchorRef.current={key:'',endAt:null};
    lockAnchorRef.current={endAt:null};
    setTok('');
    setMe(null);
    setGState({g:null,recv:0});
    setRecv(0);
  };

  const refresh=async()=>{
    if(!tok)return;

    const r=await api('GET','/api/me',null,tok);

    if(r.s===401){
      clearParticipantSession();
      return;
    }

    if(r.s===200){
      apply(r.j);
    }
  };

  const isDone=!!(me&&(me.status==='completed'||me.status==='closed'));
  useEffect(()=>{
    if(!tok||isDone)return;

    refresh();

    const t=setInterval(refresh,1500);

    return ()=>clearInterval(t);
  },[tok,isDone]);

  useEffect(()=>{
    if(needSync&&Date.now()-lastSyncRef.current>400){lastSyncRef.current=Date.now();refresh()}
  },[needSync]);

  useEffect(()=>{
    const es=new EventSource('/api/stream');

    es.onmessage=e=>{
      keep(JSON.parse(e.data),Date.now());
    };

    return ()=>es.close();
  },[]);

  useEffect(()=>{
    const block=e=>e.preventDefault();
    document.addEventListener('contextmenu',block);
    return ()=>document.removeEventListener('contextmenu',block);
  },[]);

  useEffect(()=>{
    const t=setInterval(async()=>{
      const r=await api('GET','/api/state');

      if(r.s===200){
        keep(r.j,Date.now());
      }
    },4000);

    return ()=>clearInterval(t);
  },[]);

  async function register(name,reg,college,branch,email,mobile){
    const r=await api('POST','/api/register',{name,reg,college,branch,email,mobile});

    if(r.s===201||r.s===200){
      localStorage.setItem('fs_token',r.j.token);
      setTok(r.j.token);
      apply(r.j.me);
      return '';
    }

    if(r.j&&r.j.error==='ALREADY_PLAYED')
      return 'This registration number has already played. Each participant can play only once.';

    const er=r.j&&r.j.error;

    if(er==='INVALID_NAME')
      return 'Enter your full name (at least 2 characters).';

    if(er==='INVALID_REG')
      return 'Registration number must be 3 to 30 characters: letters and numbers, with - / _ . allowed (for example 22CS001).';

    if(er==='INVALID_COLLEGE')
      return 'Enter your college name (at least 2 characters).';

    if(er==='INVALID_BRANCH')
      return 'Enter your branch (at least 2 characters, for example CSE).';

    if(er==='INVALID_EMAIL')
      return 'Enter a valid email address (for example name@college.edu).';

    if(er==='INVALID_MOBILE')
      return 'Enter a valid mobile number (10 to 15 digits).';

    return r.j&&r.j.error==='REG_ALREADY_REGISTERED'
      ?'This registration number is already playing under a different name. Enter the exact name you registered with, or ask the organiser.'
      :r.s===0
        ?'Cannot reach the server.'
        :'Enter valid registration details.';
  }

  const start=async()=>{
    GameAudio.unlock();
    try{if(!document.fullscreenElement&&document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{})}catch{}
    const r=await api('POST','/api/start',null,tok);
    r.s===200?apply(r.j):refresh();
  };

  if(!tok)
    return html`<${Welcome} onRegister=${register} audioOn=${audioOn} onToggleAudio=${toggleAudio}/>`;

  if(!me||!game)
    return html`<div class="stage"><div class="done disp">Loading…</div></div>`;

  if(me.status==='registered'){
    if(game.status==='closed'){
      return html`<${Final} me=${{...me,status:'closed'}} onNext=${clearParticipantSession} audioOn=${audioOn} onToggleAudio=${toggleAudio}/>`;
    }

    return html`<${SetScreen} me=${me} game=${game} onStart=${start} audioOn=${audioOn} onToggleAudio=${toggleAudio}/>`;
  }

  if(me.status!=='active'){
    return html`<${Final} me=${me} onNext=${clearParticipantSession} audioOn=${audioOn} onToggleAudio=${toggleAudio}/>`;
  }

  if(me.question){
    return html`<${Challenge}
      me=${me}
      game=${effGame}
      gRecv=${effGRecv}
      recv=${recv}
      now=${now}
      tok=${tok}
      apply=${apply}
      refresh=${refresh}
      onPenalty=${applyLock}
      clockEndAt=${clockEndAt}
      lightEndAt=${effLightEndAt}
      lockEndAt=${lockEndAt}
      audioOn=${audioOn}
      onToggleAudio=${toggleAudio}
    />`;
  }

  return html`<div class="stage"><div class="done disp">Loading…</div></div>`;
}

function Admin(){
  const[auth,setAuth]=useState(null),[pw,setPw]=useState(''),[err,setErr]=useState(''),[ov,setOv]=useState(null),[rows,setRows]=useState([]),[q,setQ]=useState(''),[set,setSet]=useState(''),[sel,setSel]=useState(null),[del,setDel]=useState(null),[cfg,setCfg]=useState(null),[sort,setSort]=useState('rank');
  const qs=useRef({});qs.current={q,set};const now=useNow(500);
  const load=async()=>{
    const a=await api('GET','/api/admin/overview');if(a.s===401){setAuth(false);return}if(a.s!==200)return;
    setAuth(true);setOv(a.j);setCfg(c=>c||{greenSec:a.j.game.greenSec,redSec:a.j.game.redSec,penaltySec:a.j.game.penaltySec,auto:a.j.game.auto});
    const p=await api('GET','/api/admin/participants?q='+encodeURIComponent(qs.current.q)+'&set='+qs.current.set);if(p.s===200)setRows(p.j.participants);
  };
  useEffect(()=>{load();const t=setInterval(load,2000);return()=>clearInterval(t)},[]);
  async function login(){const r=await api('POST','/api/admin/login',{password:pw});setPw('');if(r.s===200){setErr('');setCfg(null);load()}else setErr(r.s===429?'Too many attempts. Wait a few minutes.':'Incorrect password.')}
  async function logout(){await api('POST','/api/admin/logout');setAuth(false);setOv(null);setRows([]);setCfg(null)}
  const act=async(action,extra)=>{await api('POST','/api/admin/game',{action,...extra});load()};
  const view=async id=>{const r=await api('GET','/api/admin/participants/'+id);if(r.s===200)setSel(r.j.participant)};
  const remove=async()=>{await api('DELETE','/api/admin/participants/'+del.id);setDel(null);load()};
  const SORTS={rank:(a,b)=>a.rank-b.rank,name:(a,b)=>a.name.localeCompare(b.name),reg:(a,b)=>a.reg.localeCompare(b.reg),score:(a,b)=>b.score-a.score,time:(a,b)=>(a.finished?0:1)-(b.finished?0:1)||a.seconds-b.seconds,set:(a,b)=>a.set.localeCompare(b.set)||a.rank-b.rank,started:(a,b)=>(a.startedAt||1e15)-(b.startedAt||1e15)};
  const shown=rows.slice().sort(SORTS[sort]);
  const hm=t=>t?new Date(t).toLocaleTimeString():'–';
  const medal=r=>r.score>0?(['🥇','🥈','🥉'][r.rank-1]||''):'';
  if(auth===null)return html`<div class="stage"><div class="done disp">Loading…</div></div>`;
  if(!auth)return html`<div class="stage"><div class="card" style=${{maxWidth:380,width:'100%',textAlign:'left'}}>
    <h2 class="disp">Organiser access</h2>
    <label style=${{marginTop:12}}>Password<input type="password" value=${pw} onInput=${e=>setPw(e.target.value)} onKeyDown=${e=>e.key==='Enter'&&login()} autocomplete="current-password"/></label>
    ${err&&html`<div class="fb no2" role="alert">${err}</div>`}
    <button class="primary big" disabled=${!pw} onClick=${login}>Open dashboard</button></div></div>`;
  const g=ov?ov.game:null,st=g?g.status:'lobby',rem=g&&g.remainingMs!=null?Math.max(0,Math.ceil(g.remainingMs/1000)):null;
  return html`<div class="wrap" style=${{maxWidth:1100}}>
    <div class="top"><h2 class="disp" style=${{margin:0}}>Organiser dashboard</h2><div class="row"><a class="btn" href="/api/admin/export.csv" download>Export CSV</a><button onClick=${logout}>Log out</button></div></div>
    ${ov&&html`
    <div class="card"><h2 class="disp">Game control · <span class=${'pill '+(st==='running'?(g.light==='red'?'r':'g'):'p')}>${st==='running'?g.light.toUpperCase()+' LIGHT'+(rem!=null?' · '+rem+'s':''):st.toUpperCase()}</span></h2>
      <div class="row">
        <button class="primary" disabled=${st!=='lobby'} onClick=${()=>act('start')}>Start event</button>
        <button disabled=${st!=='running'} onClick=${()=>act('pause')}>Pause</button>
        <button disabled=${st!=='paused'} onClick=${()=>act('resume')}>Resume</button>
        <button disabled=${st!=='running'} onClick=${()=>act('light',{light:'green'})} style=${{borderColor:'var(--ok)',color:'var(--ok)'}}>Green light</button>
        <button disabled=${st!=='running'} onClick=${()=>act('light',{light:'red'})} class="danger">Red light</button>
        <button disabled=${st!=='closed'} onClick=${()=>act('reopen')}>Reopen lobby</button>
        <button class="danger" disabled=${st==='closed'} onClick=${()=>confirm('Close the event? Active players are finished with their current answer.')&&act('close')}>Close event</button>
      </div>
      ${cfg&&html`<div class="row" style=${{marginTop:12}}>
        <label>Green seconds<input type="number" min="3" max="600" value=${cfg.greenSec} onInput=${e=>setCfg({...cfg,greenSec:e.target.value})}/></label>
        <label>Red seconds<input type="number" min="3" max="600" value=${cfg.redSec} onInput=${e=>setCfg({...cfg,redSec:e.target.value})}/></label>
        <label>Penalty seconds<input type="number" min="0" max="60" value=${cfg.penaltySec} onInput=${e=>setCfg({...cfg,penaltySec:e.target.value})}/></label>
        <label style=${{flexDirection:'row',alignItems:'center'}}><input type="checkbox" checked=${cfg.auto} onChange=${e=>setCfg({...cfg,auto:e.target.checked})}/> Auto-cycle</label>
        <button onClick=${()=>act('config',cfg)}>Apply</button></div>`}
    </div>
    <div class="stats" style=${{maxWidth:'none'}}>
      <div class="stat"><b>${ov.played}</b><span>Played</span></div><div class="stat"><b>${ov.completed}</b><span>Completed</span></div>
      <div class="stat"><b>${ov.active}</b><span>Active now</span></div><div class="stat"><b>${ov.highest}</b><span>Highest · avg ${ov.average}</span></div>
    </div>
    <div class="note">Participants per set: ${Object.entries(ov.bySet).map(([k,v])=>k+' '+v).join(' · ')}. Sorted automatically from best to worst (refreshes every 2 seconds): highest score first, then fastest total time.</div>`}
    <div class="tools"><input placeholder="Search name, reg, college, branch, email, mobile" value=${q} onInput=${e=>setQ(e.target.value)} aria-label="Search"/>
      <select value=${set} onChange=${e=>setSet(e.target.value)} aria-label="Filter by set"><option value="">All sets</option><option value="A">Set A</option><option value="B">Set B</option><option value="C">Set C</option></select>
      <select value=${sort} onChange=${e=>setSort(e.target.value)} aria-label="Sort"><option value="rank">Sort: best to worst (automatic)</option><option value="score">Sort: highest score</option><option value="time">Sort: fastest finish</option><option value="name">Sort: name</option><option value="reg">Sort: registration no.</option><option value="set">Sort: set</option><option value="started">Sort: start time</option></select></div>
    <div class="tw"><table><thead><tr><th>Rank</th><th>Player</th><th>Name</th><th>Reg. no.</th><th>College</th><th>Branch</th><th>Email</th><th>Mobile</th><th>Set</th><th>Status</th><th>Progress</th><th>Questions</th><th>Score</th><th>Correct</th><th>Acc.</th><th>Time</th><th>Penalty</th><th>Started</th><th>Finished</th><th></th></tr></thead>
      <tbody>${shown.length?shown.map(r=>html`<tr key=${r.id}><td>${medal(r)} ${r.rank}</td><td class="mono">#${r.playerNo||'–'}</td><td>${r.name}</td><td>${r.reg}</td><td>${r.college||'–'}</td><td>${r.branch||'–'}</td><td>${r.email||'–'}</td><td class="mono">${r.mobile||'–'}</td><td>${r.set}</td><td><span class=${'tag '+r.status}>${r.status}${r.timedOut?' (time up)':''}</span></td>
        <td>${r.status==='registered'?'–':r.questions.length+'/10'}</td><td class="dots">${Array.from({length:10},(_,i)=>{const a=r.questions[i];return html`<i key=${i} title=${'Q'+(i+1)} style=${{background:a?(a.ok?'var(--ok)':'var(--bad)'):'var(--line)'}}></i>`})}</td><td>${r.score}</td><td>${r.correct}/10</td><td>${r.accuracy}%</td><td class="mono">${fmt(r.seconds)}</td><td>${r.penaltySec}s</td><td>${hm(r.startedAt)}</td><td>${hm(r.completedAt)}</td>
        <td><div class="row"><button onClick=${()=>view(r.id)}>View</button><button class="danger" onClick=${()=>setDel(r)}>Delete</button></div></td></tr>`):html`<tr><td colspan="20" class="note">No participants yet.</td></tr>`}</tbody></table></div>
    ${sel&&html`<div class="modal" onClick=${()=>setSel(null)}><div class="card" style=${{maxWidth:560}} onClick=${e=>e.stopPropagation()}>
      <h2 class="disp">${sel.name}</h2><div class="note">${sel.reg} · Set ${sel.set} · ${sel.status} · rank ${sel.rank}</div>
      ${(sel.college||sel.branch||sel.email||sel.mobile)&&html`<div class="note" style=${{marginTop:4}}>${[sel.college,sel.branch,sel.email,sel.mobile].filter(Boolean).join(' · ')}</div>`}
      <p>Score ${sel.score}/${MAX} · ${sel.correct} correct · ${sel.accuracy}% · ${fmt(sel.seconds)}<br/><span class="note">Started ${sel.startedAt?new Date(sel.startedAt).toLocaleString():'–'} · Finished ${sel.completedAt?new Date(sel.completedAt).toLocaleString():'–'}</span></p>
      <div class="tw"><table><thead><tr><th>#</th><th>Question</th><th>Level</th><th>Result</th><th>Pts</th><th>Time</th></tr></thead><tbody>${sel.questions.map((a,i)=>html`<tr key=${i}><td>${a.id}</td><td>${a.title} (${a.lang})</td><td>${a.tierName}</td><td style=${{color:a.ok?'var(--ok)':'var(--bad)'}}>${a.ok?'Correct':a.auto?'Timed out':'Wrong'}</td><td>${a.points}</td><td class="mono">${fmt(a.seconds)}</td></tr>`)}</tbody></table></div>
      <button class="big" onClick=${()=>setSel(null)}>Close</button></div></div>`}
    ${del&&html`<div class="modal"><div class="card"><h2 class="disp">Delete record?</h2><p>This permanently deletes <b>${del.name}</b> (${del.reg}) and all their answers. It cannot be undone.</p>
      <div class="row"><button class="danger" onClick=${remove}>Delete permanently</button><button onClick=${()=>setDel(null)}>Cancel</button></div></div></div>`}
  </div>`;
}

const isAdmin=location.pathname.replace(/\/+$/,'')==='/admin';
document.body.classList.toggle('arena',!isAdmin); // arena photo behind the register page and the game; admin stays plain
ReactDOM.createRoot(document.getElementById('root')).render(isAdmin?html`<${Admin}/>`:html`<${Game}/>`);
