/** The whole visit, scene by scene. The loop that matters: say it, see it, get what your tongue said. */
import { VoiceEngine } from "../engine";
import type { Attempt, Contact, Word } from "../contracts";
import { FaceStage } from "../stage";
import { calibrationPhrases, checkWords, practiceWords } from "../words";
import { mouthMap, picture, pictures, type Place, PLACES, stars } from "./art";
import { grownUps } from "./grownups";
import { anyTries, byNeed, finish, forget, type Group, groupOf, isFinished, keptApart, lastTries, record, talesByNeed } from "./progress";
import { effect, hush, isMuted, type Line, setMuted, speak, text } from "./sound";
import { type Tale, tales } from "./stories";

type Mode = "camera" | "voice" | "demo";
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** The five stops of every story. The names come from the first one. */
const STOPS: Place[] = ["door", "gate", "car", "coast", "sea"];
/** What to do once the voice is known: a story, some words, or choose. */
interface Plan { words?: Word[]; tale?: Tale }
const STEPS = ["Your voice", "Your T and K", "Practice"];
const icon = {
  home: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"><path d="M3.500 11.500 12 4l8.500 7.500M6 10v9.500h12V10"/></svg>`,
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
  private el: Record<"world" | "page" | "stage" | "hint" | "bits" | "reel" | "split" | "flash" | "tag", HTMLElement>;
  /** Two tries at the same pair of words, one in front and one at the back. */
  private pair: { front: Attempt | null; back: Attempt | null } = { front: null, back: null };
  private marked: { text: string; home: Contact; at: Contact | "between" }[] = [];
  private missed: string[] = [];
  private praise = 0;
  private tale: Tale = tales[0];
  private crop = new URLSearchParams(location.search).has("record");
  private tag = 0;

  constructor(private root: HTMLElement) {
    root.dataset.time = "night";
    root.innerHTML = `<div class="sky"></div><div class="stars"></div><div class="stage"></div>
      <div class="split"><span></span><span></span></div><div class="flash"></div><div class="bits" aria-hidden="true">${Array.from({ length: 26 }, (_, i) => `<i style="--a:${(i * 137) % 360}deg;--r:${28 + ((i * 53) % 40)};--c:var(${["--butter", "--coral", "--mint", "--cream"][i % 4]});--d:${(i % 5) * 30}ms"></i>`).join("")}</div>
      <div class="world" data-place="door">${tales[0].scenery()}</div>
      <div class="page" aria-live="polite"></div>
      <div class="say-tag" aria-hidden="true"></div>
      <div class="hint" hidden role="status"></div>
      <div class="reel" aria-live="polite"><div class="step"></div><h2></h2><p>Estimated from sound. Not a medical device.</p></div>
      <header class="top"><button class="brand" data-do="home" aria-label="Inside Voice. Back to the first page" title="Back to the first page">${icon.home}<span>Inside Voice</span></button>
        <button class="tool" data-do="crop" aria-pressed="false" aria-label="Recording mode: show only nose to chin" title="Recording mode: show only nose to chin">${icon.crop}</button>
        <button class="tool" data-do="sound" aria-pressed="false" aria-label="Turn the guide's voice off" title="Turn the guide's voice off">${icon.sound}</button>
        <button class="tool" data-do="info" aria-label="For grown-ups" title="For grown-ups">${icon.info}</button></header>
      <dialog>${grownUps}</dialog>`;
    root.querySelector(".stars")!.innerHTML = stars;
    const q = (s: string) => root.querySelector<HTMLElement>(s)!;
    this.el = { world: q(".world"), page: q(".page"), stage: q(".stage"), hint: q(".hint"), bits: q(".bits"), reel: q(".reel"), split: q(".split"), flash: q(".flash"), tag: q(".say-tag") };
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
    if (d === "home") this.leave();
    if (d === "forget") { forget(); b.textContent = "Erased"; }
    if (d === "close") this.root.querySelector("dialog")!.close();
  }

  /** Back to the first page. A fresh page turns the camera off for sure; what it learned about this voice stays in this tab. */
  private leave(): void {
    try { if (this.engine.voice) sessionStorage.setItem("voice", JSON.stringify({ voice: this.engine.voice, marked: this.marked, missed: this.missed })); } catch { /* it will ask again */ }
    location.reload();
  }
  private recall(): boolean {
    if (this.engine.voice) return true;
    try {
      const s = JSON.parse(sessionStorage.getItem("voice") ?? "null") as { voice: string; marked: Story["marked"]; missed: string[] } | null;
      if (!s) return false;
      this.engine.voice = s.voice; this.marked = s.marked; this.missed = s.missed;
      return true;
    } catch { return false; }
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
  /** Says a line, and moves on early when a button is pressed. */
  private async said(line: Line): Promise<string> { void speak(line); const go = await this.choose(); hush(); return go; }
  private sheet(px: number | null, wide = 330): void { if (px === null) this.root.style.removeProperty("--sheet"); else this.root.style.setProperty("--sheet", `${innerWidth < 820 ? px : wide}px`); }

  /** What this step is for, before it starts. */
  private async intro(step: number, line: Line, title: string, why: string): Promise<void> {
    this.sheet(334, 330);
    this.show("intro", `<ol class="steps">${STEPS.map((t, i) => `<li class="${i < step ? "done" : i === step ? "now" : ""}"${i === step ? ' aria-current="step"' : ""}><b>${i + 1}</b>${t}</li>`).join("")}</ol><h2 class="title">${title}</h2><p class="why">${why}</p><div class="btns"><button class="btn" data-go="go">I'm ready</button></div>`);
    await this.said(line);
    this.sheet(null);
  }
  private hint(t: string | null): void { this.el.hint.hidden = !t; if (t) this.el.hint.textContent = t; }

  /** Slides the paper world so the next place is in front of us. */
  private async go(place: Place, how: "walk" | "drive" | "cut" = "walk"): Promise<void> {
    const w = this.el.world, box = w.getBoundingClientRect(), seen = (box.width / (parseFloat(getComputedStyle(w).height) || 1)) * 360;
    const x = Math.min(3400 - seen, PLACES[place] - Math.max(0, (seen - 640) / 9));
    w.style.setProperty("--x", x.toFixed(0));
    w.dataset.place = place;
    this.root.dataset.time = this.tale.times[STOPS.indexOf(place)];
    if (how === "drive" && this.tale.rides[place]) { w.style.setProperty("--ride", String(this.tale.rides[place])); w.classList.add("driving"); await wait(3300); w.classList.remove("driving"); return; }
    w.style.setProperty("--kid", String(PLACES[place] + 66));
    if (how !== "cut") { w.classList.add("walking"); await wait(2700); w.classList.remove("walking"); }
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
      <div class="btns three"><button class="link" data-go="voice">Voice only</button><button class="link" data-go="demo">Demo</button><button class="link" data-go="stories">Stories</button><button class="link" data-go="words">My words</button></div>
      <p class="fine">Nothing you say or show leaves this page. Not a medical device.</p></div>`);
    const wide = innerWidth >= 820;
    this.stage.place(wide ? 0.7 : 0.47, wide ? 0.5 : 0.335);
    if (wide) this.el.world.style.setProperty("--x", String(-0.5 * innerWidth * 360 / this.el.world.clientHeight));
    await this.stage.mount(this.el.stage, "head");
    void this.stage.openCheek(1, 1400);
    void this.idle(++this.tag);
    const go = await this.choose();
    this.tag++;
    this.el.tag.textContent = "";
    if (go === "stories") {
      const tale = await this.library();
      if (!tale) return this.leave();
      this.setTale(tale);
      return this.begin(await this.how(`<p class="caption">${tale.title}</p>`), { tale });
    }
    if (go !== "words") return this.begin(go as Mode);
    const list = await this.words(true);
    if (!list) return this.leave();
    await this.begin(list.mode, { words: list.words });
  }
  private async how(top: string): Promise<Mode> {
    this.show("ask", `${top}<div class="btns two"><button class="btn" data-go="camera">With my face</button><button class="btn quiet" data-go="voice">Voice only</button></div>`);
    return (await this.choose()) as Mode;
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

  private async begin(mode: Mode, plan: Plan = {}): Promise<void> {
    this.mode = mode;
    this.stop = new AbortController();
    const wide = innerWidth >= 820;
    if (mode !== "demo") {
      void speak("camera");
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
    if (this.recall()) {
      this.show("same-voice", `<p class="caption">Is it still you? I remember how this voice moves its tongue.</p><div class="btns two"><button class="btn" data-go="yes">Yes, it's me</button><button class="btn quiet" data-go="no">Someone new</button></div>`);
      if ((await this.choose()) === "yes") return this.play(plan, false);
      this.engine.voice = null;
    }
    await this.wake();
    await this.look(plan);
  }
  /** both: the K already works, so the story starts with the front word, to watch the tongue switch. */
  private async play(plan: Plan, both: boolean): Promise<void> {
    if (plan.words) { await this.practise(plan.words); return this.menu(); }
    const tale = plan.tale ?? await this.library();
    if (!tale) return this.menu();
    await this.road(tale, both);
    await this.menu();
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
    await this.intro(0, "step1", "I learn your voice", "Read me three short sentences. They show me how your tongue moves, so the drawing fits you. Nothing is graded and there is no clock.");
    const names = ["moon", "boat", "elephants"];
    this.engine.startLearning();
    this.stage.startTake();
    for (let i = 0; i < 3; i++) {
      this.sheet(262, 250);
      this.show("wake", `<div class="row">${picture(names[i])}<p class="phrase">${calibrationPhrases[i]}</p></div><div class="bar"><i></i></div><div class="row"><div class="mic off">${icon.mic}</div><p class="status" style="flex:1;text-align:left">Sentence ${i + 1} of 3</p><button class="btn small quiet" data-next>I've read it</button></div>`);
      const page = this.el.page, next = new AbortController(), button = page.querySelector<HTMLButtonElement>("[data-next]")!;
      button.onclick = () => { hush(); next.abort(); };
      await speak(`read${i + 1}` as Line);
      page.querySelector(".mic")!.classList.remove("off");
      page.querySelector(".status")!.textContent = "Your turn. Take your time.";
      const heard = !next.signal.aborted && await this.engine.phrase((p) => {
        page.querySelector<HTMLElement>(".bar i")?.style.setProperty("--p", String(p));
        if (p >= 1) button.classList.remove("quiet");
      }, next.signal, this.stop.signal);
      if (heard) { effect("tick"); continue; }
      this.show("wake", `<p class="caption">${text("louder")}</p>`);
      await speak("louder");
      i--;
    }
    this.sheet(null);
    this.show("wake", `<div class="row"><div class="mic busy">${icon.mic}</div><p class="phrase" style="flex:1">Waking it up</p></div>`);
    const heard = await this.engine.learned(this.stop.signal);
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
    if (line === "step2") await this.intro(1, "step2", "I look for your T and your K", "Name eight pictures. I compare where your tongue goes for each one, to know what to practise. There are no wrong answers.");
    else { this.show("check", `<p class="caption">${text(line)}</p>`); await speak(line); }
    const got: Attempt[] = [];
    for (const [i, w] of checkWords.entries()) {
      this.show("check", `<div class="row">${picture(w.id)}<div style="flex:1"><p class="word" style="font-size:clamp(46px,14vw,76px)">${w.id}</p></div><div class="mic">${icon.mic}</div></div><div class="dots">${checkWords.map((_, k) => `<i class="${k < i ? "on" : k === i ? "now" : ""}"></i>`).join("")}</div>`);
      for (let other = 0; ; other++) {
        const a = await this.engine.listen(w, (on) => this.el.page.querySelector(".mic")?.classList.toggle("busy", !on), this.stop.signal);
        if (a.heard === "other" && other < 2) { await this.different(w); this.el.page.querySelector(".mic")?.classList.remove("busy"); continue; }
        if (a.heard === "other") a.lift = NaN; // it would teach the wrong T
        got.push(a);
        break;
      }
      effect("tick");
    }
    return got;
  }
  /** Another word is not a mistake of the tongue: say which one we need, and listen again. */
  private async different(w: Word): Promise<void> {
    const s = this.el.page.querySelector(".status"), dots = this.el.page.querySelector(".dots");
    if (s) s.textContent = "That sounded like a different word.";
    else dots?.insertAdjacentHTML("beforebegin", `<p class="status other-word">That sounded like a different word.</p>`);
    this.el.page.querySelector(".mic")?.classList.add("off");
    await speak("different");
    await speak(`w_${w.id}` as Line);
    this.el.page.querySelector(".mic")?.classList.remove("off", "busy");
    this.el.page.querySelector(".other-word")?.remove();
    if (s) s.textContent = `Say "${w.id}"`;
  }
  private marks(a: Attempt[]) {
    const home = new Map(checkWords.map((w) => [w.id, w.target]));
    return a.map((x) => ({ text: x.word[0].toUpperCase().replace("C", "K"), home: home.get(x.word)!, at: x.verdict?.kind === "front" ? "front" as const : x.verdict?.kind === "back" ? "back" as const : "between" as const }));
  }

  // Scene 2
  private async look(plan: Plan): Promise<void> {
    let attempts = await this.name("step2");
    let result = this.engine.check(attempts, checkWords);
    if (result.pattern === "unclear") { this.show("check", `<p class="caption">${text("unclear")}</p>`); await speak("unclear"); attempts = await this.name("recheck"); result = this.engine.check(attempts, checkWords); }
    this.marked = this.marks(attempts); this.missed = result.practise;
    const line: Line = result.pattern === "apart" ? "apart" : result.pattern === "together" ? "together" : result.pattern === "mixed" ? "mixed" : "unclear";
    this.sheet(plan.words ? 372 : 384);
    this.show("result", `${mouthMap(this.marked)}<p class="caption">${text(line)}</p><div class="btns ${result.pattern === "apart" ? "two" : ""}"><button class="btn" data-go="go">${plan.words ? "To my words" : "To the stories"}</button>${result.pattern === "apart" ? `<button class="btn quiet" data-go="end">I'm done</button>` : ""}</div>${result.pattern === "together" ? `<p class="status">One check on one day. A speech therapist can tell you more.</p>` : ""}`);
    const go = await this.said(line);
    this.sheet(null);
    if (go === "end") return this.leave();
    await this.intro(2, "step3", "Now we practise", "Say the word on the screen, and you get the thing your tongue said. If it goes to the front, you will see it, and we try again.");
    await this.play(plan, result.pattern === "apart");
  }

  // Scenes 3 to 7
  private setTale(tale: Tale): void {
    const w = this.el.world;
    this.tale = tale;
    w.className = "world"; w.dataset.tale = tale.id; w.innerHTML = tale.scenery();
    w.style.setProperty("--ride", "0");
    void this.go("door", "cut");
  }
  /** Every story there is, with the one that helps this person most in front. */
  private async library(): Promise<Tale | null> {
    const order = talesByNeed(tales), dot = (w: Word) => ({ first: "f", new: "", easy: "b" })[groupOf(w.id)];
    this.root.classList.add("listing");
    this.show("library", `<div class="list" tabindex="-1"><h2 class="title">Pick a story</h2><p class="why">Every story practises four words, and each word opens the way.</p><div class="tales">${order.map((t, i) => `<button class="tale" data-go="${t.id}">${t.cover}<span class="badge">${isFinished(t.id) ? "Finished" : i ? "" : anyTries() ? "Best for you now" : "Start here"}</span><b>${t.title}</b><span>${t.about}</span><span class="say">${t.words.map((w) => `<span><i class="${dot(w)}"></i>${w.id}</span>`).join("")}</span></button>`).join("")}</div></div>
      <button class="link" data-go="back">Back</button>`);
    const go = await this.said("stories");
    this.root.classList.remove("listing");
    return tales.find((t) => t.id === go) ?? null;
  }
  private async road(tale: Tale, both: boolean): Promise<void> {
    this.pair = { front: null, back: null };
    this.setTale(tale);
    for (const [i, word] of tale.words.entries()) {
      const place = STOPS[i], line = tale.lines[i];
      if (i) await this.go(place, "drive");
      this.show("mission", `<p class="caption">${text(line)}</p><div class="row" style="justify-content:center">${picture(word.id)}<p class="word">${big(word.id)}</p></div>`);
      this.el.world.classList.remove("locked-shake"); void this.el.world.offsetWidth; this.el.world.classList.add("locked-shake");
      await speak(line);
      if (i === 0 && both && word.other) await this.other({ id: word.other, target: "front" }, place);
      const made = await this.until(word, place);
      this.clear();
      effect("open");
      this.el.flash.classList.remove("go"); void this.el.flash.offsetWidth; this.el.flash.classList.add("go");
      this.el.world.classList.add(...tale.opens[i].split(" ").filter(Boolean));
      this.show("won", `<p class="caption">${made ? "Your tongue touched the back. That made it!" : "We'll come back to this one."}</p><div class="row" style="justify-content:center">${picture(word.id)}<p class="word">${big(word.id)}</p></div>`);
      await speak(made ? "back" : "skip");
      await wait(300);
    }
    await this.sea();
    if (this.mode !== "demo") finish(tale.id);
  }

  /** For someone whose K already works: say the front word first, to watch the tongue switch. */
  private async other(word: Word, place: Place): Promise<void> {
    this.stage.showTarget("front");
    for (let tries = 0; tries < 2; tries++) {
      const a = await this.take(word, "First, say this one", "front", false, false, !tries);
      if (a?.verdict?.kind === "front") { this.pair.front = a; await this.see(a); this.drop(word.id, place); await wait(900); break; }
      this.show("again", `<p class="caption">${text("again")}</p>`);
      await speak("again");
    }
    this.clear();
  }

  /** True when the word was made. Nobody stays locked at a door: after three tries there is a way around. */
  private async until(word: Word, place: Place): Promise<boolean> {
    for (let tries = 0; ; tries++) {
      this.stage.showTarget("back");
      const a = await this.take(word, tries ? text("cue") : "Say it out loud", "back", tries > 0, tries > 2);
      if (!a) { this.clear(); return false; }
      const kind = a.verdict?.kind;
      if (kind === "unsure" || !kind) { this.stage.stopTake(); this.show("again", `<p class="caption">${text("again")}</p>`); await speak("again"); continue; }
      if (this.mode !== "demo") record(word.id, kind);
      await this.see(a);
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
  private async take(word: Word, status: string, target: Contact, help = false, around = false, model = false): Promise<Attempt | null> {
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
    const mic = p.querySelector(".mic")!;
    if (model) { mic.classList.add("off"); await speak(`w_${word.id}` as Line); mic.classList.remove("off"); }
    for (let others = 0; ; ) {
      const nudge = setTimeout(() => { const s = p.querySelector(".status"); if (s) s.textContent = "Still here. Say it a little louder."; }, 9000);
      try {
        this.stage.startTake();
        await wait(260); // let the guide's last sound fade before we listen
        const a = await this.engine.listen(word, (on) => { this.stage.rest(!on); if (!on) { this.stage.stopTake(); this.busy("Drawing your tongue"); } }, turn.signal);
        this.stage.rest(false);
        clearTimeout(nudge);
        if (a.heard === "other") {
          if (++others < 3) { await this.different(word); continue; }
          a.verdict = { kind: "unsure", reason: "other-word" };
        }
        return a;
      } catch (e) {
        clearTimeout(nudge);
        this.stage.rest(false);
        if (this.stop.signal.aborted) throw e;
        if (left) { this.stage.stopTake(); return null; }
        turn = new AbortController();
        mic.classList.add("off");
        await speak(`w_${word.id}` as Line);
        mic.classList.remove("off");
      }
    }
  }

  // Scene 5
  /** The replay, every time: after a miss to see why, and after a hit to see what worked. */
  private async see(a: Attempt, quick = false): Promise<void> {
    const kind = a.verdict!.kind as Contact;
    let told: Promise<void> | undefined;
    this.film("As it sounded", "&nbsp;");
    await this.stage.replay(a, { ...(quick ? { speed: 0.3, holdMs: 1300 } : {}), onBeat: (b) => {
      if (b === "slow") { effect("slow"); this.film("Slow motion", "Watch the tongue"); }
      if (b === "contact") {
        effect(kind);
        this.film(a.verdict!.kind === "back" ? "Yes!" : "Right here", `Your tongue touched the ${kind}.`);
        if (kind === "back") { this.cheer(); if (this.mode !== "demo") told = speak(`yes${(this.praise++ % 3) + 1}` as Line); }
      }
    } });
    await told;
    this.film(null);
    void this.stage.openCheek(0, 600);
  }
  private cheer(): void {
    effect("got");
    const b = this.el.bits;
    b.classList.remove("go"); void b.offsetWidth; b.classList.add("go");
  }

  // Scenes 7 and 8
  private async sea(): Promise<void> {
    this.stage.showTarget(null);
    await this.go("sea", "drive");
    effect("sea");
    this.show("sea", `<p class="phrase" style="text-align:center">${text(this.tale.end)}</p>`);
    await speak(this.tale.end);
    await wait(1600);
    if (this.pair.front && this.pair.back) await this.sideBySide(this.pair.front, this.pair.back);
  }
  /** What next: another story, the hardest words, any word, or the same eight pictures to see what changed. */
  private async menu(): Promise<void> {
    this.stage.showTarget(null);
    void this.go("sea", "cut");
    for (;;) {
      const again = this.mode !== "demo";
      this.sheet(again ? 262 : 226, 236);
      this.show("end", `<p class="caption">${again ? text("next") : "Now try it with your own voice."}</p><div class="btns two">${again ? `<button class="btn" data-go="tale">Another story</button><button class="btn quiet" data-go="more">My hardest six</button>` : `<button class="btn" data-go="camera">Start with my face</button><button class="btn quiet" data-go="voice">Voice only</button>`}</div><div class="links">${again ? `<button class="link" data-go="words">My words</button>` : ""}${again && this.marked.length ? `<button class="link" data-go="recheck">Name the pictures again</button>` : ""}${this.pair.front && this.pair.back ? `<button class="link" data-go="compare">See the two tongues</button>` : ""}${again ? `<button class="link" data-go="home">Finish</button>` : ""}</div>`);
      if (again) void speak("next");
      const go = await this.choose();
      hush();
      this.sheet(null);
      if (go === "compare") await this.sideBySide(this.pair.front!, this.pair.back!);
      else if (go === "tale") { const tale = await this.library(); if (tale) await this.road(tale, false); }
      else if (go === "more") await this.practise();
      else if (go === "words") { const list = await this.words(false); if (list) await this.practise(list.words); }
      else if (go === "recheck") await this.recheck();
      else if (go === "home") { this.show("bye", `<p class="phrase" style="text-align:center">${text("bye")}</p>`); await speak("bye"); return this.leave(); }
      else { this.pair = { front: null, back: null }; this.setTale(tales[0]); return this.begin(go as Mode); }
    }
  }
  private async sideBySide(a: Attempt, b: Attempt): Promise<void> {
    const spans = this.el.split.querySelectorAll("span"), word = (x: Attempt) => { const w = practiceWords.find((k) => k.id === x.word); return x.verdict?.kind === "front" && w?.other ? w.other : x.word; };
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
    this.sheet(312);
    this.show("result", `<div class="maps"><figure>${mouthMap(this.marked)}<figcaption>Before</figcaption></figure><figure>${mouthMap(this.marks(now))}<figcaption>Now</figcaption></figure></div><p class="status">You never practised these words. One session is not a result yet.</p><div class="btns"><button class="btn" data-go="on">Next</button></div>`);
    await this.said("better");
    this.sheet(null);
  }

  /** Every word there is, the hardest for this person first. Resolves with what to practise, or null to go back. */
  private async words(outside: boolean): Promise<{ words: Word[]; mode: Mode } | null> {
    const order = byNeed(this.missed), names: Record<Group, string> = { first: "Practise these first", new: "Not tried yet", easy: "Getting easy" };
    const card = (w: Word) => { const t = lastTries(w.id).slice(-5); return `<button class="card" data-go="one:${w.id}" aria-label="${w.id}${t ? `, ${[...t].filter((k) => k === "b").length} of the last ${t.length} at the back` : ", not tried yet"}">${picture(w.id)}<b>${big(w.id)}</b><span class="tries">${t ? [...t].map((k) => `<i class="${k}"></i>`).join("") : "new"}</span></button>`; };
    const part = (g: Group) => { const list = order.filter((w) => groupOf(w.id) === g); return list.length ? `<h3>${names[g]}</h3><div class="cards">${list.map(card).join("")}</div>` : ""; };
    this.root.classList.add("listing");
    this.show("words", `<div class="list" tabindex="-1"><h2 class="title">My words</h2><p class="why">${anyTries() ? `Tap a word to work on it. <i class="b"></i> went to the back, <i class="f"></i> went to the front.` : "All the words. Tap one to work on it, or let me choose."}</p>${part("first")}${part("new")}${part("easy")}<h3>Kept for the check</h3><p class="why">We never practise these, so naming them again is a fair test.</p><p class="kept">${keptApart.map((w) => `<span>${picture(w.id)}${w.id}</span>`).join("")}</p></div>
      <div class="btns two">${outside ? `<button class="btn" data-go="camera">With my face</button><button class="btn quiet" data-go="voice">Voice only</button>` : `<button class="btn" data-go="six">Practise my hardest six</button><button class="btn quiet" data-go="back">Back</button>`}</div>${outside ? `<button class="link" data-do="home">Back</button>` : ""}`);
    void speak(anyTries() ? "words" : "wordsnew");
    let go = await this.choose(), words = order.slice(0, 6);
    if (go.startsWith("one:")) {
      const one = practiceWords.find((w) => w.id === go.slice(4))!;
      words = [one];
      go = "voice";
      if (outside) {
        this.root.classList.remove("listing");
        go = await this.how(`<div class="row" style="justify-content:center">${picture(one.id)}<p class="word">${big(one.id)}</p></div>`);
      }
    }
    hush();
    this.root.classList.remove("listing");
    return go === "back" ? null : { words, mode: go as Mode };
  }

  /** Blocks of six, the hardest words first. One word chosen by hand is said three times. */
  private async practise(chosen?: Word[]): Promise<void> {
    for (let block = 0; ; block++) {
      const list = chosen?.length === 1 ? [chosen[0], chosen[0], chosen[0]] : block || !chosen ? byNeed(this.missed).slice(0, 6) : chosen, n = list.length;
      const line: Line = chosen?.length === 1 ? "one" : block ? "round2" : "round";
      let hits = 0;
      const dots: string[] = [];
      this.stage.showTarget("back");
      this.show("round", `<div class="row"><div style="flex:1;max-width:260px">${mouthMap([], "back")}</div><p class="phrase" style="flex:1">${n === 3 ? "Three times" : anyTries() ? "Your hardest six" : "Six words"}</p></div>`);
      await speak(line);
      for (const [i, w] of list.entries()) {
        this.stage.showTarget("back");
        let kind: Contact | undefined;
        // A miss gets one more try right away, with the cue fresh in mind.
        for (let go = 0; go < 2 && kind !== "back"; go++) {
          const a = (await this.take(w, `Word ${i + 1} of ${n}`, "back", go > 0, false, !go))!, k = a.verdict?.kind;
          if (k !== "back" && k !== "front") { this.stage.stopTake(); this.show("again", `<p class="caption">${text("again")}</p>`); if (!go) await speak("again"); continue; }
          kind = k;
          record(w.id, k);
          await this.see(a, block > 0);
          const other = k === "front";
          if (other) effect("plop");
          this.show("won", `<p class="caption">${other ? text(w.other as Line) : "Your tongue touched the back. That made it!"}</p><div class="row" style="justify-content:center">${picture(other ? w.other! : w.id)}<p class="word ${other ? "front" : ""}">${big(other ? w.other! : w.id)}</p></div>`);
          if (other) { await speak(w.other as Line); if (!go) await speak("cue"); } else await wait(900);
        }
        if (kind === "back") hits++;
        dots.push(kind === "back" ? "on" : "miss");
        this.show("dots", `<div class="dots large">${Array.from({ length: n }, (_, k) => `<i class="${dots[k] ?? ""}"></i>`).join("")}</div>`);
        await wait(500);
      }
      const on = hits >= Math.ceil(n * 0.8), say: Line = on ? "easy" : "hard";
      this.show("block", `<p class="caption">${text(say)}</p><div class="btns two"><button class="btn" data-go="on">${on ? "Six more" : "Try again"}</button><button class="btn quiet" data-go="end">Something else</button></div>`);
      if ((await this.said(say)) === "end") return;
      if (on) chosen = undefined;
    }
  }

  // The demo: a synthetic voice says both words so both results can be seen without a microphone.
  private async demo(): Promise<void> {
    this.demoSays = ["front", "back", "back", "back", "back"];
    this.show("demo", `<p class="caption">${text("demo")}</p><div class="btns"><button class="btn" data-go="go">Show me</button></div>`);
    await this.said("demo");
    await this.road(tales[0], false);
    await this.menu();
  }
}
