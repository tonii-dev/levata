import { describe, expect, it } from 'vitest';
import { daIso, istante } from '../src/calendario';
import { giorniSenza } from '../src/nota';
import { tagli } from '../src/resto';

describe('tagli proposti per il resto', () => {
  it('propone la cifra tonda e poi le banconote', () => {
    expect(tagli(680)).toEqual([1000, 2000, 5000]);
    expect(tagli(1360)).toEqual([1500, 2000, 5000]);
    expect(tagli(2690)).toEqual([3000, 5000, 10000]);
  });
  it('sopra i cento euro resta sempre qualcosa da toccare, mai la cifra esatta', () => {
    expect(tagli(12000)).toEqual([15000, 20000]);
    expect(tagli(5000)).toEqual([10000]);
    expect(tagli(20000)).toEqual([25000, 30000]);
    for (let t = 100; t < 60000; t += 10) { expect(tagli(t).length).toBeGreaterThan(0); expect(Math.min(...tagli(t))).toBeGreaterThan(t); }
  });
});

describe('giorni in cui si resta senza', () => {
  const g = daIso('2026-05-04'), f = { successiva: g + 14 };
  it('somma i periodi vuoti e si ferma alla consegna dopo', () => {
    expect(giorniSenza({ vuotiCon: [] }, f)).toBe(0);
    expect(giorniSenza({ vuotiCon: [{ da: istante(g + 1, 9), a: istante(g + 3, 9) }] }, f)).toBeCloseTo(2, 5);
    expect(giorniSenza({ vuotiCon: [{ da: istante(g + 1, 9), a: istante(g + 3, 9) }, { da: istante(g + 13, 9), a: null }] }, f)).toBeCloseTo(3, 5);
    expect(giorniSenza({ vuotiCon: [{ da: istante(g + 20, 9), a: null }] }, f)).toBe(0);
  });
});
