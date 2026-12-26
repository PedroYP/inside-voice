/**
 * The face, the see-through cheek and the tongue inside it.
 * One frame = picture of the face + where the face is + shape of the tongue. The same drawing code serves live video, replays and the porcelain head.
 */
import * as THREE from "three";
import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import type { Attempt, Beat, Contact, FaceState, Point, Stage } from "../contracts";
import { type Face, findFace, openFaceFinder, yawOf } from "./face";
import { CANON, Head, OVAL, TRIANGLES } from "./head";
import { Mouth, type Pose, RESTING } from "./mouth";

/** MediaPipe's virtual camera. */
const FOV = 63;
/** The mouth hangs from the front teeth and turns further than the face, so the tongue shows through the cheek. */
const PIVOT = new THREE.Vector3(0, -4.3, 4.7);
const KEEP = 72;
/** Corners of the paper cut-out. */
const RAYS = 90;

interface Shot { t: number; picture: ImageBitmap | null; face: Face }
interface View { x: number; y: number; w: number; h: number }
/** A part of the screen, 0 to 1 from the left and from the top. */
interface Part { x: number; y: number; w: number; h: number }
interface Flash { at: Contact; amount: number }

const ease = (k: number) => k * k * (3 - 2 * k);
const clamp = THREE.MathUtils.clamp;

export class FaceStage implements Stage {
  private host!: HTMLElement;
  private canvas = document.createElement("canvas");
  private gl!: THREE.WebGLRenderer;
  private video: HTMLVideoElement | null = null;
  private finder: FaceLandmarker | null = null;
  private head: Head | null = null;
  private headShot!: THREE.WebGLRenderTarget;
  private inside!: THREE.WebGLRenderTarget;
  private skin!: THREE.WebGLRenderTarget;
  private camera = new THREE.PerspectiveCamera(FOV, 4 / 3, 1, 1000);
  private mouthScene = new THREE.Scene();
  private mouth = new Mouth();
  private holder = new THREE.Group();
  private skinScene = new THREE.Scene();
  private skinMesh!: THREE.Mesh;
  private cutMesh!: THREE.Mesh;
  private quad!: THREE.Mesh;
  private quadScene = new THREE.Scene();
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private live!: THREE.Texture;
  private stills: [THREE.Texture, THREE.Texture] = [new THREE.Texture(), new THREE.Texture()];
  private size = { w: 640, h: 480 };
  private face: Face | null = null;
  private seenAt = 0;
  /** Which cheek faces us: 1 is the face's own left. */
  private side: 1 | -1 = 1;
  private view: View | null = null;
  private zoom = 0;
  private open = 0;
  private opening: { from: number; to: number; start: number; ms: number; done: () => void } | null = null;
  private target: Contact | null = null;
  private listeners = new Set<(s: FaceState) => void>();
  private state: FaceState = "searching";
  private crop = false;
  /** Recording mode shows only pictures whose face was already found, so the eyes can never slip past the edge. */
  private safe: { now: HTMLCanvasElement; next: HTMLCanvasElement; texture: THREE.CanvasTexture } | null = null;
  private taking = false;
  private grabbing = false;
  private take: Shot[] = [];
  private kept = new WeakMap<Attempt, Shot>();
  private director: ((now: number) => boolean) | null = null;
  private stopped = false;
  private sound: AudioContext | null = null;
  private lastFind = 0;
  /** Moves the jaw of the porcelain head while someone speaks. */
  voice: () => number = () => 0;

  async mount(host: HTMLElement, source: "camera" | "head"): Promise<void> {
    this.host = host;
    this.canvas.className = "stage-canvas";
    host.append(this.canvas);
    this.gl = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    this.phone = matchMedia("(pointer: coarse)").matches;
    this.gl.setPixelRatio(Math.min(devicePixelRatio, this.phone ? 1.4 : 1.6));
    this.gl.autoClear = false;
    this.inside = new THREE.WebGLRenderTarget(720, 720, { samples: 4, colorSpace: THREE.SRGBColorSpace });
    this.skin = new THREE.WebGLRenderTarget(448, 448, { samples: 4 });
    this.holder.add(this.mouth.group);
    const key = new THREE.DirectionalLight(0xfff4e8, 2.7), low = new THREE.DirectionalLight(0xffb8a4, 0.9);
    key.position.set(-4, 9, 10);
    low.position.set(3, -6, 6);
    this.mouthScene.add(this.holder, key, low, new THREE.HemisphereLight(0xffeee6, 0x8a3038, 1.5));
    this.build();
    if (source === "camera") await this.startCamera();
    else {
      this.head = new Head();
      this.headShot = new THREE.WebGLRenderTarget(16, 16, { samples: 4, colorSpace: THREE.SRGBColorSpace });
      this.live = this.headShot.texture;
      this.side = -1;
    }
    this.camera.aspect = this.size.w / this.size.h;
    this.camera.updateProjectionMatrix();
    new ResizeObserver(() => this.fit()).observe(host);
    this.fit();
    this.gl.setAnimationLoop((now) => this.frame(now));
  }

  private async startCamera(): Promise<void> {
    const portrait = innerHeight > innerWidth;
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: portrait ? 720 : 1280 }, height: { ideal: portrait ? 960 : 720 }, frameRate: { ideal: 30 } } });
    const v = (this.video = document.createElement("video"));
    v.playsInline = v.muted = true;
    v.srcObject = stream;
    await v.play();
    this.size = { w: v.videoWidth, h: v.videoHeight };
    this.live = new THREE.VideoTexture(v);
    this.live.colorSpace = THREE.NoColorSpace; // the shader decodes it, the same way for video and stills
    this.finder = await openFaceFinder();
  }

  private build(): void {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(468 * 3), 3));
    const edge = new Set(OVAL), w = new Float32Array(468);
    const near = new Map<number, number[]>();
    for (let i = 0; i < TRIANGLES.length; i += 3) for (const a of [0, 1, 2]) for (const b of [0, 1, 2]) if (a !== b) near.set(TRIANGLES[i + a], [...(near.get(TRIANGLES[i + a]) ?? []), TRIANGLES[i + b]]);
    for (let i = 0; i < 468; i++) w[i] = edge.has(i) ? 0 : near.get(i)?.some((n) => edge.has(n)) ? 0.75 : 1;
    g.setAttribute("w", new THREE.BufferAttribute(w, 1));
    g.setIndex(TRIANGLES);
    this.skinMesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, depthTest: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: "attribute float w; varying float k; void main(){ k = w; gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: "varying float k; void main(){ gl_FragColor = vec4(k, 0., 0., 1.); }",
    }));
    this.skinMesh.frustumCulled = false;
    // A fan from the middle of the face to well outside it: 1 in the middle, 0 at the end. Recording mode cuts the picture along it.
    const f = new THREE.BufferGeometry(), n = RAYS, fw = new Float32Array(n + 1), at: number[] = [];
    fw[n] = 1;
    for (let i = 0; i < n; i++) at.push(n, i, (i + 1) % n);
    f.setAttribute("position", new THREE.BufferAttribute(new Float32Array((n + 1) * 3), 3));
    f.setAttribute("w", new THREE.BufferAttribute(fw, 1));
    f.setIndex(at);
    const paper = (this.skinMesh.material as THREE.ShaderMaterial).clone();
    paper.fragmentShader = "varying float k; void main(){ gl_FragColor = vec4(0., min(1., k / .35), 0., 1.); }";
    this.cutMesh = new THREE.Mesh(f, paper);
    this.cutMesh.frustumCulled = false;
    this.skinScene.add(this.skinMesh, this.cutMesh);

    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthTest: false, blending: THREE.NoBlending,
      uniforms: { a: { value: null }, b: { value: null }, mixAB: { value: 0 }, inside: { value: this.inside.texture }, skin: { value: this.skin.texture }, view: { value: new THREE.Vector4(0, 0, 1, 1) }, toPlane: { value: new THREE.Matrix3() }, open: { value: 0 }, time: { value: 0 }, texel: { value: new THREE.Vector2() }, seen: { value: 0 }, dim: { value: 0 }, raw: { value: 0 }, cut: { value: 0 }, lid: { value: new THREE.Vector4() }, aspect: { value: 1 } },
      vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: `
        varying vec2 v; uniform sampler2D a, b, inside, skin; uniform float mixAB, open, time, seen, dim, raw, cut, aspect; uniform vec4 view, lid; uniform mat3 toPlane; uniform vec2 texel;
        vec3 face(vec2 p){ vec3 c = mix(texture2D(a, p).rgb, texture2D(b, p).rgb, mixAB); return mix(c, pow(c, vec3(2.2)), raw); }
        float solid(vec2 p){ return mix(mix(texture2D(a, p).a, texture2D(b, p).a, mixAB), 1., raw); }
        float wob(float t){ return sin(t * 3. + time * 1.1) * .5 + sin(t * 5. - time * .8) * .3 + sin(t * 2. + 1.7) * .2; }
        void main(){
          vec2 p = view.xy + v * view.zw;
          vec3 c = face(clamp(p, 0., 1.));
          float room = 1. - .45 * dim;
          float m = 0., rim = 0., hole = -1.;
          float under = dot(lid.xy, p * vec2(aspect, 1.)) + lid.z, skinHere = mix(1., step(0., under), cut);
          if (open > .001 && seen > .5) {
            vec3 q = toPlane * vec3(p * 2. - 1., 1.); vec2 s = q.xy / q.z;           // centimetres on the middle plane of the mouth: depth, height
            vec2 e = (s - vec2(1.7, -4.35)) / vec2(4.0, 3.05);
            float ang = atan(e.y, e.x), r = pow(pow(abs(e.x), 2.25) + pow(abs(e.y), 2.25), .4444);
            float edge = open * (1.02 + .035 * wob(ang));
            float inFace = smoothstep(.05, .7, texture2D(skin, p).r);
            m = smoothstep(edge, edge - .10, r) * inFace * smoothstep(0., .12, open);
            rim = smoothstep(.034, .008, abs(r - edge + .045)) * inFace * open;
            float glow = smoothstep(edge + .35, edge, r) * (1. - m) * inFace * open;
            vec4 i = texture2D(inside, v);
            float deep = smoothstep(1.05, .15, r);
            vec3 cave = mix(vec3(.10, .012, .03), vec3(.26, .035, .055), deep);
            vec3 x = mix(cave, i.rgb, i.a);
            // What is left of the skin: its shine and its lines, so it still reads as this face.
            vec3 soft = (face(p + texel * vec2(7., 0.)) + face(p - texel * vec2(7., 0.)) + face(p + texel * vec2(0., 7.)) + face(p - texel * vec2(0., 7.))) * .25;
            float lines = dot(c - soft, vec3(.333)) * skinHere;
            x += clamp(lines, -.12, .2) * .55 + c * .07 * skinHere;
            hole = (edge - r) * .36 - (1. - inFace) - (1. - open) * .2;
            x *= mix(.55, 1., smoothstep(edge, edge - .28, r));
            c = mix(c, x, m);
            c += vec3(1., .62, .45) * glow * .22;
            c = mix(c, vec3(1., .93, .82), rim * .85);
            room = mix(room, 1., max(m, rim));
          }
          c *= room;
          vec2 f = v - .5; c *= 1. - dot(f, f) * .35 * raw;
          vec2 edgeOf = step(vec2(0.), p) * step(p, vec2(1.));
          gl_FragColor = vec4(c, 1.) * solid(p) * edgeOf.x * edgeOf.y;
          if (cut > .5) {
            // A paper cut-out of the lower face. Nothing above the nose and nothing of the room is ever drawn.
            float round = (texture2D(skin, p).g * .35 - .2) * 1.35;
            float k = clamp(.5 + .5 * (under - round) / .16, 0., 1.), d = mix(under, round, k) - .16 * k * (1. - k);
            float whole = d;
            // The window may rise above the paper: there is only drawing in it, no picture.
            d = max(d, hole);
            float shade = smoothstep(-.12, 0., d) * .34;
            vec3 card = mix(gl_FragColor.rgb, vec3(1., .91, .77), smoothstep(.046, .039, whole) * (1. - m) * (1. - rim));
            gl_FragColor = mix(vec4(0., 0., 0., shade), vec4(card, 1.), smoothstep(-.004, .004, d) * edgeOf.x * edgeOf.y);
          }
          #include <colorspace_fragment>
        }`,
    }));
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  private fit(): void {
    const r = this.host.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.gl.setSize(r.width, r.height, false);
    const long = Math.min(900, Math.max(r.width, r.height) * Math.min(devicePixelRatio, 1.4));
    const k = long / Math.max(r.width, r.height);
    this.inside.setSize(Math.round(r.width * k), Math.round(r.height * k));
    this.view = null;
    if (this.head) {
      // The head is drawn for this very window, a little larger so it stays sharp when we move closer.
      const big = Math.min(this.phone ? 1.3 : 1.7, 2300 / Math.max(this.canvas.width, this.canvas.height));
      this.size = { w: Math.round(this.canvas.width * big), h: Math.round(this.canvas.height * big) };
      this.headShot.setSize(this.size.w, this.size.h);
      this.camera.aspect = this.size.w / this.size.h;
      this.camera.updateProjectionMatrix();
    }
  }

  onFace(f: (s: FaceState) => void): () => void { this.listeners.add(f); f(this.state); return () => this.listeners.delete(f); }
  private say(s: FaceState): void { if (s !== this.state) { this.state = s; for (const f of this.listeners) f(s); } }

  openCheek(amount: number, ms = 900): Promise<void> {
    this.opening?.done();
    return new Promise((done) => { this.opening = { from: this.open, to: amount, start: performance.now(), ms, done }; });
  }
  showTarget(t: Contact | null): void { this.target = t; this.mouth.showTarget(t); }
  setPrivateCrop(on: boolean): void {
    this.crop = on; this.view = null; this.drop();
    if (on && this.video && !this.safe) {
      const make = () => Object.assign(document.createElement("canvas"), { width: this.size.w, height: this.size.h });
      const now = make(), texture = new THREE.CanvasTexture(now);
      texture.colorSpace = THREE.NoColorSpace; texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter;
      this.safe = { now, next: make(), texture };
    }
    if (on && this.video) this.face = null;
  }
  startTake(): void { this.drop(); this.taking = true; }
  stopTake(): void { this.taking = false; }
  private drop(): void { for (const s of this.take) s.picture?.close(); this.take = []; }

  private grab(now: number): void {
    if (!this.taking || !this.face) return;
    const face: Face = { points: this.face.points.slice(), pose: this.face.pose.clone() };
    const keep = (picture: ImageBitmap | null) => {
      this.take.push({ t: now, picture, face });
      if (this.take.length > KEEP) this.take.shift()?.picture?.close();
    };
    if (!this.video) return void keep(null);
    if (this.grabbing) return;
    this.grabbing = true;
    const h = Math.min(720, this.size.h);
    createImageBitmap(this.crop && this.safe ? this.safe.now : this.video, { resizeHeight: h, resizeWidth: Math.round((h * this.size.w) / this.size.h), imageOrientation: "flipY" }).then(keep, () => {}).finally(() => { this.grabbing = false; });
  }

  /** Where the picture looks: x, y, w, h in 0..1 of the image, y up. Already the shape of the screen. */
  private aim(face: Face | null, jump: boolean, part?: Part): View {
    if (part && face) {
      // One of two pictures side by side: the mouth fills its own part of the screen.
      const p = (i: number) => [face.points[i * 3], 1 - face.points[i * 3 + 1]];
      const nose = p(2), chin = p(152), mouth = p(14), near = p(this.side > 0 ? 435 : 215), ratio = (this.canvas.width / this.canvas.height) / (this.size.w / this.size.h);
      const w = Math.max((Math.abs(near[0] - mouth[0]) * 1.75) / part.w, ((Math.abs(nose[1] - chin[1]) * 1.4) / part.h) * ratio), h = w / ratio;
      const x = mouth[0] * 0.55 + near[0] * 0.45, y = mouth[1];
      return { x: x - (1 - part.x - part.w / 2) * w, y: y - (1 - part.y - part.h / 2) * h, w, h };
    }
    const box = this.canvas.width / this.canvas.height, img = this.size.w / this.size.h;
    let h = 1, w = box / img;
    if (w > 1) { h = 1 / w; w = 1; }
    let cx = 0.5, cy = 0.5;
    const ratio = w / h;
    if (face) {
      const p = (i: number) => [face.points[i * 3], 1 - face.points[i * 3 + 1]];
      const nose = p(2), chin = p(152), mouth = p(14), near = p(this.side > 0 ? 435 : 215);
      const tall = Math.abs(nose[1] - chin[1]);
      const wide = this.head ? 1 : this.crop ? tall * 3.3 : Math.min(h, Math.max(tall * 3.6, h * 0.62)), close = Math.min(wide, Math.max(tall * 2.2, (Math.abs(near[0] - mouth[0]) * 1.6) / ratio));
      h = wide + (close - wide) * this.zoom; w = h * ratio;
      // In recording mode only the lower face is there, so it stands in the middle.
      const z = this.zoom, side = Math.max(this.crop ? 0.3 : 0, 0.42 * z), look = [mouth[0] * (1 - side) + near[0] * side, mouth[1] + tall * 0.1 * z];
      if (this.crop && !this.head) {
        let left = 1, right = 0;
        for (let i = 0; i < 468; i++) { const x = face.points[i * 3]; left = Math.min(left, x); right = Math.max(right, x); }
        const fit = Math.max(h, ((right - left) * 1.42) / ratio);
        h = fit + (h - fit) * this.zoom; w = h * ratio;
        look[0] = (left + right) / 2 + (look[0] - (left + right) / 2) * this.zoom;
      }
      cx = look[0] + (this.spot.x + (0.5 - this.spot.x) * z - 0.5) * w;
      cy = look[1] + (this.spot.y + (0.4 - this.spot.y) * z - 0.5) * h;
    }
    // Below the picture there is only paper, so the view may slide down behind it.
    if (!this.crop && !this.head) { cx = clamp(cx, w / 2, 1 - w / 2); cy = clamp(cy, h / 2 - this.covered * h * (1 - this.zoom * 0.45), 1 - h / 2); }
    const goal = { x: cx - w / 2, y: cy - h / 2, w, h };
    if (!this.view || jump) this.view = goal;
    else { const k = this.head ? 1 : this.pace(8); for (const n of ["x", "y", "w", "h"] as const) this.view[n] += (goal[n] - this.view[n]) * k; }
    return this.view;
  }

  private placeMouth(face: Face): void {
    // Turned towards the viewer, not towards the picture plane: they differ when the face is at the side of the picture.
    const yaw = yawOf(face.pose), e = face.pose.elements, aside = Math.atan2(-e[12], -e[14]), seen = yaw - aside;
    if (Math.abs(seen) > 0.12) this.side = seen > 0 ? -1 : 1;
    const want = aside - this.side * clamp(Math.abs(seen) + 0.5, 0.95, 1.32);
    this.holder.matrixAutoUpdate = false;
    this.holder.matrix.copy(face.pose)
      .multiply(new THREE.Matrix4().makeTranslation(PIVOT.x, PIVOT.y, PIVOT.z))
      .multiply(new THREE.Matrix4().makeRotationY(want - yaw))
      .multiply(new THREE.Matrix4().makeTranslation(-PIVOT.x, -PIVOT.y, -PIVOT.z));
    this.holder.matrixWorldNeedsUpdate = true;
    const p = face.points, gap = Math.abs(p[14 * 3 + 1] - p[13 * 3 + 1]), tall = Math.abs(p[152 * 3 + 1] - p[2 * 3 + 1]) || 1;
    this.mouth.setJaw(clamp((gap / tall - 0.05) * 5, 0, 1.4));
    this.mouth.setNearSide(this.side > 0 ? "left" : "right");
  }

  private paint(o: { a: THREE.Texture; b?: THREE.Texture; mix?: number; face: Face | null; tongue: Pose; flash: Flash | null; now: number; open: number; jump?: boolean; part?: Part; dim?: number }): void {
    const u = (this.quad.material as THREE.ShaderMaterial).uniforms, view = this.aim(o.face, !!o.jump, o.part);
    const W = this.canvas.width, H = this.canvas.height;
    if (this.crop && !this.head && !o.face) { this.gl.setClearColor(0x000000, 0); this.gl.clear(); return; }
    if (o.face && o.open > 0.001) {
      this.placeMouth(o.face);
      this.mouth.pose(o.tongue);
      this.mouth.tick(o.now, o.flash);
      const full = 1000;
      this.camera.setViewOffset(full * this.camera.aspect, full, view.x * full * this.camera.aspect, (1 - view.y - view.h) * full, view.w * full * this.camera.aspect, view.h * full);
      this.gl.setRenderTarget(this.inside);
      this.gl.setClearColor(0x000000, 0);
      this.gl.clear();
      this.gl.render(this.mouthScene, this.camera);
      this.camera.clearViewOffset();
      this.gl.setRenderTarget(null);
      // From the screen back to the middle plane of the mouth (x = 0), to know which pixels look into it.
      const m = new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.holder.matrix).elements;
      (u.toPlane.value as THREE.Matrix3).set(m[8], m[4], m[12], m[9], m[5], m[13], m[11], m[7], m[15]).invert();
    }
    const cut = this.crop && !this.head;
    if (o.face && (cut || o.open > 0.001)) {
      const q = o.face.points, s = this.skinMesh.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < 468; i++) s.setXYZ(i, q[i * 3] * 2 - 1, 1 - q[i * 3 + 1] * 2, 0);
      s.needsUpdate = true;
      this.cutMesh.visible = cut;
      if (cut) this.cutOut(q, u);
      this.gl.setRenderTarget(this.skin);
      this.gl.setClearColor(0x000000, 1);
      this.gl.clear();
      this.gl.render(this.skinScene, this.flat);
      this.gl.setRenderTarget(null);
    }
    u.cut.value = cut ? 1 : 0;
    u.a.value = o.a; u.b.value = o.b ?? o.a; u.mixAB.value = o.mix ?? 0;
    u.view.value.set(view.x, view.y, view.w, view.h);
    u.open.value = o.open; u.seen.value = o.face ? 1 : 0; u.time.value = o.now / 1000; u.dim.value = o.dim ?? 0; u.raw.value = this.video ? 1 : 0;
    u.texel.value.set(1 / this.size.w, 1 / this.size.h);
    if (o.part) {
      // The canvas is shown mirrored, so left and right trade places here.
      const r = this.gl.getPixelRatio(), q = o.part;
      this.gl.setScissorTest(true); this.gl.setScissor(((1 - q.x - q.w) * W) / r, ((1 - q.y - q.h) * H) / r, (q.w * W) / r, (q.h * H) / r);
      this.gl.render(this.quadScene, this.flat);
      this.gl.setScissorTest(false);
    } else this.gl.render(this.quadScene, this.flat);
  }

  /** Where recording mode cuts: along the jaw, and straight across at the tip of the nose, however the head leans. */
  private cutOut(q: Float32Array, u: Record<string, THREE.IUniform>): void {
    const wide = this.size.w / this.size.h, at = (i: number) => new THREE.Vector2(q[i * 3] * wide, 1 - q[i * 3 + 1]);
    const mid = new THREE.Vector2();
    for (const i of OVAL) mid.add(at(i));
    mid.divideScalar(OVAL.length);
    // The outline seen from here: a turned face has lips and a nose in front of its own oval.
    const dots = Array.from({ length: 468 }, (_, i) => at(i).sub(mid)).sort((a, b) => a.x - b.x || a.y - b.y);
    const half = (list: THREE.Vector2[]) => {
      const h: THREE.Vector2[] = [];
      for (const p of list) {
        while (h.length > 1 && (h.at(-1)!.x - h.at(-2)!.x) * (p.y - h.at(-2)!.y) - (h.at(-1)!.y - h.at(-2)!.y) * (p.x - h.at(-2)!.x) <= 0) h.pop();
        h.push(p);
      }
      return h.slice(0, -1);
    };
    const hull = [...half(dots), ...half(dots.slice().reverse())];
    const c = this.cutMesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    let far = 0;
    for (let i = 0; i < RAYS; i++) {
      const dx = Math.cos((i / RAYS) * Math.PI * 2), dy = Math.sin((i / RAYS) * Math.PI * 2);
      let r = Infinity;
      for (let j = 0; j < hull.length; j++) {
        const a = hull[j], b = hull[(j + 1) % hull.length], ex = b.x - a.x, ey = b.y - a.y, d = dx * ey - dy * ex;
        if (d > 1e-9) r = Math.min(r, (a.x * ey - a.y * ex) / d);
      }
      far = Math.max(far, r);
      c.setXYZ(i, ((mid.x + dx * r * 1.35) / wide) * 2 - 1, (mid.y + dy * r * 1.35) * 2 - 1, 0);
    }
    c.setXYZ(RAYS, (mid.x / wide) * 2 - 1, mid.y * 2 - 1, 0);
    c.needsUpdate = true;
    // Down is from the middle of the eyes to the chin.
    const eyes = at(33).add(at(263)).multiplyScalar(0.5), down = at(152).sub(eyes).normalize(), tip = at(4);
    u.lid.value.set(down.x / far, down.y / far, -tip.dot(down) / far, 0);
    u.aspect.value = wide;
  }

  /** Share of the way to a goal this frame, the same at any frame rate. */
  private pace = (perSecond: number) => 1 - Math.exp(-perSecond * this.dt);
  private phone = false;
  private resting = false;
  /** While the network works, draw less and leave the processor to it. */
  rest(on: boolean): void { this.resting = on && this.phone; }
  private dt = 0.016;
  private before = 0;

  private frame(now: number): void {
    if (this.stopped || (this.resting && now - this.before < 180)) return;
    this.dt = Math.min(0.1, (now - this.before) / 1000);
    this.before = now;
    if (this.opening) {
      const o = this.opening, k = clamp((now - o.start) / Math.max(1, o.ms), 0, 1);
      this.open = o.from + (o.to - o.from) * ease(k);
      if (k === 1) { this.opening = null; o.done(); }
    }
    if (this.head) {
      this.head.update(now, this.director ? this.jawNow : this.voice() * 0.9, this.camera, this.spot);
      this.gl.setRenderTarget(this.headShot);
      this.gl.setClearColor(0x000000, 0);
      this.gl.clear();
      this.gl.render(this.head.scene, this.camera);
      this.gl.setRenderTarget(null);
      this.face = { points: this.head.points, pose: this.head.pose };
      this.seenAt = now;
      this.say("ready");
      this.grab(now);
    } else if (this.video && this.finder && !this.director && !this.resting && now - this.lastFind > 45) {
      this.lastFind = now;
      const safe = this.crop ? this.safe : null;
      if (safe) safe.next.getContext("2d")!.drawImage(this.video, 0, 0, safe.next.width, safe.next.height);
      const f = findFace(this.finder, safe ? safe.next : this.video, now);
      if (f) {
        if (safe) { [safe.now, safe.next] = [safe.next, safe.now]; safe.texture.image = safe.now; safe.texture.needsUpdate = true; }
        this.seenAt = now;
        if (this.face) { // steadier than raw detection, still quick
          for (let i = 0; i < f.points.length; i++) f.points[i] = this.face.points[i] + (f.points[i] - this.face.points[i]) * (safe ? 0.9 : 0.65);
          for (let i = 0; i < 16; i++) f.pose.elements[i] = this.face.pose.elements[i] + (f.pose.elements[i] - this.face.pose.elements[i]) * 0.5;
        }
        this.face = f;
        this.say(Math.abs(yawOf(f.pose)) < 0.24 ? "turn-a-little" : "ready");
        this.grab(now);
      } else if (now - this.seenAt > 700) { this.face = null; this.say(this.state === "searching" ? "searching" : "lost"); }
    }
    if (this.director) { if (this.director(now)) return; this.director = null; }
    this.zoom += (0 - this.zoom) * this.pace(5);
    if (this.crop && !this.face) { this.gl.setClearColor(0x000000, 0); this.gl.clear(); return; }
    this.paint({ a: this.now, face: this.face, tongue: RESTING, flash: null, now, open: this.open });
  }

  /** The live picture, or in recording mode the last one that is safe to show. */
  private get now(): THREE.Texture { return this.crop && this.safe ? this.safe.texture : this.live; }
  private jawNow = 0;
  /** Share of the height hidden behind the paper page. */
  covered = 0;
  private spot = { x: 0.5, y: 0.5 };
  place(x: number, y: number): void { this.spot = { x, y }; }

  /** Tongue at a moment of the attempt. The estimate decides where it touched; the drawing closes the last gap. */
  private tongueAt(a: Attempt, t: number): Pose {
    const f = a.frames, k = clamp((t - f[0].t) / 20, 0, f.length - 1.001), i = Math.floor(k), u = k - i;
    const mixed = (p: Point, q: Point): Point => ({ x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u });
    const pose = { tip: mixed(f[i].tip, f[i + 1].tip), blade: mixed(f[i].blade, f[i + 1].blade), dorsum: mixed(f[i].dorsum, f[i + 1].dorsum) };
    const soft = (v: number) => (v < 0 ? v * 0.7 : v);
    for (const p of [pose.tip, pose.blade, pose.dorsum]) p.y = soft(p.y);
    if (a.verdict && a.verdict.kind !== "unsure") {
      const near = Math.exp(-(((t - f[a.contactAt].t) / 55) ** 2));
      const part = a.verdict.kind === "back" ? pose.dorsum : pose.tip;
      part.y += Math.max(0, 2.6 - part.y) * near;
      const other = a.verdict.kind === "back" ? pose.tip : pose.dorsum;
      other.y -= Math.max(0, other.y - 0.35) * near * 0.8;
      if (a.verdict.kind === "front") pose.blade.y = pose.blade.y * (1 - near * 0.5) + 0.5 * near * 0.5;
    }
    return pose;
  }

  private shotAt(t: number): { a: Shot; b: Shot; mix: number } | null {
    const s = this.take;
    if (!s.length) return null;
    let i = s.findIndex((x) => x.t > t);
    if (i < 0) i = s.length; 
    const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i)];
    return { a, b, mix: b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 0 };
  }

  private show(texture: THREE.Texture, picture: ImageBitmap | null): THREE.Texture {
    if (!picture) return this.now;
    if (texture.image !== picture) {
      if ((texture.image as ImageBitmap | undefined)?.width !== picture.width) texture.dispose();
      texture.image = picture; texture.flipY = false; texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter; texture.needsUpdate = true;
    }
    return texture;
  }

  private paintTake(a: Attempt, t: number, now: number, flash: Flash | null, dim: number, jump = false): void {
    const s = this.shotAt(t);
    const face = this.head || !s ? this.face : { points: s.a.face.points.map((v, i) => v + (s.b.face.points[i] - v) * s.mix), pose: blend(s.a.face.pose, s.b.face.pose, s.mix) };
    const swap = this.stills[1].image === s?.a.picture && s?.a.picture;
    if (swap) this.stills.reverse();
    const A = s ? this.show(this.stills[0], s.a.picture) : this.now, B = s ? this.show(this.stills[1], s.b.picture) : this.now;
    const i = clamp(Math.round((t - a.frames[0].t) / 20), 0, 49);
    this.jawNow += (a.frames[i].loudness * 0.8 - this.jawNow) * this.pace(18);
    this.paint({ a: A, b: B, mix: s?.mix ?? 0, face, tongue: this.tongueAt(a, t), flash, now, open: this.open, dim, jump });
  }

  async replay(attempt: Attempt, o: { speed?: number; holdMs?: number; onBeat?: (b: Beat) => void; stay?: boolean; quiet?: boolean } = {}): Promise<void> {
    const speed = o.speed ?? 0.22, hold = o.holdMs ?? 1500, f = attempt.frames, touch = f[attempt.contactAt].t;
    const last = f.findLastIndex((x) => x.loudness > 0.12), from = Math.max(f[0].t, touch - 260), to = Math.min(f[49].t, f[Math.max(last, attempt.contactAt + 10)].t + 60);
    this.stopTake();
    const k = this.shotAt(touch);
    if (k) this.kept.set(attempt, { t: touch, face: { points: k.a.face.points.slice(), pose: k.a.face.pose.clone() }, picture: k.a.picture ? await createImageBitmap(k.a.picture) : null });
    if (this.open < 0.9) void this.openCheek(1, 1000);
    // Once at the speed it was said, then slowly up to the contact, hold, and out again.
    if (!o.quiet) this.play(attempt, from);
    o.onBeat?.("start");
    const real = to - from, slowIn = (touch - (touch - 200)) / speed, slowOut = 170 / (speed * 1.4);
    const t1 = real + 350, t2 = t1 + slowIn, t3 = t2 + hold, t4 = t3 + slowOut;
    let began = 0, beat = 0;
    await new Promise<void>((done) => {
      this.director = (now) => {
        began ||= now;
        const e = now - began;
        this.zoom += ((o.stay ? 0 : 1) - this.zoom) * this.pace(3.2);
        if (e < t1) this.paintTake(attempt, Math.min(to, from + e), now, null, 0.15);
        else if (e < t2) { if (beat < 1) { beat = 1; o.onBeat?.("slow"); } this.paintTake(attempt, touch - 200 + (e - t1) * speed, now, null, 0.55); }
        else if (e < t3) {
          if (beat < 2) { beat = 2; o.onBeat?.("contact"); }
          const q = (e - t2) / hold;
          this.paintTake(attempt, touch, now, attempt.verdict && attempt.verdict.kind !== "unsure" ? { at: attempt.verdict.kind, amount: Math.min(1, q * 8) * (1 - 0.55 * q) } : null, 0.7);
        } else if (e < t4) this.paintTake(attempt, touch + (e - t3) * speed * 1.4, now, null, 0.4);
        else { o.onBeat?.("end"); done(); return false; }
        return true;
      };
    });
  }

  /** The contact of one attempt, still and close, until something else is asked. */
  async compare(first: Attempt, last: Attempt, visible = 1): Promise<void> {
    const a = this.kept.get(first), b = this.kept.get(last);
    this.open = 1;
    const start = performance.now();
    const texA = new THREE.Texture(), texB = new THREE.Texture();
    this.director = (now) => {
      const k = ease(clamp((now - start - 300) / 900, 0, 1)), wide = this.canvas.width > this.canvas.height;
      this.gl.setClearColor(0x000000, 0);
      this.gl.clear();
      const one = (at: Attempt, s: Shot | undefined, tex: THREE.Texture, part: Part) => {
        const touch = at.frames[at.contactAt].t, sway = Math.sin((now - start) / 520) * 0.5 + 0.5;
        const kind = at.verdict?.kind;
        this.paint({ a: s ? this.show(tex, s.picture) : this.now, face: this.head ? this.face : (s?.face ?? this.face), tongue: this.tongueAt(at, touch + (1 - sway) * 70 * k), flash: kind && kind !== "unsure" ? { at: kind, amount: sway * 0.8 } : null, now, open: 1, part, dim: 0.35, jump: true });
      };
      one(first, a, texA, wide ? { x: 0, y: 0, w: 0.5, h: visible } : { x: 0, y: 0, w: 1, h: visible / 2 });
      one(last, b, texB, wide ? { x: 0.5, y: 0, w: 0.5, h: visible } : { x: 0, y: visible / 2, w: 1, h: visible / 2 });
      return true;
    };
    await new Promise((r) => setTimeout(r, 2200));
  }

  /** Back to the live picture. */
  resume(): void { this.director = null; this.view = null; }

  private play(a: Attempt, from: number): void {
    const ctx = (this.sound ??= new AudioContext());
    void ctx.resume();
    const buf = ctx.createBuffer(1, a.audio.length, 16000);
    let peak = 0.02;
    for (const v of a.audio) peak = Math.max(peak, Math.abs(v));
    buf.copyToChannel(a.audio.map((v) => (v / peak) * 0.8) as Float32Array<ArrayBuffer>, 0);
    const n = ctx.createBufferSource();
    n.buffer = buf;
    n.connect(ctx.destination);
    n.start(0, Math.max(0, (from - a.startedAt) / 1000));
  }

  dispose(): void {
    this.stopped = true;
    this.gl.setAnimationLoop(null);
    this.drop();
    (this.video?.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
    this.finder?.close();
    this.gl.dispose();
    this.canvas.remove();
  }
}

function blend(a: THREE.Matrix4, b: THREE.Matrix4, k: number): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  for (let i = 0; i < 16; i++) m.elements[i] = a.elements[i] + (b.elements[i] - a.elements[i]) * k;
  return m;
}

export { CANON };
