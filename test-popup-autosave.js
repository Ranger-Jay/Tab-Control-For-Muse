const fs=require('fs'), vm=require('vm'), assert=require('assert');
async function run(path, isChrome){
  const els={}; const mk=id=>els[id]={value:'',textContent:'',className:'',listeners:{},addEventListener(e,f){this.listeners[e]=f}};
  ['bridge','token','toggle','status','log'].forEach(mk);
  let store={enabled:true,bridge:'http://127.0.0.1:8765',token:'old-token',log:[]};
  const api={storage:{local:{
    get:async d=>{const o={}; for(const k in d) o[k]=k in store?store[k]:d[k]; return o},
    set:async o=>{Object.assign(store,o)}
  }}};
  const winListeners={}; const ctx={document:{getElementById:id=>els[id],hidden:false,addEventListener(e,f){winListeners[e]=f}},window:{addEventListener(e,f){winListeners[e]=f}},console,setTimeout,clearTimeout};
  if(isChrome) ctx.chrome=api; else ctx.browser=api;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path,'utf8'),ctx);
  await new Promise(r=>setTimeout(r,20));
  assert.strictEqual(els.token.value,'old-token');
  // Paste fresh token while ON, no toggle click: must save (trimmed).
  els.token.value='  fresh-token  ';
  els.token.listeners.input();
  await new Promise(r=>setTimeout(r,400));
  assert.strictEqual(store.token,'fresh-token', path+' autosave while ON');
  assert.strictEqual(store.enabled,true,'stays enabled');
  assert.match(els.status.textContent,/token saved/i);
  // Remote bridge must not persist, token still saved.
  els.bridge.value='http://evil.example:8765'; els.token.value='tok2';
  els.bridge.listeners.input();
  await new Promise(r=>setTimeout(r,400));
  assert.strictEqual(store.bridge,'http://127.0.0.1:8765','remote bridge refused');
  assert.strictEqual(store.token,'tok2');
  // Flush on pagehide: paste then close immediately, no debounce wait.
  els.token.value='flush-token'; els.token.listeners.input();
  winListeners.pagehide();
  await new Promise(r=>setTimeout(r,20));
  assert.strictEqual(store.token,'flush-token', path+' pagehide flush');
  // Toggle still pauses.
  els.bridge.value='http://127.0.0.1:8765';
  await els.toggle.listeners.click();
  assert.strictEqual(store.enabled,false,'toggle pauses');
  console.log('PASS',path);
}
(async()=>{
  await run(__dirname+'/firefox/popup.js',false);
  await run(__dirname+'/chromium/popup.js',true);
  console.log('ALL PASS');
})().catch(e=>{console.error(e);process.exit(1)});
