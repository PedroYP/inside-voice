// A robot visitor: reads the screen and answers with a synthetic voice through a virtual microphone. usage: VOICE=laura node tools/drive.mjs run tools/robot.mjs
import { readFileSync } from "node:fs";
const SKIP = process.env.SKIP; const V = process.env.VOICE ?? "laura", START = process.env.START ?? "camera", SECONDS = +(process.env.SECONDS ?? 55), EVERY = +(process.env.EVERY ?? 2500), FRONT_FIRST = process.env.SWAP === "1", WIDE = process.env.WIDE === "1";
const wav = (n) => readFileSync(`datos/eleven/${V}/${n}.wav`).subarray(44).toString("base64");
const names = "p0 p1 p2 tape cape tub cub corn tool gear deer tea key date gate tar car toast coast".split(" ");
export default async (c) => {
  await c.size(...(WIDE ? [1280, 720, 1.2, false] : [390, 844, 1.5, true]));
  const inject = `(()=>{ const real=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); const bank=${JSON.stringify(Object.fromEntries(names.map((n) => [n, wav(n)])))};
    navigator.mediaDevices.getUserMedia=async(q)=>{ if(!q.audio) return real(q); const x=window.__ac=new AudioContext({sampleRate:16000}); const d=window.__d=x.createMediaStreamDestination(); const n=x.createBufferSource(), b=x.createBuffer(1,32000,16000); b.getChannelData(0).forEach((_,i,a)=>a[i]=(Math.random()-.5)*.002); n.buffer=b; n.loop=true; n.connect(d); n.start(); return d.stream; };
    window.say=(k)=>{ const u=Uint8Array.from(atob(bank[k]),c=>c.charCodeAt(0)), p=new Int16Array(u.buffer), f=Float32Array.from(p,v=>v/32768), b=__ac.createBuffer(1,f.length,16000); b.copyToChannel(f,0); const n=__ac.createBufferSource(); n.buffer=b; n.connect(__d); n.start(); return f.length/16; };
    window.__log=[]; let last=''; const ph=['We see','My father','Five happy']; const swap={KEY:'tea',GATE:'date',CAR:'tar',COAST:'toast'}, used={};
    setInterval(()=>{ const mic=document.querySelector('.page .mic:not(.busy):not(.off)'); const t=(document.querySelector('.page .word')??document.querySelector('.page .phrase'))?.textContent??''; const sc=document.querySelector('#app')?.dataset.scene; const key=sc+t+(document.querySelectorAll('.dots .on').length)+(window.__turn||0);
      if(!mic||!window.__d||key===last) return; last=key; setTimeout(()=>{ let w=t.toLowerCase(); const i=ph.findIndex(p=>t.startsWith(p)); if(i>=0) w='p'+i; else if(${FRONT_FIRST}&&swap[t]&&!used[t]){used[t]=1;w=swap[t];} else if(${process.env.SAME === "1"}&&({cape:1,cub:1,corn:1,gear:1})[w]) w=({cape:'tape',cub:'tub',corn:'tar',gear:'deer'})[w]; if(!bank[w]&&sc==='say') w=used.gt?'corn':(used.gt=1,'tar'); if(bank[w]){ __log.push(((performance.now()/1000)|0)+'s say '+w); say(w);} },700); },120);
    new MutationObserver(()=>{window.__turn=(window.__turn||0); const h=document.querySelector('.reel h2')?.textContent; if(h&&h!==window.__h){window.__h=h; __log.push(((performance.now()/1000)|0)+'s see '+h);} const s=document.querySelector('#app')?.dataset.scene; if(s!==window.__s){window.__s=s; __log.push(((performance.now()/1000)|0)+'s ['+s+'] '+(document.querySelector('.page')?.textContent??'').replace(/\\s+/g,' ').slice(0,70)); if(s==='say'||s==='again')window.__turn++;}}).observe(document,{subtree:true,childList:true,attributes:true}); })()`;
  const { result } = await c.send("Page.addScriptToEvaluateOnNewDocument", { source: inject });
  await c.go("http://localhost:5173/" + (process.env.QUERY ?? ""), 2500);
  await c.ev(`document.querySelector('[data-go=${START}]').click()`);
  const t = Date.now(); let i = 0;
  while (Date.now() - t < SECONDS * 1000) { await c.sleep(EVERY - ((Date.now() - t) % EVERY)); await c.shot("r" + String(i++).padStart(2, "0")); await c.ev(`(()=>{const s=document.querySelector('#app').dataset.scene; if((s==='result'||s==='compare')&&(window.__seen=(window.__seen||0)+1)%2===0) document.querySelector('[data-go=go],[data-go=on]')?.click(); if(s==='block') document.querySelector('[data-go=end]').click(); if(s==='end'&&${JSON.stringify((process.env.END ?? "").split(","))}[window.__end||0]) document.querySelector('[data-go='+${JSON.stringify((process.env.END ?? "").split(","))}[(window.__end=(window.__end||0)+1)-1]+']')?.click()})()`); }
  console.log((await c.ev("__log.join('\\n')")));
  await c.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: result.identifier });
};
