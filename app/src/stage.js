// One canvas that moves to whichever page is open. Pages say where a part should appear on it.
import * as T from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { tint } from './core/tint.js';
import { heat } from './core/heat.js';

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
uniform vec3 uUp, uBox0, uBox1, uKey, uPushN, uBody, uMark; uniform float uHeat; uniform vec4 uS, uCut, uPush, uHold[8]; uniform float uPitch, uCell, uPiece, uGhost, uHoldN, uMarks; uniform int uCutOn; uniform mat3 uSpin; uniform mat4 uModel;
uniform sampler2D uTint; uniform sampler3D uSide;
void main(){
  if(uCutOn==1){ float d = dot(vP,uCut.xyz)-uCut.w; vec3 q = vP + uCut.xyz*(d>=0.?1.:-1.)*max(0., 1.25*uCell - abs(d)); vec3 uv=(q-uBox0)/(uBox1-uBox0); float s = texture(uSide,uv).r*255.; bool loose = s>1.5; if((uPiece>1.5)!=loose) discard; }
  vec3 N = normalize(vN), V = normalize(vV), up = normalize(mat3(uModel)*uSpin*uUp);
  float side = 1.-abs(dot(N,up)); float c = dot(vP,uUp)/uPitch, fw = fwidth(c), t = fract(c)*2.-1., fade = 1.-smoothstep(.25,.6,fw);
  vec3 a = normalize(abs(uUp.z)<.9?cross(uUp,vec3(0,0,1)):cross(uUp,vec3(1,0,0))), b = cross(uUp,a); float c2 = dot(vP,(a+b)*.7071)/uPitch, t2 = fract(c2)*2.-1., fade2 = 1.-smoothstep(.25,.6,fwidth(c2));
  float wall = smoothstep(.15,.5,side); vec3 rv = normalize(mat3(uModel)*uSpin*(a+b));
  float groove = mix(pow(abs(t2),6.)*fade2*.55, pow(abs(t),6.)*fade, wall);
  if(gl_FrontFacing==false){ vec3 pale = mix(vec3(1.),uBody,.5)*(1.-.4*pow(abs(mix(t2,t,step(.5,1.-abs(dot(uCut.xyz,uUp))))),4.)); o = vec4(pow(pale*.93,vec3(.4545)),1.); return; }
  vec3 n = normalize(N + mix(rv*t2*.35*fade2, up*t*.75*fade, wall));
  // Same rule as strength.js, evaluated per pixel for the picture.
  vec3 tr = vec3(vA.x*uUp.x+vB.x*uUp.y+vB.z*uUp.z, vB.x*uUp.x+vA.y*uUp.y+vB.y*uUp.z, vB.z*uUp.x+vB.y*uUp.y+vA.z*uUp.z);
  float sn = dot(tr,uUp), sh = max(0.,dot(tr,tr)-sn*sn), pl = max(0.,sn), layer = sqrt(pl*pl/(uS.x*uS.x)+sh/(uS.y*uS.y));
  float q=(vA.x+vA.y+vA.z)/3.; vec3 D=vA-q; float p=sqrt((dot(D,D)+2.*dot(vB,vB))/6.)+1e-9; vec3 A=D/p,B=vB/p; float r=clamp((A.x*(A.y*A.z-B.y*B.y)-B.x*(B.x*A.z-B.y*B.z)+B.z*(B.x*B.y-A.y*B.z))*.5,-1.,1.),ph=acos(r)/3.;
  float hi=q+2.*p*cos(ph), lo=q+2.*p*cos(ph+2.0944); float pull=max(layer,max(hi,0.)/uS.z), sq=max(-lo,0.)/uS.w*2.2;
  float s = pull>sq ? pull*smoothstep(-.02,.1,pull-sq*.8) : -sq*smoothstep(-.02,.1,sq-pull*.8);
  vec3 base = texture(uTint, vec2(clamp(s,-1.,1.)*.5+.5,.5)).rgb;
  base = mix(uBody, base, uHeat);
  float k = dot(n,normalize(uKey)), dif = .5+.62*max(0.,k*.75+.25), rim = pow(1.-max(0.,dot(n,V)),3.); vec3 H = normalize(normalize(uKey)+V); float sp = pow(max(0.,dot(n,H)),46.);
  vec3 col = base*dif*(1.-.4*groove) + rim*vec3(1.,.95,.86)*.16 + sp*.28;
  float ed = 0.; if(uMarks>0.){ for(int i=0;i<8;i++){ if(float(i)>=uHoldN) break; float d = distance(vP,uHold[i].xyz); if(d<uHold[i].w){ float st = smoothstep(.35,.5,abs(fract((vP.x*.6+vP.y+vP.z)/2.6)-.5)*2.); ed=max(ed, st*.9); } }
    float d = distance(vP,uPush.xyz); if(d<uPush.w && dot(normalize(uPushN),normalize(transpose(mat3(uModel)*uSpin)*N))>.35) ed = max(ed, d>uPush.w-1.? 1.: .28); }
  col = mix(col, uMark, ed*uMarks*.85);
  o = vec4(pow(clamp(col,0.,1.),vec3(.4545))*uGhost, uGhost); }`;

const table = tint => { const n = 256, d = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const c = tint(i / (n - 1) * 2 - 1); d.set([...c, 1], i * 4); } const t = new T.DataTexture(d, n, 1, T.RGBAFormat, T.FloatType); t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; return t; };
const LUT = { plain: table(heat), lens: table(tint) };
const noSide = new T.Data3DTexture(new Uint8Array(1), 1, 1, 1);
export const still = matchMedia('(prefers-reduced-motion: reduce)');
const V3 = a => new T.Vector3(...a), ease = t => 1 - (1 - t) ** 4;

export class Part {
  constructor(mesh, { v, a } = {}) {
    this.mesh = mesh; this.root = new T.Group(); this.a = a;
    const b = new T.Box3().setFromArray(mesh.pos); this.box = b; this.size = b.getSize(new T.Vector3()).length(); this.center = b.getCenter(new T.Vector3());
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(mesh.pos, 3)); g.setIndex(new T.BufferAttribute(mesh.idx, 1));
    this.geo = toCreasedNormals(g, .62); this.setSolution(a, v);
    this.uni = { uDir: { value: V3([0, 0, -1]) }, uForce: { value: 0 }, uAmp: { value: 0 }, uSpin: { value: new T.Matrix3() }, uPivot: { value: new T.Vector3() }, uMove: { value: new T.Vector3() }, uUp: { value: V3([0, 0, 1]) }, uBox0: { value: new T.Vector3() }, uBox1: { value: V3([1, 1, 1]) }, uKey: { value: V3([-.5, -.8, 1.1]) }, uPushN: { value: V3([0, 0, 1]) }, uS: { value: new T.Vector4(25, 19, 50, 74) }, uCut: { value: new T.Vector4(0, 0, 1, 0) }, uPush: { value: new T.Vector4() }, uHold: { value: Array.from({ length: 8 }, () => new T.Vector4()) }, uHoldN: { value: 0 }, uPitch: { value: Math.max(.9, this.size / 80) }, uPiece: { value: 1 }, uCell: { value: 1 }, uGhost: { value: 1 }, uMarks: { value: 0 }, uBody: { value: new T.Color('#f4f1e8') }, uMark: { value: new T.Color('#12333c') }, uHeat: { value: 0 }, uCutOn: { value: 0 }, uTint: { value: LUT.plain }, uSide: { value: noSide }, uModel: { value: this.root.matrixWorld } };
    const mat = u => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: u, side: T.DoubleSide, premultipliedAlpha: true });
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
  paint(c) { this.uni.uBody.value.set(c); }
  lens(on) { this.uni.uTint.value = on ? LUT.lens : LUT.plain; }
  warm(v) { this.uni.uHeat.value = v; }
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


const MATTE_V = 'varying vec3 n,v; varying vec2 q; void main(){ n=mat3(modelMatrix)*normal; q=uv; vec4 w=modelMatrix*vec4(position,1.); v=cameraPosition-w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }';
/** Simple lit material that shares its lamp with the part. */
export const matte = (color, key, gloss = .3, alpha = 1) => new T.ShaderMaterial({ vertexShader: MATTE_V, fragmentShader: 'varying vec3 n,v; uniform vec3 c,key; uniform float g,al; void main(){ vec3 N=normalize(n),K=normalize(key); if(dot(N,v)<0.)N=-N; float d=.42+.66*max(0.,dot(N,K)*.8+.2); vec3 H=normalize(K+normalize(v)); float s=pow(max(0.,dot(N,H)),38.)*g; gl_FragColor=vec4(pow(clamp(c*d+s,0.,1.),vec3(.4545))*al,al); }', uniforms: { c: { value: new T.Color(color) }, key: key || { value: V3([-.4, -.8, 1]) }, g: { value: gloss }, al: { value: alpha } }, transparent: alpha < 1, premultipliedAlpha: true });
const loader = new T.TextureLoader(), textures = {}; const tex = name => textures[name] ||= (() => { const t = loader.load(`tex/${name}.webp`, () => { Stage.now && (Stage.now.dirty = true); }); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; })();
const WALL = 'varying vec2 q; uniform vec3 c; float box(vec2 p, vec2 h){ vec2 d=abs(p)-h; return length(max(d,0.))+min(max(d.x,d.y),0.); } void main(){ vec2 m=q*vec2(8.,4.)-vec2(4.,1.52); float b=box(m,vec2(.525,.80))-.02, w=fwidth(m.x)*1.2; vec3 col=c*(1.03-.2*pow(distance(q,vec2(.44,.58))*2.1,2.)); float board=1.-smoothstep(-w,w,b); col*=1.-.30*(1.-board)*exp(-max(0.,box(m-vec2(.02,-.03),vec2(.525,.80))-.02)*26.); col=mix(col,col*1.045,board); col*=1.+board*.22*(1.-smoothstep(0.,.012,abs(b+.008)))*sign(m.y-m.x*.2); vec2 g=(m+vec2(.525,.80))/.1312, t=fract(g)-.5; float hw=fwidth(g.x), r=length(t), hole=(1.-smoothstep(.15-hw,.15+hw,r))*board*step(b,-.03); float lip=(1.-smoothstep(.15,.23+hw,r))*(1.-hole)*board*step(b,-.03); col*=1.+lip*.2*smoothstep(-.1,.1,-t.y)-lip*.08; col=mix(col,c*(t.y>.05?.27:.40),hole*.9); gl_FragColor=vec4(col,1.); }';
const TOP = 'varying vec2 q; uniform sampler2D m; void main(){ vec3 c=texture2D(m,q*vec2(3.,1.6)).rgb; float l=1.04-.30*pow(distance(q,vec2(.45,.5))*1.7,2.); gl_FragColor=vec4(c*l,1.); }';

export class Stage {
  constructor(canvas) {
    Stage.now = this; this.canvas = canvas; this.r = renderer(canvas); this.views = new Set(); this.tweens = new Set(); this.dirty = true; const f = t => { this.frame(t); requestAnimationFrame(f); }; requestAnimationFrame(f);
    addEventListener('resize', () => { this.dirty = true; }); new ResizeObserver(() => { this.dirty = true; }).observe(canvas);
  }
  /** Put the canvas inside a page. Everything drawn is clipped to this box. */
  mount(host) { host.prepend(this.canvas); this.dirty = true; }
  view(opts) { const v = new View(this, opts); this.views.add(v); this.dirty = true; return v; }
  tween(ms, fn, end) { if (still.matches || !ms) { fn(1); this.dirty = true; end?.(); return () => {}; } const t = { t0: performance.now(), ms, fn, end }; this.tweens.add(t); return () => this.tweens.delete(t); }
  frame(now) {
    for (const t of [...this.tweens]) { const k = Math.min(1, Math.max(0, (now - t.t0) / t.ms)); t.fn(k); this.dirty = true; if (k === 1) { this.tweens.delete(t); t.end?.(); } }
    if (!this.dirty || document.hidden || !this.canvas.isConnected) return; const c = this.canvas.getBoundingClientRect(), w = Math.round(c.width), h = Math.round(c.height); if (!w || !h) return; this.dirty = false;
    if (this.w !== w || this.h !== h) { this.r.setSize(w, h, false); this.w = w; this.h = h; } this.at = { x: c.left, y: c.top };
    this.r.setScissor(0, 0, w, h); this.r.setViewport(0, 0, w, h); this.r.clear(); for (const v of this.views) v.draw(w, h);
  }
}
function renderer(canvas, o = {}) { const r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, ...o }); r.setClearColor(0, 0); r.setPixelRatio(o.ratio || Math.min(2, devicePixelRatio)); r.setScissorTest(true); r.outputColorSpace = T.LinearSRGBColorSpace; r.autoClear = false; r.shadowMap.enabled = true; r.shadowMap.type = T.VSMShadowMap; return r; }

export class View {
  constructor(stage, { el, part, yaw = -.9, pitch = .35, zoom = 1, room }) {
    Object.assign(this, { stage, el, yaw, pitch, zoom, room }); this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(24, 1, 1, 9000); this.cam.up.set(0, 0, 1); this.turn = new T.Group(); this.scene.add(this.turn); this.shift = 0; this.slide = 0;
    this.still = new T.Group(); this.scene.add(this.still); if (part) this.setPart(part);
  }
  setPart(p) {
    if (this.part) this.turn.remove(this.part.root); this.part = p; p.root.position.copy(p.center).negate(); this.turn.add(p.root); this.radius = p.size / 2; p.body && (p.body.castShadow = true);
    const s = p.size, l = this.lamp = new T.DirectionalLight(0xffffff, 1); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); Object.assign(l.shadow.camera, { left: -s * 1.3, right: s * 1.3, top: s * 1.3, bottom: -s * 1.3, near: s * .1, far: s * 7 }); l.shadow.radius = 7; l.shadow.blurSamples = 16; l.position.set(s * 1.5, -s * .95, s * 2.3); l.target.position.set(0, 0, 0); this.still.add(l, l.target); // the camera sits on +x of this group
    if (this.room) this.furnish(); this.stage.dirty = true;
  }
  /** The bench: a pegboard wall, a plywood top and a small stand. The part turns, the bench does not. */
  furnish() {
    const s = this.part.size, z = this.floor = -.72 * s, add = (g, m, x, y, h, f) => { const o = new T.Mesh(g, m); o.position.set(x, y, h); f?.(o); this.still.add(o); return o; }, shade = a => new T.ShadowMaterial({ opacity: a, color: 0x2a1400 });
    const up = o => { o.rotation.set(Math.PI / 2, Math.PI / 2, 0); }, wall = new T.PlaneGeometry(8 * s, 4 * s), top = new T.PlaneGeometry(8 * s, 3.4 * s), lay = o => { o.rotation.z = Math.PI / 2; };
    add(wall, new T.ShaderMaterial({ vertexShader: MATTE_V, fragmentShader: WALL, uniforms: { c: { value: new T.Vector3(...(this.room.wall || [236, 178, 52]).map(v => v / 255)) } } }), -1.15 * s, 0, z + 1.6 * s, up); add(wall, shade(.3), -1.14 * s, 0, z + 1.6 * s, o => { up(o); o.receiveShadow = true; });
    add(top, new T.ShaderMaterial({ vertexShader: MATTE_V, fragmentShader: TOP, uniforms: { m: { value: tex('birch') } } }), .55 * s, 0, z, lay); add(top, shade(.42), .55 * s, 0, z + s * .002, o => { lay(o); o.receiveShadow = true; });
    const key = this.part.uni.uKey, steel = matte('#8d979b', key, .6), dark = matte('#2b3437', key, .5), cast = o => { o.castShadow = true; o.rotation.x = Math.PI / 2; };
    add(new T.CylinderGeometry(s * .27, s * .285, s * .045, 72), dark, 0, 0, z + s * .0225, cast); this.base = [this.still.children.at(-1)]; add(new T.CylinderGeometry(s * .262, s * .262, s * .006, 72), steel, 0, 0, z + s * .047, cast); this.base.push(this.still.children.at(-1));
    const ticks = []; for (let i = 0; i < 72; i++) { const a = i * Math.PI / 36, r = i % 9 ? i % 3 ? .247 : .238 : .222; ticks.push(Math.cos(a) * .256, Math.sin(a) * .256, 0, Math.cos(a) * r, Math.sin(a) * r, 0); } const tg = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(Float32Array.from(ticks, v => v * s), 3)), tl = new T.LineSegments(tg, new T.LineBasicMaterial({ color: 0x1d2a2e })); tl.position.z = z + s * .0508; this.turn.add(tl); this.dial = tl;
    this.rod = new T.Group(); this.turn.add(this.rod); this.rodM = [steel, dark];
  }
  /** Stand the part on its rod, under the place it is held. */
  prop(holds) {
    if (!this.rod) return; const p = this.part, c = p.center, s = p.size, ray = new T.Raycaster(), from = p.box.min.z - s, spots = holds.length ? [[0, 1].map(k => holds.reduce((a, h) => a + h.p[k], 0) / holds.length), ...holds.map(h => h.p)] : []; spots.push([c.x, c.y]); let at;
    { const q = p.mesh.pos; let x = 0, y = 0, n = 0; for (let i = 0; i < q.length; i += 3) if (q[i + 2] < p.box.min.z + s * .012) { x += q[i]; y += q[i + 1]; n++; } spots.push([x / n, y / n]); }
    p.pick.matrixWorld.identity(); for (const [x, y] of spots) { ray.set(new T.Vector3(x, y, from), new T.Vector3(0, 0, 1)); const h = ray.intersectObject(p.pick, false)[0]; if (h) { at = [x, y, h.point.z]; break; } } at ||= [c.x, c.y, p.box.min.z];
    this.rod.children.slice().forEach(o => { this.rod.remove(o); o.geometry.dispose(); }); const z0 = this.floor + s * .05, z1 = at[2] - c.z, x = at[0] - c.x, y = at[1] - c.y, mk = (r, r2, a, b, m, X = x, Y = y) => { const o = new T.Mesh(new T.CylinderGeometry(r, r2, b - a, 28), this.rodM[m]); o.rotation.x = Math.PI / 2; o.position.set(X, Y, (a + b) / 2); o.castShadow = true; this.rod.add(o); };
    { const k = Math.max(1, (Math.hypot(x, y) / s + .062) / .262); this.base.forEach(o => o.scale.set(k, 1, k)); this.dial.scale.set(k, k, 1); }
    mk(s * .012, s * .012, z0, z1, 0); mk(s * .05, s * .034, z1 - s * .016, z1 - s * .001, 1); mk(s * .034, s * .046, z0, z0 + s * .03, 1); this.stage.dirty = true;
  }
  rect() { if (this.box) return this.box; const r = this.el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }
  aim(b) {
    const vis = b.w / b.h, d = this.radius / Math.sin(12 * Math.PI / 180) / Math.min(1, this.room ? Math.max(.72, vis * 1.15) : vis) * .92 / this.zoom; this.cam.aspect = vis; this.cam.position.set(Math.cos(this.pitch) * Math.cos(this.yaw) * d, Math.cos(this.pitch) * Math.sin(this.yaw) * d, Math.sin(this.pitch) * d); this.cam.lookAt(0, 0, 0); this.cam.setViewOffset(b.w, b.h, this.slide * b.w, this.shift * b.h, b.w, b.h); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld(); this.still.rotation.z = this.yaw;
    const c = this.cam.matrixWorld.elements; this.part?.uni.uKey.value.set(c[0] * -.55 + c[4] * .8 + c[8] * .75, c[1] * -.55 + c[5] * .8 + c[9] * .75, c[2] * -.55 + c[6] * .8 + c[10] * .75);
  }
  draw(W, H) {
    if (!this.box && !this.el.isConnected) return; const b = this.rect(), o = this.stage.at; if (b.w < 2 || b.h < 2) return; const x = b.x - o.x, y = b.y - o.y; this.aim(b);
    const r = this.stage.r; r.setViewport(x, H - y - b.h, b.w, b.h); const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(W, x + b.w), y1 = Math.min(H, y + b.h); if (x1 <= x0 || y1 <= y0) return; r.setScissor(x0, H - y1, x1 - x0, y1 - y0); r.clearDepth(); r.render(this.scene, this.cam); this.onDraw?.(b);
  }
  /** Screen position (viewport px) of a point given in part coordinates. */
  project(p) { const b = this.rect(), v = V3(p); this.part.root.updateWorldMatrix(true, false); v.applyMatrix4(this.part.root.matrixWorld).project(this.cam); return { x: b.x + (v.x + 1) / 2 * b.w, y: b.y + (1 - v.y) / 2 * b.h, z: v.z }; }
  ray(x, y) { const b = this.rect(), r = new T.Raycaster(); r.setFromCamera(new T.Vector2((x - b.x) / b.w * 2 - 1, 1 - (y - b.y) / b.h * 2), this.cam); return r; }
  hit(x, y) { const r = this.ray(x, y); this.part.pick.matrixWorld.copy(this.part.root.matrixWorld); const h = r.intersectObject(this.part.pick, false)[0]; if (!h) return null; const inv = this.part.root.matrixWorld.clone().invert(), p = h.point.clone().applyMatrix4(inv), n = h.face.normal.clone(); if (n.dot(r.ray.direction.clone().transformDirection(inv)) > 0) n.negate(); return { p: p.toArray(), n: n.toArray() }; }
  orbit(dx, dy) { this.yaw -= dx * .008; this.pitch = Math.max(this.room ? .02 : -1.2, Math.min(this.room ? .62 : 1.45, this.pitch + dy * .008)); this.stage.dirty = true; }
  look(yaw, pitch, ms = 700) { const a = this.yaw, b = this.pitch; let d = (yaw - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; this.stage.tween(ms, t => { this.yaw = a + d * ease(t); this.pitch = b + (pitch - b) * ease(t); }); }
  /** Rotate the part so direction n points up, as it would sit on the printer. */
  stand(n, ms = 700) { const a = this.turn.quaternion.clone(), b = n ? new T.Quaternion().setFromUnitVectors(V3(n).normalize(), V3([0, 0, 1])) : new T.Quaternion(); this.stage.tween(ms, t => { this.turn.quaternion.slerpQuaternions(a, b, ease(t)); }); }
  /** A printer bed under the part when direction n points up. */
  bed(n, { line = 0xffffff, plate = '#22282b', shade = .5 } = {}) {
    if (this.plate) { this.scene.remove(this.plate); this.plate = null; } if (!n) return; const p = this.part.mesh.pos, u = V3(n).normalize(), c = this.part.center, s = this.part.size * 1.25; let lo = 1e9; for (let i = 0; i < p.length; i += 3) lo = Math.min(lo, (p[i] - c.x) * u.x + (p[i + 1] - c.y) * u.y + (p[i + 2] - c.z) * u.z);
    const g = this.plate = new T.Group(); if (plate) { const b = new T.Mesh(new T.BoxGeometry(s * 1.06, s * 1.06, s * .03), matte(plate, this.part.uni.uKey, .25)); b.position.z = -s * .0165; g.add(b); }
    const grid = new T.GridHelper(s, 10, line, line); grid.rotateX(Math.PI / 2); grid.material.transparent = true; grid.material.opacity = .28; grid.material.premultipliedAlpha = false; g.add(grid);
    const f = new T.Mesh(new T.PlaneGeometry(s * 1.06, s * 1.06), new T.ShadowMaterial({ opacity: shade })); f.receiveShadow = true; f.position.z = s * .001; g.add(f); g.position.z = lo - .1; this.scene.add(g); this.stage.dirty = true;
  }
  /** What you pull on: a brass shop weight when the pull is down, otherwise a ball on a cord. */
  pull(on) {
    const key = this.part.uni.uKey; if (!this.cord) {
      this.cord = new T.Group(); this.line = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 10), matte('#12333c', key, 0)); const brass = matte('#d9962a', key, .75); this.ball = new T.Mesh(new T.SphereGeometry(1, 32, 20), matte('#d8412a', key, .5));
      this.weight = new T.Mesh(new T.LatheGeometry([[0, 0], [.11, .0], [.17, -.07], [.17, -.16], [.1, -.24], [.12, -.3], [.62, -.36], [.72, -.46], [.72, -1.5], [.66, -1.6], [0, -1.6]].map(q => new T.Vector2(...q)), 56), brass); this.weight.rotation.x = Math.PI / 2; this.line.castShadow = this.ball.castShadow = this.weight.castShadow = true; this.cord.add(this.line, this.ball, this.weight); this.part.root.add(this.cord);
    }
    this.cord.visible = !!on; this.stage.dirty = true; if (!on) return; const { p, dir, len, load = .5 } = on, s = this.part.size, a = V3(p), d = V3(dir).normalize(), down = d.z < -.97 && !on.ball, r = s * (.05 + .055 * Math.cbrt(Math.max(.02, load))), end = a.clone().addScaledVector(d, len);
    this.ball.visible = !down; this.weight.visible = down; if (down) { this.weight.position.copy(end); this.weight.scale.setScalar(r); this.tipAt = [end.x, end.y, end.z - r * .95]; } else { this.ball.position.copy(end); this.ball.scale.setScalar(on.ball || s * .034); this.tipAt = end.toArray(); }
    const c = on.thin || s * .0055; this.line.position.copy(a).addScaledVector(d, len / 2); this.line.scale.set(c, len, c); this.line.quaternion.setFromUnitVectors(V3([0, 1, 0]), d);
  }
  remove() { this.stage.views?.delete(this); this.stage.dirty = true; this.still.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); this.lamp?.shadow.map?.dispose(); }
}

/** The blob of plastic to print solid. */
export function solidZone(m, key) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(m.pos, 3)); g.setIndex(new T.BufferAttribute(m.idx, 1)); g.computeVertexNormals(); return new T.Mesh(g, matte('#f08a1c', key, .3)); }

// Still pictures of parts for the wall, the tickets and the printed sheets.
let studio; const shots = new Map();
/** @returns a see-through picture of a part as a data URL */
export function shoot(key, mesh, { color = '#f4f1e8', up = [0, 0, 1], stand, bed, yaw = -1.05, pitch = .34, zoom = 1.12, sol, kg, breakN, dir, split, marks, zone, trim, w = 600, h = 545, plate } = {}) {
  const id = [key, color, up, stand, bed, yaw, pitch, zoom, kg, !!split, !!marks, !!zone, !!trim, w, h].join(); if (shots.has(id)) return shots.get(id);
  try {
    studio ||= { r: renderer(document.createElement('canvas'), { preserveDrawingBuffer: true, ratio: 1 }), views: new Set(), at: { x: 0, y: 0 }, tween(ms, fn) { fn(1); return () => {}; } };
    studio.r.setSize(w, h, false); studio.r.setScissor(0, 0, w, h); studio.r.clear(); const part = new Part(mesh, sol), v = new View(studio, { el: null, part, yaw, pitch, zoom }); v.box = { x: 0, y: 0, w, h }; part.paint(color); part.up(up);
    if (marks) { part.strengths(marks.S); part.marks(marks.holds, marks.load); } if (kg) { part.warm(1); part.force(dir, kg, breakN); } if (stand) v.stand(up, 0); if (bed) v.bed(up, { plate, line: 0x000000, shade: .3 }); if (split) { part.cut(split, dir); part.setFall(split.fall ?? .55); }
    if (zone) { part.uni.uGhost.value = .38; part.body.material.transparent = true; part.body.material.depthWrite = false; part.root.add(solidZone(zone, part.uni.uKey)); }
    v.draw(w, h); let pic = studio.r.domElement; if (trim) pic = crop(pic, w, h); const url = pic.toDataURL('image/webp', .9); v.remove(); part.dispose(); if (shots.size > 160) shots.delete(shots.keys().next().value); shots.set(id, url); return url;
  } catch { return 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="440" height="400"/%3E'; }
}
/** Cut away the empty space round a picture. */
function crop(c, w, h) { const d = document.createElement('canvas'); d.width = w; d.height = h; const x = d.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0); const a = x.getImageData(0, 0, w, h).data; let l = w, r = 0, t = h, b = 0; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (a[(j * w + i) * 4 + 3] > 40) { l = Math.min(l, i); r = Math.max(r, i); t = Math.min(t, j); b = Math.max(b, j); } if (r <= l || b <= t) return c; const o = document.createElement('canvas'); o.width = r - l + 1; o.height = b - t + 1; o.getContext('2d').drawImage(d, -l, -t); return o; }
export { T };
