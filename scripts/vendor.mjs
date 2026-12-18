// Downloads the three browser libraries into public/vendor so the game works without a CDN.
import {mkdirSync,writeFileSync} from 'node:fs';
const files={
  'react.production.min.js':'https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js',
  'react-dom.production.min.js':'https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.3.1/umd/react-dom.production.min.js',
  'htm.umd.js':'https://cdn.jsdelivr.net/npm/htm@3.1.1/dist/htm.umd.js'};
mkdirSync('public/vendor',{recursive:true});
for(const [name,url] of Object.entries(files)){const r=await fetch(url);if(!r.ok)throw new Error(url+' -> '+r.status);writeFileSync('public/vendor/'+name,Buffer.from(await r.arrayBuffer()));console.log('saved',name)}
