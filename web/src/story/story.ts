/** Scenes 0 to 8 of docs/SPEC.md. The loop that matters: say it, see it, get what your tongue said. */
import { VoiceEngine } from "../engine";
import type { Attempt, CheckResult, Contact, Word } from "../contracts";
import { FaceStage } from "../stage";
import { adventure, calibrationPhrases, checkWords, morePractice } from "../words";
import { mouthMap, picture, pictures, type Place, PLACES, world } from "./art";
import { grownUps } from "./grownups";
import { effect, hush, isMuted, type Line, setMuted, speak, text } from "./sound";

type Mode = "camera" | "voice" | "demo";
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const TIMES: Record<Place, string> = { door: "night", gate: "dawn", car: "morning", coast: "morning", sea: "day" };
const icon = {
  mic: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><rect x="9" y="2.500" width="6" height="11.500" rx="3" fill="currentColor"/><path d="M5 11.500a7 7 0 0 0 14 0M12 18.500V22"/></svg>`,
  sound: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500Z" fill="currentColor"/><path class="on" d="M15.500 9a4.200 4.200 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11"/></svg>`,
  crop: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4l16 16M9.500 5.800A9.800 9.800 0 0 1 12 5.500c5 0 8.500 4 9.500 6.500a12 12 0 0 1-3 4M6 8a12 12 0 0 0-3.500 4c1 2.500 4.500 6.500 9.500 6.500 1.300 0 2.500-.3 3.600-.7"/></svg>`,
  info: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"><circle cx="12" cy="12" r="9.500"/><path d="M12 11v6M12 7.200v.1"/></svg>`,
};
/** KEY becomes <b>K</b>EY: the sound to look at, coloured by where it is made. */
const big = (w: string) => `<b>${w[0]}</b>${w.slice(1)}`;

export class Story {
  private engine = new VoiceEngine();
  private stage = new FaceStage();
  private mode: Mode = "demo";
  private ready: Promise<void>;
  private loaded = 0;
  private stop = new AbortController();
  private el: Record<"world" | "page" | "stage" | "hint" | "reel" | "split" | "flash" | "tag", HTMLElement>;
  /** Two tries at the same pair of words, one in front and one at the back. */
  private pair: { front: Attempt | null; back: Attempt | null } = { front: null, back: null };
  private check: { attempts: Attempt[]; result: CheckResult } | null = null;
  private crop = new URLSearchParams(location.search).has("record");
  private tag = 0;

  constructor(private root: HTMLElement) {
    root.dataset.time = "night";
    root.innerHTML = `<div class="sky"></div><div class="stars"></div><div class="stage"></div>
      <div class="split"><span></span><span></span></div><div class="flash"></div>
      <div class="world" data-place="door">${world().replace(/^<div class="sky"><\/div><div class="stars">[\s\S]*?<\/div>/, "")}</div>
      <div class="page" aria-live="polite"></div>
      <div class="say-tag" aria-hidden="true"></div>
      <div class="hint" hidden role="status"></div>
      <div class="reel" aria-live="polite"><div class="step"></div><h2></h2><p>Estimated from sound. Not a medical device.</p></div>
      <header class="top"><span class="brand">Inside Voice</span>
        <button class="tool" data-do="crop" aria-pressed="false" aria-label="Recording mode: show only nose to chin" title="Recording mode: show only nose to chin">${icon.crop}</button>
        <button class="tool" data-do="sound" aria-pressed="false" aria-label="Turn the guide's voice off" title="Turn the guide's voice off">${icon.sound}</button>
        <button class="tool" data-do="info" aria-label="For grown-ups" title="For grown-ups">${icon.info}</button></header>
      <dialog>${grownUps}</dialog>`;
    root.querySelector(".stars")!.innerHTML = world().match(/<div class="stars">([\s\S]*?)<\/div>/)![1];
    const q = (s: string) => root.querySelector<HTMLElement>(s)!;
    this.el = { world: q(".world"), page: q(".page"), stage: q(".stage"), hint: q(".hint"), reel: q(".reel"), split: q(".split"), flash: q(".flash"), tag: q(".say-tag") };
    root.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-do]");
      if (b) this.tool(b);
    });
    this.ready = this.engine.load((p) => { this.loaded = p; this.onLoad?.(p); });
    this.ready.catch(() => undefined);
    requestAnimationFrame(() => this.meter());
  }

  private onLoad: ((p: number) => void) | null = null;

  private tool(b: HTMLElement): void {
    const d = b.dataset.do;
    if (d === "sound") { setMuted(!isMuted()); b.setAttribute("aria-pressed", String(isMuted())); }
    if (d === "crop") { this.crop = !this.crop; b.setAttribute("aria-pressed", String(this.crop)); this.stage.setPrivateCrop(this.crop && this.mode === "camera"); }
    if (d === "info") { const g = this.root.querySelector("dialog")!; g.showModal(); g.scrollTop = 0; }
    if (d === "close") this.root.querySelector("dialog")!.close();
  }

  private meter(): void {
    const m = this.el.page.querySelector<HTMLElement>(".mic");
    if (m && !m.classList.contains("off")) m.style.setProperty("--l", this.engine.loudness.toFixed(2));
    requestAnimationFrame(() => this.meter());
  }

  private show(scene: string, html: string): HTMLElement {
    this.root.dataset.scene = scene;
    const p = this.el.page;
    p.classList.remove("swap"); void p.offsetWidth;
    p.innerHTML = html; p.classList.add("swap");
    return p;
  }
  private choose(): Promise<string> {
    return new Promise((ok) => { for (const b of this.el.page.querySelectorAll<HTMLElement>("[data-go]")) b.onclick = () => ok(b.dataset.go!); });
  }
  private hint(t: string | null): void { this.el.hint.hidden = !t; if (t) this.el.hint.textContent = t; }

  /** Slides the paper world so the next place is in front of us. */
  private async go(place: Place, how: "walk" | "drive" | "cut" = "walk"): Promise<void> {
    const w = this.el.world, box = w.getBoundingClientRect(), seen = (box.width / (parseFloat(getComputedStyle(w).height) || 1)) * 360;
    const x = Math.min(3400 - seen, PLACES[place] - Math.max(0, (seen - 640) / 9));
    w.style.setProperty("--x", x.toFixed(0));
    w.dataset.place = place;
    this.root.dataset.time = TIMES[place];
    if (how === "drive") { w.style.setProperty("--ride", place === "sea" ? "980" : "620"); w.classList.add("driving"); await wait(3300); w.classList.remove("driving"); return; }
    w.style.setProperty("--kid", String(PLACES[place] + 66));
    if (how === "walk") { w.classList.add("walking"); await wait(2700); w.classList.remove("walking"); }
  }
  private drop(id: string, place: Place): void {
    const g = this.el.world.querySelector(".items")!, x = PLACES[place] + (place === "car" ? 330 : 400);
    g.innerHTML = `<g transform="translate(${x} -104) scale(.62)"><g class="item">${pictures[id]}</g></g>`;
    effect("plop");
  }
  private clear(): void { this.el.world.querySelector(".items")!.innerHTML = ""; }

  // Scene 0
  async home(): Promise<void> {
    this.show("home", `<div class="home"><h1>Inside Voice</h1><p class="lead">${text("door")}</p>
      <p class="sub">Say a word. Your cheek turns to glass, and you see where your tongue went, drawn from your voice alone.</p>
      <div class="btns"><button class="btn" data-go="camera">Start with my face</button></div>
      <div class="btns two" style="margin-top:4px"><button class="link" data-go="voice">Voice only</button><button class="link" data-go="demo">Watch a demo</button></div>
      <p class="fine">Nothing you say or show leaves this page. Not a medical device.</p></div>`);
    const wide = innerWidth >= 820;
    this.stage.place(wide ? 0.7 : 0.47, wide ? 0.5 : 0.335);
    if (wide) this.el.world.style.setProperty("--x", String(-0.5 * innerWidth * 360 / this.el.world.clientHeight));
    await this.stage.mount(this.el.stage, "head");
    void this.stage.openCheek(1, 1400);
    void this.idle(++this.tag);
    const go = (await this.choose()) as Mode;
    this.tag++;
    this.el.tag.textContent = "";
    await this.begin(go);
  }

  /** On the first page the head keeps saying TEA and KEY. The tongue is a stored result of the same network. */
  private async idle(run: number): Promise<void> {
    const saved = (await (await fetch(`${import.meta.env.BASE_URL}samples/frames.json`)).json()) as Record<string, Omit<Attempt, "audio">>;
    await wait(900);
    for (let i = 0; run === this.tag; i++) {
      const id = i % 2 ? "key" : "tea", s = saved[id], t = performance.now();
      const a: Attempt = { ...s, startedAt: t, audio: new Float32Array(16000), frames: s.frames.map((f, k) => ({ ...f, t: t + k * 20 + 10 })) };
      this.el.tag.textContent = id.toUpperCase();
      this.stage.showTarget(a.verdict!.kind as Contact);
      await this.stage.replay(a, { speed: 0.3, holdMs: 1100, stay: true, quiet: true });
      if (run !== this.tag) return;
      this.stage.showTarget(null);
      await wait(700);
    }
  }

  private async begin(mode: Mode): Promise<void> {
    this.mode = mode;
    this.stop = new AbortController();
    const wide = innerWidth >= 820;
    if (mode !== "demo") {
      this.show("ask", `<p class="caption">${mode === "camera" ? "Say yes to the camera and the microphone. They stay inside this page." : "Say yes to the microphone. It stays inside this page."}</p>`);
      try { await this.engine.open(); } catch { return this.sorry("I need the microphone to hear your tongue. You can allow it in the address bar, or watch the demo voice."); }
      if (mode === "camera") {
        const next = new FaceStage();
        this.stage.dispose();
        this.stage = next;
        try { next.place(wide ? 0.47 : 0.5, wide ? 0.38 : 0.36); next.covered = 0.27; this.root.dataset.mode = "camera"; await next.mount(this.el.stage, "camera"); }
        catch { next.dispose(); this.mode = "voice"; delete this.root.dataset.mode; this.stage = new FaceStage(); await this.stage.mount(this.el.stage, "head"); this.hint("No camera, no problem: this head will move with your voice."); setTimeout(() => this.hint(null), 4500); }
        next.setPrivateCrop(this.crop && this.mode === "camera");
        this.root.querySelector('[data-do="crop"]')!.setAttribute("aria-pressed", String(this.crop));
      }
    }
    this.stage.resume();
    this.stage.showTarget(null);
    void this.go("door", "cut");
    if (this.mode !== "camera") { this.stage.place(wide ? 0.44 : 0.42, wide ? 0.37 : 0.37); this.stage.voice = () => this.engine.loudness; }
    void this.stage.openCheek(0, 500);
    this.stage.onFace((s) => this.hint(s === "turn-a-little" ? "Turn your head a little to one side" : s === "lost" || (s === "searching" && this.mode === "camera") ? "Come into the picture" : null));
    await this.loading();
    if (mode === "demo") return this.demo();
    await this.wake();
    await this.look();
  }

  private async loading(): Promise<void> {
    if (this.loaded < 1) {
      const p = this.show("load", `<p class="phrase" style="text-align:center">Getting your tongue ready</p><div class="bar"><i></i></div><p class="status">98 MB, only the first time. Then it stays on this device.</p>`);
      const bar = p.querySelector<HTMLElement>(".bar i")!;
      this.onLoad = (v) => bar.style.setProperty("--p", v.toFixed(3));
      this.onLoad(this.loaded);
    }
    try { await this.ready; } catch { await this.sorry("The voice model could not load. Check the connection and try again."); }
    this.onLoad = null;
  }

  private async sorry(message: string): Promise<void> {
    this.show("sorry", `<p class="caption">${message}</p><div class="btns two"><button class="btn" data-go="again">Try again</button><button class="btn quiet" data-go="demo">Watch the demo</button></div>`);
    if ((await this.choose()) === "demo") return this.begin("demo");
    location.reload();
    await new Promise(() => undefined);
  }

  // Scene 1
  private async wake(): Promise<void> {
    this.show("wake", `<p class="caption">${text("wake")}</p>`);
    await speak("wake");
    const names = ["moon", "boat", "elephants"];
    const draw = (i: number) => this.show("wake", `<div class="row">${picture(names[i])}<p class="phrase">${calibrationPhrases[i]}</p></div><div class="bar"><i></i></div><div class="row"><div class="mic">${icon.mic}</div><p class="status" style="flex:1;text-align:left">I'm listening. Read it out loud.</p></div>`);
    let shown = 0;
    draw(0);
    this.stage.startTake();
    const heard = await this.engine.calibrate((p) => {
      const i = Math.min(2, Math.floor(p * 3 + 0.001));
      if (i > shown) { shown = i; effect("tick"); draw(i); }
      this.el.page.querySelector<HTMLElement>(".bar i")?.style.setProperty("--p", String(p));
    }, this.stop.signal);
    this.busy("Waking it up");
    await wait(150);
    this.film("Listen to yourself", "Here comes your tongue");
    const told = speak("awake");
    await this.stage.replay(heard, { speed: 0.35, holdMs: 500, quiet: true, onBeat: (b) => { if (b === "start" || b === "contact") this.film("Drawn from your voice", "There it is. That's your tongue."); } });
    await told;
    this.film(null);
    void this.stage.openCheek(0.0, 700);
  }

  private busy(t: string): void {
    const m = this.el.page.querySelector(".mic"), s = this.el.page.querySelector(".status");
    m?.classList.add("busy");
    if (s) s.textContent = t;
  }
  private film(step: string | null, title = ""): void {
    this.root.classList.toggle("replaying", step !== null);
    if (step === null) return;
    this.el.reel.querySelector(".step")!.textContent = step;
    this.el.reel.querySelector("h2")!.innerHTML = title;
  }

  /** Names the eight pictures. Used before and after, never practised. */
  private async name(line: Line): Promise<Attempt[]> {
    this.show("check", `<p class="caption">${text(line)}</p>`);
    await speak(line);
    const got: Attempt[] = [];
    for (const [i, w] of checkWords.entries()) {
      this.show("check", `<div class="row">${picture(w.id)}<div style="flex:1"><p class="word" style="font-size:clamp(46px,14vw,76px)">${w.id}</p></div><div class="mic">${icon.mic}</div></div><div class="dots">${checkWords.map((_, k) => `<i class="${k < i ? "on" : k === i ? "now" : ""}"></i>`).join("")}</div>`);
      got.push(await this.engine.listen(w, (on) => this.el.page.querySelector(".mic")?.classList.toggle("busy", !on), this.stop.signal));
      effect("tick");
    }
    return got;
  }
  private marks(a: Attempt[]) {
    const home = new Map(checkWords.map((w) => [w.id, w.target]));
    return a.map((x) => ({ text: x.word[0].toUpperCase().replace("C", "K"), home: home.get(x.word)!, at: x.verdict?.kind === "front" ? "front" as const : x.verdict?.kind === "back" ? "back" as const : "between" as const }));
  }

  // Scene 2
  private async look(): Promise<void> {
    let attempts = await this.name("check");
    let result = this.engine.check(attempts, checkWords);
    if (result.pattern === "unclear") { this.show("check", `<p class="caption">${text("unclear")}</p>`); await speak("unclear"); attempts = await this.name("check"); result = this.engine.check(attempts, checkWords); }
    this.check = { attempts, result };
    const line: Line = result.pattern === "apart" ? "apart" : result.pattern === "together" ? "together" : result.pattern === "mixed" ? "mixed" : "unclear";
    this.root.style.setProperty("--sheet", innerWidth < 820 ? "372px" : "330px");
    this.show("result", `${mouthMap(this.marks(attempts))}<p class="caption">${text(line)}</p><div class="btns ${result.pattern === "apart" ? "two" : ""}"><button class="btn" data-go="go">${result.pattern === "apart" ? "Take it for a drive" : "Show me the way"}</button>${result.pattern === "apart" ? `<button class="btn quiet" data-go="end">I'm done</button>` : ""}</div>${result.pattern === "together" ? `<p class="status">One check on one day. A speech therapist can tell you more.</p>` : ""}`);
    void speak(line);
    const go = await this.choose();
    this.root.style.removeProperty("--sheet");
    hush();
    if (go === "end") return void location.reload();
    await this.road(result.pattern === "apart");
  }

  // Scenes 3 to 7
  private async road(both: boolean): Promise<void> {
    const steps: [Word, Place, Line][] = [[adventure[0], "door", "key"], [adventure[1], "gate", "gate"], [adventure[2], "car", "car"], [adventure[3], "coast", "coast"]];
    for (const [i, [word, place, line]] of steps.entries()) {
      if (i === 3) await this.go(place, "drive"); else if (i) await this.go(place);
      this.show("mission", `<p class="caption">${text(line)}</p><div class="row" style="justify-content:center">${picture(word.id)}<p class="word">${big(word.id)}</p></div>`);
      this.el.world.classList.remove("locked-shake"); void this.el.world.offsetWidth; this.el.world.classList.add("locked-shake");
      await speak(line);
      if (i === 0 && both && word.other) await this.other({ id: word.other, target: "front" }, place);
      const made = await this.until(word, place, i);
      this.clear();
      effect("open");
      this.el.flash.classList.remove("go"); void this.el.flash.offsetWidth; this.el.flash.classList.add("go");
      if (i === 0) this.el.world.classList.add("door-open");
      if (i === 1) this.el.world.classList.add("gate-open");
      if (i === 2) this.el.world.classList.add("in-car");
      this.show("won", `<p class="caption">${made ? text("back") : "We'll come back to this one."}</p><div class="row" style="justify-content:center">${picture(word.id)}<p class="word">${big(word.id)}</p></div>`);
      if (made) await speak("back"); else await wait(1200);
      await wait(300);
    }
    await this.sea();
  }

  /** For someone whose K already works: say the front word first, to watch the tongue switch. */
  private async other(word: Word, place: Place): Promise<void> {
    this.stage.showTarget("front");
    const a = await this.take(word, "Say it first with the front", "front");
    if (a?.verdict?.kind === "front") { this.pair.front = a; await this.see(a); this.drop(word.id, place); await wait(900); }
    this.clear();
  }

  /** True when the word was made. Nobody stays locked at a door: after three tries there is a way around. */
  private async until(word: Word, place: Place, step: number): Promise<boolean> {
    for (let tries = 0; ; tries++) {
      this.stage.showTarget("back");
      const a = await this.take(word, tries ? text("cue") : "Say it out loud", "back", tries > 0, tries > 2);
      if (!a) { this.clear(); return false; }
      const kind = a.verdict?.kind;
      if (kind === "unsure" || !kind) { this.stage.stopTake(); this.show("again", `<p class="caption">${text("again")}</p>`); await speak("again"); continue; }
      // First we show the movement every time. Later only the object, and the replay when asked.
      if (step < 2 || kind === "front") await this.see(a);
      this.clear();
      if (kind === "back") { if (!this.pair.back || (tries && !this.pair.front)) this.pair.back = a; return true; }
      if (!this.pair.back) this.pair.front = a;
      this.drop(word.other!, place);
      this.show("other", `<p class="caption">${text(word.other as Line)}</p><div class="row" style="justify-content:center">${picture(word.other!)}<p class="word front">${big(word.other!)}</p></div>`);
      await speak(word.other as Line);
      await wait(250);
      this.show("cue", `<div class="row"><div style="flex:1;max-width:260px">${mouthMap([], "back")}</div><p class="phrase" style="flex:1">${text("cue")}</p></div>`);
      await speak("cue");
    }
  }

  private demoSays: Contact[] = [];

  /** One word, from the microphone or from the sample voice. */
  private async take(word: Word, status: string, target: Contact, help = false, around = false): Promise<Attempt | null> {
    const demo = this.mode === "demo";
    const p = this.show("say", `<div class="row"><div style="flex:1"><p class="word ${target}">${big(word.id)}</p><p class="cue" style="${target === "front" ? "color:var(--coral)" : ""}">${help ? text("cue") : target === "back" ? "Touch the back" : "Touch the front"}</p></div>${picture(word.id)}</div>
      <div class="row" style="margin-top:10px"><div class="mic ${demo ? "off" : ""}">${icon.mic}</div><p class="status" style="flex:1;text-align:left">${demo ? "Sample voice (synthetic)" : status}</p>${demo ? "" : `<button class="link" data-hear>Hear it</button>`}</div>${around && !demo ? `<button class="link" data-around>Go around it</button>` : ""}`);
    if (demo) {
      const said = this.demoSays.shift() ?? word.target;
      await wait(900);
      this.busy("The network is listening");
      this.stage.rest(true);
      return this.engine.sample(word, said).finally(() => this.stage.rest(false));
    }
    let turn = new AbortController(), left = false;
    const quit = () => turn.abort();
    this.stop.signal.addEventListener("abort", quit);
    p.querySelector<HTMLElement>("[data-hear]")!.onclick = () => { turn.abort(); };
    const way = p.querySelector<HTMLElement>("[data-around]");
    if (way) way.onclick = () => { left = true; turn.abort(); };
    for (;;) {
      const nudge = setTimeout(() => { const s = p.querySelector(".status"); if (s) s.textContent = "Still here. Say it a little louder."; }, 9000);
      try {
        this.stage.startTake();
        await wait(260); // let the guide's last sound fade before we listen
        const a = await this.engine.listen(word, (on) => { this.stage.rest(!on); if (!on) { this.stage.stopTake(); this.busy("Drawing your tongue"); } }, turn.signal);
        this.stage.rest(false);
        clearTimeout(nudge);
        return a;
      } catch (e) {
        clearTimeout(nudge);
        this.stage.rest(false);
        if (this.stop.signal.aborted) throw e;
        if (left) { this.stage.stopTake(); return null; }
        turn = new AbortController();
        await new Promise<void>((r) => { const a = new Audio(`${import.meta.env.BASE_URL}voice/w_${word.id}.mp3`); a.onended = a.onerror = () => r(); a.play().catch(() => r()); });
      }
    }
  }

  // Scene 5
  private async see(a: Attempt): Promise<void> {
    const kind = a.verdict!.kind as Contact;
    this.film("As it sounded", "&nbsp;");
    await this.stage.replay(a, { onBeat: (b) => {
      if (b === "slow") { effect("slow"); this.film("Slow motion", "Watch the tongue"); }
      if (b === "contact") { effect(kind); this.film("Right here", `Your tongue touched the ${kind}.`); }
    } });
    this.film(null);
    void this.stage.openCheek(0, 600);
  }

  // Scenes 7 and 8
  private async sea(): Promise<void> {
    this.stage.showTarget(null);
    await this.go("sea", "drive");
    effect("sea");
    this.show("sea", `<p class="phrase" style="text-align:center">${text("sea")}</p>`);
    await speak("sea");
    await wait(1600);
    if (this.pair.front && this.pair.back) await this.sideBySide(this.pair.front, this.pair.back);
    for (;;) {
      const again = this.mode !== "demo";
      this.show("end", `<p class="caption">${again ? "What next?" : "Now try it with your own voice."}</p><div class="btns two">${again ? `<button class="btn" data-go="more">Six more words</button><button class="btn quiet" data-go="recheck">Name the pictures again</button>` : `<button class="btn" data-go="camera">Start with my face</button><button class="btn quiet" data-go="voice">Voice only</button>`}</div>${this.pair.front && this.pair.back ? `<button class="link" data-go="compare">See the two tongues again</button>` : ""}`);
      const go = await this.choose();
      if (go === "compare") await this.sideBySide(this.pair.front!, this.pair.back!);
      else if (go === "more") await this.practise();
      else if (go === "recheck") await this.recheck();
      else { this.pair = { front: null, back: null }; this.reset(); return this.begin(go as Mode); }
    }
  }
  private reset(): void { this.el.world.classList.remove("door-open", "gate-open", "in-car"); this.el.world.style.setProperty("--ride", "0"); void this.go("door", "cut"); }

  private async sideBySide(a: Attempt, b: Attempt): Promise<void> {
    const spans = this.el.split.querySelectorAll("span"), word = (x: Attempt) => { const w = [...adventure, ...morePractice].find((k) => k.id === x.word); return x.verdict?.kind === "front" && w?.other ? w.other : x.word; };
    spans[0].textContent = word(a).toUpperCase(); spans[1].textContent = word(b).toUpperCase();
    this.root.classList.add("comparing");
    this.show("compare", `<p class="phrase" style="text-align:center">${text("same")}</p><p class="status">Estimated from sound. Not a medical device.</p><div class="btns"><button class="btn" data-go="on">Next</button></div>`);
    void speak("same");
    await this.stage.compare(a, b, 1 - this.el.page.clientHeight / innerHeight);
    await this.choose();
    this.stage.resume();
    void this.stage.openCheek(0, 500);
    this.root.classList.remove("comparing");
  }

  private async recheck(): Promise<void> {
    const now = await this.name("recheck");
    this.root.style.setProperty("--sheet", innerWidth < 820 ? "300px" : "330px");
    this.show("result", `<div class="maps"><figure>${mouthMap(this.marks(this.check!.attempts))}<figcaption>Before</figcaption></figure><figure>${mouthMap(this.marks(now))}<figcaption>Now</figcaption></figure></div><p class="status">You never practised these words, so this is not memory. One session is not a result yet.</p><div class="btns"><button class="btn" data-go="on">Next</button></div>`);
    await this.choose();
    this.root.style.removeProperty("--sheet");
  }

  /** Blocks of six. Five of six moves on, and from the second block the replay waits until asked. */
  private async practise(): Promise<void> {
    const missed = new Set(this.check?.result.practise.map((w) => w[0]) ?? []);
    const pool = [...morePractice, ...adventure].sort((a, b) => Number(missed.has(b.id[0])) - Number(missed.has(a.id[0])));
    for (let block = 0, from = 0; ; block++) {
      let hits = 0;
      const dots: string[] = [];
      for (let i = 0; i < 6; i++) {
        const w = pool[(from + i) % pool.length];
        this.stage.showTarget(block ? null : "back");
        const a = (await this.take(w, `Word ${i + 1} of 6`, "back"))!;
        const kind = a.verdict?.kind;
        if (kind === "back") { hits++; effect("got"); } else effect("plop");
        dots.push(kind === "back" ? "on" : "");
        if (!block && kind !== "unsure") await this.see(a);
        const made = kind === "front" ? w.other! : w.id;
        this.show("won", `<div class="row" style="justify-content:center">${kind === "unsure" ? "" : picture(made)}<p class="word ${kind === "front" ? "front" : ""}">${kind === "unsure" ? "?" : big(made)}</p></div><div class="dots">${Array.from({ length: 6 }, (_, k) => `<i class="${dots[k] ?? ""}"></i>`).join("")}</div>${block && kind !== "unsure" ? `<button class="link" data-go="see">See my tongue</button>` : ""}`);
        const asked = await Promise.race([this.choose(), wait(block ? 2300 : 1100)]);
        if (asked === "see") await this.see(a);
      }
      const on = hits >= 5;
      if (on) from += 6;
      this.show("block", `<p class="phrase" style="text-align:center">${on ? "The back is getting easy to find." : "Some went to the front. Let's use the glass cheek again."}</p><div class="btns two"><button class="btn" data-go="on">${on ? "Next six" : "Once more"}</button><button class="btn quiet" data-go="end">Enough for today</button></div>`);
      if ((await this.choose()) === "end") return;
      if (!on) block = -1;
    }
  }

  // The demo: a synthetic voice says both words so both results can be seen without a microphone.
  private async demo(): Promise<void> {
    this.demoSays = ["front", "back", "back", "back", "back"];
    this.show("demo", `<p class="caption">This voice is synthetic. It says TEA first, on purpose, so you can see both places.</p><div class="btns"><button class="btn" data-go="go">Show me</button></div>`);
    await this.choose();
    await this.road(false);
  }
}
