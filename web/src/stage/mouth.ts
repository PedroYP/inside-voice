/**
 * The inside of the mouth, in the centimetres of MediaPipe's canonical face (x to the side, y up, z out of the face).
 * Three points of the tongue come from the voice. Everything else here is a generic drawing.
 */
import * as THREE from "three";
import type { Contact, Point } from "../contracts";

/** Midline of the roof of the mouth, from the teeth to the soft palate: [z, y]. */
const ROOF: [number, number][] = [[4.9, -4.0], [4.5, -3.62], [4.1, -3.36], [3.5, -2.98], [2.8, -2.6], [2, -2.36], [1.1, -2.34], [0.3, -2.52], [-0.4, -2.95], [-0.95, -3.75]];
const WIDTH: [number, number][] = [[4.9, 0.7], [4.5, 1.35], [4, 1.85], [3, 2.35], [2, 2.6], [0, 2.75], [-0.95, 1.6]];
const GUM = -4.0;
/** Resting place of the three estimated points: [z, y]. */
const REST = { tip: [3.75, -4.15], blade: [2.35, -3.85], dorsum: [0.85, -3.75] } as const;
export const SPOT: Record<Contact, number> = { front: 4.1, back: 0.75 };

function lerpTable(t: [number, number][], z: number): number {
  if (z >= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) if (z >= t[i][0]) {
    const k = (z - t[i][0]) / (t[i - 1][0] - t[i][0]);
    const s = k * k * (3 - 2 * k) * 0.5 + k * 0.5;
    return t[i][1] + (t[i - 1][1] - t[i][1]) * s;
  }
  return t[t.length - 1][1];
}
export const roofAt = (z: number) => lerpTable(ROOF, z);

export interface Pose { tip: Point; blade: Point; dorsum: Point }
export const RESTING: Pose = { tip: { x: 0, y: -0.5 }, blade: { x: 0, y: -0.4 }, dorsum: { x: 0, y: -0.5 } };

const RINGS = 44, SIDES = 22;

const flesh = (color: number, extra: Partial<THREE.MeshPhysicalMaterialParameters> = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, clearcoat: 0.45, clearcoatRoughness: 0.35, side: THREE.DoubleSide, ...extra });

export class Mouth {
  readonly group = new THREE.Group();
  /** How much one calibrated unit moves each point, in centimetres. */
  scale = { tip: 0.78, dorsum: 0.72 };
  private tongue: THREE.Mesh;
  private beads: THREE.Mesh[] = [];
  private dashes: THREE.InstancedMesh;
  private marks: Record<Contact, THREE.Mesh>;
  private spark: THREE.Sprite;
  private lower = new THREE.Group();
  private far: Record<"left" | "right", THREE.Object3D[]> = { left: [], right: [] };
  private target: Contact | null = null;
  private jaw = 0;

  constructor() {
    const g = this.group;
    const enamel = new THREE.MeshPhysicalMaterial({ color: 0xfffaf0, roughness: 0.25, clearcoat: 0.6 }), gum = flesh(0xe9837d);
    for (const side of ["left", "right"] as const) {
      const s = side === "left" ? 1 : -1;
      const roof = new THREE.Mesh(this.roofGeometry(s), flesh(0xd86f6c));
      const top = [this.teeth(s, true, enamel), this.gum(s, true, gum)], bottom = [this.teeth(s, false, enamel), this.gum(s, false, gum)];
      g.add(roof, ...top);
      this.lower.add(...bottom);
      this.far[side] = [roof, ...top, ...bottom];
    }
    g.add(this.lower);

    // The cut through the middle: roof of the mouth, soft palate, front teeth and jaw.
    const cut = (p: [number, number][], color: number, depth = 0.36, smoothIt = true) => {
      const shape = new THREE.Shape();
      const v = p.map(([z, y]) => new THREE.Vector2(z, y));
      shape.moveTo(v[0].x, v[0].y);
      if (smoothIt) shape.splineThru([...v.slice(1), v[0]]); else for (const q of v.slice(1)) shape.lineTo(q.x, q.y);
      const e = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 6 });
      e.translate(0, 0, -depth / 2);
      e.rotateY(-Math.PI / 2); // (z, y) drawn in the plane becomes depth and height of the head
      return new THREE.Mesh(e, flesh(color));
    };
    const under = ROOF.slice(1).map(([z, y]) => [z, y + 0.02] as [number, number]);
    g.add(cut([[5.15, -3.95], [5.35, -3.1], [4.95, -2.35], [3.9, -1.9], [2.4, -1.5], [0.9, -1.45], [-0.4, -1.9], [-1.35, -3.0], [-1.45, -3.95], [-1.1, -4.05], ...under.reverse()], 0xf2a198));
    const tooth = (p: [number, number][]) => { const m = cut(p, 0xffffff, 0.62); m.material = enamel; return m; };
    g.add(tooth([[4.72, -3.95], [5.2, -3.95], [5.36, -4.5], [5.26, -5.0], [5.1, -4.98], [4.86, -4.5]]));
    this.lower.add(tooth([[4.62, -5.72], [5.02, -5.72], [5.04, -5.3], [4.94, -4.86], [4.8, -4.86], [4.66, -5.3]]));
    this.lower.add(cut([[5.1, -5.6], [5.5, -6.3], [5.2, -7.4], [4.1, -8.0], [3.1, -7.6], [3.7, -6.7], [4.35, -5.85], [4.55, -5.6]], 0xf2a198));
    g.add(cut([[-1.75, -1.6], [-2.1, -3.2], [-2.05, -5.4], [-1.9, -8.6], [-3.4, -8.6], [-3.4, -1.6]], 0xd98079));

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array((RINGS + 1) * (SIDES + 1) * 3), 3));
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array((RINGS + 1) * (SIDES + 1) * 3), 3));
    const idx: number[] = [];
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < SIDES; j++) {
      const a = i * (SIDES + 1) + j, b = a + SIDES + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    geo.setIndex(idx);
    this.tongue = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.22, side: THREE.DoubleSide }));
    this.tongue.frustumCulled = false;
    g.add(this.tongue);

    const bead = new THREE.SphereGeometry(0.16, 20, 14);
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(bead, new THREE.MeshBasicMaterial({ color: 0xfff3c4, depthTest: false, transparent: true }));
      m.renderOrder = 5;
      this.beads.push(m);
      g.add(m);
    }
    this.dashes = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.035, 0.14, 3, 6), new THREE.MeshBasicMaterial({ color: 0xfff3c4, depthTest: false, transparent: true, opacity: 0.8 }), 16);
    this.dashes.renderOrder = 4;
    this.dashes.frustumCulled = false;
    g.add(this.dashes);

    this.marks = { front: this.mark("front"), back: this.mark("back") };
    g.add(this.marks.front, this.marks.back);
    this.spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: 0xffffff, depthTest: false, transparent: true, opacity: 0, blending: THREE.AdditiveBlending }));
    this.spark.renderOrder = 6;
    g.add(this.spark);
    this.pose(RESTING);
  }

  private roofGeometry(side: number): THREE.BufferGeometry {
    const nz = 28, na = 12, p: number[] = [], ix: number[] = [];
    for (let i = 0; i <= nz; i++) {
      const z = 4.9 - (i / nz) * 5.85, w = lerpTable(WIDTH, z), y = roofAt(z) + 0.09;
      for (let j = 0; j <= na; j++) {
        const a = (j / na) * (Math.PI / 2);
        p.push(side * w * Math.sin(a), GUM + (y - GUM) * Math.pow(Math.cos(a), 0.75), z);
      }
    }
    for (let i = 0; i < nz; i++) for (let j = 0; j < na; j++) { const a = i * (na + 1) + j, b = a + na + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    return g;
  }

  /** Dental arch, from the middle to the last molar. */
  private arch(side: number, upper: boolean): THREE.CatmullRomCurve3 {
    const k = upper ? 1 : 0.93, dz = upper ? 0 : -0.12;
    return new THREE.CatmullRomCurve3([[0.02, 5.0], [0.95, 4.82], [1.75, 4.3], [2.3, 3.4], [2.65, 2.3], [2.85, 1.2], [2.95, 0.2]].map(([x, z]) => new THREE.Vector3(side * x * k, 0, z + dz)));
  }

  private teeth(side: number, upper: boolean, mat: THREE.Material): THREE.InstancedMesh {
    const box = new THREE.CapsuleGeometry(0.5, 0.55, 6, 12);
    const m = new THREE.InstancedMesh(box, mat, 7);
    const c = this.arch(side, upper), o = new THREE.Object3D();
    const size = [[0.78, 0.98, 0.42], [0.62, 0.9, 0.42], [0.66, 0.98, 0.55], [0.7, 0.82, 0.72], [0.72, 0.8, 0.78], [0.95, 0.74, 0.92], [0.92, 0.7, 0.9]];
    let at = 0;
    const total = c.getLength();
    size.forEach(([w, h, d], i) => {
      const u = Math.min(1, (at + w / 2) / total);
      at += w;
      const p = c.getPointAt(u), t = c.getTangentAt(u);
      o.position.set(p.x, upper ? GUM - h * 0.36 : -5.02 + (0.98 - h) * 0.1 - h * 0.3, p.z);
      o.rotation.set(0, Math.atan2(-t.z, t.x), 0);
      o.scale.set(w * 0.96, (h / 1.55) * 1.05, d);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    return m;
  }

  private gum(side: number, upper: boolean, mat: THREE.Material): THREE.Mesh {
    const c = this.arch(side, upper);
    const m = new THREE.Mesh(new THREE.TubeGeometry(c, 30, 0.36, 10), mat);
    m.position.y = upper ? GUM + 0.12 : -5.72;
    m.scale.y = 1.1;
    return m;
  }

  /** The place to reach: a band of light that follows the roof of the mouth. */
  private mark(where: Contact): THREE.Mesh {
    const z0 = SPOT[where], half = where === "front" ? 0.42 : 0.95, n = 28, p: number[] = [], uv: number[] = [], ix: number[] = [];
    for (let i = 0; i <= n; i++) {
      const z = z0 + half - (i / n) * 2 * half, slope = (roofAt(z + 0.05) - roofAt(z - 0.05)) / 0.1, l = Math.hypot(1, slope);
      for (const [k, off] of [[0, 0.62], [1, -0.62]]) { p.push(0, roofAt(z) + off / l, z - (off * slope) / l); uv.push(i / n, k); }
      if (i) { const a = i * 2 - 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(ix);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, on: { value: 0 }, hit: { value: 0 } },
      vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec2 v; uniform float t, on, hit;
        void main(){ vec2 q = (v - .5) * 2.; float ends = smoothstep(1., .72, abs(q.x)); float d = abs(q.y);
          float core = smoothstep(.30, .20, d) * ends; float halo = exp(-d * d * 7.) * ends * (.45 + .2 * sin(t * 3.4));
          float wave = smoothstep(.09, 0., abs(d - fract(t * .6))) * (1. - fract(t * .6)) * ends;
          vec3 c = mix(vec3(1., .74, .16), vec3(.40, .95, .62), hit);
          gl_FragColor = vec4(mix(c, vec3(1., .97, .85), core * .35), on * clamp(core + halo + wave * .6, 0., 1.)); 
          #include <colorspace_fragment>
        }`,
    }));
    m.renderOrder = 3;
    m.visible = false;
    return m;
  }

  showTarget(t: Contact | null): void { this.target = t; }

  /** The half of the mouth next to the viewer is left out, as in a drawing of a cut head. */
  setNearSide(side: "left" | "right"): void {
    for (const s of ["left", "right"] as const) for (const m of this.far[s]) m.visible = s !== side;
  }

  setJaw(open: number): void { this.jaw = THREE.MathUtils.clamp(open, 0, 1.6); }

  /** Moves the tongue. Values are in calibrated units, as they come from the voice. */
  pose(p: Pose): void {
    const at = (r: readonly [number, number], q: Point, k: number): THREE.Vector2 => {
      const z = r[0] + THREE.MathUtils.clamp(q.x, -2.5, 2.5) * 0.16;
      return new THREE.Vector2(z, Math.min(r[1] - this.jaw * 0.25 + q.y * k, roofAt(z) - 0.03));
    };
    const tip = at(REST.tip, p.tip, this.scale.tip), dorsum = at(REST.dorsum, p.dorsum, this.scale.dorsum);
    const blade = at(REST.blade, p.blade, (this.scale.tip + this.scale.dorsum) / 2);
    const nose = new THREE.Vector2(tip.x + 0.62, tip.y + THREE.MathUtils.clamp((tip.y - blade.y) * 0.25, -0.25, 0.12) - 0.16);
    nose.y = Math.min(nose.y, roofAt(nose.x) - 0.05);
    const line = (p: THREE.Vector2[]) => new THREE.CatmullRomCurve3(p.map((v) => new THREE.Vector3(0, v.y, v.x)), false, "centripetal");
    const v2 = (z: number, y: number) => new THREE.Vector2(z, y);
    const curve = line([nose, tip, blade, dorsum, v2(-0.4, dorsum.y - 0.7), v2(-1.0, -5.4), v2(-1.05, -7), v2(-1.1, -8.6)]);
    // The tongue is one thick muscle: it fills the floor of the mouth.
    const drop = this.jaw * 0.3, floor = line([nose, v2(tip.x + 0.1, tip.y - 0.62), v2(2.95, Math.min(blade.y - 1.0, -5.35 - drop)), v2(2.5, -6.7 - drop), v2(1.7, -7.7), v2(0.4, -8.6), v2(-0.2, -8.8)]);
    const pos = this.tongue.geometry.getAttribute("position") as THREE.BufferAttribute, col = this.tongue.geometry.getAttribute("color") as THREE.BufferAttribute;
    const pts = curve.getPoints(RINGS), low = floor.getPoints(RINGS);
    for (let i = 0; i <= RINGS; i++) {
      const u = i / RINGS, c = pts[i], f0 = low[i];
      if (c.z > -0.4) c.y = Math.min(c.y, roofAt(c.z) - 0.02);
      const round = Math.sqrt(Math.min(1, u / 0.16)), w = (0.7 + 0.75 * Math.min(1, u / 0.42)) * round;
      for (let j = 0; j <= SIDES; j++) {
        const f = (j / SIDES) * Math.PI * 2, top = Math.cos(f), k = i * (SIDES + 1) + j;
        const h = 0.5 + 0.5 * Math.sign(top) * Math.pow(Math.abs(top), 0.55), side = Math.sign(Math.sin(f)) * Math.pow(Math.abs(Math.sin(f)), 0.8);
        const groove = top > 0 ? 0.1 * Math.exp(-((side * w) ** 2) / 0.06) * Math.min(1, u * 5) * Math.max(0, 1 - u * 1.4) : 0;
        pos.setXYZ(k, side * w, f0.y + (c.y - f0.y) * h - groove, f0.z + (c.z - f0.z) * h);
        const s = 0.72 + 0.28 * h;
        col.setXYZ(k, s, 0.15 * s + 0.03 * h, 0.14 * s);
      }
    }
    pos.needsUpdate = col.needsUpdate = true;
    this.tongue.geometry.computeVertexNormals();
    [tip, blade, dorsum].forEach((v, i) => this.beads[i].position.set(0, v.y + 0.02, v.x));
    const o = new THREE.Object3D();
    const inner = curve.getPoints(80).filter((v) => v.z < tip.x - 0.25 && v.z > dorsum.x + 0.25);
    for (let i = 0; i < 16; i++) {
      const v = inner[Math.floor(((i + 0.5) / 16) * inner.length)], n = inner[Math.min(inner.length - 1, Math.floor(((i + 0.5) / 16) * inner.length) + 2)];
      const hide = !v || i % 2 === 1 || Math.abs(v.z - blade.x) < 0.3;
      o.scale.setScalar(hide ? 0 : 1);
      if (v && n) { o.position.set(0, v.y + 0.02, v.z); o.rotation.set(Math.atan2(n.z - v.z, n.y - v.y), 0, 0); }
      o.updateMatrix();
      this.dashes.setMatrixAt(i, o.matrix);
    }
    this.dashes.instanceMatrix.needsUpdate = true;
  }

  /** flash: 0 to 1, the moment of contact. */
  tick(now: number, flash: { at: Contact; amount: number } | null): void {
    this.lower.position.y = -this.jaw * 0.75;
    this.lower.rotation.x = this.jaw * 0.09;
    for (const c of ["front", "back"] as const) {
      const m = this.marks[c], u = (m.material as THREE.ShaderMaterial).uniforms;
      u.t.value = now / 1000;
      u.on.value += ((this.target === c ? 1 : 0) - u.on.value) * 0.15;
      u.hit.value = flash && flash.at === c && this.target === c ? flash.amount : 0;
      m.visible = u.on.value > 0.01;
    }
    const sm = this.spark.material;
    sm.opacity = flash ? flash.amount * 0.95 : 0;
    if (flash) {
      const z = SPOT[flash.at];
      this.spark.position.set(0, roofAt(z) - 0.05, z);
      this.spark.scale.setScalar(1.6 + 1.6 * flash.amount);
      sm.color.set(this.target && flash.at !== this.target ? 0xff8a5c : 0xbfffd0);
    }
  }
}

function glow(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!, g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
