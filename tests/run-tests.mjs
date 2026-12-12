// Fractal Growth Lab: Node tests for the tree model and the species schema.
// Usage: node tests/run-tests.mjs
// It loads only the src/core scripts listed in index.html, in that order, so no browser or GPU is needed.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const CORE = [...html.matchAll(/<script src="(src\/core\/[^"]+)"/g)].map(m => m[1]);
const ctx = {};
vm.createContext(ctx);
// one script per file, as the browser runs them, so errors name the real file and line
CORE.forEach(f => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f }));
ctx.api = vm.runInContext('({build,resolve,toEngine,grow,graft,blend,mutate,SPECIES,MODULES,LEAD_MIN})', ctx);
const { build, resolve, toEngine, graft, blend, mutate, SPECIES, MODULES, LEAD_MIN } = ctx.api;

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  if (ok) pass++; else { fail++; console.log('FAIL', name, detail); }
};
const grown = (R, seed = 7, colour = 'bark') => build(toEngine(R, seed, colour));
const sig = M => [M.nodes.length, M.segs.length, M.fol.length, M.top.toFixed(3), M.R.toFixed(3)].join('/');
const finite = M => M.segs.every(s => s.a.concat(s.b).every(Number.isFinite)) && M.fol.every(f => f.b.concat(f.t).every(Number.isFinite));

// 1. Every built-in species resolves cleanly; natural ones give no advice.
for (const sp of SPECIES) {
  const r = resolve(sp);
  check(`${sp.id}: no errors`, r.errors.length === 0, r.errors.join('; '));
  if (['conifer', 'broadleaf', 'shrub', 'herb'].includes(sp.class))
    check(`${sp.id}: no warnings`, r.warnings.length === 0, r.warnings.map(w => w.msg).join('; '));
}

// 2. Regression: these five grew exactly like this before the schema existed (seed 7, 2026-12-10).
const GOLDEN = {
  pine: '347/618/7309/47.401/43.967',
  white: '654/1526/34074/62.941/43.630',
  maple: '676/965/1988/55.383/44.289',
  noisy: '1959/2248/3228/106.440/78.711',
  fractal: '4095/4418/8192/90.425/63.967',
};
for (const [id, want] of Object.entries(GOLDEN)) {
  const sp = SPECIES.find(s => s.id === id);
  const got = sig(grown(resolve(sp).R, 7, (sp.view && sp.view.colour) || 'bark'));
  check(`${id}: same tree as before`, got === want, `got ${got}, want ${want}`);
}

// 3. Determinism: the same spec and seed give the same tree twice.
{
  const R = resolve(SPECIES[0]).R;
  check('deterministic', sig(grown(R)) === sig(grown(R)));
}

// 4. Strictness: each malformed spec gives exactly one error.
const strict = [
  ['needle field on a leaf tree', { class: 'broadleaf', foliage: { years: 3 } }],
  ['unknown module', { class: 'conifer', roots: { depth: 2 } }],
  ['outside the hard range', { class: 'conifer', form: { depth: 40 } }],
  ['wrong type', { class: 'conifer', form: { kids: 'two' } }],
  ['unknown kind', { class: 'conifer', bark: { kind: 'chrome' } }],
];
for (const [name, spec] of strict) {
  const n = resolve(spec).errors.length;
  check(`strict: ${name}`, n === 1, `${n} errors`);
}

// 5. Many children per fork: the leader keeps at least LEAD_MIN of the radius, and the tree keeps growing.
for (const kids of [2, 3, 4, 5, 6, 8]) {
  const r = resolve({ class: 'experimental', form: { kids } });
  const M = grown(r.R);
  check(`kids ${kids}: leader keeps ${LEAD_MIN}`, M.leadR >= LEAD_MIN - 1e-9, `leadR ${M.leadR.toFixed(3)}`);
  if (kids >= 4) {
    check(`kids ${kids}: grows past the trunk`, M.nodes.length > 200 && M.top - M.gy > 40, `${M.nodes.length} nodes, ${(M.top - M.gy).toFixed(0)} cm`);
    check(`kids ${kids}: capped side ratio is advised`, r.warnings.some(w => w.path === 'form.radSide'));
  }
}

// 6. Crossbreeding: every ordered pair x graft, blend (t 0.2/0.5/0.8) and mutate (2 seeds) gives a valid, finite tree.
{
  const mods = Object.keys(MODULES);
  let children = 0;
  for (const a of SPECIES) for (const b of SPECIES) {
    if (a === b) continue;
    const A = Object.assign(resolve(a).R, { id: a.id }), B = Object.assign(resolve(b).R, { id: b.id });
    const pick = Object.fromEntries(mods.map((m, i) => [m, i % 2 ? 'B' : 'A']));
    const kids = [graft(A, B, pick, { id: 'x', name: 'x' }),
      ...[0.2, 0.5, 0.8].map(t => blend(A, B, t, 3, { id: 'x', name: 'x' })),
      ...[1, 2].map(seed => mutate(A, 0.6, seed, { id: 'x', name: 'x' }))];
    for (const ch of kids) {
      children++;
      const r = resolve(ch);
      if (r.errors.length) { check(`child of ${a.id} x ${b.id}`, false, r.errors.join('; ')); continue; }
      const M = grown(r.R);
      check(`child of ${a.id} x ${b.id}: finite`, finite(M));
      check(`child of ${a.id} x ${b.id}: under the node cap`, M.nodes.length <= 24000);
    }
  }
  console.log(`${children} bred children grown`);
}

// 7. The mini-tree measure (Horton–Strahler): the exact fractal's primary branch is an exact copy of the whole tree.
// Primary branches: side branches that leave the main axis, lowest first. Dead stubs don't count.
const primaries = M => M.nodes.filter(n => !n.main && !n.stub && n.parent >= 0 && M.nodes[n.parent].main)
  .sort((a, b) => a.gen - b.gen || a.p0[1] - b.p0[1]);
// Bifurcation ratio Rb and length ratio RL per Strahler order, plus the spread of fork angles and tip depths, for the subtree at root.
function stats(M, root) {
  const ids = [], st = [root]; while (st.length) { const i = st.pop(); ids.push(i); M.nodes[i].kids.forEach(k => st.push(k)); }
  const cnt = {}, lenO = {}, angs = [], tips = [], g0 = M.nodes[root].gen;
  ids.forEach(i => { const nd = M.nodes[i], o = nd.ord;
    if (i === root || M.nodes[nd.parent].ord !== o) cnt[o] = (cnt[o] || 0) + 1;      // a new stream starts here
    lenO[o] = (lenO[o] || 0) + nd.len;
    if (i !== root && !nd.lead) angs.push(nd.ang);
    if (nd.tip) tips.push(nd.gen - g0); });
  const os = Object.keys(cnt).map(Number).sort((a, b) => a - b), mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1), sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(v => (v - m) ** 2))); };
  const slope = (xs, ys) => { const mx = mean(xs), my = mean(ys); let u = 0, v = 0; xs.forEach((x, i) => { u += (x - mx) * (ys[i] - my); v += (x - mx) ** 2; }); return v ? u / v : 0; };
  return { Om: os.length,
    Rb: Math.exp(-slope(os, os.map(o => Math.log(cnt[o])))),
    RL: Math.exp(slope(os, os.map(o => Math.log(lenO[o] / cnt[o])))),
    angS: sd(angs), tipS: sd(tips) };
}
{
  const sp = SPECIES.find(s => s.id === 'fractal');
  const M = grown(resolve(sp).R, 7, 'gen');
  const w = stats(M, 0), c = stats(M, primaries(M)[1].id);
  check('fractal: branch has at least two orders', c.Om >= 2, `${c.Om} orders`);
  check('fractal: branch ratios match the whole tree', Math.abs(w.Rb - c.Rb) < 1e-9 && Math.abs(w.RL - c.RL) < 1e-9,
    `Rb ${w.Rb} vs ${c.Rb}, RL ${w.RL} vs ${c.RL}`);
  check('fractal: zero spread in fork angles and tip depths', w.angS < 1e-6 && c.angS < 1e-6 && w.tipS < 1e-9 && c.tipS < 1e-9,
    `angS ${w.angS}/${c.angS}, tipS ${w.tipS}/${c.tipS}`);
}

// 8. Self-pruning: the wild pine has a bare lower trunk with stubs, and no foliage on stubs.
{
  const sp = SPECIES.find(s => s.id === 'wildpine');
  for (const seed of [7, 11, 23]) {
    const M = grown(resolve(sp).R, seed);
    const H = M.top - M.gy, low = Math.min(...M.fol.map(f => f.b[1])) / H;
    check(`wild pine seed ${seed}: crown starts above 25% of the height`, low > 0.25, `crown from ${low.toFixed(2)}`);
    check(`wild pine seed ${seed}: has pruned stubs`, M.pruned > 0);
    const stubIds = new Set(M.nodes.filter(n => n.stub).map(n => n.id));
    check(`wild pine seed ${seed}: stubs carry no foliage`, !M.fol.some(f => stubIds.has(f.id)));
  }
  const off = grown(resolve({ class: 'conifer' }).R);
  check('prune 0: no stubs', off.pruned === 0);
}

// 9. Every bark kind is a valid variant for a broadleaf tree.
for (const kind of Object.keys(MODULES.bark.kinds)) {
  const r = resolve({ class: 'broadleaf', bark: { kind } });
  check(`bark ${kind}: resolves`, r.errors.length === 0, r.errors.join('; '));
}

// 10. The foliage cap holds exactly, even when the node that crosses it adds many cards.
{
  const M = grown(resolve({ class: 'experimental', form: { depth: 10, kids: 3, minR: 0.02 }, foliage: { kind: 'mixed', years: 5, fascicle: 5, density: 20, perTip: 16 } }).R);
  check('dense foliage: capped at 160000 cards', M.fol.length === 160000, `got ${M.fol.length}`);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
