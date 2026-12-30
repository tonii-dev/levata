// Dove va il tempo quando si costruisce la demo: node --cpu-prof non serve, bastano i totali.
import { readFileSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import { createServer } from 'vite';
const v = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const { negozioDemo } = await v.ssrLoadModule('/src/demo.ts');
const { daIso, istante } = await v.ssrLoadModule('/src/calendario.ts');
const voci = new Map(JSON.parse(readFileSync('public/listino.json', 'utf8')).voci.map((x) => [x[0], x]));
const s = new Session(); s.connect();
await s.post('Profiler.enable'); await s.post('Profiler.start');
const t = performance.now(); negozioDemo(voci, istante(daIso('2026-12-30'), 15)); console.log('demo', Math.round(performance.now() - t), 'ms');
const { profile } = await s.post('Profiler.stop');
const tempo = {}, passo = (profile.endTime - profile.startTime) / profile.samples.length, nodi = new Map(profile.nodes.map((n) => [n.id, n]));
for (const id of profile.samples) { const n = nodi.get(id), k = n.callFrame.functionName + ' ' + n.callFrame.url.split('/').pop() + ':' + n.callFrame.lineNumber; tempo[k] = (tempo[k] ?? 0) + passo / 1000; }
console.log(Object.entries(tempo).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, x]) => `${Math.round(x)} ms  ${k}`).join('\n'));
await v.close();
