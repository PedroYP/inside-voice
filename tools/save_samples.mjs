// Stores what the network says about the bundled voice, so the first page can show it before the model is downloaded.
import { writeFileSync } from "node:fs";
export default async (c) => { await c.go("http://localhost:5173/lab.html", 2000);
  const j = await c.ev(`await (async()=>{ await engine.load(()=>{}); const o={}; for (const [w,p] of [['key','tea'],['gate','date'],['car','tar'],['coast','toast']]) for (const said of ['front','back']) { const a=await engine.sample({id:w,target:'back',other:p},said); const r=(q)=>({x:+q.x.toFixed(3),y:+q.y.toFixed(3)}); o[said==='front'?p:w]={word:w,contactAt:a.contactAt,lift:+a.lift.toFixed(3),verdict:a.verdict,startedAt:0,frames:a.frames.map(f=>({t:0,tip:r(f.tip),blade:r(f.blade),dorsum:r(f.dorsum),loudness:+f.loudness.toFixed(3)}))}; } return JSON.stringify(o) })()`);
  writeFileSync("web/public/samples/frames.json", j); console.log(Object.entries(JSON.parse(j)).map(([k, v]) => k + ":" + v.verdict.kind + "@" + v.contactAt).join(" ")); };
