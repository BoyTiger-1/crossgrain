// Strength in every direction, drawn as one shape you can turn.
import { T } from './stage.js';
/** A sphere pushed out by strength: radius = weight held when printed with that direction up. */
export class Balloon {
  constructor(stage, el, kgOf, onPick, signal) {
    const g = new T.SphereGeometry(1, 128, 84), pos = g.attributes.position, col = new Float32Array(pos.count * 3), kg = [], lo = [.09, .24, .20], hi = [1, .80, .30]; this.dirs = [];
    for (let i = 0; i < pos.count; i++) { const v = new T.Vector3().fromBufferAttribute(pos, i).normalize(); this.dirs.push(v.toArray()); kg.push(kgOf(v.toArray())); } const top = Math.max(...kg); this.kgOf = kgOf; this.top = top;
    for (let i = 0; i < pos.count; i++) { const r = this.r(kg[i]), d = this.dirs[i], t = (kg[i] / top) ** 1.6; pos.setXYZ(i, d[0] * r, d[1] * r, d[2] * r); col.set(lo.map((v, k) => v + (hi[k] - v) * t), i * 3); } g.setAttribute('color', new T.BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new T.ShaderMaterial({ vertexShader: 'attribute vec3 color; varying vec3 c,n,p; void main(){c=color;n=mat3(modelMatrix)*normal;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 c,n,p; uniform vec3 key; void main(){ float r=length(p), t=abs(fract(r*18.)-.5)*2., w=fwidth(r*18.); float l=smoothstep(1.-1.4*w-.08,1.,t); vec3 N=normalize(n); float d=.62+.42*max(0.,dot(N,normalize(key))); gl_FragColor=vec4(mix(c*d,vec3(.03,.13,.10),l*.5),1.);}', uniforms: { key: { value: new T.Vector3(1, -1, 1.4) } } });
    const mesh = this.mesh = new T.Mesh(g, m), root = new T.Group(); root.add(mesh); const box = new T.Box3().setFromCenterAndSize(new T.Vector3(), new T.Vector3(1.75, 1.75, 1.75));
    const part = { root, box, center: new T.Vector3(), size: box.getSize(new T.Vector3()).length() * .82, uni: { uKey: m.uniforms.key } }; this.view = stage.view({ el, part, yaw: -1.05, pitch: .42, zoom: .84 }); this.view.pull({ p: [0, 0, 0], dir: [0, 0, 1], len: 1.2, ball: .075 });
    let mode, lx, ly; const tip = (x, y) => { const q = this.view.project(this.view.tipAt); return Math.hypot(x - q.x, y - q.y) < 34; }, sig = { signal };
    el.addEventListener('pointerdown', e => { mode = tip(e.clientX, e.clientY) ? 'pin' : 'orbit'; lx = e.clientX; ly = e.clientY; el.setPointerCapture(e.pointerId); }, sig); el.addEventListener('touchstart', e => { if (tip(e.touches[0].clientX, e.touches[0].clientY)) e.preventDefault(); }, { signal, passive: false });
    el.addEventListener('pointermove', e => { if (!mode) return; if (mode === 'orbit') { this.view.orbit(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; return; } const r = this.view.ray(e.clientX, e.clientY).ray, h = r.intersectSphere(new T.Sphere(new T.Vector3(), 1.1), new T.Vector3()) || r.closestPointToPoint(new T.Vector3(), new T.Vector3()); onPick(h.normalize().toArray()); }, sig);
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => { mode = null; }, sig);
    el.addEventListener('keydown', e => { const k = { ArrowLeft: [0, -.14], ArrowRight: [0, .14], ArrowUp: [.14, 0], ArrowDown: [-.14, 0] }[e.key]; if (!k) return; e.preventDefault(); const v = new T.Vector3(...this.at), a = Math.atan2(v.y, v.x) + k[1], z = Math.max(-1.55, Math.min(1.55, Math.asin(v.z) + k[0])); onPick([Math.cos(z) * Math.cos(a), Math.cos(z) * Math.sin(a), Math.sin(z)]); }, sig);
  }
  r(kg) { return .3 + .7 * kg / this.top; }
  set(n) { this.at = n; const r = this.r(this.kgOf(n)); this.view.pull({ p: n.map(v => v * r), dir: n, len: .3, ball: .075, thin: .014 }); }
  end() { this.view.remove(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
