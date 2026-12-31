import { describe, expect, it } from 'vitest';
import { daIso, istante, settimana } from '../src/calendario';
import { Negozio, type Corpo, type Evento, type Ordine } from '../src/negozio';
import { calcolaNota, decisi, type Opzioni } from '../src/nota';

const g0 = daIso('2027-02-01'); // lunedì
let num = 0;
const ev = (t: number, c: Corpo, d = 'a'): Evento => ({ id: `${d}${String(num).padStart(6, '0')}`, t, d, n: num++, ...c }) as Evento;
const prodotto = (p: string, extra = {}) => ev(istante(g0 - 60, 6), { k: 'prodotto', p, c: { nome: p, aams: p.slice(1), tipo: 'S', prezzo: 600, peso: 20, collo: 10, formato: '20', barcode: [], attivo: true, logista: true, ...extra } });
const conta = (t: number, p: string, q: number) => ev(t, { k: 'conta', p, q });
const vende = (t: number, p: string, q = 1) => ev(t, { k: 'vendita', r: [[p, q, 600]], pag: 'c' });
/** Un mese di vendite tranquille, poi una conta con la quantità voluta. */
const storia = (p: string, alGiorno: number, resta: number, fino: number) => {
  const e = [prodotto(p), conta(istante(g0 - 35, 6), p, 2000)];
  for (let g = g0 - 35; g < fino; g++) if (settimana(g) !== 0) for (let i = 0; i < alGiorno; i++) e.push(vende(istante(g, 8 + (i % 11), i), p));
  return [...e, conta(istante(fino, 7), p, resta)];
};

describe('dopo l’invio la nota non si ripropone', () => {
  const ora = istante(g0 + 2, 10); // mercoledì
  const manda = (n: Negozio, opz: Opzioni = {}) => {
    const x = calcolaNota(n, 'R', ora + 100, opz), r = x.righe.filter((y) => y.colli > 0).map((y) => [y.p.id, y.colli * y.p.collo] as [string, number]);
    const e = ev(ora + 200, { k: 'ordine', tipo: 'R', consegna: x.f.consegna, successiva: x.f.successiva, r, decisi: decisi(x, opz) });
    n.aggiungi([e]);
    return { e, x, dopo: calcolaNota(n, 'R', ora + 300) };
  };
  it('prima nota, tutta scritta a mano', () => {
    const n = new Negozio([prodotto('a1'), prodotto('a2')]), k = calcolaNota(n, 'R', ora).chiave;
    n.aggiungi([ev(ora, { k: 'ritocco', nota: k, p: 'a1', q: 5 }), ev(ora + 1, { k: 'ritocco', nota: k, p: 'a2', q: 3 })]);
    const { x, dopo } = manda(n);
    expect([x.tot.colli, dopo.tot.colli, dopo.righe[0]!.arrivo + dopo.righe[1]!.arrivo]).toEqual([8, 0, 80]);
  });
  it('vale anche se avevi ordinato meno del consigliato, o niente', () => {
    const n = new Negozio([...storia('a1', 6, 5, g0 + 2), ...storia('a2', 6, 5, g0 + 2)]), prima = calcolaNota(n, 'R', ora);
    expect(prima.righe.every((x) => x.consiglio >= 3)).toBe(true);
    n.aggiungi([ev(ora, { k: 'ritocco', nota: prima.chiave, p: 'a1', q: 1 }), ev(ora + 1, { k: 'ritocco', nota: prima.chiave, p: 'a2', q: 0 })]);
    expect(manda(n).dopo.tot.colli).toBe(0);
  });
  it('vale anche per le stecche tolte dal tetto di spesa o dalla settimana fiacca', () => {
    for (const opz of [{ budget: 20_000 }, { fattore: 0.75 }]) {
      const n = new Negozio([...storia('a1', 6, 5, g0 + 2), ...storia('a2', 6, 5, g0 + 2)]), { x, dopo } = manda(n, opz);
      expect(x.tot.colli).toBeGreaterThan(0);
      expect(dopo.tot.colli).toBe(0);
    }
  });
  it('un’aggiunta scritta dopo l’invio resta, e riaprire la nota riporta le quantità di prima', () => {
    const n = new Negozio([prodotto('a1')]), k = calcolaNota(n, 'R', ora).chiave;
    n.aggiungi([ev(ora, { k: 'ritocco', nota: k, p: 'a1', q: 5 })]);
    const { e } = manda(n);
    n.aggiungi([ev(ora + 400, { k: 'annulla', rif: e.id })]);
    expect(calcolaNota(n, 'R', ora + 500).tot.colli).toBe(5);
    const m = new Negozio([prodotto('a1')]);
    m.aggiungi([ev(ora, { k: 'ritocco', nota: k, p: 'a1', q: 5 })]);
    manda(m);
    m.aggiungi([ev(ora + 400, { k: 'ritocco', nota: k, p: 'a1', q: 2 })]);
    expect(calcolaNota(m, 'R', ora + 500).tot.colli).toBe(2);
  });
});

describe('merce confermata dopo che è arrivata', () => {
  const ordine = () => ev(istante(g0 - 4, 10), { k: 'ordine', tipo: 'R', consegna: g0, successiva: g0 + 7, r: [['a1', 50]] });
  const base = (q: number) => { const o = ordine(); return { o, e: [prodotto('a1'), conta(istante(g0 - 4, 9), 'a1', q), o] }; };
  const arrivo = (n: Negozio, o: Evento, ora: number, cera?: boolean) => ev(ora, { k: 'arrivo', rif: o.id, r: [['a1', 50]], alle: n.oraArrivo(n.ordini.get(o.id) as Ordine, [['a1', 50]], ora, cera) });

  it('le vendite fatte prima di confermare si tolgono dalla merce nuova', () => {
    const { o, e } = base(2), n = new Negozio([...e, ...Array.from({ length: 8 }, (_, i) => vende(istante(g0, 10 + i), 'a1'))]);
    expect(n.quantita('a1').q).toBe(-6);
    n.aggiungi([arrivo(n, o, istante(g0, 19))]);
    expect(n.quantita('a1').q).toBe(44);
    expect(n.mancate.get('a1') ?? []).toEqual([]); // la merce c'era: non è mai mancata
  });
  it('confermata due giorni dopo, il buco finisce comunque il giorno della consegna', () => {
    const { o, e } = base(2), n = new Negozio([...e, vende(istante(g0 - 3, 12), 'a1', 2), vende(istante(g0, 15), 'a1', 3)]);
    n.aggiungi([arrivo(n, o, istante(g0 + 2, 9))]);
    expect(n.quantita('a1').q).toBe(47);
    expect(n.mancate.get('a1')).toEqual([{ da: istante(g0 - 3, 12), a: istante(g0) }]);
  });
  it('se hai già contato chiede, e la risposta decide', () => {
    const { o, e } = base(2);
    for (const [contati, cera, attesi] of [[52, true, 49], [2, false, 49]] as const) {
      const n = new Negozio([...e, conta(istante(g0, 10), 'a1', contati), vende(istante(g0, 11), 'a1', 3)]), x = n.ordini.get(o.id)!;
      expect(n.contatiDopo(x, x.r)).toEqual(['a1']);
      n.aggiungi([arrivo(n, o, istante(g0, 12), cera)]);
      expect(n.quantita('a1').q).toBe(attesi);
      expect(n.inArrivo('a1')).toBe(0);
    }
  });
  it('vale anche confermando presto, dopo le prime vendite del mattino', () => {
    const { o, e } = base(2), n = new Negozio([...e, vende(istante(g0, 7, 10), 'a1', 5)]);
    n.aggiungi([arrivo(n, o, istante(g0, 8))]);
    expect(n.quantita('a1').q).toBe(47);
  });
  it('contato prima del giorno di consegna: niente da chiedere', () => {
    const { o, e } = base(2), n = new Negozio(e);
    expect(n.contatiDopo(n.ordini.get(o.id)!, [['a1', 50]])).toEqual([]);
  });
  it('confermata subito, sotto zero si riparte dalla merce arrivata', () => {
    const { o, e } = base(0), n = new Negozio([...e, vende(istante(g0 - 2, 9), 'a1', 3)]);
    n.aggiungi([arrivo(n, o, istante(g0, 8))]);
    expect(n.quantita('a1').q).toBe(50);
  });
  it('due dispositivi in ordine diverso danno lo stesso numero', () => {
    const { o, e } = base(2), v = [vende(istante(g0, 10), 'a1', 5), vende(istante(g0, 11), 'a1', 4)], n = new Negozio([...e, ...v]), a = arrivo(n, o, istante(g0, 19));
    n.aggiungi([a]);
    const m = new Negozio([...e, a]);
    m.aggiungi([v[1]!]); m.aggiungi([v[0]!]);
    expect(m.quantita('a1')).toEqual(n.quantita('a1'));
    expect(n.quantita('a1').q).toBe(43);
  });
});

describe('codici abbinati a mano', () => {
  it('pacchetto e stecca restano distinti, e un codice tolto si dimentica', () => {
    const n = new Negozio([prodotto('a1', { barcode: ['80000013'], stecche: ['8000000000019'] })]);
    expect([n.perBarcode.get('80000013'), n.perBarcode.get('8000000000019')]).toEqual([{ p: 'a1', stecca: false }, { p: 'a1', stecca: true }]);
    n.aggiungi([ev(istante(g0, 9), { k: 'prodotto', p: 'a1', c: { prezzo: 650 } })]);
    expect(n.perBarcode.size).toBe(2);
    n.aggiungi([ev(istante(g0, 10), { k: 'prodotto', p: 'a1', c: { stecche: [] } })]);
    expect([...n.perBarcode.keys()]).toEqual(['80000013']);
  });
});
