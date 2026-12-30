import { describe, expect, it } from 'vitest';
import { daIso, finestra, giornoDi, giornoUtile, iso, istante } from '../src/calendario';
import { Negozio, PREDEFINITE, type Corpo, type Evento } from '../src/negozio';
import { calcolaNota } from '../src/nota';

const cal = PREDEFINITE, alle = (g: string, h: number) => istante(daIso(g), h);

describe('consegne che cadono di festa', () => {
  it('Epifania di mercoledì: la straordinaria slitta a giovedì e si fa di martedì', () => {
    const f = finestra(cal, 'S', alle('2026-12-31', 12));
    expect([iso(f.consegna), f.spostata, iso(giornoDi(f.scade)), iso(f.nota), iso(f.successiva)]).toEqual(['2027-01-07', 'Epifania', '2027-01-05', '2027-01-05', '2027-01-11']);
  });
  it('Pasquetta di lunedì: la regolare slitta a martedì', () => {
    const f = finestra(cal, 'R', alle('2027-03-22', 12));
    expect([iso(f.consegna), f.spostata, iso(giornoDi(f.scade))]).toEqual(['2027-03-30', 'Pasquetta', '2027-03-25']);
  });
  it('una settimana normale non cambia', () => {
    const f = finestra(cal, 'R', alle('2027-02-03', 9));
    expect([iso(f.nota), iso(f.consegna), iso(giornoDi(f.scade)), f.spostata]).toEqual(['2027-02-04', '2027-02-08', '2027-02-04', undefined]);
  });
  it('mai una consegna di festa o di domenica, e la successiva viene sempre dopo', () => {
    for (let g = daIso('2026-12-01'); g < daIso('2029-01-01'); g++) for (const t of ['R', 'S'] as const) {
      const f = finestra(cal, t, istante(g, 10));
      expect(giornoUtile(f.consegna)).toBe(f.consegna);
      expect(f.successiva).toBeGreaterThan(f.consegna);
      expect(f.scade).toBeGreaterThanOrEqual(istante(g, 10));
      expect(f.nota).toBeLessThanOrEqual(giornoDi(f.scade));
    }
  });
});

describe('prodotti di cui non si sa niente', () => {
  const ora = alle('2027-02-03', 10), p = { nome: 'Nuova', aams: '1', tipo: 'S', prezzo: 600, peso: 20, collo: 10, formato: '20', barcode: [], attivo: true, logista: true } as const;
  const ev = (...c: Corpo[]) => c.map((x, k) => ({ id: `n${k}`, t: ora - 9e6 + k, d: 'x', n: k, ...x }) as Evento);
  const riga = (...c: Corpo[]) => calcolaNota(new Negozio(ev({ k: 'prodotto', p: 'a1', c: { ...p, barcode: [] } }, ...c)), 'R', ora).righe[0]!;
  it('mai contata e mai venduta: nessuna proposta', () => { const x = riga(); expect([x.cieca, x.colli, x.costo, x.daGuardare]).toEqual([true, 0, 0, false]); });
  it('una quantità scritta a mano resta e si paga', () => { const x = riga({ k: 'ritocco', nota: calcolaNota(new Negozio(), 'R', ora).chiave, p: 'a1', q: 2 }); expect([x.colli, x.costo, x.kg]).toEqual([2, 10800, 0.4]); });
  it('dopo la prima nota impara da quel che hai ordinato, senza chiedere niente', () => {
    const g = giornoDi(ora), ordine: Corpo = { k: 'ordine', tipo: 'R', consegna: g - 2, successiva: g + 5, r: [['a1', 30]] };
    const viaggio = riga(ordine);
    expect(viaggio.colli).toBe(0); // finché non è arrivata non conta: non deve raddoppiare la nota appena mandata
    const x = riga(ordine, { k: 'arrivo', rif: 'n1', r: [['a1', 30]] }, { k: 'conta', p: 'a1', q: 3 });
    expect(x.cieca).toBe(false);
    expect(x.colli).toBeGreaterThanOrEqual(3);
    expect(x.colli).toBeLessThanOrEqual(6);
  });
});

describe('periodi senza merce', () => {
  const ora = alle('2027-02-03', 10);
  let i = 0;
  const e = (t: number, c: Corpo): Evento => ({ id: `e${i++}`, t, d: 'x', n: i, ...c }) as Evento;
  const base = (q: number) => {
    const ev = [e(alle('2026-12-20', 8), { k: 'prodotto', p: 'a1', c: { nome: 'Prova', aams: '1', tipo: 'S', prezzo: 600, peso: 20, collo: 10, formato: '20', barcode: [], attivo: true, logista: true } }), e(alle('2026-12-20', 9), { k: 'conta', p: 'a1', q: 200 })];
    for (let g = daIso('2026-12-21'); g < giornoDi(ora); g++) if ((g + 4) % 7 !== 0) ev.push(e(istante(g, 12), { k: 'vendita', r: [['a1', 4, 600]], pag: 'c' }));
    return [...ev, e(ora - 1000, { k: 'conta', p: 'a1', q })];
  };
  it('la merce già ordinata chiude il buco e non fa scattare la straordinaria', () => {
    const n = new Negozio([...base(2), e(ora - 500, { k: 'ordine', tipo: 'S', consegna: daIso('2027-02-04'), successiva: daIso('2027-02-08'), r: [['a1', 50]] })]);
    const x = calcolaNota(n, 'R', ora).righe[0]!;
    expect(x.vuoti[0]!.a).toBe(istante(daIso('2027-02-04'), 9));
    expect(x.segnali).not.toContain('buca');
    expect(x.motivo).toContain('domani arriva quella già ordinata');
  });
  it('senza ordini in viaggio il buco dura fino alla consegna, e ordinare lo chiude', () => {
    const x = calcolaNota(new Negozio(base(2)), 'R', ora).righe[0]!;
    expect(x.segnali).toContain('buca');
    expect(x.vuoti).toHaveLength(1);
    expect(x.vuoti[0]!.a).toBeNull();
    expect(x.vuotiCon[0]!.a).toBe(istante(daIso('2027-02-08'), 9));
    expect(x.colli).toBeGreaterThan(0);
  });
});
