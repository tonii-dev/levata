/**
 * Il conto aperto in cassa: un insieme di gesti, ognuno con il suo codice. Chi passa un prodotto ne aggiunge uno, chi
 * toglie o incassa cancella quelli che ha visto. Così due schermi lavorano sullo stesso conto senza perdere pacchetti:
 * quel che arriva mentre l'altro incassa non viene cancellato e resta nel conto dopo.
 */
import { signal } from '@preact/signals';
import type { Prodotto } from './negozio';

/** Nome, formato e prezzo viaggiano con il gesto: l'altro schermo può riceverlo prima di sapere che il prodotto esiste. */
export interface Gesto { p: string; q: number; t: number; n: string; f: string; c: number }
export type Gesti = Record<string, Gesto>;
/** null = cancella il gesto; un gesto incompleto ne cambia solo la quantità. */
export type Modifica = Record<string, Partial<Gesto> | null>;
/** L'ultimo conto incassato, per dirlo agli altri schermi. */
export interface Chiuso { id: string; d: string; tot: number; pag: 'c' | 'e' }
export interface Riga { id: string; q: number; nome: string; formato: string; prezzo: number }

export const gesti = signal<Gesti>({});

const codice = () => crypto.randomUUID().replaceAll('-', '');
/** Una quantità arrivata per un gesto già cancellato non ha il prodotto: non conta. */
const veri = (g: Gesti) => Object.entries(g).filter(([, x]) => x.p && x.q > 0).sort(([a, x], [b, y]) => x.t - y.t || (a < b ? -1 : 1));

/** I prodotti nell'ordine in cui sono entrati nel conto. */
export function righe(g: Gesti): Riga[] {
  const m = new Map<string, Riga>();
  for (const [, x] of veri(g)) {
    const r = m.get(x.p);
    if (r) r.q += x.q; else m.set(x.p, { id: x.p, q: x.q, nome: x.n, formato: x.f, prezzo: x.c });
  }
  return [...m.values()];
}

/** Aggiunge sempre un gesto nuovo, in coda anche se l'orologio dell'altro schermo è avanti. */
export function aggiungi(g: Gesti, p: Pick<Prodotto, 'id' | 'nome' | 'formato' | 'prezzo'>, q: number, ora = Date.now()): Modifica {
  return { [codice()]: { p: p.id, q, t: Math.max(ora, ...Object.values(g).map((x) => (x.t ?? 0) + 1)), n: p.nome, f: p.formato, c: p.prezzo } };
}
/** Toglie q confezioni, a partire dai gesti più recenti. */
export function togli(g: Gesti, id: string, q: number): Modifica {
  const m: Modifica = {};
  for (const [k, x] of veri(g).filter(([, y]) => y.p === id).reverse()) {
    if (q <= 0) break;
    m[k] = x.q > q ? { q: x.q - q } : null;
    q -= x.q;
  }
  return m;
}
export const tuttiVia = (g: Gesti): Modifica => Object.fromEntries(Object.keys(g).map((k) => [k, null]));

/** Come fa il database: i campi si uniscono, null cancella. */
export function applica<T extends Modifica>(g: T, m: Modifica): T {
  const r: Modifica = { ...g };
  for (const [k, x] of Object.entries(m)) if (x) r[k] = { ...r[k], ...x }; else delete r[k];
  return r as T;
}

/** Stesso conto, stesso codice di vendita: se due schermi incassano nello stesso momento la vendita resta una. */
export function codiceVendita(g: Gesti): string {
  const v = veri(g).map(([k, x]) => `${k}:${x.q}`).sort();
  let h = 0xcbf29ce484222325n;
  for (const c of v.join()) h = BigInt.asUintN(64, (h ^ BigInt(c.charCodeAt(0))) * 0x100000001b3n);
  return `${v[0]?.split(':')[0]}-${h.toString(16)}`;
}

type Invio = (m: Modifica, chiuso?: Chiuso) => void;
let invia: Invio | null = null;
/** Quel che è successo senza collegamento: parte appena c'è. */
let attesa: Modifica = {};

export function modifica(m: Modifica, chiuso?: Chiuso) {
  if (!Object.keys(m).length) return;
  gesti.value = applica(gesti.value, m);
  if (invia) { invia(m, chiuso); return; }
  for (const [k, x] of Object.entries(m)) {
    if (x) { if (attesa[k] !== null) attesa[k] = { ...attesa[k], ...x }; }
    else if (attesa[k]?.p) delete attesa[k]; // aggiunto e tolto prima che lo vedesse qualcun altro
    else attesa[k] = null;
  }
}
/** Collega il conto agli altri schermi; senza argomento lo stacca. */
export function collega(f: Invio | null = null) {
  invia = f;
  if (f && Object.keys(attesa).length) { const m = attesa; attesa = {}; f(m); }
}
/** Cambiando negozio (demo, uscita) il conto riparte da zero, e gli altri schermi non se ne accorgono. */
export function azzera() { attesa = {}; gesti.value = {}; }
