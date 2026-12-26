/** A porcelain head for people who prefer to keep the camera off. Built from MediaPipe's canonical face. */
import * as THREE from "three";
import canonical from "./canonical.json";

export const CANON = new Float32Array(canonical.v);
export const TRIANGLES = canonical.f;

/** Vertices around the edge of the face, in order. */
export const OVAL = (() => {
  const count = new Map<string, [number, number]>();
  for (let i = 0; i < TRIANGLES.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = TRIANGLES[i + k], b = TRIANGLES[i + ((k + 1) % 3)], id = a < b ? `${a},${b}` : `${b},${a}`;
    if (count.has(id)) count.delete(id); else count.set(id, [a, b]);
  }
  const next = new Map([...count.values()]);
  const loop = [next.keys().next().value as number];
  while (loop.length < next.size) loop.push(next.get(loop[loop.length - 1])!);
  return loop;
})();

const LIPS = new Set([61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146, 78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95, 76, 184, 74, 73, 72, 11, 302, 303, 304, 408, 306, 307, 320, 404, 315, 16, 85, 180, 90, 77, 62, 183, 42, 41, 38, 12, 268, 271, 272, 407, 292, 325, 319, 403, 316, 15, 86, 179, 89, 96]);
const LOWER = new Set([95, 88, 178, 87, 14, 317, 402, 318, 324]);

/** The canonical face made younger: rounder forehead, smaller nose, softer jaw. The mouth stays where it was. */
const YOUNG = (() => {
  const v = Float32Array.from(CANON);
  for (let i = 0; i < 468; i++) {
    let x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2];
    const nose = Math.exp(-((x / 1.9) ** 2) - ((y + 0.2) / 2.2) ** 2);
    z -= nose * Math.max(0, z - 5.6) * 0.62;
    if (y < 1.5 && y > -2.4) y += nose * 0.25;
    if (y > 1) y += (y - 1) * 0.1;
    if (y < -5.6) y = -5.6 + (y + 5.6) * 0.82;
    x *= 1 + 0.05 * Math.exp(-(((y + 2.2) / 2.6) ** 2));
    v.set([x, y, z], i * 3);
  }
  return v;
})();

export class Head {
  readonly scene = new THREE.Scene();
  readonly pose = new THREE.Matrix4();
  readonly points = new Float32Array(468 * 3);
  private body: THREE.Mesh;
  private base: Float32Array;

  constructor() {
    const pos = Array.from(YOUNG), index = Array.from(TRIANGLES);
    // Carry the edge of the face backwards into a skull.
    const rings = 10;
    let previous = OVAL;
    for (let r = 1; r <= rings; r++) {
      const a = (r / rings) * (Math.PI / 2), now: number[] = [];
      for (const v of OVAL) {
        const x = YOUNG[v * 3], y = YOUNG[v * 3 + 1], z = YOUNG[v * 3 + 2];
        const low = THREE.MathUtils.smoothstep(-y, 1.5, 8), high = THREE.MathUtils.smoothstep(y, 2, 9);
        const grow = 1 + 0.16 * Math.sin(a * 2) * (1 - low);
        const cy = 2.2, back = -12 + 5 * low;
        now.push(pos.length / 3);
        pos.push(x * Math.cos(a) * grow, cy + (y - cy) * Math.cos(a) * (1 + 0.5 * Math.sin(a * 2) * high), z + (back - z) * Math.sin(a));
      }
      for (let i = 0; i < OVAL.length; i++) {
        const j = (i + 1) % OVAL.length;
        index.push(previous[i], now[i], previous[j], previous[j], now[i], now[j]);
      }
      previous = now;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    this.base = new Float32Array(pos);
    // Warm cheeks and lips, painted on the vertices.
    const col: number[] = [], skin = new THREE.Color(0xd99a78), blush = new THREE.Color(0xe0705c), lip = new THREE.Color(0xb9483f), c = new THREE.Color();
    for (let i = 0; i < pos.length / 3; i++) {
      const [x, y] = [Math.abs(pos[i * 3]), pos[i * 3 + 1]];
      const cheek = Math.exp(-(((x - 4.6) / 1.7) ** 2) - ((y + 1) / 1.3) ** 2) * (i < 468 ? 0.55 : 0);
      c.copy(skin).lerp(blush, cheek);
      if (LIPS.has(i)) c.lerp(lip, 0.75);
      col.push(c.r, c.g, c.b);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    const clay = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62, clearcoat: 0.18, clearcoatRoughness: 0.6, side: THREE.DoubleSide });
    const plain = new THREE.MeshPhysicalMaterial({ color: skin, roughness: 0.62, clearcoat: 0.18, clearcoatRoughness: 0.6 });
    const ink = new THREE.MeshStandardMaterial({ color: 0x3a1c2a, roughness: 0.8 });
    this.body = new THREE.Mesh(g, clay);
    this.body.matrixAutoUpdate = false;

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.7, 9, 36), plain);
    neck.position.set(0, -10, -3.6);
    const shirt = new THREE.Mesh(new THREE.LatheGeometry([[4.6, 0.9], [5.1, 0.6], [5.4, 0], [7.5, -1.2], [11.5, -3], [13.5, -6], [14, -14]].map(([x, y]) => new THREE.Vector2(x, y)), 48), new THREE.MeshStandardMaterial({ color: 0xffc94d, roughness: 0.85, side: THREE.DoubleSide }));
    shirt.position.set(0, -12.4, -3.6);
    shirt.scale.z = 0.86;
    this.body.add(neck, shirt);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(1.5, 24, 18), plain), rim = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.3, 10, 24), plain);
      ear.scale.set(0.42, 1.05, 0.8);
      ear.position.set(s * 7.9, 0.4, -3.2);
      ear.rotation.y = s * -0.3;
      rim.rotation.y = Math.PI / 2;
      rim.position.x = s * 1.1;
      rim.scale.set(1, 1.05, 1.6);
      ear.add(rim);
      this.body.add(ear);
      // Closed, smiling eyes and brows: this face listens.
      const at = (ids: number[], lift: number, out: number, thick: number) => {
        const pts = ids.map((i) => new THREE.Vector3(YOUNG[i * 3], YOUNG[i * 3 + 1] + lift, YOUNG[i * 3 + 2] + out));
        this.body.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, thick, 8), ink));
      };
      at(s > 0 ? [263, 249, 390, 373, 374, 380, 381, 382, 362] : [33, 7, 163, 144, 145, 153, 154, 155, 133], -0.1, 0.06, 0.13);
      at(s > 0 ? [276, 283, 282, 295, 285] : [46, 53, 52, 65, 55], 0.55, 0.12, 0.24);
    }
    // Curls.
    const curls = 170, hair = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 14), new THREE.MeshStandardMaterial({ color: 0x4a2233, roughness: 0.75 }), curls), o = new THREE.Object3D();
    for (let i = 0, n = 0; n < curls; i++) {
      const k = i / 330, inc = Math.acos(1 - 2 * k), az = i * 2.399963;
      const d = new THREE.Vector3(Math.sin(inc) * Math.cos(az), Math.cos(inc), Math.sin(inc) * Math.sin(az));
      const line = d.z > 0 ? 0.62 - 0.25 * Math.abs(d.x) : -0.3 + 0.75 * Math.max(0, d.z + 0.45);
      if (i > 329) { o.scale.setScalar(0); o.updateMatrix(); hair.setMatrixAt(n++, o.matrix); continue; }
      if (d.y < line || (d.z > 0.35 && Math.abs(d.y - line) < 0.06)) continue;
      const wob = 0.5 + 0.5 * Math.sin(i * 12.9898);
      o.position.set(d.x * 8.3, 3.3 + d.y * 8.1, -3.6 + d.z * 7.9);
      o.scale.setScalar(1.55 + 0.55 * wob);
      o.updateMatrix();
      hair.setMatrixAt(n++, o.matrix);
    }
    this.body.add(hair);
    const key = new THREE.DirectionalLight(0xfff1dd, 3), rim = new THREE.DirectionalLight(0x8fe0d0, 2.6), fill = new THREE.HemisphereLight(0xdff5ee, 0x6a3a40, 1.25);
    key.position.set(9, 12, 16);
    rim.position.set(16, 6, -14);
    this.scene.add(this.body, key, rim, fill);
  }

  /** Slow, alive, always three-quarter. jaw 0 to 1. */
  update(now: number, jaw: number, camera: THREE.PerspectiveCamera, place: { x: number; y: number }): void {
    const s = now / 1000;
    // Put the mouth at the asked place of the picture (which is shown mirrored).
    const depth = 31 / Math.min(1, camera.aspect * 1.5), half = depth * Math.tan((camera.fov * Math.PI) / 360), right = (1 - 2 * place.x) * half * camera.aspect;
    // Turned as much for the viewer wherever it stands: a head at the side of the picture is seen more from the front.
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05 + 0.02 * Math.sin(s * 0.7), 0.78 + Math.atan2(-right, depth) + 0.05 * Math.sin(s * 0.45), 0.015 * Math.sin(s * 0.6))), mouth = new THREE.Vector3(0, -4.4, 4.8).applyQuaternion(q);
    this.pose.compose(new THREE.Vector3(right - mouth.x, (1 - 2 * place.y) * half - mouth.y, -depth - mouth.z), q, new THREE.Vector3(1, 1, 1));
    this.body.matrix.copy(this.pose);
    this.body.matrixWorldNeedsUpdate = true;
    const p = this.body.geometry.getAttribute("position") as THREE.BufferAttribute;
    const m = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, this.pose), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const y = this.base[i * 3 + 1], z = this.base[i * 3 + 2];
      const w = i < 468 && (y < -4.36 || LOWER.has(i)) ? Math.max(LOWER.has(i) ? 0.85 : 0, Math.min(1, (-4.36 - y) / 0.7)) * THREE.MathUtils.smoothstep(z, -2.5, 1.5) : 0;
      const open = y - w * jaw * 0.8;
      p.setY(i, open);
      if (i < 468) {
        v.set(this.base[i * 3], open, z).applyMatrix4(m);
        this.points[i * 3] = v.x * 0.5 + 0.5;
        this.points[i * 3 + 1] = 0.5 - v.y * 0.5;
      }
    }
    p.needsUpdate = true;
  }
}
