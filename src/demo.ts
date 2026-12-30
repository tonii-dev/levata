/** Un negozio inventato con tre mesi di vendite, sempre uguale: serve alla demo e alle prove. Nessun dato reale. */
import { finestra, giornoDi, istante, settimana } from './calendario';
import { daVoce, idDi, type Voce } from './listino';
import { Negozio, PREDEFINITE, type Corpo, type Evento } from './negozio';
import { calcolaNota } from './nota';

export function caso(seme: number) {
  let s = seme >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function poisson(media: number, r: () => number) {
  if (media <= 0) return 0;
  const l = Math.exp(-media); let k = 0, p = 1;
  do { k++; p *= r(); } while (p > l && k < 200);
  return k - 1;
}

/** codice AAMS → confezioni vendute in un giorno medio */
const VENDE: [string, number][] = [
  ['395', 9.5], ['9', 8], ['338', 7], ['91', 4.2], ['201', 4.6], ['96', 3.4], ['3906', 3.1], ['3907', 2.6], ['618', 1.8], ['396', 2.2], ['478', 3.9], ['264', 2.8],
  ['632', 1.4], ['2602', 3.6], ['2603', 1.7], ['2694', 1.2], ['874', 2.1], ['997', 1.9], ['376', 0.7], ['630', 1.6], ['233', 1.1], ['177', 2.3], ['60', 0.6],
  ['993', 1.2], ['451', 1.9], ['867', 0.8], ['2652', 2.4], ['2860', 1.5], ['2654', 0.7], ['2982', 1.3], ['2981', 0.9], ['3015', 0.5], ['293', 0.8], ['2286', 0.9],
  ['3184', 0.6], ['1635', 0.4], ['66', 0.5], ['2658', 1.1], ['2616', 0.6], ['1733', 0.9], ['21419', 1], ['600', 0.4], ['1942', 0.3], ['20146', 4.4], ['20152', 2.7],
  ['20659', 2.2], ['20151', 1.4], ['20155', 1.1], ['21108', 1.2], ['21109', 0.9], ['20787', 0.7], ['20205', 0.8], ['3494', 1.1], ['3495', 0.9], ['3460', 0.7], ['3658', 0.6],
  ['3486', 0.5], ['410', 1.3], ['400', 0.6], ['88', 0.4], ['416', 0.3], ['2967', 0.3],
];
const SETT = [0, 0.95, 0.92, 0.9, 1, 1.15, 1.25];
const ORE: [number, number][] = [[7, 12], [8, 14], [9, 9], [10, 8], [11, 8], [12, 9], [13, 5], [14, 3], [15, 4], [16, 7], [17, 10], [18, 12], [19, 8]];

export function negozioDemo(voci: Map<string, Voce>, ora: number, giorni = 91): Evento[] {
  const r = caso(20261230), n = new Negozio(), oggi = giornoDi(ora), da = oggi - giorni, eventi: Evento[] = [];
  let num = 0;
  const metti = (t: number, c: Corpo) => { const e = { id: `demo-${String(num).padStart(6, '0')}`, t, d: 'demo', n: num++, ...c } as Evento; eventi.push(e); n.aggiungi([e]); return e; };
  const scegliOra = () => { let x = r() * ORE.reduce((a, [, w]) => a + w, 0); for (const [h, w] of ORE) if ((x -= w) <= 0) return h; return 18; };

  const t0 = istante(da, 6, 30), prod = VENDE.filter(([c]) => voci.has(c));
  metti(t0, { k: 'impostazioni', c: { ...PREDEFINITE, nome: 'Tabacchi Demo', pronto: true } });
  prod.forEach(([c], i) => metti(t0 + i, { k: 'prodotto', p: idDi(c), c: { ...daVoce(voci.get(c)!), barcode: [`2900000${String(i).padStart(3, '0')}00`] } }));
  metti(t0 + 80, { k: 'prodotto', p: 'x-accendino', c: { nome: 'Accendino Clipper', tipo: 'X', prezzo: 150, costo: 70, barcode: ['290000090000'], collo: 1, attivo: true } });
  metti(t0 + 81, { k: 'prodotto', p: 'x-cartine', c: { nome: 'Cartine lunghe', tipo: 'X', prezzo: 120, costo: 55, barcode: ['290000090100'], collo: 1, attivo: true } });
  metti(t0 + 82, { k: 'prodotto', p: 'x-filtri', c: { nome: 'Filtri slim', tipo: 'X', prezzo: 130, costo: 60, barcode: ['290000090200'], collo: 1, attivo: true } });
  prod.forEach(([c, m], i) => metti(t0 + 100 + i, { k: 'conta', p: idDi(c), q: Math.round(m * 9 + 6 + r() * 6) }));

  for (let g = da; g <= oggi; g++) {
    if (SETT[settimana(g)] === 0) continue;
    const scarica = () => { for (const o of n.ordiniAperti()) if (o.consegna <= g) metti(istante(g, 9), { k: 'arrivo', rif: o.id, r: o.r }); };
    const acquisti: [number, string, number][] = [];
    prod.forEach(([c, m], i) => {
      let media = m * SETT[settimana(g)]!;
      if (c === '21108') media *= 0.7 + (0.9 * (g - da)) / giorni; // una novità che cresce
      if (c === '630') media *= 1.3 - (0.7 * (g - da)) / giorni; // una che cala
      for (let k = poisson(media * 0.86, r); k > 0; k--) acquisti.push([istante(g, scegliOra(), Math.floor(r() * 60)) + i, c, r() < 0.12 ? 2 : 1]);
    });
    for (const x of ['x-accendino', 'x-cartine', 'x-filtri']) for (let k = poisson(3, r); k > 0; k--) acquisti.push([istante(g, scegliOra(), Math.floor(r() * 60)), x, 1]);
    acquisti.sort((a, b) => a[0] - b[0]);
    const notaR = finestra(n.imp, 'R', istante(g, 10)).nota === g, notaS = !notaR && settimana(g) === n.imp.notaS && r() < 0.35;
    let fatta = false, scaricata = false;
    for (const [t, c, q] of acquisti) {
      if (t >= ora) break;
      if (!scaricata && t > istante(g, 9)) { scaricata = true; scarica(); }
      if (!fatta && (notaR || notaS) && t > istante(g, 10)) {
        fatta = true;
        const nota = calcolaNota(n, notaR ? 'R' : 'S', istante(g, 10));
        // Il negoziante della demo ogni tanto sbaglia: è il bello delle storie vere.
        const righe = nota.righe.filter((x) => x.colli > 0 && r() > 0.03).map((x) => [x.p.id, x.colli * x.p.collo] as [string, number]);
        if (righe.length && nota.f.nota === g) metti(istante(g, 10), { k: 'ordine', tipo: nota.f.tipo, consegna: nota.f.consegna, successiva: nota.f.successiva, r: righe });
      }
      const id = c.startsWith('x-') ? c : idDi(c), p = n.prodotti.get(id)!;
      if (p.tipo !== 'X') { const s = n.quantita(id).q; if (s < q) continue; }
      metti(t, { k: 'vendita', r: [[id, q, p.prezzo]], pag: r() < 0.62 ? 'c' : 'e' });
    }
  }
  // Due sbagli da raddrizzare, così la demo mostra anche questi casi.
  const sbaglia = n.prodotti.get(idDi('2658'));
  if (sbaglia) metti(ora - 3_600_000, { k: 'rettifica', p: sbaglia.id, q: -n.quantita(sbaglia.id).q - 3, perche: 'errore' });
  return eventi;
}

export const prossimaNota = (n: Negozio, ora: number) => {
  const a = finestra(n.imp, 'R', ora), b = finestra(n.imp, 'S', ora);
  return b.scade < a.scade ? b : a;
};
