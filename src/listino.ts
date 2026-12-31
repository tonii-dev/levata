/** Il catalogo ufficiale ADM e la ricerca, che capisce come si chiamano le cose al banco. */
import type { Prodotto, Tipo } from './negozio';

export type Voce = [codice: string, nome: string, tipo: Tipo, prezzo: number, peso: number, formato: string, logista: 0 | 1, barre?: string, stecche?: string, collo?: number];
export interface Listino { fonte: string; date: Partial<Record<Tipo, string>>; voci: Voce[]; perCodice: Map<string, Voce>; perBarre: Map<string, { v: Voce; stecca: boolean }> }

/** Dal codice a barre al prodotto: il pacchetto e, se noto, la stecca intera. */
export function codiciABarre(voci: Voce[]) {
  const m: Listino['perBarre'] = new Map();
  for (const v of voci) {
    for (const c of v[7]?.split(' ') ?? []) if (c) m.set(c, { v, stecca: false });
    for (const c of v[8]?.split(' ') ?? []) if (c) m.set(c, { v, stecca: true });
  }
  return m;
}

let attesa: Promise<Listino> | undefined;
export function caricaListino(coda = ''): Promise<Listino> {
  return (attesa ??= fetch(import.meta.env.BASE_URL + 'listino.json' + coda)
    .then((r) => { if (!r.ok) throw new Error('Listino non disponibile'); return r.json(); })
    .then((j: Omit<Listino, 'perCodice' | 'perBarre'>) => ({ ...j, perCodice: new Map(j.voci.map((v) => [v[0], v])), perBarre: codiciABarre(j.voci) }))
    .catch((e) => { attesa = undefined; throw e; }));
}

/** Rilegge il listino con l'app aperta. La coda salta la copia in cache, che nel cambio di versione può essere ancora quella vecchia. */
export function ricaricaListino() { attesa = undefined; return caricaListino(`?${Date.now()}`); }

/** A quanti pezzi si ordina: quello vero se lo conosco, altrimenti il più comune per quel tipo. */
export const colloTipico = (v: Voce) =>
  v[9] || (v[2] === 'S' || v[2] === 'R' || v[2] === 'T' || ((v[2] === 'C' || v[2] === 'G') && v[3] < 1500) ? 10 : 1);

export const daVoce = (v: Voce): Omit<Prodotto, 'id'> => ({
  nome: v[1], aams: v[0], tipo: v[2], prezzo: v[3], peso: v[4], formato: v[5], logista: v[6] === 1, barcode: [], collo: colloTipico(v), attivo: true,
});
export const idDi = (codice: string) => 'a' + codice;

export function formato(p: { tipo: Tipo; formato: string }): string {
  if (!p.formato) return '';
  const [n, ...resto] = p.formato.split(' ');
  if (resto[0] === 'g') return `${n} g`;
  const morbido = resto.includes('morbido');
  if (p.tipo === 'S') return morbido ? 'Pacchetto morbido' : 'Pacchetto duro';
  if (p.tipo === 'R') return `${n} stick`;
  return `${n} ${n === '1' ? 'pezzo' : 'pezzi'}`;
}

/** Parole che al banco significano la stessa cosa. */
const GRUPPI: string[][] = [
  ['rosso', 'rossa', 'rosse', 'rossi', 'red', 'original'], ['blu', 'blue', 'bleue', 'bleu'], ['azzurro', 'azzurra', 'azzurre', 'azure', 'turquoise', 'celeste'],
  ['giallo', 'gialla', 'gialle', 'yellow', 'gold'], ['oro', 'gold', 'light', 'golden'], ['bianco', 'bianca', 'bianche', 'white', 'blanche'],
  ['grigio', 'grigia', 'grigie', 'silver', 'argento', 'grige'], ['verde', 'verdi', 'green'], ['rosa', 'pink', 'pinks', 'rose'],
  ['arancione', 'arancioni', 'arancio', 'orange'], ['viola', 'purple', 'lilas', 'lilac'], ['nero', 'nera', 'nere', 'black'], ['marrone', 'marroni', 'brown', 'bronze'],
  ['slim', 'ssl', 'line', 'super', 'series', 'sottili'], ['100', '100s', '100x', 'cento', 'centos', 'lunghe', 'long'], ['duro', 'dura', 'dure'],
  ['morbido', 'morbida', 'morbide', 'soft', 'cartoccio'], ['tabacco', 'trinciato', 'scatola', 'busta'], ['corte', 'short', 'compact'],
  ['mentolo', 'menta', 'menthol', 'green'], ['iqos', 'terea', 'heets', 'delia', 'levia'], ['glo', 'neo', 'veo', 'lucky'], ['ploom', 'camel', 'evo'],
];
const sinonimi = new Map<string, string[]>();
for (const g of GRUPPI) for (const w of g) sinonimi.set(w, [...(sinonimi.get(w) ?? []), ...g.filter((x) => x !== w)]);

export const pulisci = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/'s\b/g, 's').replace(/[^a-z0-9]+/g, ' ').trim();

/** Testo su cui cercare: nome, soprannome, codice, categoria, tipo di pacchetto. */
export function indice(p: { nome: string; tipo: Tipo; formato: string; alias?: string; aams?: string; barcode?: string[] }): string {
  const extra = p.tipo === 'S' ? (p.formato.includes('morbido') ? 'morbido' : 'duro') : p.tipo === 'T' ? 'tabacco' : '';
  return ` ${pulisci(p.nome)} ${pulisci(p.alias ?? '')} ${p.aams ?? ''} ${p.barcode?.join(' ') ?? ''} ${extra} `;
}

/** 0 = non c'entra; più alto = più pertinente. Ogni parola cercata deve trovare posto. */
export function punteggio(testo: string, parole: string[]): number {
  let tot = 0;
  for (const w of parole) {
    let v = 0;
    if (testo.includes(` ${w} `)) v = 10;
    else if (testo.includes(` ${w}`)) v = 7;
    else if (w.length > 3 && testo.includes(w)) v = 3;
    if (v < 7) for (const s of sinonimi.get(w) ?? []) if (testo.includes(` ${s} `)) { v = Math.max(v, 6); break; }
    if (!v) return 0;
    tot += v;
  }
  return tot + 4 / (1 + testo.length / 20);
}

export function cerca<T>(testo: string, elenco: { v: T; i: string; peso?: number }[], limite = 40): T[] {
  const parole = pulisci(testo).split(' ').filter(Boolean);
  if (!parole.length) return [];
  const out: [number, T][] = [];
  for (const { v, i, peso } of elenco) { const s = punteggio(i, parole); if (s > 0) out.push([s + (peso ?? 0), v]); }
  return out.sort((a, b) => b[0] - a[0]).slice(0, limite).map((x) => x[1]);
}
