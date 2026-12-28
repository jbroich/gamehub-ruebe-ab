// Echtzeit-Fassung des Tusche-Looks. Gleiche Szene, gleiche Regeln für Kontur, Schraffur und Licht,
// aber: ein einziger Durchgang für Farbe, Objekt, Licht und Normalen, danach getrennte Abstandssuche für die Konturen.
import {THREE, mesh} from './lib.js';
import {veg, INK} from './rough.js';

const vertexHead = 'attribute vec4 aId; flat varying vec4 vId;\n';
function patch(material, kind) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = vertexHead + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvId = aId;');
    let f = 'layout(location = 1) out highp vec4 gObject; layout(location = 2) out highp vec4 gNormal; flat varying vec4 vId; float gLit = 0.;\n' + shader.fragmentShader;
    if (kind.toon) f = f.replace('#include <lights_toon_pars_fragment>', THREE.ShaderChunk.lights_toon_pars_fragment.replace('* directLight.color;', '* directLight.color;\n gLit = max(gLit, irradiance.g / directionalLights[0].color.g);'));
    // Aufkleber ohne Kontur lassen Objekt, Licht und Normale darunter stehen: Alpha 0 ändert beim Mischen nichts.
    const out = kind.noInk ? 'gObject = vec4(0.); gNormal = vec4(0.);' : kind.toon ? 'gObject = vec4(vId.rgb, gLit); gNormal = vec4(normal * .5 + .5, vId.a);' : 'gObject = vec4(vId.rgb, 1.); gNormal = vec4(.5, .5, 1., 1.);';
    shader.fragmentShader = f.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n' + out);
  };
  material.customProgramCacheKey = () => JSON.stringify(kind);
  return material;
}

let nextId = 1, nextGroup = 1; const groups = new Map();
/** Fasst alle Netze unter `root` nach Material zusammen, damit wenige Zeichenaufrufe bleiben. */
function bake(root, skip = new Set()) {
  root.updateWorldMatrix(true, true); const back = root.matrixWorld.clone().invert(), buckets = new Map(), solo = [];
  (function visit(o) {
    if (skip.has(o) && o !== root) return;
    if (o.isMesh) {
      const m = o.material, noInk = !!o.userData.noInk, see = m.transparent && !m.map && m.opacity < 1;
      let p = o; while (p && !p.userData.gid) p = p.parent; const key = p ?? o; if (!groups.has(key)) groups.set(key, nextGroup++ * 37 % 251 + 1);
      // Figuren haben schwächere Striche und auf dem Gesicht gar keine, damit man sie erkennt.
      let q = o; while (q && q.userData.strokes === undefined) q = q.parent; const strokes = q?.userData.strokes ?? 1;
      const item = {o, m, strokes, id: nextId++, gid: groups.get(key), noInk, see}, cell = root.isScene ? [Math.floor((o.getWorldPosition(new THREE.Vector3()).x + 70) / 9), o.getWorldPosition(new THREE.Vector3()).z > 10 ? 1 : 0].join('/') : '', k = see ? 'see' + o.id : [cell, m.type, m.map?.id, noInk, m.polygonOffset, o.castShadow].join();
      if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(item);
    }
    o.children.forEach(visit);
  })(root);
  const out = new THREE.Group(), v = new THREE.Vector3(), n3 = new THREE.Matrix3(), mat = new THREE.Matrix4();
  for (const items of buckets.values()) {
    let nv = 0, ni = 0; for (const {o} of items) { const g = o.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), C = new Float32Array(nv * 3), I = new Uint8Array(nv * 4), X = new Uint32Array(ni); let a = 0, b = 0;
    for (const {o, m, id, gid, strokes} of items) {
      const g = o.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; mat.multiplyMatrices(back, o.matrixWorld); n3.getNormalMatrix(mat); const h = (id * 7919) % 65521;
      for (let i = 0; i < p.count; i++) { const j = a + i; v.fromBufferAttribute(p, i).applyMatrix4(mat).toArray(P, j * 3); if (n) v.fromBufferAttribute(n, i).applyMatrix3(n3).normalize().toArray(N, j * 3); if (u) { U[j * 2] = u.getX(i); U[j * 2 + 1] = u.getY(i); } m.color.toArray(C, j * 3); I.set([h >> 8, h & 255, gid, Math.round(strokes * 255)], j * 4); }
      const c = g.index ? g.index.count : p.count; for (let i = 0; i < c; i++) X[b + i] = a + (g.index ? g.index.getX(i) : i); a += p.count; b += c;
    }
    const g = new THREE.BufferGeometry(); for (const [k, d, s, q] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3], ['aId', I, 4, true]]) g.setAttribute(k, new THREE.BufferAttribute(d, s, !!q)); g.setIndex(new THREE.BufferAttribute(X, 1));
    const {m, noInk, see, o} = items[0], toon = m.isMeshToonMaterial, opt = {map: m.map ?? null, vertexColors: true, side: 2, transparent: noInk, opacity: see ? m.opacity : 1, depthWrite: see ? m.depthWrite : true};
    if (m.polygonOffset) Object.assign(opt, {polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2}); if (toon) opt.gradientMap = m.gradientMap;
    const q = new THREE.Mesh(g, patch(toon ? new THREE.MeshToonMaterial(opt) : new THREE.MeshBasicMaterial(opt), {toon, noInk})); q.castShadow = o.castShadow; q.receiveShadow = true; q.renderOrder = see ? 1 : noInk ? -5 : 0; out.add(q);
  }
  return out;
}

const quadVertex = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (uniforms, fragmentShader) => { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({uniforms, vertexShader: quadVertex, fragmentShader, depthTest: false, depthWrite: false}))); s.children[0].frustumCulled = false; return {scene: s, u: uniforms}; };

export function createLive({scene, camera, outer, inner, parts}, canvas) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.testHeight}); renderer.setPixelRatio(1); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.autoClear = true;
  const world = new THREE.Scene(); for (const o of [...scene.children]) if (o.isLight) world.add(o); const sun = scene.userData.s; sun.shadow.mapSize.set(4096, 4096); world.add(sun.target);
  // Himmel als Kulisse, die mit der Kamera wandert
  camera.far = 260; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); const d = 170, h = 2 * d * Math.tan(camera.fov * Math.PI / 360), w = h * camera.aspect, wide = 5, sg = new THREE.PlaneGeometry(w * wide, h * wide), su = sg.attributes.uv; for (let i = 0; i < su.count; i++) su.setXY(i, (su.getX(i) - .5) * wide + .5, (su.getY(i) - .5) * wide + .5); sg.setAttribute('aId', new THREE.BufferAttribute(new Uint8Array(su.count * 4), 4, true)); const sky = new THREE.Mesh(sg, patch(new THREE.MeshBasicMaterial({map: scene.background, depthWrite: false}), {toon: false, noInk: false})), skyOff = camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(d); sky.quaternion.copy(camera.quaternion); sky.renderOrder = -100; sky.frustumCulled = false; world.add(sky);
  const dynamic = parts.dynamic, skip = new Set(dynamic); world.add(bake(scene, skip));
  const live = new Map(); for (const o of dynamic) { const b = bake(o); const turn = new THREE.Quaternion(); o.matrixWorld.decompose(b.position, turn, b.scale); b.rotation.setFromQuaternion(turn, 'YXZ'); world.add(b); live.set(o, b); }
  const near = {minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false}, G = new THREE.WebGLRenderTarget(4, 4, {count: 3, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter}); G.textures[0].type = THREE.HalfFloatType; G.textures[0].minFilter = G.textures[0].magFilter = THREE.LinearFilter;
  const E = new THREE.WebGLRenderTarget(4, 4, near), H = new THREE.WebGLRenderTarget(4, 4, near), R = {value: new THREE.Vector2()}, K = {value: 1};
  const edge = pass({o: {value: G.textures[1]}, n: {value: G.textures[2]}, R}, `varying vec2 v; uniform sampler2D o, n; uniform vec2 R; void main(){ vec4 a = texture2D(o, v); vec3 m = texture2D(n, v).rgb; vec2 r = vec2(0.); for (int i = 0; i < 4; i++) { vec2 d = (i == 0 ? vec2(1, 0) : i == 1 ? vec2(-1, 0) : i == 2 ? vec2(0, 1) : vec2(0, -1)) / R; vec4 b = texture2D(o, v + d); if (abs(a.b - b.b) > .002) r.x = 1.; else if (distance(a.rg, b.rg) > .003 || distance(texture2D(n, v + d).rgb, m) > .5) r.y = 1.; } gl_FragColor = vec4(r, 0., 1.); }`);
  const rowDistance = pass({e: {value: E.texture}, R}, `varying vec2 v; uniform sampler2D e; uniform vec2 R; void main(){ vec2 b = vec2(15.); for (int x = -8; x <= 8; x++) { vec2 s = texture2D(e, v + vec2(float(x), 0.) / R).rg; float d = abs(float(x)); if (s.x > .5) b.x = min(b.x, d); if (s.y > .5) b.y = min(b.y, d); } gl_FragColor = vec4(b / 15., 0., 1.); }`);
  const paint = pass({a: {value: G.textures[0]}, o: {value: G.textures[1]}, m: {value: G.textures[2]}, h: {value: H.texture}, R, K, wo: {value: outer}, wi: {value: inner}, ink: {value: new THREE.Color(INK)}}, `varying vec2 v; uniform sampler2D a, o, m, h; uniform vec2 R; uniform float K, wo, wi; uniform vec3 ink;
float rnd(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(rnd(i), rnd(i+vec2(1,0)), f.x), mix(rnd(i+vec2(0,1)), rnd(i+vec2(1,1)), f.x), f.y); }
void main(){ vec2 P = v * R / K; vec2 q = v + (vec2(n(P/34.), n(P/34.+71.)) - .5) * 3.2 * K / R; float W = wo * K * mix(.62, 1.25, n(P/60.+9.)), w = wi * K; vec2 d = vec2(99.);
 for (int y = -8; y <= 8; y++) { float f = float(y); vec2 s = texture2D(h, q + vec2(0., f) / R).rg * 15.; d.x = s.x > 14.5 ? d.x : min(d.x, length(vec2(s.x, f))); d.y = s.y > 14.5 ? d.y : min(d.y, length(vec2(s.y, f))); }
 float e = max(clamp(W - .5 - d.x, 0., 1.), clamp(w - .5 - d.y, 0., 1.)); float lit = texture2D(o, q).a, mid = step(.2, lit) * step(lit, .75), s = abs(fract((P.x + P.y * .82 + n(P/22.) * 7.) / 11.) - .5) * 2.;
 float k = texture2D(m, q).a, t = mix(.2, 0., k); gl_FragColor = vec4(mix(texture2D(a, q).rgb, ink, max(e, mid * smoothstep(.52 + t, .66 + t, s) * .85 * k)), 1.);
 #include <colorspace_fragment>
}`);
  const flatCam = new THREE.Camera(); let height = 0; const clear = new THREE.Color(0, 0, 0);
  function resize(h) { h = Math.round(h / 2) * 2; if (h === height) return; height = h; const w = Math.round(h * 16 / 9); renderer.setSize(w, h, false); for (const t of [G, E, H]) t.setSize(w, h); R.value.set(w, h); K.value = h / 1440; }
  // Licht und Schatten folgen dem Bildausschnitt, in ganzen Schattenpixeln, damit nichts flimmert
  const sunDir = new THREE.Vector3(-9, 12, 9), basis = new THREE.Matrix4().lookAt(sunDir, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), inverse = basis.clone().invert(); let extent = 0;
  let drop = 0; function focus(at, size, lines, down = 0) { drop = down; if (Math.abs(size - extent) > .4) { extent = size; Object.assign(sun.shadow.camera, {left: -size, right: size, top: size, bottom: -size, near: .1, far: 60 + size * 3}); sun.shadow.camera.updateProjectionMatrix(); } const step = extent * 2 / 4096, p = at.clone().applyMatrix4(inverse); p.x = Math.round(p.x / step) * step; p.y = Math.round(p.y / step) * step; p.applyMatrix4(basis); sun.target.position.copy(p); sun.position.copy(p).addScaledVector(sunDir, 1 + size / 24); paint.u.wo.value = outer * lines; paint.u.wi.value = inner * lines; }
  function render() { sky.position.copy(camera.position).add(skyOff); sky.position.y -= drop; renderer.setClearColor(clear, 1); renderer.setRenderTarget(G); renderer.render(world, camera); const calls = renderer.info.render.calls, triangles = renderer.info.render.triangles; for (const [p, t] of [[edge, E], [rowDistance, H], [paint, null]]) { renderer.setRenderTarget(t); renderer.render(p.scene, flatCam); } return {calls, triangles}; }
  return {renderer, resize, render, camera, parts, get height() { return height; }, body: o => live.get(o), focus};
}
