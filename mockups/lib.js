import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
export {THREE, RoundedBoxGeometry};
let seed = 7;
export const setSeed = s => { seed = s; };
export const rnd = (a = 1, b) => { seed = (seed * 16807) % 2147483647; const r = seed / 2147483647; return b === undefined ? r * a : a + r * (b - a); };
export const pick = list => list[Math.floor(rnd(list.length))];
export const mesh = (geo, mat, x = 0, y = 0, z = 0, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent?.add(m); return m; };
export const group = (x = 0, y = 0, z = 0, parent) => { const g = new THREE.Group(); g.position.set(x, y, z); parent?.add(g); return g; };
export const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
export const rbox = (w, h, d, r = .1, s = 5) => new RoundedBoxGeometry(w, h, d, s, r);
export const sph = (r, a = 40, b = 28) => new THREE.SphereGeometry(r, a, b);
export const cyl = (a, b, h, s = 40) => new THREE.CylinderGeometry(a, b, h, s);
export const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 10, 24);
export const lathe = (pts, s = 48) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), s);
export async function stage({W = 1280, H = 720, dpr = 2, scene, camera, exposure = 1, bloom, ao = {}, before}) {
  const r = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
  r.setPixelRatio(dpr); r.setSize(W, H); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = exposure;
  document.getElementById('stage').append(r.domElement);
  before?.(r);
  const c = new EffectComposer(r, new THREE.WebGLRenderTarget(W * dpr, H * dpr, {type: THREE.HalfFloatType, samples: 4}));
  c.setPixelRatio(dpr); c.setSize(W, H);
  c.addPass(new RenderPass(scene, camera));
  if (ao) { const g = new GTAOPass(scene, camera, W, H); g.updateGtaoMaterial({radius: ao.radius ?? .6, distanceExponent: 1.4, thickness: 1, scale: ao.scale ?? 1.1, samples: 24}); g.blendIntensity = ao.k ?? .8; g.updatePdMaterial({lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1, rings: 3, samples: 24}); c.addPass(g); }
  if (bloom) c.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), bloom[0], bloom[1], bloom[2]));
  c.addPass(new OutputPass());
  c.render();
  r.getContext().finish();
  document.title = 'done';
}
