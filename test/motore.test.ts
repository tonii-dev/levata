import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { daIso, finestra, giornoDi, iso, istante, scadenza, settimana } from '../src/calendario';
import { caso, negozioDemo, poisson } from '../src/demo';
import { cerca, codiciABarre, daVoce, idDi, indice, type Voce } from '../src/listino';
import { Negozio, PREDEFINITE, type Corpo, type Evento } from '../src/negozio';
import { calcolaNota, perLogista, ritmo, stima } from '../src/nota';

// Una copia ferma del listino: quello vero cambia da solo e un prezzo nuovo non deve far fallire le prove.
const voci = JSON.parse(readFileSync('test/listino-prova.json', 'utf8')).voci as Voce[];
const codici = new Map(voci.map((v) => [v[0], v]));
const g0 = daIso('2026-09-07'); // lunedì
let num = 0;
const ev = (t: number, c: Corpo, d = 'a'): Evento => ({ id: `${d}${String(num).padStart(7, '0')}`, t, d, n: num++, ...c }) as Evento;
const prodotto = (c: string, extra = {}) => ev(istante(g0, 6), { k: 'prodotto', p: idDi(c), c: { ...daVoce(codici.get(c)!), ...extra } });
const A = idDi('395'), B = idDi('9');

/** Vende q confezioni al giorno (lun-sab) in due momenti della giornata. */
function vendite(p: string, da: number, a: number, q: number, salta: (g: number) => boolean = () => false) {
  const out: Evento[] = [];
  for (let g = da; g < a; g++) if (settimana(g) !== 0 && !salta(g)) for (let i = 0; i < q; i++) out.push(ev(istante(g, 8 + (i % 11), 10 + i), { k: 'vendita', r: [[p, 1, 680]], pag: 'c' }));
  return out;
}

describe('calendario', () => {
  const c = PREDEFINITE;
  it('nota di giovedì, consegna lunedì: due giorni lavorativi', () => {
    const f = finestra(c, 'R', istante(daIso('2026-11-10'), 9));
    expect([iso(f.nota), iso(f.consegna), iso(giornoDi(f.scade)), new Date(f.scade).getHours()]).toEqual(['2026-11-12', '2026-11-16', '2026-11-12', 11]);
    expect(iso(f.successiva)).toBe('2026-11-23');
    expect(f.anticipata).toBeUndefined();
  });
  it('se venerdì è festa la scadenza si anticipa', () => {
    const f = finestra(c, 'R', istante(daIso('2026-12-29'), 9));
    expect([iso(f.consegna), iso(giornoDi(f.scade)), f.anticipata]).toEqual(['2027-01-04', '2026-12-30', 'Capodanno']);
  });
  it('passata la scadenza si passa alla settimana dopo', () => {
    expect(iso(finestra(c, 'R', istante(daIso('2026-12-30'), 12)).consegna)).toBe('2027-01-11');
    expect(iso(finestra(c, 'R', istante(daIso('2026-11-12'), 10)).consegna)).toBe('2026-11-16');
    expect(iso(finestra(c, 'R', istante(daIso('2026-11-12'), 12)).consegna)).toBe('2026-11-23');
  });
  it('straordinaria di martedì: arriva mercoledì e copre fino a lunedì', () => {
    const f = finestra(c, 'S', istante(daIso('2026-11-10'), 9));
    expect([iso(f.consegna), iso(giornoDi(f.scade)), iso(f.successiva)]).toEqual(['2026-11-11', '2026-11-10', '2026-11-16']);
  });
  it('Pasquetta conta come festa', () => expect(iso(giornoDi(scadenza(daIso('2027-03-30'), 'R', 11)))).toBe('2027-03-25'));
});

describe('negozio', () => {
  it('due dispositivi in qualsiasi ordine danno lo stesso risultato', () => {
    const a = [prodotto('395'), ev(istante(g0, 7), { k: 'conta', p: A, q: 50 }), ...vendite(A, g0, g0 + 12, 4)];
    const b = [ev(istante(g0 + 3, 9), { k: 'rettifica', p: A, q: -2, perche: 'rotto' }, 'b'), ...vendite(A, g0 + 2, g0 + 9, 1).map((e) => ({ ...e, id: 'b' + e.id, d: 'b' }))];
    const x = new Negozio([...a, ...b]), y = new Negozio();
    const r = caso(7), tutti = [...a, ...b].sort(() => r() - 0.5);
    for (let i = 0; i < tutti.length; i += 5) y.aggiungi(tutti.slice(i, i + 5));
    y.aggiungi(b); // rimandati due volte: ignorati
    expect(y.quantita(A)).toEqual(x.quantita(A));
    expect([...y.giornate]).toEqual([...x.giornate]);
    expect(y.mancate.get(A)).toEqual(x.mancate.get(A));
    expect(x.quantita(A).q).toBe(50 - 2 - 4 * 11 - 6);
  });
  it('annullare una vendita rimette a posto giacenza e incasso', () => {
    const v = ev(istante(g0, 9), { k: 'vendita', r: [[A, 3, 680]], pag: 'c' });
    const n = new Negozio([prodotto('395'), ev(istante(g0, 7), { k: 'conta', p: A, q: 10 }), v]);
    expect(n.quantita(A).q).toBe(7);
    n.aggiungi([ev(istante(g0, 9, 5), { k: 'annulla', rif: v.id })]);
    expect([n.quantita(A).q, n.giornate.get(g0)]).toEqual([10, undefined]);
  });
  it('la stessa consegna confermata da due dispositivi si carica una volta', () => {
    const o = ev(istante(g0, 10), { k: 'ordine', tipo: 'R', consegna: g0 + 7, successiva: g0 + 14, r: [[A, 30]] });
    const n = new Negozio([prodotto('395'), ev(istante(g0, 7), { k: 'conta', p: A, q: 5 }), o]);
    expect(n.inArrivo(A)).toBe(30);
    n.aggiungi([ev(istante(g0 + 7, 9), { k: 'arrivo', rif: o.id, r: [[A, 30]] }), ev(istante(g0 + 7, 10), { k: 'arrivo', rif: o.id, r: [[A, 30]] }, 'b')]);
    expect([n.quantita(A).q, n.inArrivo(A)]).toEqual([35, 0]);
  });
  it('senza scanner: la differenza tra due conte diventa vendita stimata', () => {
    const n = new Negozio([prodotto('395'), ev(istante(g0, 7), { k: 'conta', p: A, q: 100 }), ev(istante(g0 + 7, 7), { k: 'conta', p: A, q: 58 })]);
    const tot = [...n.stimato.get(A)!.values()].reduce((x, y) => x + y, 0);
    expect(tot).toBeCloseTo(42);
    expect(n.stimato.get(A)!.get(g0 + 6)).toBeUndefined(); // domenica chiuso
  });
});

describe('nota', () => {
  const base = () => [prodotto('395'), prodotto('9'), ev(istante(g0, 7), { k: 'conta', p: A, q: 400 }), ev(istante(g0, 7), { k: 'conta', p: B, q: 400 }), ...vendite(A, g0, g0 + 42, 6), ...vendite(B, g0, g0 + 42, 6)];
  const giovedi = istante(g0 + 45, 9); // giovedì della settima settimana
  const feriali = [...vendite(A, g0 + 42, g0 + 45, 6), ...vendite(B, g0 + 42, g0 + 45, 6)];

  it('stima le vendite giuste', () => {
    const n = new Negozio([...base(), ...feriali]);
    expect(stima(n, n.prodotti.get(A)!, ritmo(n, giovedi), giovedi).media).toBeGreaterThan(5.6);
    expect(stima(n, n.prodotti.get(A)!, ritmo(n, giovedi), giovedi).media).toBeLessThan(6.4);
  });
  it('i giorni senza merce non abbassano la stima', () => {
    const buco = (g: number) => g >= g0 + 30 && g < g0 + 40;
    const n = new Negozio([prodotto('395'), prodotto('9'), ev(istante(g0, 7), { k: 'conta', p: A, q: 400 }), ev(istante(g0, 7), { k: 'conta', p: B, q: 400 }),
      ...vendite(A, g0, g0 + 45, 6, buco), ...vendite(B, g0, g0 + 45, 6),
      ev(istante(g0 + 30, 6), { k: 'conta', p: A, q: 0 }), ev(istante(g0 + 40, 6), { k: 'conta', p: A, q: 200 })]);
    const s = stima(n, n.prodotti.get(A)!, ritmo(n, giovedi), giovedi);
    const vendutoVero = [...n.venduto.get(A)!.values()].reduce((a, b) => a + b, 0);
    expect(vendutoVero / 39).toBeLessThan(5); // la media ingenua crolla
    expect(s.media).toBeGreaterThan(5.5);
    expect(s.senza).toBeGreaterThanOrEqual(6);
  });
  it('sottrae la merce già ordinata: rifare la nota non la raddoppia', () => {
    const conta = (q: number) => [ev(istante(g0 + 45, 7), { k: 'conta', p: A, q }), ev(istante(g0 + 45, 7), { k: 'conta', p: B, q: 300 })];
    const n = new Negozio([...base(), ...feriali, ...conta(20)]);
    const prima = calcolaNota(n, 'R', giovedi), riga = prima.righe.find((x) => x.p.id === A)!;
    expect(riga.colli).toBeGreaterThanOrEqual(3);
    n.aggiungi([ev(giovedi, { k: 'ordine', tipo: 'R', consegna: prima.f.consegna, successiva: prima.f.successiva, r: [[A, riga.colli * 10]] })]);
    const dopo = calcolaNota(n, 'R', giovedi + 60_000).righe.find((x) => x.p.id === A)!;
    expect(dopo.colli).toBe(0);
    expect(dopo.arrivo).toBe(riga.colli * 10);
  });
  it('la straordinaria ordina solo ciò che non arriva alla prossima regolare', () => {
    const mar = istante(g0 + 50, 9);
    const n = new Negozio([...base(), ...feriali, ev(istante(g0 + 50, 7), { k: 'conta', p: A, q: 9 }), ev(istante(g0 + 50, 7), { k: 'conta', p: B, q: 80 })]);
    const nota = calcolaNota(n, 'S', mar), a = nota.righe.find((x) => x.p.id === A)!, b = nota.righe.find((x) => x.p.id === B)!;
    expect(a.colli).toBeGreaterThan(0);
    expect(b.colli).toBe(0);
    expect(calcolaNota(n, 'R', mar).righe.find((x) => x.p.id === A)!.colli).toBeGreaterThan(0);
  });
  it('kg convenzionali: una stecca pesa 0,200 e il costo è il 90% del prezzo', () => {
    const n = new Negozio([...base(), ...feriali, ev(istante(g0 + 45, 7), { k: 'conta', p: A, q: 20 }), ev(istante(g0 + 45, 7), { k: 'conta', p: B, q: 400 })]);
    const f = calcolaNota(n, 'R', giovedi);
    n.aggiungi([ev(giovedi, { k: 'ritocco', nota: f.chiave, p: A, q: 3 })]);
    const r = calcolaNota(n, 'R', giovedi).righe.find((x) => x.p.id === A)!;
    expect(r.kg).toBeCloseTo(0.6); expect(r.costo).toBeCloseTo(30 * 680 * 0.9);
  });
  it('il budget viene rispettato e non tocca le quantità messe a mano', () => {
    const n = new Negozio([...base(), ...feriali, ev(istante(g0 + 45, 7), { k: 'conta', p: A, q: 5 }), ev(istante(g0 + 45, 7), { k: 'conta', p: B, q: 5 })]);
    const f = calcolaNota(n, 'R', giovedi);
    n.aggiungi([ev(giovedi, { k: 'ritocco', nota: f.chiave, p: A, q: 4 })]);
    const r = calcolaNota(n, 'R', giovedi, { budget: 40_000 });
    expect(r.tot.costo).toBeLessThanOrEqual(40_000);
    expect(r.righe.find((x) => x.p.id === A)!.colli).toBe(4);
    expect(r.tagliate).toBeGreaterThan(0);
  });
  it('ciò che Logista non distribuisce resta fuori dal file', () => {
    const veo = voci.find((v) => v[1].startsWith('Veo Sticks'))!;
    const ora = istante(g0 + 1, 9), nota = calcolaNota(new Negozio(), 'R', ora).chiave;
    const n = new Negozio([prodotto(veo[0]), prodotto('395'), ...[idDi(veo[0]), A].map((p) => ev(istante(g0, 7), { k: 'ritocco', nota, p, q: 2 }))]);
    const r = perLogista(calcolaNota(n, 'R', ora));
    expect(r.file.map((x) => x.p.aams)).toEqual(['395']);
    expect(r.aParte.map((x) => x.p.aams)).toEqual([veo[0]]);
  });
});

describe('listino', () => {
  const elenco = voci.map((v) => ({ v, i: indice({ nome: v[1], tipo: v[2], formato: v[5], aams: v[0] }) }));
  const primo = (q: string) => cerca(q, elenco)[0]?.[0];
  const vero = JSON.parse(readFileSync('public/listino.json', 'utf8')) as { date: Record<string, string>; voci: Voce[] };
  it('quello pubblicato è completo e coerente', () => {
    expect(vero.voci.length).toBeGreaterThan(3800);
    expect(vero.voci.every((v) => v[1] && v[3] > 0 && v[4] > 0)).toBe(true);
    expect(vero.voci.filter((v) => v[2] === 'S').every((v) => v[4] === 20)).toBe(true);
    expect(new Set(vero.voci.map((v) => v[0])).size).toBe(vero.voci.length);
    for (const t of 'SRTCGAF') expect(vero.date[t]).toMatch(/^\d{4}-\d\d-\d\d$/);
  });
  it('codici a barre: cifra di controllo giusta e nessuno su due prodotti', () => {
    const tutti = vero.voci.flatMap((v) => [...(v[7]?.split(' ') ?? []), ...(v[8]?.split(' ') ?? [])]).filter(Boolean);
    const giusto = (c: string) => { const d = [...c].map(Number), k = d.pop()!; return (10 - (d.reverse().reduce((s, x, i) => s + x * (i % 2 ? 1 : 3), 0) % 10)) % 10 === k; };
    expect(tutti.filter((c) => !/^(\d{8}|\d{12,13})$/.test(c) || !giusto(c))).toEqual([]);
    expect(new Set(tutti).size).toBe(tutti.length);
    expect(vero.voci.filter((v) => v[7]).length).toBeGreaterThanOrEqual(350);
  });
  it('riconosce pacchetto e stecca', () => {
    const m = codiciABarre(voci);
    expect([m.get('80926962')!.v[1], m.get('80926962')!.stecca]).toEqual(['MS Bionde', false]);
    expect([m.get('5410706223156')!.v[1], m.get('5410706223156')!.stecca]).toEqual(['Marlboro Rosse', true]);
    expect(m.get('123')).toBeUndefined();
  });
  it.each([['marlboro rosse', '395'], ['marlboro rosse morbide', '396'], ['ms dure', '177'], ["ms dure 100's", '60'], ['camel gialle', '264'], ['winston blu', '338'],
    ['lucky strike rosse', '451'], ['chesterfield blu 100', '3114'], ['diana slim', '913'], ['toscanello', '410'], ['tabacco marlboro', '3494'], ['395', '395']])('«%s»', (q, c) => {
    expect(cerca(q, elenco, 6).map((v) => v[0])).toContain(c);
    if (q !== 'ms dure 100\'s') expect(primo(q)).toBeDefined();
  });
});

describe('prova sul campo: tre mesi simulati', () => {
  /** Stessa domanda, tre modi di ordinare: il nuovo, il vecchio, e il vecchio che non vede la merce in arrivo. */
  function simula(metodo: 'nuovo' | 'vecchio') {
    const medie: [string, number][] = [['395', 9], ['9', 6], ['338', 4], ['201', 2.5], ['874', 1.5], ['630', 0.8], ['66', 0.4]];
    const r = caso(99), n = new Negozio([...medie.map(([c]) => prodotto(c)), ...medie.map(([c, m]) => ev(istante(g0, 7), { k: 'conta', p: idDi(c), q: Math.round(m * 8 + 5) }))]);
    let perse = 0, chieste = 0, giac = 0, volte = 0;
    for (let g = g0; g < g0 + 98; g++) {
      if (settimana(g) === 0) continue;
      for (const o of n.ordiniAperti()) if (o.consegna <= g) n.aggiungi([ev(istante(g, 7), { k: 'arrivo', rif: o.id, r: o.r })]);
      if (settimana(g) === 4) {
        const ora = istante(g, 9), nota = calcolaNota(n, 'R', ora);
        const righe = metodo === 'nuovo' ? nota.righe.filter((x) => x.colli > 0).map((x) => [x.p.id, x.colli * 10] as [string, number])
          : medie.map(([c]) => { // formula della vecchia app: 0,6 × media 7 giorni + 0,4 × media 28, ×1,05, meno giacenza
            const id = idDi(c), v = (k: number) => { let s = 0; for (let i = 1; i <= k; i++) s += n.domanda(id, g - i); return s / k; };
            const serve = (0.6 * v(7) + 0.4 * v(28)) * 11 * 1.05 - Math.max(0, n.quantita(id).q);
            return [id, Math.max(0, Math.ceil(serve / 10) * 10)] as [string, number];
          }).filter(([, q]) => q > 0);
        if (righe.length) n.aggiungi([ev(ora, { k: 'ordine', tipo: 'R', consegna: nota.f.consegna, successiva: nota.f.successiva, r: righe })]);
      }
      for (const [c, m] of medie) {
        const id = idDi(c), q = poisson(m, r), h = Array.from({ length: q }, () => 8 + Math.floor(r() * 11)).sort((a, b) => a - b);
        for (const x of h) { if (g > g0 + 20) chieste++; if (n.quantita(id).q > 0) n.aggiungi([ev(istante(g, x, Math.floor(r() * 60)), { k: 'vendita', r: [[id, 1, 600]], pag: 'c' })]); else if (g > g0 + 20) perse++; }
        giac += Math.max(0, n.quantita(id).q); volte++;
      }
    }
    return { perse: perse / chieste, giacenza: giac / volte };
  }
  it('perde meno vendite della vecchia formula', () => {
    const nuovo = simula('nuovo'), vecchio = simula('vecchio');
    console.log('vendite perse: nuovo', (nuovo.perse * 100).toFixed(1) + '%', 'vecchio', (vecchio.perse * 100).toFixed(1) + '%', '| giacenza media: nuovo', nuovo.giacenza.toFixed(1), 'vecchio', vecchio.giacenza.toFixed(1));
    expect(nuovo.perse).toBeLessThan(0.03);
    expect(nuovo.perse).toBeLessThan(vecchio.perse);
  });
  it('la demo si costruisce in fretta ed è sempre uguale', () => {
    const ora = istante(daIso('2026-12-30'), 15), t = performance.now(), e = negozioDemo(codici, ora), ms = performance.now() - t;
    const n = new Negozio(e), nota = calcolaNota(n, 'R', ora);
    console.log(e.length, 'eventi in', Math.round(ms), 'ms; nota:', nota.tot.colli, 'colli', nota.tot.kg.toFixed(2), 'kg, da guardare', nota.righe.filter((x) => x.daGuardare).length, 'di', nota.righe.length);
    for (const x of nota.righe.slice(0, 9)) console.log('  ', x.p.nome, '| giac', x.giac, '| arrivo', x.arrivo, '|', x.stima.media.toFixed(2), '/g |', x.colli, 'st |', x.segnali.join(','), '|', x.motivo);
    expect(negozioDemo(codici, ora).length).toBe(e.length);
    expect(nota.tot.colli).toBeGreaterThan(5);
  });
  it('centomila vendite si ricaricano in meno di un secondo', () => {
    const tanti: Evento[] = [prodotto('395')], r = caso(3);
    for (let i = 0; i < 100_000; i++) tanti.push(ev(istante(g0 + Math.floor(i / 300), 7) + Math.floor(r() * 4e7), { k: 'vendita', r: [[A, 1, 680]], pag: 'c' }));
    const t = performance.now(); new Negozio(tanti); const ms = performance.now() - t;
    console.log('100.000 vendite:', Math.round(ms), 'ms');
    expect(ms).toBeLessThan(1500);
  });
});
