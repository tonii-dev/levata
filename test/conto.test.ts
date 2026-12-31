import { beforeEach, describe, expect, it } from 'vitest';
import { aggiungi, applica, azzera, codiceVendita, collega, gesti, modifica, righe, togli, tuttiVia, type Gesti, type Modifica } from '../src/conto';
import { Negozio, type Evento } from '../src/negozio';

const MS = { id: 'a1', nome: 'MS Bionde', formato: '', prezzo: 560 }, CAMEL = { id: 'a2', nome: 'Camel Blue', formato: '', prezzo: 600 };
const conto = (g: Gesti) => righe(g).map((r) => `${r.nome} ${r.q}`).join(', ');
const passa = (g: Gesti, p: typeof MS, q = 1) => applica(g, aggiungi(g, p, q));

describe('conto su due schermi', () => {
  it('somma i pacchetti uguali e tiene l’ordine di arrivo', () => {
    const g = passa(passa(passa({}, MS), CAMEL), MS, 10);
    expect(conto(g)).toBe('MS Bionde 11, Camel Blue 1');
  });
  it('toglie dai gesti più recenti, anche a metà di una stecca', () => {
    let g = passa(passa({}, MS), MS, 10);
    g = applica(g, togli(g, 'a1', 3)); expect(conto(g)).toBe('MS Bionde 8');
    g = applica(g, togli(g, 'a1', 7)); expect(conto(g)).toBe('MS Bionde 1');
    g = applica(g, togli(g, 'a1', 5)); expect(conto(g)).toBe('');
  });
  it('un pacchetto passato mentre l’altro incassa resta nel conto dopo', () => {
    const g = passa({}, MS), incasso = tuttiVia(g), scanner = aggiungi(g, CAMEL, 1);
    expect(conto(applica(applica(g, incasso), scanner))).toBe('Camel Blue 1');
    expect(conto(applica(applica(g, scanner), incasso))).toBe('Camel Blue 1');
  });
  it('un «meno» arrivato dopo l’incasso non mangia il pacchetto del cliente dopo', () => {
    const g = passa({}, MS, 10), meno = togli(g, 'a1', 1);
    expect(conto(passa(applica(applica(g, tuttiVia(g)), meno), MS))).toBe('MS Bionde 1');
  });
  it('mette in coda anche se l’orologio dell’altro schermo è avanti', () => {
    const g = applica({}, aggiungi({}, MS, 1, Date.now() + 600_000));
    expect(conto(passa(g, CAMEL))).toBe('MS Bionde 1, Camel Blue 1');
  });
  it('lo stesso conto incassato due volte è una vendita sola', () => {
    const g = passa(passa({}, MS), CAMEL), id = codiceVendita(g), altro = codiceVendita(Object.fromEntries(Object.entries(g).reverse()));
    expect(altro).toBe(id);
    expect(codiceVendita(passa(g, MS))).not.toBe(id);
    const v = (d: string): Evento => ({ id, t: 1e12, d, n: 0, k: 'vendita', r: [['a1', 1, 560]], pag: 'c' });
    const neg = new Negozio([v('pc')]);
    expect(neg.ha(id)).toBe(true);
    neg.aggiungi([v('touch')]);
    expect(neg.vendite.length).toBe(1);
  });
});

describe('collegamento', () => {
  beforeEach(() => { collega(); azzera(); });
  it('quel che si passa prima del collegamento parte appena c’è', () => {
    modifica(aggiungi(gesti.value, MS, 1)); modifica(aggiungi(gesti.value, CAMEL, 2)); modifica(togli(gesti.value, 'a1', 1)); modifica(togli(gesti.value, 'a2', 1));
    const inviati: Modifica[] = [];
    collega((m) => inviati.push(m));
    expect(inviati.length).toBe(1);
    expect(conto(applica({}, inviati[0]!) as Gesti)).toBe('Camel Blue 1');
    expect(conto(gesti.value)).toBe('Camel Blue 1');
  });
  it('un conto già incassato senza rete non ricompare agli altri', () => {
    modifica(aggiungi(gesti.value, MS, 1)); modifica(tuttiVia(gesti.value));
    let inviati = 0;
    collega(() => { inviati++; });
    expect(inviati).toBe(0);
  });
  it('chi era già nel conto degli altri viene tolto al ritorno', () => {
    collega(() => {}); modifica(aggiungi(gesti.value, MS, 1)); collega();
    const [k] = Object.keys(gesti.value);
    modifica(tuttiVia(gesti.value));
    let m: Modifica = {};
    collega((x) => { m = x; });
    expect(m).toEqual({ [k!]: null });
  });
});
