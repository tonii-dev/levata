import { describe, expect, it } from 'vitest';
import { cifra, daCodice, leggibile, nuovoCodice, pulisci } from '../src/cifra';
import { indirizzo } from '../src/legame';

describe('codice del negozio', () => {
  it('si scrive come capita: minuscole, trattini, O per zero', async () => {
    const c = nuovoCodice();
    expect(c).toMatch(/^[0-9A-HJKMNP-TV-Z]{12}$/);
    expect(leggibile('0123456789AB')).toBe('0123-4567-89AB');
    expect(pulisci(' o1i3-l567 89ab ')).toBe('0113156789AB');
    expect(await daCodice(leggibile(c).toLowerCase())).toEqual(await daCodice(c));
    expect((await daCodice(nuovoCodice())).stanza).not.toBe((await daCodice(c)).stanza);
  });
  it('si apre solo con il codice giusto, nel posto giusto e se nessuno l’ha toccato', async () => {
    const mia = cifra((await daCodice('AAAABBBBCCCC')).chiave), altra = cifra((await daCodice('AAAABBBBCCCD')).chiave);
    const x = { nome: 'Caffè «Moka»', q: 12, lungo: 'è'.repeat(40_000) }, s = mia.chiudi(x, 'log/a/0');
    expect(mia.apri(s, 'log/a/0')).toEqual(x);
    expect(s).not.toContain('Moka');
    expect(mia.chiudi(x, 'log/a/0')).not.toBe(s);
    expect(altra.apri(s, 'log/a/0')).toBeUndefined();
    expect(mia.apri(s, 'log/a/1')).toBeUndefined();
    expect(mia.apri(s.slice(0, 60) + (s[60] === 'A' ? 'B' : 'A') + s.slice(61), 'log/a/0')).toBeUndefined();
    for (const y of [null, undefined, 3, '', 'ciao', '%%%', { a: 1 }]) expect(mia.apri(y, 'log/a/0')).toBeUndefined();
  });
});
it('l’indirizzo tiene i parametri del database', () => {
  expect(indirizzo('https://x-default-rtdb.firebaseio.com', 'levata/a/segno')).toBe('https://x-default-rtdb.firebaseio.com/levata/a/segno.json');
  expect(indirizzo('http://127.0.0.1:9000/?ns=prova', 'levata', true)).toBe('http://127.0.0.1:9000/levata.json?ns=prova&shallow=true');
});
