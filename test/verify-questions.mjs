// Runs every canonical solution plus random valid variants with real Java/Python and compares with the PDF's expected output.
import {SETS,check,sequences} from '../server/questions.js';
import {writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const dir='/tmp/fsv';rmSync(dir,{recursive:true,force:true});mkdirSync(dir,{recursive:true});
function run(q,lines){
  if(q.lang==='Python'){writeFileSync(dir+'/m.py',lines.join('\n')+'\n');return execFileSync('python3',[dir+'/m.py'],{encoding:'utf8'}).trim()}
  writeFileSync(dir+'/Main.java','import java.util.*;\npublic class Main {\n  public static void main(String[] args) {\n'+lines.join('\n')+'\n  }\n}\n');
  return execFileSync('java',[dir+'/Main.java'],{encoding:'utf8'}).trim();
}
function variant(q,seq){ // random order inside free segments that respects pre
  const s=seq.slice();
  for(const [f,t,pre=[]] of q.free){
    for(let tries=0;tries<200;tries++){
      const idx=[...Array(t-f).keys()].map(i=>f+i).sort(()=>Math.random()-.5);
      const pos={};idx.forEach((orig,k)=>pos[orig]=k);
      if(pre.every(([a,b])=>pos[a]<pos[b])){idx.forEach((orig,k)=>s[f+k]=seq[orig]);break}
    }
  }
  return s;
}
let bad=0,n=0;
for(const [set,qs] of Object.entries(SETS)){
  if(qs.length!==10)throw new Error('set size '+set);
  if(qs.map(q=>q.tier).join('')!=='0001112234'){console.log('TIER ORDER BAD',set);bad++}
  for(const q of qs){
    for(const [k,seq] of sequences(q).entries()){
      const trials=[seq,...[1,2,3,4].map(()=>variant(q,seq))];
      for(const t of trials){
        n++;let out;try{out=run(q,t)}catch(e){out='ERR '+String(e.message).split('\n')[0]}
        if(out!==q.output){bad++;console.log('FAIL',q.id,'alt'+k,JSON.stringify(out),'expected',q.output)}
        if(!check(t,q)){bad++;console.log('CHECK REJECTS VALID',q.id)}
      }
    }
    // a plain wrong order must be rejected
    const wrong=q.lines.slice().reverse();
    if(check(wrong,q)){bad++;console.log('CHECK ACCEPTS REVERSED',q.id)}
  }
}
console.log(`ran ${n} programs across ${Object.values(SETS).flat().length} questions; problems: ${bad}`);
process.exit(bad?1:0);
