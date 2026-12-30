/** Stato dell'app: un solo negozio in memoria, ridisegnato a ogni evento. */
import { batch, computed, signal } from '@preact/signals';
import * as archivio from './archivio';
import { finestra, type TipoNota } from './calendario';
import { negozioDemo } from './demo';
import { caricaListino, idDi, daVoce, indice, type Listino, type Voce } from './listino';
import { Negozio, type Corpo, type Evento, type Prodotto } from './negozio';
import { calcolaNota, type Opzioni } from './nota';

export const modo = signal<'avvio' | 'ingresso' | 'demo' | 'negozio'>('avvio');
export const listino = signal<Listino | null>(null);
export const adesso = signal(Date.now());
export const pagina = signal(location.hash.replace(/^#\/?/, '') || 'nota');
export const avviso = signal<{ testo: string; azione?: { nome: string; fai: () => void }; tono?: 'male' } | null>(null);
export const errore = signal<string | null>(null);

/** Cambia a ogni evento: chi la legge si ridisegna. */
const versione = signal(0);
let corrente = new Negozio();
let disp = 'demo';
export const negozio = { get value() { versione.value; return corrente; }, peek: () => corrente };
const tocca = () => { versione.value++; };

const ascolta = new Set<() => void>();
/** Avvisa la sincronizzazione che c'è qualcosa da inviare. */
export const quandoRegistro = (f: () => void) => { ascolta.add(f); return () => ascolta.delete(f); };
const canale = 'BroadcastChannel' in globalThis ? new BroadcastChannel('levata') : null;
canale?.addEventListener('message', (m: MessageEvent<Evento[]>) => { if (modo.value === 'negozio') ricevi(m.data, false); });

let ultimoT = 0;
export function registra(...corpi: Corpo[]): Evento[] {
  const eventi = corpi.map((c) => {
    ultimoT = Math.max(ultimoT + 1, Date.now()); // mai due eventi nello stesso istante: l'ordine resta quello dei gesti
    return { id: crypto.randomUUID(), t: ultimoT, d: disp, n: 0, ...c } as Evento;
  });
  corrente.aggiungi(eventi);
  batch(() => { adesso.value = Math.max(adesso.value, ultimoT); tocca(); });
  if (modo.value === 'negozio') {
    archivio.salvaMiei(eventi).then(() => { canale?.postMessage(eventi); for (const f of ascolta) f(); })
      .catch((e) => { console.error(e); errore.value = 'Non riesco a salvare su questo dispositivo: libera spazio o esporta subito una copia dalle impostazioni.'; });
  }
  return eventi;
}

/** Eventi arrivati da un altro dispositivo o da un'altra scheda. */
export function ricevi(eventi: Evento[], salva = true) {
  const nuovi = corrente.aggiungi(eventi);
  if (!nuovi.length) return 0;
  if (salva) archivio.salvaAltrui(nuovi).catch(console.error);
  tocca();
  return nuovi.length;
}

/** Rimette dentro una copia di sicurezza: gli eventi già presenti non si duplicano. */
export function ripristina(eventi: Evento[]) {
  const nuovi = corrente.aggiungi(eventi.filter((e) => e.id && e.t && e.k).map((e) => ({ ...e, d: disp })));
  if (nuovi.length && modo.value === 'negozio') archivio.salvaMiei(nuovi).then(() => { for (const f of ascolta) f(); }).catch(() => { errore.value = 'Copia non salvata su questo dispositivo.'; });
  tocca();
  return nuovi.length;
}

export async function apriNegozio() {
  try {
    disp = await archivio.dispositivo();
    corrente = new Negozio(await archivio.leggiTutto());
    navigator.storage?.persist?.().catch(() => {});
    localStorage.setItem('levata-modo', 'negozio');
    batch(() => { modo.value = 'negozio'; daConfermare.value = JSON.parse(localStorage.getItem(CONFERME) ?? '[]'); tocca(); });
  } catch (e) {
    console.error(e);
    errore.value = 'Questo browser non permette di salvare i dati (navigazione in incognito?). Prova con una finestra normale.';
  }
}
export const mioDispositivo = () => disp;

export async function apriDemo() {
  const l = await caricaListino();
  disp = 'demo';
  corrente = new Negozio(negozioDemo(l.perCodice, Date.now()));
  batch(() => { modo.value = 'demo'; daConfermare.value = []; tocca(); });
}
export function esci() {
  localStorage.removeItem('levata-modo');
  corrente = new Negozio();
  batch(() => { modo.value = 'ingresso'; tocca(); });
}

export function vai(p: string) { location.hash = '/' + p; }
export function dici(testo: string, azione?: { nome: string; fai: () => void }, tono?: 'male') {
  const a = { testo, ...(azione ? { azione } : {}), ...(tono ? { tono } : {}) };
  avviso.value = a;
  setTimeout(() => { if (avviso.value === a) avviso.value = null; }, azione ? 7000 : 3500);
}

// ---------- dati derivati ----------
const minuto = computed(() => Math.floor(adesso.value / 60_000));
export const attivi = computed(() => negozio.value.attivi().sort((a, b) => a.nome.localeCompare(b.nome)));
export const elencoMiei = computed(() => attivi.value.map((p) => ({ v: p, i: indice(p), peso: 2 })));
export const elencoListino = computed(() => (listino.value?.voci ?? []).map((v) => ({ v, i: indice({ nome: v[1], tipo: v[2], formato: v[5], aams: v[0] }), peso: v[2] === 'S' || v[2] === 'R' || v[2] === 'T' ? 0.6 : 0 })));

/** Quanto si vende di recente ogni prodotto: ordina i tasti della cassa. */
export const popolari = computed(() => {
  const n = negozio.value, oggi = Math.floor(minuto.value / 1440), m = new Map<string, number>();
  for (const [p, g] of n.venduto) { let s = 0; for (const [d, q] of g) if (d > oggi - 45) s += q; m.set(p, s); }
  return m;
});

export const tipoScelto = signal<TipoNota | null>(null);
/** Di norma la regolare; la straordinaria si apre da sola solo a ridosso della sua scadenza. */
export const tipoNota = computed<TipoNota>(() => {
  if (tipoScelto.value) return tipoScelto.value;
  minuto.value;
  const ora = adesso.peek(), s = finestra(negozio.value.imp, 'S', ora).scade, r = finestra(negozio.value.imp, 'R', ora).scade;
  return s < r && s - ora < 24 * 3_600_000 ? 'S' : 'R';
});
export const opzioni = signal<Opzioni>({});
export const nota = computed(() => { minuto.value; return calcolaNota(negozio.value, tipoNota.value, adesso.peek(), opzioni.value); });
export const finestraDi = (t: TipoNota) => finestra(negozio.value.imp, t, adesso.value);

/** Prodotti il cui prezzo non coincide più con l'ultimo listino ADM. */
export const prezziCambiati = computed(() => {
  const l = listino.value;
  return !l ? [] : attivi.value.flatMap((p) => { const v = p.aams && l.perCodice.get(p.aams); return v && v[3] !== p.prezzo ? [{ p, nuovo: v[3] }] : []; });
});

// ---------- azioni comuni ----------
/** Mette tra «i miei» un prodotto del listino e ne restituisce l'id. */
export function adotta(v: Voce, extra: Partial<Prodotto> = {}): string {
  const id = idDi(v[0]), c = corrente.prodotti.get(id);
  if (!c) registra({ k: 'prodotto', p: id, c: { ...daVoce(v), ...extra } });
  else if (!c.attivo || Object.keys(extra).length) {
    const barcode = extra.barcode ? [...new Set([...c.barcode, ...extra.barcode])] : c.barcode;
    registra({ k: 'prodotto', p: id, c: { ...extra, barcode, attivo: true } });
  }
  return id;
}
export function abbinaBarcode(id: string, codice: string) {
  const p = corrente.prodotti.get(id);
  if (p && !p.barcode.includes(codice)) registra({ k: 'prodotto', p: id, c: { barcode: [...p.barcode, codice] } });
}

export interface DaConfermare { barcode: string; nome: string; candidati: string[] }
const CONFERME = 'levata-da-confermare';
export const daConfermare = signal<DaConfermare[]>([]);
/** La demo non tocca l'elenco del negozio vero. */
export function impostaConferme(x: DaConfermare[]) { daConfermare.value = x; if (modo.value === 'negozio') localStorage.setItem(CONFERME, JSON.stringify(x)); }

export async function avvia() {
  const demo = async () => { location.hash = '/nota'; await apriDemo(); };
  addEventListener('hashchange', () => { if (location.hash === '#/demo') { if (modo.value === 'ingresso') void demo(); return; } pagina.value = location.hash.replace(/^#\/?/, '') || 'nota'; scrollTo(0, 0); });
  setInterval(() => { adesso.value = Date.now(); }, 30_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) adesso.value = Date.now(); });
  caricaListino().then((l) => { listino.value = l; }).catch(() => dici('Listino ADM non disponibile: riprova con internet attivo.', undefined, 'male'));
  if (pagina.value === 'demo') await demo();
  else if (localStorage.getItem('levata-modo') === 'negozio') await apriNegozio();
  else modo.value = 'ingresso';
}
