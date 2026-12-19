// Loads React and htm from /vendor if present (works offline), otherwise from a CDN, then starts the app.
(function(){
  var libs=[
    ['/vendor/react.production.min.js','https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js'],
    ['/vendor/react-dom.production.min.js','https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.3.1/umd/react-dom.production.min.js'],
    ['/vendor/htm.umd.js','https://cdn.jsdelivr.net/npm/htm@3.1.1/dist/htm.umd.js']];
  function load(urls,ok,fail){if(!urls.length)return fail();var s=document.createElement('script');s.src=urls[0];s.onload=ok;s.onerror=function(){load(urls.slice(1),ok,fail)};document.head.appendChild(s)}
  function fail(){var r=document.getElementById('root');r.textContent='Could not load the game files. Check the internet connection and refresh the page.';r.style.cssText='color:#fff;padding:24px;font-family:sans-serif'}
  (function next(i){if(i===libs.length)return load(['/app.js?v=20261219b'],function(){},fail);load(libs[i],function(){next(i+1)},fail)})(0);
})();
