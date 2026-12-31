/**
 * Collegamento tra dispositivi (Firebase, solo se configurato).
 * Ogni dispositivo scrive soltanto i propri documenti e legge quelli degli altri: niente sovrascritture.
 * Un documento contiene fino a 100 eventi, così anche un anno di vendite si scarica con poche letture.
 * Il conto aperto in cassa è l'unico documento scritto da tutti: vedi conto.ts.
 */
import { computed, effect, signal, untracked } from '@preact/signals';
import { dispositivo, meta, PEZZO, pezzo, scriviMeta } from './archivio';
import { azzera, collega, gesti, type Chiuso, type Gesti } from './conto';
import { CONFIG, EMULATORE } from './firebase.config';
import type { Evento } from './negozio';
import { modo, pagina, quandoRegistro, ricevi } from './stato';

export const configurata = CONFIG !== null;
export const NEGOZIO = 'main';
export type StatoNuvola = 'spenta' | 'accesso' | 'negato' | 'invio' | 'pari' | 'senza rete';
export const statoNuvola = signal<StatoNuvola>(configurata ? 'accesso' : 'spenta');
export const utente = signal<{ uid: string; email: string; nome: string } | null>(null);
export const soci = signal<{ proprietario: boolean; members: string[] } | null>(null);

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
/** pari = gli altri schermi vedono questo conto; solo = non ci arriva, e va incassato da qui */
export const passaggio = computed<'spento' | 'pari' | 'solo'>(() => {
  if (!configurata || !insieme.value) return 'spento';
  if (confermato.value !== null) return confermato.value ? 'pari' : 'solo';
  return statoNuvola.value === 'senza rete' ? 'solo' : 'spento';
});
/** Un conto appena incassato da un altro schermo, mentre qui si guarda la cassa. */
export const chiusoAltrove = signal<Chiuso | null>(null);

type SDK = Awaited<ReturnType<typeof carica>>;
let sdk: Promise<SDK> | undefined;
async function carica() {
  const [app, auth, fs] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]);
  const a = app.initializeApp(CONFIG!), au = auth.getAuth(a), db = fs.getFirestore(a);
  if (EMULATORE) { auth.connectAuthEmulator(au, 'http://127.0.0.1:9099', { disableWarnings: true }); fs.connectFirestoreEmulator(db, '127.0.0.1', 8080); }
  return { auth, fs, au, db };
}
const prendi = () => (sdk ??= carica());

/** Segue l'accesso; quando c'è un utente abilitato parte la sincronizzazione. */
export async function osserva(quando: (dentro: boolean) => void) {
  if (!configurata) return;
  const { auth, au } = await prendi();
  let ferma: (() => void) | undefined;
  auth.onAuthStateChanged(au, async (u) => {
    ferma?.(); ferma = undefined;
    utente.value = u ? { uid: u.uid, email: u.email ?? '', nome: u.displayName ?? '' } : null;
    if (!u) { statoNuvola.value = 'accesso'; quando(false); return; }
    try { ferma = await sincronizza(u.uid, quando); quando(true); } catch (e) {
      const negato = (e as { code?: string }).code === 'permission-denied';
      statoNuvola.value = negato ? 'negato' : 'senza rete';
      quando(!negato); // senza rete si lavora lo stesso, con i dati sul dispositivo
      if (!negato) { const riprova = () => { removeEventListener('online', riprova); if (au.currentUser === u) sincronizza(u.uid, quando).then((f) => { ferma = f; }, () => { addEventListener('online', riprova); }); }; addEventListener('online', riprova); ferma = () => removeEventListener('online', riprova); }
    }
  });
}
export async function entra() {
  const { auth, au } = await prendi();
  if (EMULATORE) { // prove locali: ?chi=nome entra come nome@prova.test, senza finestre
    const chi = new URLSearchParams(location.search).get('chi') ?? 'titolare';
    await auth.signInWithCredential(au, auth.GoogleAuthProvider.credential(JSON.stringify({ sub: chi, email: `${chi}@prova.test`, email_verified: true })));
    return;
  }
  await auth.signInWithPopup(au, new auth.GoogleAuthProvider());
}
export async function esciNuvola() { const { auth, au } = await prendi(); await auth.signOut(au); }

export async function impostaSoci(members: string[]) {
  const { fs, db } = await prendi();
  const puliti = [...new Set(members.map((m) => m.trim().toLowerCase()).filter(Boolean))];
  await fs.updateDoc(fs.doc(db, 'shops', NEGOZIO), { members: puliti });
  if (soci.value) soci.value = { ...soci.value, members: puliti };
}

async function sincronizza(uid: string, quando: (dentro: boolean) => void): Promise<() => void> {
  const { fs, db } = await prendi();
  const neg = fs.doc(db, 'shops', NEGOZIO), log = fs.collection(db, 'shops', NEGOZIO, 'log');
  statoNuvola.value = 'invio';
  let s = await fs.getDoc(neg);
  if (!s.exists()) { await fs.setDoc(neg, { owner: uid, members: [] }); s = await fs.getDoc(neg); } // il primo che entra è il titolare
  const dati = s.data() as { owner: string; members: string[] };
  soci.value = { proprietario: dati.owner === uid, members: dati.members };

  const d = await dispositivo();
  let vivo = true, occupato = false, ancora = false, riprova: ReturnType<typeof setTimeout> | undefined;
  const invia = async () => {
    if (occupato) { ancora = true; return; }
    occupato = true;
    try {
      do {
        ancora = false;
        const prossimo = (await meta<number>('prossimo')) ?? 0;
        for (let fatto = (await meta<number>('inviati')) ?? 0; vivo && fatto < prossimo; ) {
          statoNuvola.value = navigator.onLine ? 'invio' : 'senza rete';
          const c = Math.floor(fatto / PEZZO), ev = await pezzo(d, c);
          if (!ev.length) break;
          await fs.setDoc(fs.doc(log, `${d}-${String(c).padStart(6, '0')}`), { d, c, at: fs.serverTimestamp(), ev: JSON.stringify(ev) });
          fatto = ev[ev.length - 1]!.n + 1;
          await scriviMeta('inviati', fatto);
        }
      } while (ancora && vivo);
      if (vivo) statoNuvola.value = 'pari';
    } catch (e) {
      console.warn('invio', e);
      if (vivo) { statoNuvola.value = 'senza rete'; clearTimeout(riprova); riprova = setTimeout(invia, 15_000); }
    } finally { occupato = false; }
  };

  const visto = (await meta<number>('visto')) ?? 0;
  // Dieci minuti di margine: un documento scritto mentre leggevamo non deve sfuggire. I doppioni vengono ignorati.
  const stacca = fs.onSnapshot(fs.query(log, fs.where('at', '>', fs.Timestamp.fromMillis(Math.max(0, visto - 600_000))), fs.orderBy('at')), (snap) => {
    const arrivati: Evento[] = [];
    let max = 0;
    for (const x of snap.docChanges()) {
      const v = x.doc.data() as { d: string; ev: string; at: { toMillis(): number } | null };
      if (x.type === 'removed' || !v.at) continue;
      max = Math.max(max, v.at.toMillis());
      if (v.d !== d) arrivati.push(...(JSON.parse(v.ev) as Evento[]));
    }
    if (arrivati.length) ricevi(arrivati);
    if (max && !snap.metadata.fromCache) scriviMeta('visto', max).catch(console.error);
  }, (e) => { console.warn('ascolto', e); const negato = e.code === 'permission-denied'; statoNuvola.value = negato ? 'negato' : 'senza rete'; if (negato) { vivo = false; quando(false); } });

  const lascia = effect(() => (insieme.value ? untracked(() => seguiConto(fs, db, d)) : undefined));
  const smetti = quandoRegistro(invia), rete = () => invia();
  addEventListener('online', rete);
  const fuori = () => { statoNuvola.value = 'senza rete'; };
  addEventListener('offline', fuori);
  void invia();
  return () => { vivo = false; clearTimeout(riprova); stacca(); lascia(); smetti(); removeEventListener('online', rete); removeEventListener('offline', fuori); };
}

/** Il conto aperto, lo stesso su tutti gli schermi. Quel che si tocca qui si vede subito, e agli altri arriva appena c'è rete. */
function seguiConto(fs: SDK['fs'], db: SDK['db'], d: string): () => void {
  const rif = fs.doc(db, 'shops', NEGOZIO, 'cassa', 'conto'), remoto = signal<Gesti | null>(null);
  let ultimo: string | undefined, primo = true, dubbio: ReturnType<typeof setTimeout> | undefined;
  const incerto = () => { dubbio ??= setTimeout(() => { confermato.value = false; }, 4000); };
  const certo = () => { clearTimeout(dubbio); dubbio = undefined; confermato.value = true; };
  const mostra = effect(() => { if (modo.value === 'negozio' && remoto.value) gesti.value = remoto.value; });
  const stacca = fs.onSnapshot(rif, { includeMetadataChanges: true }, (s) => {
    const x = s.data() as { g?: Gesti; u?: Chiuso } | undefined, { fromCache, hasPendingWrites } = s.metadata;
    remoto.value = x?.g ?? {};
    if (fromCache || hasPendingWrites) incerto(); else certo();
    if (fromCache) return;
    if (!primo && x?.u && x.u.id !== ultimo && x.u.d !== d && modo.value === 'negozio' && pagina.value === 'cassa') chiusoAltrove.value = x.u;
    ultimo = x?.u?.id; primo = false;
  }, (e) => { console.warn('conto', e); collega(); remoto.value = null; confermato.value = false; });
  collega((m, chiuso) => {
    if (modo.peek() !== 'negozio') return;
    const g = Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v ?? fs.deleteField()]));
    fs.setDoc(rif, { g, ...(chiuso ? { u: chiuso } : {}) }, { merge: true }).catch((e) => console.warn('conto', e));
  });
  const caduta = () => { confermato.value = false; };
  addEventListener('offline', caduta);
  return () => { stacca(); mostra(); collega(); clearTimeout(dubbio); confermato.value = null; removeEventListener('offline', caduta); };
}
