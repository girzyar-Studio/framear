// Makes the demo's 3D model: FrameAR's own (no licence question), a birthday cake that turns while its candles flicker.
//   node apps/viewer/make-demo-model.mjs   -> apps/viewer/experiences/demo-3d/model.glb
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

// The exporter needs this one browser class, which Node lacks.
globalThis.FileReader = class { readAsArrayBuffer(blob) { blob.arrayBuffer().then((b) => { this.result = b; this.onloadend(); }); } };

const mat = (color, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...more });
const cake = new THREE.Group();
cake.name = 'cake';
const add = (geometry, material, x, y, z) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); cake.add(m); return m; };
const ring = (n, r, fn) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; fn(Math.cos(a) * r, Math.sin(a) * r, i); } };

const gold = mat(0xe8b64c, { metalness: 1, roughness: 0.25 }), cream = mat(0xfff3e0), pink = mat(0xf48fb1), choco = mat(0x6d3b24);
const berry = mat(0xd32f2f, { roughness: 0.25 }), flame = mat(0xffc107, { emissive: 0xff9800, emissiveIntensity: 1 });
const candle = [mat(0x4fc3f7), mat(0xba68c8), mat(0x81c784)];
add(new THREE.CylinderGeometry(1.25, 1.25, 0.06, 64), gold, 0, 0.03, 0); // plate
add(new THREE.CylinderGeometry(1, 1, 0.55, 64), choco, 0, 0.335, 0);
add(new THREE.TorusGeometry(1, 0.07, 12, 64), cream, 0, 0.61, 0).rotation.x = Math.PI / 2;
add(new THREE.CylinderGeometry(0.65, 0.65, 0.45, 64), pink, 0, 0.835, 0);
add(new THREE.TorusGeometry(0.65, 0.06, 12, 64), cream, 0, 1.06, 0).rotation.x = Math.PI / 2;
ring(10, 0.85, (x, z) => add(new THREE.SphereGeometry(0.09, 20, 14), berry, x, 0.68, z));

const tracks = [];
const times = Array.from({ length: 13 }, (_, i) => i / 3); // 4 s
ring(5, 0.38, (x, z, i) => {
  add(new THREE.CylinderGeometry(0.045, 0.045, 0.4, 16), candle[i % 3], x, 1.26, z);
  const f = add(new THREE.SphereGeometry(0.07, 16, 12), flame, x, 1.55, z);
  f.name = `flame${i}`;
  // Flicker: taller and shorter, back to the start after 4 s.
  tracks.push(new THREE.VectorKeyframeTrack(`${f.name}.scale`, times, times.flatMap((t) => [1, 1.7 + 0.35 * Math.sin((t * Math.PI * 2 * 3) / 4 + i * 1.3), 1])));
});
const turn = [0, 1, 2, 3, 4], y = new THREE.Vector3(0, 1, 0);
tracks.push(new THREE.QuaternionKeyframeTrack('cake.quaternion', turn, turn.flatMap((t) => new THREE.Quaternion().setFromAxisAngle(y, (t / 4) * Math.PI * 2).toArray())));

const root = new THREE.Scene().add(cake);
const glb = await new GLTFExporter().parseAsync(root, { binary: true, animations: [new THREE.AnimationClip('Party', 4, tracks)] });
const out = new URL('experiences/demo-3d/model.glb', import.meta.url);
writeFileSync(out, Buffer.from(glb));
console.log(`${(glb.byteLength / 1024).toFixed(0)} KB`);
