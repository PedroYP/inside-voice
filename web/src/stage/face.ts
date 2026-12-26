/** Finds the face with MediaPipe, in this tab. */
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import * as THREE from "three";

export interface Face {
  /** x, y in 0..1 of the image, z in the same scale as x. 468 points. */
  points: Float32Array;
  /** Canonical face, in centimetres, to camera. */
  pose: THREE.Matrix4;
}

export async function openFaceFinder(): Promise<FaceLandmarker> {
  const base = new URL(import.meta.env.BASE_URL, location.href).href;
  const vision = await FilesetResolver.forVisionTasks(base + "mediapipe");
  const make = (delegate: "GPU" | "CPU") => FaceLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: base + "face/face_landmarker.task", delegate },
    runningMode: "VIDEO", numFaces: 1, outputFacialTransformationMatrixes: true,
  });
  return make("GPU").catch(() => make("CPU"));
}

export function findFace(finder: FaceLandmarker, image: HTMLVideoElement | HTMLCanvasElement, now: number): Face | null {
  const r = finder.detectForVideo(image, now);
  if (!r.faceLandmarks.length || !r.facialTransformationMatrixes.length) return null;
  const points = new Float32Array(468 * 3);
  for (let i = 0; i < 468; i++) { const p = r.faceLandmarks[0][i]; points[i * 3] = p.x; points[i * 3 + 1] = p.y; points[i * 3 + 2] = p.z; }
  return { points, pose: new THREE.Matrix4().fromArray(r.facialTransformationMatrixes[0].data) };
}

/** How far the face is turned, in radians. Positive shows its left cheek. */
export const yawOf = (m: THREE.Matrix4) => Math.atan2(m.elements[8], m.elements[10]);
