/** Stato dell'app: un solo negozio in memoria, ridisegnato a ogni evento. */
import { batch, computed, effect, signal, untracked } from '@preact/signals';
import * as archivio from './archivio';
import { finestra, type TipoNota } from './calendario';
import { azzera } from './conto';
import { negozioDemo } from './demo';
import { caricaListino, colloTipico, ricaricaListino, idDi, daVoce, indice, type Listino, type Voce } from './listino';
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
/** Un corpo può portare il proprio codice: se quell'evento c'è già, non si registra due volte. */
export function registra(...corpi: (Corpo & { id?: string })[]): Evento[] {
  const eventi = corpi.filter((c) => !c.id || !corrente.ha(c.id)).map((c) => {
    ultimoT = Math.max(ultimoT + 1, Date.now()); // mai due eventi nello stesso istante: l'ordine resta quello dei gesti
    return { id: crypto.randomUUID(), t: ultimoT, d: disp, n: 0, ...c } as Evento;
  });
  if (!eventi.length) return eventi;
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
    batch(() => { modo.value = 'negozio'; daConfermare.value = JSON.parse(localStorage.getItem(CONFERME) ?? '[]'); bozza.value = JSON.parse(localStorage.getItem(BOZZA) ?? '{}'); tocca(); });
  } catch (e) {
    console.error(e);
    errore.value = 'Questo browser non permette di salvare i dati (navigazione in incognito?). Prova con una finestra normale.';
  }
}
export const mioDispositivo = () => disp;
export const quantiEventi = () => archivio.leggiTutto().then((x) => x.length);
/** Cancella da qui tutto quel che è stato registrato: serve quando erano solo prove. */
export async function ricomincia() {
  await archivio.svuota();
  for (const k of [BOZZA, CONFERME]) localStorage.removeItem(k);
  azzera();
}

export async function apriDemo() {
  const l = await caricaListino();
  disp = 'demo';
  corrente = new Negozio(negozioDemo(l.perCodice, Date.now()));
  batch(() => { azzera(); modo.value = 'demo'; daConfermare.value = []; bozza.value = {}; tocca(); });
}
export function esci() {
  localStorage.removeItem('levata-modo');
  corrente = new Negozio();
  batch(() => { azzera(); modo.value = 'ingresso'; tocca(); });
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
export const elencoListino = computed(() => (listino.value?.voci ?? []).map((v) => ({ v, i: indice({ nome: v[1], tipo: v[2], formato: v[5], aams: v[0], barcode: v[7]?.split(' ') }), peso: v[2] === 'S' || v[2] === 'R' || v[2] === 'T' ? 0.6 : 0 })));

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

// ---------- azioni comuni ----------
const nuovoDa = (v: Voce) => ({ ...daVoce(v), listino: listino.peek()?.date[v[2]] });
/** Mette tra «i miei» un prodotto del listino e ne restituisce l'id. */
export function adotta(v: Voce, extra: Partial<Prodotto> = {}): string {
  const id = idDi(v[0]), c = corrente.prodotti.get(id);
  if (!c) registra({ k: 'prodotto', p: id, c: { ...nuovoDa(v), ...extra } });
  else if (!c.attivo || Object.keys(extra).length) {
    registra({ k: 'prodotto', p: id, c: { ...extra, attivo: true } });
  }
  return id;
}
export function abbinaBarcode(id: string, codice: string, stecca = false) {
  const p = corrente.prodotti.get(id), campo = stecca ? 'stecche' : 'barcode', gia = p?.[campo] ?? [];
  if (p && !gia.includes(codice)) registra({ k: 'prodotto', p: id, c: { [campo]: [...gia, codice] } });
}
/** I codici corti stanno solo sui pacchetti; con quelli lunghi, se il prodotto va a stecche, bisogna chiedere. */
export const puoEssereStecca = (codice: string, collo: number) => collo > 1 && codice.length > 8;

/** Di che prodotto è un codice letto, e quante confezioni vale: una, o la stecca intera. Vince l'abbinamento fatto da te. */
export function identifica(codice: string): { id: string; voce?: Voce; q: number } | null {
  const mio = corrente.perBarcode.get(codice);
  if (mio) return { id: mio.p, q: mio.stecca ? corrente.prodotti.get(mio.p)?.collo ?? 1 : 1 };
  const x = listino.peek()?.perBarre.get(codice) ?? listino.peek()?.perBarre.get(codice.replace(/^0+/, ''));
  if (!x) return null;
  const id = idDi(x.v[0]);
  return { id, voce: x.v, q: x.stecca ? corrente.prodotti.get(id)?.collo ?? colloTipico(x.v) : 1 };
}
/** Come `identifica`, ma se il prodotto non è ancora tra i miei ce lo mette: non c'è niente da compilare. */
export function riconosci(codice: string): { id: string; q: number } | null {
  const x = identifica(codice);
  if (!x) return null;
  if (x.voce) adotta(x.voce);
  else if (!corrente.prodotti.get(x.id)?.attivo) registra({ k: 'prodotto', p: x.id, c: { attivo: true } });
  return x;
}

// ---------- conta dello scaffale ----------
/** Numeri già scritti e non ancora salvati: restano anche se chiudi a metà. */
const BOZZA = 'levata-conta';
export const bozza = signal<Record<string, { q: number; t: number }>>({});
export function scriviBozza(id: string, q: number | null) {
  const { [id]: _, ...resto } = bozza.value;
  bozza.value = q === null ? resto : { ...resto, [id]: { q, t: Date.now() } };
  if (modo.value === 'negozio') localStorage.setItem(BOZZA, JSON.stringify(bozza.value));
}
/** Salva tutti i numeri insieme. Quel che si è venduto mentre contavi viene tolto. */
export function salvaConta(): number {
  const corpi: Corpo[] = [], voci = Object.entries(bozza.value);
  for (const [id] of voci) {
    const c = corrente.prodotti.get(id), v = listino.peek()?.perCodice.get(id.slice(1));
    if (!c && v) corpi.push({ k: 'prodotto', p: id, c: nuovoDa(v) });
    else if (c && !c.attivo) corpi.push({ k: 'prodotto', p: id, c: { attivo: true } });
  }
  for (const [id, { q, t }] of voci) {
    let vendute = 0;
    for (let i = corrente.vendite.length - 1; i >= 0 && corrente.vendite[i]!.t > t; i--) for (const [p, n] of corrente.vendite[i]!.r) if (p === id) vendute += n;
    corpi.push({ k: 'conta', p: id, q: Math.max(0, q - vendute) });
  }
  if (corpi.length) registra(...corpi);
  bozza.value = {};
  localStorage.removeItem(BOZZA);
  return voci.length;
}

export interface DaConfermare { barcode: string; nome: string; candidati: string[] }
const CONFERME = 'levata-da-confermare';
export const daConfermare = signal<DaConfermare[]>([]);
/** La demo non tocca l'elenco del negozio vero. */
export function impostaConferme(x: DaConfermare[]) { daConfermare.value = x; if (modo.value === 'negozio') localStorage.setItem(CONFERME, JSON.stringify(x)); }

/**
 * Tiene da soli in pari prezzi, nomi e multipli con il listino ADM. Si fida solo di un listino più recente di quello
 * già usato: un dispositivo rimasto indietro non può rimettere i prezzi vecchi.
 */
function allinea(l: Listino) {
  const corpi: Corpo[] = [], prezzi: string[] = [];
  for (const p of corrente.attivi()) {
    const v = p.aams ? l.perCodice.get(p.aams) : undefined, data = v && l.date[v[2]];
    if (!v || !data || (p.listino ?? '') >= data) continue;
    const d = daVoce(v), collo = p.listino ? p.collo : d.collo;
    if (d.prezzo === p.prezzo && d.nome === p.nome && d.peso === p.peso && d.logista === p.logista && collo === p.collo) continue;
    if (d.prezzo !== p.prezzo) prezzi.push(d.nome);
    corpi.push({ k: 'prodotto', p: p.id, c: { nome: d.nome, prezzo: d.prezzo, peso: d.peso, formato: d.formato, logista: d.logista, collo, listino: data } });
  }
  if (corpi.length) registra(...corpi);
  if (prezzi.length) dici(prezzi.length === 1 ? `Nuovo prezzo ADM per ${prezzi[0]}: già aggiornato.` : `${prezzi.length} prezzi aggiornati dal listino ADM.`);
  // Codici che prima chiedevano una conferma e adesso sono noti.
  const resta = daConfermare.value.filter((x) => { const k = l.perBarre.get(x.barcode); if (k && !k.stecca) adotta(k.v, { alias: x.nome }); return !k; });
  if (resta.length < daConfermare.value.length) impostaConferme(resta);
}
effect(() => { const l = listino.value; if (modo.value === 'negozio' && l) untracked(() => allinea(l)); });
/** Prezzi nuovi senza chiudere l'app: la cassa può restare aperta per settimane. */
export const aggiornaListino = () => ricaricaListino().then((l) => { listino.value = l; }, console.warn);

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
