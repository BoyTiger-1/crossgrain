// One canvas behind the whole site. Pages say where a part should appear; the part travels between them.
import * as T from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { tint } from './core/tint.js';

const VERT = `
in vec3 s0; in vec3 s1; in vec3 s2; in vec3 s3; in vec3 s4; in vec3 s5; in vec3 d0; in vec3 d1; in vec3 d2;
uniform vec3 uDir; uniform float uForce, uAmp; uniform mat3 uSpin; uniform vec3 uPivot, uMove;
out vec3 vP, vN, vV, vA, vB;
void main(){
  vP = position; vA = (s0*uDir.x + s2*uDir.y + s4*uDir.z)*uForce; vB = (s1*uDir.x + s3*uDir.y + s5*uDir.z)*uForce;
  vec3 p = position + (d0*uDir.x + d1*uDir.y + d2*uDir.z)*uForce*uAmp;
  p = uSpin*(p-uPivot)+uPivot+uMove; vec4 w = modelMatrix*vec4(p,1.); vN = mat3(modelMatrix)*uSpin*normal; vV = cameraPosition-w.xyz;
  gl_Position = projectionMatrix*viewMatrix*w; }`;
const FRAG = `
precision highp float; precision highp sampler3D;
in vec3 vP, vN, vV, vA, vB; out vec4 o;
uniform vec3 uUp, uBox0, uBox1, uKey, uPushN; uniform vec4 uS, uCut, uPush, uHold[8]; uniform float uPitch, uCell, uPiece, uGhost, uHoldN, uMarks, uBright; uniform int uCutOn; uniform mat3 uSpin; uniform mat4 uModel;
uniform sampler2D uTint; uniform sampler3D uSide;
void main(){
  if(uCutOn==1){ float d = dot(vP,uCut.xyz)-uCut.w; vec3 q = vP + uCut.xyz*(d>=0.?1.:-1.)*max(0., 1.25*uCell - abs(d)); vec3 uv=(q-uBox0)/(uBox1-uBox0); float s = texture(uSide,uv).r*255.; bool loose = s>1.5; if((uPiece>1.5)!=loose) discard; }
  vec3 N = normalize(vN), V = normalize(vV), up = normalize(mat3(uModel)*uSpin*uUp);
  float side = 1.-abs(dot(N,up)); float c = dot(vP,uUp)/uPitch, fw = fwidth(c), t = fract(c)*2.-1., fade = 1.-smoothstep(.25,.6,fw);
  vec3 a = normalize(abs(uUp.z)<.9?cross(uUp,vec3(0,0,1)):cross(uUp,vec3(1,0,0))), b = cross(uUp,a); float c2 = dot(vP,(a+b)*.7071)/uPitch, t2 = fract(c2)*2.-1., fade2 = 1.-smoothstep(.25,.6,fwidth(c2));
  float wall = smoothstep(.15,.5,side); vec3 rv = normalize(mat3(uModel)*uSpin*(a+b));
  float groove = mix(pow(abs(t2),6.)*fade2*.55, pow(abs(t),6.)*fade, wall);
  if(gl_FrontFacing==false){ vec3 pale = mix(vec3(1.),texture(uTint,vec2(.5)).rgb,.16)*(1.-.4*pow(abs(mix(t2,t,step(.5,1.-abs(dot(uCut.xyz,uUp))))),4.)); o = vec4(pow(pale*.93,vec3(.4545)),1.); return; }
  vec3 n = normalize(N + mix(rv*t2*.35*fade2, up*t*.75*fade, wall));
  // Same rule as strength.js, evaluated per pixel for the picture.
  vec3 tr = vec3(vA.x*uUp.x+vB.x*uUp.y+vB.z*uUp.z, vB.x*uUp.x+vA.y*uUp.y+vB.y*uUp.z, vB.z*uUp.x+vB.y*uUp.y+vA.z*uUp.z);
  float sn = dot(tr,uUp), sh = max(0.,dot(tr,tr)-sn*sn), pl = max(0.,sn), layer = sqrt(pl*pl/(uS.x*uS.x)+sh/(uS.y*uS.y));
  float q=(vA.x+vA.y+vA.z)/3.; vec3 D=vA-q; float p=sqrt((dot(D,D)+2.*dot(vB,vB))/6.)+1e-9; vec3 A=D/p,B=vB/p; float r=clamp((A.x*(A.y*A.z-B.y*B.y)-B.x*(B.x*A.z-B.y*B.z)+B.z*(B.x*B.y-A.y*B.z))*.5,-1.,1.),ph=acos(r)/3.;
  float hi=q+2.*p*cos(ph), lo=q+2.*p*cos(ph+2.0944); float pull=max(layer,max(hi,0.)/uS.z), sq=max(-lo,0.)/uS.w*2.2;
  float s = pull>sq ? pull*smoothstep(-.02,.1,pull-sq*.8) : -sq*smoothstep(-.02,.1,sq-pull*.8);
  vec3 base = texture(uTint, vec2(clamp(s,-1.,1.)*.5+.5,.5)).rgb;
  base = mix(base, base*1.25+.02, uBright);
  float k = dot(n,normalize(uKey)), dif = .5+.62*max(0.,k*.75+.25), rim = pow(1.-max(0.,dot(n,V)),3.); vec3 H = normalize(normalize(uKey)+V); float sp = pow(max(0.,dot(n,H)),46.);
  vec3 col = base*dif*(1.-.42*groove) + rim*vec3(1.,.82,.95)*.28 + sp*.5;
  float ed = 0.; if(uMarks>0.){ for(int i=0;i<8;i++){ if(float(i)>=uHoldN) break; float d = distance(vP,uHold[i].xyz); if(d<uHold[i].w){ float st = smoothstep(.35,.5,abs(fract((vP.x*.6+vP.y+vP.z)/2.6)-.5)*2.); ed=max(ed, st*.9); } }
    float d = distance(vP,uPush.xyz); if(d<uPush.w && dot(normalize(uPushN),normalize(transpose(mat3(uModel)*uSpin)*N))>.35) ed = max(ed, d>uPush.w-1.? 1.: .28); }
  col = mix(col, vec3(1.), ed*uMarks);
  o = vec4(pow(clamp(col,0.,1.),vec3(.4545)), uGhost); }`;

const lut = (() => { const n = 256, d = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const c = tint(i / (n - 1) * 2 - 1); d.set([...c, 1], i * 4); } const t = new T.DataTexture(d, n, 1, T.RGBAFormat, T.FloatType); t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; return t; })();
const noSide = new T.Data3DTexture(new Uint8Array(1), 1, 1, 1);
export const still = matchMedia('(prefers-reduced-motion: reduce)');
const V3 = a => new T.Vector3(...a), ease = t => 1 - (1 - t) ** 4;

export class Part {
  constructor(mesh, { v, a } = {}) {
    this.mesh = mesh; this.root = new T.Group(); this.a = a;
    const b = new T.Box3().setFromArray(mesh.pos); this.box = b; this.size = b.getSize(new T.Vector3()).length(); this.center = b.getCenter(new T.Vector3());
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(mesh.pos, 3)); g.setIndex(new T.BufferAttribute(mesh.idx, 1));
    this.geo = toCreasedNormals(g, .62); this.setSolution(a, v);
    this.uni = { uDir: { value: V3([0, 0, -1]) }, uForce: { value: 0 }, uAmp: { value: 0 }, uSpin: { value: new T.Matrix3() }, uPivot: { value: new T.Vector3() }, uMove: { value: new T.Vector3() }, uUp: { value: V3([0, 0, 1]) }, uBox0: { value: new T.Vector3() }, uBox1: { value: V3([1, 1, 1]) }, uKey: { value: V3([-.5, -.8, 1.1]) }, uPushN: { value: V3([0, 0, 1]) }, uS: { value: new T.Vector4(25, 19, 50, 74) }, uCut: { value: new T.Vector4(0, 0, 1, 0) }, uPush: { value: new T.Vector4() }, uHold: { value: Array.from({ length: 8 }, () => new T.Vector4()) }, uHoldN: { value: 0 }, uPitch: { value: Math.max(.9, this.size / 80) }, uPiece: { value: 1 }, uCell: { value: 1 }, uGhost: { value: 1 }, uMarks: { value: 0 }, uBright: { value: 1 }, uCutOn: { value: 0 }, uTint: { value: lut }, uSide: { value: noSide }, uModel: { value: this.root.matrixWorld } };
    const mat = u => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: u, side: T.DoubleSide });
    this.body = new T.Mesh(this.geo, mat(this.uni)); this.body.frustumCulled = false; this.root.add(this.body);
    this.looseUni = { ...this.uni, uPiece: { value: 2 }, uSpin: { value: new T.Matrix3() }, uMove: { value: new T.Vector3() }, uPivot: { value: new T.Vector3() } };
    this.loose = new T.Mesh(this.geo, mat(this.looseUni)); this.loose.visible = false; this.loose.frustumCulled = false; this.root.add(this.loose);
    this.pick = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide }));
  }
  setSolution(a, v) {
    this.a = a; const idx = this.mesh.idx, n = idx.length;
    for (let k = 0; k < 9; k++) { const o = new Float32Array(n * 3); if (v) { const [src, w, off] = k < 6 ? [v.S, 18, k * 3] : [v.U, 9, (k - 6) * 3]; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = src[idx[i] * w + off + j]; } this.geo.setAttribute(k < 6 ? 's' + k : 'd' + (k - 6), new T.BufferAttribute(o, 3)); }
    if (v) { let m = 0; for (const x of v.U) m = Math.max(m, Math.abs(x)); this.maxU = m; }
  }
  strengths(S) { this.uni.uS.value.set(S.z, S.s, S.xy, S.c); }
  up(n) { this.uni.uUp.value.set(...n).normalize(); }
  marks(holds, load, on = 1) { const u = this.uni; u.uMarks.value = on; u.uHoldN.value = Math.min(8, holds.length); holds.slice(0, 8).forEach((h, i) => u.uHold.value[i].set(...h.p, h.r)); if (load) { u.uPush.value.set(...load.p, load.r); u.uPushN.value.set(...(load.n || [0, 0, 1])); } else u.uPush.value.set(0, 0, 0, 0); }
  force(dir, N, breakN) { const u = this.uni; u.uDir.value.set(...dir); u.uForce.value = N; u.uAmp.value = this.maxU && breakN ? this.size * .055 / (this.maxU * breakN) : 0; }
  cut(split, dir) {
    if (!split) { this.uni.uCutOn.value = 0; this.loose.visible = false; this.split = null; return; }
    const { nx, ny, nz, h, o } = this.a.grid, t = new T.Data3DTexture(split.side, nx, ny, nz); t.format = T.RedFormat; t.unpackAlignment = 1; t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true;
    this.uni.uSide.value?.dispose?.(); this.uni.uSide.value = t; this.uni.uCell.value = h; this.uni.uBox0.value.set(...o); this.uni.uBox1.value.set(o[0] + nx * h, o[1] + ny * h, o[2] + nz * h); this.uni.uCut.value.set(...split.normal, split.d0); this.uni.uCutOn.value = 1; this.loose.visible = split.apart; this.split = split; this.fall = V3(dir); this.setFall(0);
    const p = this.a.cell; let c = new T.Vector3(), k = 0; for (const q of p) if (split.side[q] === 2) { c.add(V3([o[0] + (q % nx) * h, o[1] + ((q / nx | 0) % ny) * h, o[2] + (q / (nx * ny) | 0) * h])); k++; } this.looseUni.uPivot.value.copy(k ? c.divideScalar(k) : c);
  }
  setFall(t) { const d = this.size * (.045 * Math.min(1, t * 6) + .16 * t * t), r = .32 * t; this.looseUni.uMove.value.copy(this.fall).multiplyScalar(d); const ax = new T.Vector3().crossVectors(this.fall, V3(this.split.normal)); if (ax.length() < .1) ax.set(0, 1, 0); this.looseUni.uSpin.value.setFromMatrix4(new T.Matrix4().makeRotationAxis(ax.normalize(), r)); }
  dispose() { this.geo.dispose(); this.body.material.dispose(); this.loose.material.dispose(); }
}

const white = (o = {}) => new T.MeshBasicMaterial({ color: 0xffffff, ...o });
export class Stage {
  constructor(canvas) {
    this.r = new T.WebGLRenderer({ canvas, antialias: true, alpha: false }); this.r.setClearColor(new T.Color().setRGB(135 / 255, 32 / 255, 111 / 255), 1); this.r.setPixelRatio(Math.min(2, devicePixelRatio)); this.r.setScissorTest(true); this.r.outputColorSpace = T.LinearSRGBColorSpace; this.r.autoClear = false;
    this.views = new Set(); this.tweens = new Set(); this.dirty = true; const f = t => { this.frame(t); this.raf = requestAnimationFrame(f); }; requestAnimationFrame(f);
    addEventListener('resize', () => { this.dirty = true; }); addEventListener('scroll', () => { this.dirty = true; }, { passive: true });
  }
  view(opts) { const v = new View(this, opts); this.views.add(v); this.dirty = true; return v; }
  tween(ms, fn, end) { if (still.matches) { fn(1); this.dirty = true; end?.(); return () => {}; } const t = { t0: performance.now(), ms, fn, end }; this.tweens.add(t); return () => this.tweens.delete(t); }
  frame(now) {
    for (const t of [...this.tweens]) { const k = Math.min(1, Math.max(0, (now - t.t0) / t.ms)); t.fn(k); this.dirty = true; if (k === 1) { this.tweens.delete(t); t.end?.(); } }
    if (!this.dirty || document.hidden) return; this.dirty = false;
    const w = innerWidth, h = innerHeight; if (this.w !== w || this.h !== h) { this.r.setSize(w, h, false); this.w = w; this.h = h; }
    this.r.setScissor(0, 0, w, h); this.r.setViewport(0, 0, w, h); this.r.clear();
    for (const v of this.views) v.draw(w, h);
  }
}
class View {
  constructor(stage, { el, part, yaw = -.9, pitch = .35, zoom = 1, from, cls }) {
    Object.assign(this, { stage, el, yaw, pitch, zoom }); this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(24, 1, 1, 6000); this.cam.up.set(0, 0, 1); this.turn = new T.Group(); this.scene.add(this.turn); this.q = new T.Quaternion(); this.shift = 0;
    if (part) this.setPart(part); if (from) { this.from = from; this.mix = 0; stage.tween(700, t => { this.mix = ease(t); }); } else this.mix = 1;
  }
  setPart(p) { if (this.part) this.turn.remove(this.part.root); this.part = p; p.root.position.copy(p.center).negate(); this.turn.add(p.root); this.radius ||= p.size / 2; this.radius = p.size / 2; this.stage.dirty = true; }
  rect() { const r = this.el.getBoundingClientRect(), b = { x: r.left, y: r.top, w: r.width, h: r.height }; if (this.mix < 1 && this.from) for (const k in b) b[k] = this.from[k] + (b[k] - this.from[k]) * this.mix; return b; }
  aim(b) { const vis = b.w / b.h, d = this.radius / Math.sin(12 * Math.PI / 180) / Math.min(1, vis) * .92 / this.zoom; this.cam.aspect = vis; this.cam.position.set(Math.cos(this.pitch) * Math.cos(this.yaw) * d, Math.cos(this.pitch) * Math.sin(this.yaw) * d, Math.sin(this.pitch) * d); this.cam.lookAt(0, 0, 0); if (this.shift) { this.cam.setViewOffset(b.w, b.h, 0, this.shift * b.h, b.w, b.h); } this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld(); const c = this.cam.matrixWorld.elements; this.part?.uni.uKey.value.set(c[0] * -.55 + c[4] * .8 + c[8] * .75, c[1] * -.55 + c[5] * .8 + c[9] * .75, c[2] * -.55 + c[6] * .8 + c[10] * .75); }
  draw(W, H) {
    if (!this.el.isConnected) return; const b = this.rect(); if (b.w < 2 || b.h < 2 || b.y > H || b.y + b.h < 0) return;
    const pad = this.bleed ?? 0; // let a big part spill out of its box
    const x = b.x - pad, y = b.y - pad, w = b.w + 2 * pad, h = b.h + 2 * pad; this.aim(b); if (pad) this.cam.setViewOffset(b.w, b.h, -pad, -pad + this.shift * b.h, w, h), this.cam.updateProjectionMatrix();
    const r = this.stage.r; r.setViewport(x, H - y - h, w, h); const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(W, x + w), y1 = Math.min(H, y + h); if (x1 <= x0 || y1 <= y0) return; r.setScissor(x0, H - y1, x1 - x0, y1 - y0); r.clearDepth(); r.render(this.scene, this.cam); this.onDraw?.(b);
  }
  /** Screen position (viewport px) of a point given in part coordinates. */
  project(p) { const b = this.rect(), v = V3(p); this.part.root.updateWorldMatrix(true, false); v.applyMatrix4(this.part.root.matrixWorld); const c = this.cam, pad = this.bleed ?? 0; v.project(c); return { x: b.x - pad + (v.x + 1) / 2 * (b.w + 2 * pad), y: b.y - pad + (1 - v.y) / 2 * (b.h + 2 * pad), z: v.z }; }
  ray(x, y) { const b = this.rect(), pad = this.bleed ?? 0, r = new T.Raycaster(); r.setFromCamera(new T.Vector2((x - b.x + pad) / (b.w + 2 * pad) * 2 - 1, 1 - (y - b.y + pad) / (b.h + 2 * pad) * 2), this.cam); return r; }
  hit(x, y) { const r = this.ray(x, y); this.part.pick.matrixWorld.copy(this.part.root.matrixWorld); const h = r.intersectObject(this.part.pick, false)[0]; if (!h) return null; const inv = this.part.root.matrixWorld.clone().invert(), p = h.point.clone().applyMatrix4(inv), n = h.face.normal.clone(); if (n.dot(r.ray.direction.clone().transformDirection(inv)) > 0) n.negate(); return { p: p.toArray(), n: n.toArray() }; }
  orbit(dx, dy) { this.yaw -= dx * .008; this.pitch = Math.max(-1.2, Math.min(1.45, this.pitch + dy * .008)); this.stage.dirty = true; }
  look(yaw, pitch, ms = 700) { const a = this.yaw, b = this.pitch; let d = (yaw - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; this.stage.tween(ms, t => { this.yaw = a + d * ease(t); this.pitch = b + (pitch - b) * ease(t); }); }
  /** Rotate the part so direction n points up, as it would sit on the printer. */
  stand(n, ms = 700) { const a = this.turn.quaternion.clone(), b = n ? new T.Quaternion().setFromUnitVectors(V3(n).normalize(), V3([0, 0, 1])) : new T.Quaternion(); this.stage.tween(ms, t => { this.turn.quaternion.slerpQuaternions(a, b, ease(t)); }); }
  bed(on, n) { if (this.plate) { this.scene.remove(this.plate); this.plate = null; } if (!on) return; const p = this.part.mesh.pos, u = V3(n).normalize(); let lo = 1e9; const c = this.part.center; for (let i = 0; i < p.length; i += 3) lo = Math.min(lo, (p[i] - c.x) * u.x + (p[i + 1] - c.y) * u.y + (p[i + 2] - c.z) * u.z); const s = this.part.size * 1.15, g = new T.GridHelper(s, 12, 0xffffff, 0xffffff); g.rotateX(Math.PI / 2); g.material.transparent = true; g.material.opacity = .32; g.position.z = lo - .15; this.plate = g; this.scene.add(g); this.stage.dirty = true; }
  pull(on) { // the cord you pull on, in part coordinates
    if (!this.cord) { this.cord = new T.Group(); this.line = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 10), white({ depthTest: false, transparent: true })); this.tip = new T.Mesh(new T.SphereGeometry(1, 28, 18), white({ depthTest: false, transparent: true })); this.line.renderOrder = 5; this.tip.renderOrder = 6; this.cord.add(this.line, this.tip); this.part.root.add(this.cord); }
    this.cord.visible = !!on; if (!on) return; const { p, dir, len } = on, s = this.part.size, a = V3(p), d = V3(dir).normalize(); this.tipAt = a.clone().addScaledVector(d, len).toArray(); this.tip.position.set(...this.tipAt); this.tip.scale.setScalar(s * .026); this.line.position.copy(a).addScaledVector(d, len / 2); this.line.scale.set(s * .0045, len, s * .0045); this.line.quaternion.setFromUnitVectors(V3([0, 1, 0]), d); this.stage.dirty = true;
  }
  remove() { this.stage.views.delete(this); this.stage.dirty = true; }
}
export { T };
