/** Il collegamento di questo dispositivo a un negozio condiviso: quale database e quale codice. */
import { signal } from '@preact/signals';
import { adottaAltrui, meta, scriviMeta } from './archivio';
import { cifra, daCodice, nuovoCodice, pulisci } from './cifra';

export interface Legame { url: string; progetto: string; codice: string; chiave: Uint8Array; stanza: string }
export type Guasto = 'rete' | 'progetto' | 'chiuso' | 'codice' | 'occupato';
export class Errore extends Error { constructor(readonly che: Guasto) { super(che); } }

export const legame = signal<Legame | null>(null);
export const posto = (stanza: string) => `levata/${stanza}`;

/** L'indirizzo di un pezzo del database. */
export function indirizzo(url: string, percorso: string, soloNomi = false) {
  const u = new URL(url);
  u.pathname = `/${percorso}.json`;
  if (soloNomi) u.searchParams.set('shallow', 'true');
  return u.href;
}
async function chiedi(url: string, percorso: string, x?: { soloNomi?: boolean; scrivi?: unknown }): Promise<{ stato: number; dati: unknown }> {
  const r = await fetch(indirizzo(url, percorso, x?.soloNomi), { cache: 'no-store', signal: AbortSignal.timeout(12_000), ...(x && 'scrivi' in x ? { method: 'PUT', body: JSON.stringify(x.scrivi) } : {}) }).catch(() => { throw new Errore('rete'); });
  if (r.status === 401 || r.status === 403) throw new Errore('chiuso');
  return { stato: r.status, dati: await r.json().catch(() => null) };
}
/** Basta il nome del progetto: Firebase tiene i database in tre regioni, si prova dove sta. */
async function trova(progetto: string): Promise<{ url: string; progetto: string; stanze: number }> {
  const t = progetto.trim(), p = t.toLowerCase().replace(/^https?:\/\//, '').replace(/-default-rtdb.*$/, '').replace(/[^a-z0-9-].*$/, '');
  if (!p) throw new Errore('progetto');
  const locale = /^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(t); // l'emulatore, per le prove
  for (const url of locale ? [t] : ['europe-west1.firebasedatabase.app', 'firebaseio.com', 'asia-southeast1.firebasedatabase.app'].map((r) => `https://${p}-default-rtdb.${r}`)) {
    // Regole che non lasciano elencare i negozi vanno benissimo: il progetto c'è, e conta solo poter usare la propria stanza.
    const { stato, dati } = await chiedi(url, 'levata', { soloNomi: true }).catch((e) => { if (e instanceof Errore && e.che === 'chiuso') return { stato: 200, dati: null }; throw e; });
    if (stato === 200) return { url, progetto: locale ? t : p, stanze: Object.keys(dati ?? {}).length };
  }
  throw new Errore('progetto');
}
export async function salva(l: Legame | null) { await scriviMeta('collegamento', l); legame.value = l; }
/** Da chiamare prima di unire a un negozio i dati che sono già qui. */
export const portaTutto = async (l: Legame) => adottaAltrui(Object.keys((await chiedi(l.url, `${posto(l.stanza)}/indice`, { soloNomi: true })).dati ?? {}));
export const ricorda = () => meta<Legame | null>('collegamento');

/** Il primo dispositivo: nasce il codice. Se nel database c'è già un negozio, di solito si voleva entrare in quello. */
export async function crea(progetto: string, comunque = false): Promise<Legame> {
  const { stanze, ...db } = await trova(progetto);
  if (stanze && !comunque) throw new Errore('occupato');
  const codice = nuovoCodice(), l = { ...db, codice, ...(await daCodice(codice)) };
  const { stato } = await chiedi(l.url, `${posto(l.stanza)}/segno`, { scrivi: segno(l) });
  if (stato !== 200) throw new Errore('chiuso');
  return l;
}
/** Gli altri: stesso progetto, stesso codice. */
export async function entra(progetto: string, scritto: string): Promise<Legame> {
  const codice = pulisci(scritto);
  if (codice.length !== 12) throw new Errore('codice');
  const { url, progetto: p } = await trova(progetto), l = { url, progetto: p, codice, ...(await daCodice(codice)) };
  const { dati } = await chiedi(l.url, `${posto(l.stanza)}/segno`);
  if (cifra(l.chiave).apri(dati, 'segno') !== 'levata') throw new Errore('codice');
  return l;
}
/** Dice che la stanza esiste, e si apre solo con il codice giusto. */
export const segno = (l: Legame) => cifra(l.chiave).chiudi('levata', 'segno');

/** Il vecchio gestionale nello stesso database: si legge e basta. */
interface Vecchio { barcode?: string; name?: string; stock?: number; dep?: number; ppst?: number }
export async function cisonoVecchi(l: Legame): Promise<number> {
  const [gia, p] = await Promise.all([chiedi(l.url, `${posto(l.stanza)}/vecchi`), chiedi(l.url, 'shop/main/products', { soloNomi: true })]);
  return cifra(l.chiave).apri(gia.dati, 'vecchi') ? 0 : Object.keys(p.dati ?? {}).length;
}
/** Portati, o non servono: non lo si chiede più, su nessun dispositivo. */
export const bastaVecchi = (l: Legame) => chiedi(l.url, `${posto(l.stanza)}/vecchi`, { scrivi: cifra(l.chiave).chiudi(true, 'vecchi') });
export async function leggiVecchi(url: string) {
  const { dati } = await chiedi(url, 'shop/main/products');
  return Object.values((dati ?? {}) as Record<string, Vecchio | null>).flatMap((p) => (p?.barcode
    ? [{ barcode: p.barcode, nome: p.name ?? p.barcode, pacchetti: Math.max(0, Math.round((p.stock ?? 0) + (p.dep ?? 0) * (p.ppst || 10))) }] : []));
}
