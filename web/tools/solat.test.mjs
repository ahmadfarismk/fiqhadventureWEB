// node tools/solat.test.mjs        the order of a solat, and the shape of the postures on the real skinned mesh (no browser)
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Avatar } from '../src/avatar/avatar.js';
import { urutan, DUDUK_AKHIR_2, TURUN } from '../src/avatar/pose-solat.js';
import { SAF } from '../src/world/anchors.js';
import { LESSONS } from '../src/data/ibadah/kelas.js';
const rukun = LESSONS.find((l) => l.id === 'd2_kelas_solat_fardhu').rukun;

// ---- the order
const has = (s, a) => s.anim === 'solat_' + a;
for (const [rakaat, subuh] of [[2, true], [2, false], [3, false], [4, false]]) {
  const u = urutan(rakaat, { subuh, rukun, awal: 'awal', qunut: 'qunut' });
  for (let r = 1; r <= rakaat; r++) {
    const R = u.filter((s, i) => s.r === r && i > 0), names = R.map((s) => s.anim.slice(6));
    assert.equal(names.filter((n) => n === 'sujud').length, 2, 'two sujud per rakaat');
    assert.equal(names.filter((n) => n === 'rukuk').length, 1);
    assert.ok(names.indexOf('rukuk') < names.indexOf('iktidal') && names.indexOf('iktidal') < names.indexOf('sujud'));
    assert.ok(names.slice(names.indexOf('sujud') + 1, names.lastIndexOf('sujud')).includes('duduk'), 'sit between the sujud');
    assert.equal(R.some((s) => s.label === 'awal'), r === 2 && rakaat > 2, 'tahiyat awal only after rakaat 2 of 3 or 4');
    assert.equal(names.some((n) => n.startsWith('salam')), r === rakaat);
    assert.equal(R.find((s) => has(s, 'iktidal')).label === 'qunut', subuh && r === 2);
    const sec = R.reduce((t, s) => t + s.sec, 0); assert.ok(sec > 10 && sec < (r === rakaat ? 25 : 20), `rakaat ${r}: ${sec.toFixed(1)} s`);
  }
  assert.deepEqual(u.filter((s) => s.label).slice(0, 4).map((s) => s.label), rukun.slice(1, 5), 'opens in the order of the book: berdiri, takbiratul ihram, Al-Fatihah, rukuk'); assert.ok(has(u[1], 'takbir'));
  const end = u.slice(-2).map((s) => s.anim), j = rakaat === 2 ? DUDUK_AKHIR_2 : 't';
  assert.deepEqual(end, ['solat_salam_kanan_' + j, 'solat_salam_kiri_' + j], 'salam right first, then left');
  assert.equal(u.at(-2).label, rukun[11]); assert.deepEqual(u.filter((s) => s.label === rukun[8]).length, 1);
  for (const s of u) if (s.label) assert.ok(s.sec - s.blend * 1.3 >= 1, `held still at least 1 s: ${s.anim} ${s.sec}`);
  console.log(rakaat, 'rakaat', subuh ? '(Subuh)' : '', u.length, 'steps', u.reduce((t, s) => t + s.sec, 0).toFixed(1), 's');
}

// ---- the shapes
const V = new THREE.Vector3();
export function pose(look, anim) {
  const a = new Avatar(look); a.snap = true; a.play(anim); for (let i = 0; i < 30; i++) a.update(0.05);
  a.root.updateMatrixWorld(true); a.mesh.skeleton.update();
  const g = a.mesh.geometry, si = g.attributes.skinIndex, bones = a.mesh.skeleton.bones, name = new Map(Object.entries(a.b).map(([n, o]) => [o, n])), low = {};
  for (let i = 0; i < g.attributes.position.count; i++) {
    a.mesh.getVertexPosition(i, V); const y = V.applyMatrix4(a.mesh.matrixWorld).y, n = name.get(bones[si.getX(i)]);
    if (!(n in low) || y < low[n]) low[n] = y;
  }
  const at = (n, x = 0, y = 0, z = 0) => a.b[n].localToWorld(new THREE.Vector3(x, y, z));
  const min = (...n) => Math.min(...n.map((k) => low[k] ?? 9));
  return { a, low, at, min, tapak: (s) => min('hand_' + s, 'fa_' + s, 'fa2_' + s, 'fm_' + s, 'fm2_' + s, 'fb_' + s, 'fb2_' + s, 'th_' + s), lutut: (s) => min('knee_' + s, 'shin_' + s), kaki: (s) => min('foot_' + s) };
}
const LOOKS = { boy: { gender: 'L', age: 'kanak', solat: true, headwear: 'songkok' }, girl: { gender: 'P', age: 'kanak', solat: true }, imam: { gender: 'L', age: 'dewasa', solat: true, headwear: 'kopiah' }, makcik: { gender: 'P', age: 'dewasa', solat: true } };
const cm = (v) => +(v * 100).toFixed(1);
for (const [who, look] of Object.entries(LOOKS)) {
  const p = pose(look, TURUN[2]), s = p.a.scale;
  const head = p.at('head', 0, 0.18, 0), dahi = p.at('head', 0, 0.285, 0.17), hidung = p.at('head', 0, 0.144, 0.21), pinggul = p.at('body');
  const tujuh = { dahi: dahi.y, tapakKanan: p.tapak('r'), tapakKiri: p.tapak('l'), lututKanan: p.lutut('r'), lututKiri: p.lutut('l'), jariKakiKanan: p.kaki('r'), jariKakiKiri: p.kaki('l') };
  const siku = Math.min(p.at('fore_r').y, p.at('fore_l').y);
  console.log(who, 'sujud cm', Object.fromEntries(Object.entries(tujuh).map(([k, v]) => [k, cm(v)])), { hidung: cm(hidung.y), hips: cm(pinggul.y), headCentre: cm(head.y), elbows: cm(siku), lowestHead: cm(p.min('head')), elbowX: cm(Math.abs(p.at('fore_r').x)), dahiZ: cm(dahi.z) });
  for (const [k, v] of Object.entries(tujuh)) assert.ok(Math.abs(v) <= 0.03 * s, `${who}: ${k} ${cm(v)} cm from the floor`);
  assert.ok(hidung.y < 0.03 * s, `${who}: nose`);
  assert.ok(pinggul.y > head.y + 0.04, `${who}: hips above the head`);
  assert.ok(siku > 0.05, `${who}: forearms off the floor`);
  assert.ok(p.min('head') > -0.03, `${who}: nothing on the head sinks`);
  assert.ok(dahi.z > 0.3, `${who}: head is forward, towards the kiblat`);
}
// salam: right side (-x) first
assert.ok(pose(LOOKS.boy, 'solat_salam_kanan_t').at('head', 0, 0.15, 0.2).x < -0.1, 'first salam turns to the right');
assert.ok(pose(LOOKS.boy, 'solat_salam_kiri_t').at('head', 0, 0.15, 0.2).x > 0.1);
// rukuk: back level, palms at the knees
for (const who of ['boy', 'girl']) {
  const p = pose(LOOKS[who], 'solat_rukuk'), hip = p.at('torso'), neck = p.at('torso', 0, 0.38, 0), slope = Math.atan2(neck.y - hip.y, neck.z - hip.z) * 180 / Math.PI, d = p.at('hand_r', 0, -0.056, 0).distanceTo(p.at('shin_r'));
  console.log(who, 'rukuk: back', slope.toFixed(1), 'deg from level; palm to knee joint', cm(d), 'cm');
  assert.ok(Math.abs(slope) < 8, 'back level'); assert.ok(d < 0.18, 'palms on the knees');
}
// the saf: shoulder to shoulder and straight, and nobody's body reaches into the next place
for (const [tempat, S] of Object.entries(SAF)) for (const [siapa, L] of Object.entries(S)) {
  L.xs.slice(1).forEach((x, i) => assert.ok(x - L.xs[i] >= 1 && x - L.xs[i] <= 1.21, `${tempat} ${siapa}: places 1.0-1.2 m apart`));
  L.rows.slice(1).forEach((z, i) => assert.ok(z - L.rows[i] >= 2, `${tempat} ${siapa}: rows at least 2 m apart`));
}
const gap = Math.min(...Object.values(SAF).flatMap((S) => Object.values(S).flatMap((L) => L.xs.slice(1).map((x, i) => x - L.xs[i]))));
for (const [who, look] of Object.entries(LOOKS).slice(0, 2)) for (const anim of ['takbir', 'qiyam', 'rukuk', 'sujud', 'duduk', 'akhir_t']) {   // the saf is all children (the imam stands alone)
  const p = pose(look, 'solat_' + anim); let lebar = 0;
  for (let i = 0; i < p.a.mesh.geometry.attributes.position.count; i++) { p.a.mesh.getVertexPosition(i, V); lebar = Math.max(lebar, Math.abs(V.applyMatrix4(p.a.mesh.matrixWorld).x)); }
  assert.ok(lebar * 2 < gap, `${who} ${anim}: ${cm(lebar * 2)} cm wide, places ${cm(gap)} cm apart`);
}
console.log('solat.test: ok');
