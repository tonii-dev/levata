/**
 * Collegamento tra dispositivi, su un Realtime Database di Firebase. Tutto quel che parte è cifrato: vedi cifra.ts.
 * Ogni dispositivo scrive solo il proprio registro, a pezzi di 100 eventi, e in «indice» quanti ne ha mandati: gli altri
 * guardano l'indice e scaricano quel che manca. Se qualcuno svuota il database, ogni dispositivo rimanda il suo.
 * Il conto aperto in cassa è l'unica cosa scritta da tutti: vedi conto.ts.
 */
import { computed, effect, signal, untracked } from '@preact/signals';
import { dispositivo, meta, PEZZO, pezzo } from './archivio';
import { cifra, type Cifra } from './cifra';
import { azzera, collega, gesti, type Chiuso, type Gesti, type Gesto } from './conto';
import { legame, posto, ricorda, segno, type Legame } from './legame';
import type { Evento } from './negozio';
import { modo, negozio, pagina, quandoRegistro, ricevi } from './stato';

export type StatoNuvola = 'spenta' | 'invio' | 'pari' | 'senza rete' | 'negato';
export const statoNuvola = signal<StatoNuvola>('spenta');

/** Questo dispositivo mostra in cassa lo stesso conto degli altri: si può spegnere, per esempio sul telefono. */
const DA_SOLO = 'levata-conto-solo';
export const insieme = signal(localStorage.getItem(DA_SOLO) === null);
export function condividi(si: boolean) {
  const comune = passaggio.value === 'pari';
  if (si) localStorage.removeItem(DA_SOLO); else localStorage.setItem(DA_SOLO, '1');
  insieme.value = si;
  if (!si && comune) azzera(); // il conto comune resta agli altri: tenerne una copia qui lo farebbe incassare due volte
}
const confermato = signal<boolean | null>(null);
/** pari = gli altri schermi vedono questo conto; solo = non ci arriva, e va incassato dove si sono passati i prodotti */
export const passaggio = computed<'spento' | 'pari' | 'solo'>(() => {
  if (!legame.value || !insieme.value) return 'spento';
  if (confermato.value !== null) return confermato.value ? 'pari' : 'solo';
  return statoNuvola.value === 'senza rete' || statoNuvola.value === 'negato' ? 'solo' : 'spento';
});
/** Un conto appena incassato da un altro schermo, mentre qui si guarda la cassa. */
export const chiusoAltrove = signal<Chiuso | null>(null);

/** Si chiama una volta sola. Il collegamento vive finché il negozio è aperto: la demo non lo tocca. */
export function avviaNuvola() {
  ricorda().then((l) => { if (l) legame.value = l; }, console.warn);
  effect(() => { const l = legame.value; return l && modo.value === 'negozio' ? untracked(() => segui(l)) : undefined; });
}

type FB = typeof import('firebase/database');
interface Stanza { f: FB; db: ReturnType<FB['getDatabase']>; radice: string; c: Cifra; d: string }

function segui(l: Legame): () => void {
  let vivo = true, ferma: (() => void) | undefined;
  statoNuvola.value = navigator.onLine ? 'invio' : 'senza rete';
  const parti = async () => {
    const [app, f, d] = await Promise.all([import('firebase/app'), import('firebase/database'), dispositivo()]);
    if (!vivo) return;
    const db = f.getDatabase(app.getApps().find((x) => x.name === l.stanza) ?? app.initializeApp({ databaseURL: l.url }, l.stanza));
    f.goOnline(db);
    const s: Stanza = { f, db, radice: posto(l.stanza), c: cifra(l.chiave), d }, lascia = seguiRegistro(s, l);
    const conto = effect(() => (insieme.value ? untracked(() => seguiConto(s)) : undefined));
    ferma = () => { conto(); lascia(); f.goOffline(db); };
  };
  // Alla primissima apertura senza rete manca anche il programma per collegarsi: si riprova quando torna.
  const prova = () => { parti().catch((e) => { console.warn('collegamento', e); if (vivo) { statoNuvola.value = 'senza rete'; addEventListener('online', prova, { once: true }); } }); };
  prova();
  return () => { vivo = false; removeEventListener('online', prova); ferma?.(); statoNuvola.value = 'spenta'; };
}

function seguiRegistro({ f, db, radice, c, d }: Stanza, l: Legame): () => void {
  const qui = (p: string) => f.ref(db, `${radice}/${p}`);
  let vivo = true, collegato = false, indice: Record<string, unknown> | null = null, mandati = 0, occupato = false, ancora = false, riprova: ReturnType<typeof setTimeout> | undefined;
  const avuti = new Map<string, number>();
  for (const e of negozio.peek().eventi) if (e.d !== d) avuti.set(e.d, Math.max(avuti.get(e.d) ?? 0, e.n + 1));
  const dopo = () => { clearTimeout(riprova); riprova = setTimeout(() => { riprova = undefined; confronta(); }, 15_000); };

  const manda = async () => {
    const prossimo = (await meta<number>('prossimo')) ?? 0;
    while (vivo && collegato && mandati < prossimo) {
      statoNuvola.value = 'invio';
      const k = Math.floor(mandati / PEZZO), ev = await pezzo(d, k), n = (ev.at(-1)?.n ?? -1) + 1;
      if (n <= mandati) break;
      await f.update(f.ref(db, radice), { [`log/${d}/${k}`]: c.chiudi(ev, `log/${d}/${k}`), [`indice/${d}`]: c.chiudi(n, `indice/${d}`) });
      mandati = n;
    }
  };
  /** Prende dagli altri quel che qui manca, otto pezzi alla volta. */
  const prendi = async () => {
    for (const [da, v] of Object.entries(indice ?? {})) {
      const n = da === d ? 0 : c.apri<number>(v, `indice/${da}`) ?? 0, primo = avuti.get(da) ?? 0, arrivati: Evento[] = [];
      if (n <= primo) continue;
      const pezzi = Array.from({ length: Math.ceil(n / PEZZO) - Math.floor(primo / PEZZO) }, (_, i) => Math.floor(primo / PEZZO) + i);
      while (vivo && pezzi.length) for (const ev of await Promise.all(pezzi.splice(0, 8).map(async (k) => c.apri<Evento[]>((await f.get(qui(`log/${da}/${k}`))).val(), `log/${da}/${k}`)))) arrivati.push(...(ev ?? []));
      if (!vivo) return;
      if (arrivati.length) ricevi(arrivati);
      avuti.set(da, n);
    }
  };
  // Con due schede aperte nello stesso browser invia una alla volta, altrimenti un pezzo vecchio può coprirne uno nuovo.
  const inFila = (g: () => Promise<void>) => (navigator.locks ? navigator.locks.request(`levata-${l.stanza}`, g) : g());
  const confronta = async () => {
    if (occupato) { ancora = true; return; }
    if (!vivo || !collegato || !indice || riprova) return;
    occupato = true;
    try {
      do { ancora = false; await prendi(); await inFila(manda); } while (ancora && vivo && collegato);
      if (vivo && collegato) statoNuvola.value = 'pari';
    } catch (e) { console.warn('sincronizzazione', e); if (vivo) { statoNuvola.value = 'senza rete'; dopo(); } } finally { occupato = false; }
  };

  const staccaRete = f.onValue(f.ref(db, '.info/connected'), (s) => {
    collegato = s.val() === true;
    if (collegato) { clearTimeout(riprova); riprova = undefined; void confronta(); } else if (indice || !navigator.onLine) statoNuvola.value = 'senza rete';
  });
  const staccaIndice = f.onValue(qui('indice'), (s) => {
    indice = (s.val() as Record<string, unknown> | null) ?? {};
    mandati = c.apri<number>(indice[d], `indice/${d}`) ?? 0;
    void confronta();
  }, (e) => { console.warn('indice', e); statoNuvola.value = 'negato'; });
  // Se il database è stato svuotato, il codice deve continuare a valere per i dispositivi nuovi.
  f.get(qui('segno')).then((s) => { if (vivo && c.apri(s.val(), 'segno') !== 'levata') return f.set(qui('segno'), segno(l)); }).catch((e) => console.warn('segno', e));
  // Se dopo qualche secondo non c'è ancora nessuna risposta, si lavora da soli e lo si dice.
  const attesa = setTimeout(() => { if (!indice && statoNuvola.value === 'invio') statoNuvola.value = 'senza rete'; }, 6000);
  const smetti = quandoRegistro(() => void confronta()), fuori = () => { statoNuvola.value = 'senza rete'; };
  addEventListener('offline', fuori);
  return () => { vivo = false; clearTimeout(riprova); clearTimeout(attesa); staccaRete(); staccaIndice(); smetti(); removeEventListener('offline', fuori); };
}

/** Il conto aperto, lo stesso su tutti gli schermi. Quel che si tocca qui si vede subito, e agli altri arriva appena c'è rete. */
function seguiConto({ f, db, radice, c, d }: Stanza): () => void {
  const rif = f.ref(db, `${radice}/cassa`);
  let ultimo: string | undefined, primo = true, collegato = false, inVolo = 0, dubbio: ReturnType<typeof setTimeout> | undefined;
  const valuta = () => {
    if (collegato && !primo && !inVolo) { clearTimeout(dubbio); dubbio = undefined; confermato.value = true; }
    else dubbio ??= setTimeout(() => { confermato.value = false; }, 4000);
  };
  const staccaRete = f.onValue(f.ref(db, '.info/connected'), (s) => { collegato = s.val() === true; valuta(); });
  const stacca = f.onValue(rif, (s) => {
    const x = s.val() as { g?: Record<string, { a?: string; q?: string }>; u?: string } | null, g: Gesti = {};
    for (const [k, y] of Object.entries(x?.g ?? {})) {
      const q = c.apri<number>(y.q, `cassa/g/${k}/q`);
      g[k] = { ...c.apri<Gesto>(y.a, `cassa/g/${k}`), ...(q === undefined ? {} : { q }) } as Gesto; // senza prodotto non conta: vedi conto.ts
    }
    gesti.value = g;
    const u = c.apri<Chiuso>(x?.u, 'cassa/u');
    if (!primo && u && u.id !== ultimo && u.d !== d && pagina.value === 'cassa') chiusoAltrove.value = u;
    ultimo = u?.id; primo = false;
    valuta();
  }, (e) => { console.warn('conto', e); collega(); confermato.value = false; });
  collega((m, chiuso) => {
    const v: Record<string, string | null> = {};
    for (const [k, x] of Object.entries(m)) {
      if (!x) v[`g/${k}`] = null;
      else if (x.p) v[`g/${k}/a`] = c.chiudi(x, `cassa/g/${k}`);
      else v[`g/${k}/q`] = c.chiudi(x.q, `cassa/g/${k}/q`);
    }
    if (chiuso) v.u = c.chiudi(chiuso, 'cassa/u');
    inVolo++; valuta();
    f.update(rif, v).catch((e) => console.warn('conto', e)).finally(() => { inVolo--; valuta(); });
  });
  const caduta = () => { confermato.value = false; };
  addEventListener('offline', caduta);
  return () => { stacca(); staccaRete(); collega(); clearTimeout(dubbio); confermato.value = null; removeEventListener('offline', caduta); };
}
