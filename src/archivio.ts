/** Archivio sul dispositivo (IndexedDB): la cassa scrive qui, quindi funziona anche senza internet. */
import type { Evento } from './negozio';

const NOME = 'levata';
export const PEZZO = 100; // eventi per documento inviato

const promessa = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const finita = (t: IDBTransaction) => new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = () => no(t.error); t.onabort = () => no(t.error ?? new Error('Archivio non disponibile')); });

let aperto: Promise<IDBDatabase> | undefined;
function db(): Promise<IDBDatabase> {
  return (aperto ??= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open(NOME, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('eventi', { keyPath: 'id' }).createIndex('dn', ['d', 'n']);
      r.result.createObjectStore('meta');
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  }).catch((e) => { aperto = undefined; throw e; }));
}

export async function leggiTutto(): Promise<Evento[]> { return promessa((await db()).transaction('eventi').objectStore('eventi').getAll()); }
export async function meta<T>(k: string): Promise<T | undefined> { return promessa((await db()).transaction('meta').objectStore('meta').get(k)); }
export async function scriviMeta(k: string, v: unknown) {
  const t = (await db()).transaction('meta', 'readwrite');
  t.objectStore('meta').put(v, k);
  return finita(t);
}

/** Codice di questo dispositivo, creato alla prima apertura. */
export async function dispositivo(): Promise<string> {
  const t = (await db()).transaction('meta', 'readwrite'), s = t.objectStore('meta');
  let d = await promessa(s.get('dispositivo')) as string | undefined;
  if (!d) { d = crypto.randomUUID().slice(0, 8); s.put(d, 'dispositivo'); }
  await finita(t);
  return d;
}

/** Salva eventi nuovi di questo dispositivo dando a ciascuno il numero progressivo, senza buchi anche con più schede aperte. */
export async function salvaMiei(eventi: Evento[]) {
  const t = (await db()).transaction(['eventi', 'meta'], 'readwrite', { durability: 'strict' }), m = t.objectStore('meta'), s = t.objectStore('eventi');
  let n = ((await promessa(m.get('prossimo'))) as number | undefined) ?? 0;
  for (const e of eventi) { e.n = n++; s.put(e); }
  m.put(n, 'prossimo');
  return finita(t);
}
/** Entrando in un negozio nuovo: le registrazioni dei dispositivi che lì non ci sono le porta questo, altrimenti non le porta nessuno. */
export async function adottaAltrui(presenti: string[]) {
  const d = await dispositivo(), soli = (await leggiTutto()).filter((e) => e.d !== d && !presenti.includes(e.d)).map((e) => ({ ...e, d }));
  if (soli.length) await salvaMiei(soli);
}
export async function salvaAltrui(eventi: Evento[]) {
  const t = (await db()).transaction('eventi', 'readwrite');
  for (const e of eventi) t.objectStore('eventi').put(e);
  return finita(t);
}
export async function pezzo(d: string, quale: number): Promise<Evento[]> {
  const i = (await db()).transaction('eventi').objectStore('eventi').index('dn');
  return promessa(i.getAll(IDBKeyRange.bound([d, quale * PEZZO], [d, quale * PEZZO + PEZZO - 1])));
}
export async function svuota() {
  const t = (await db()).transaction(['eventi', 'meta'], 'readwrite');
  t.objectStore('eventi').clear(); t.objectStore('meta').clear();
  return finita(t);
}
