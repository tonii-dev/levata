/**
 * Lettore a pistola: scrive cifre velocissime e chiude con Invio. Qui si riconosce dal ritmo dei tasti, ovunque sia
 * il cursore, e l'Invio viene fermato: se un tasto della cassa era selezionato non viene premuto per sbaglio.
 */
import { useEffect, useRef } from 'preact/hooks';

type Ascolto = (codice: string) => void;
const pila: { f: Ascolto; sopra: boolean }[] = [];
let buffer = '', ultimo = 0;
/** Il campo con il cursore e cosa c'era scritto prima della raffica: dopo la lettura torna com'era. */
let campo: HTMLInputElement | null = null, prima = '';

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const ora = e.timeStamp;
  if (ora - ultimo > 80) buffer = '';
  if (/^[0-9A-Za-z]$/.test(e.key)) {
    if (!buffer) { campo = document.activeElement instanceof HTMLInputElement ? document.activeElement : null; prima = campo?.value ?? ''; }
    buffer += e.key; ultimo = ora; return;
  }
  if ((e.key === 'Enter' || e.key === 'Tab') && buffer.length >= 6 && /\d{5}/.test(buffer)) {
    e.preventDefault(); e.stopImmediatePropagation();
    const codice = buffer;
    buffer = '';
    if (campo && campo.value !== prima) { campo.value = prima; campo.dispatchEvent(new Event('input', { bubbles: true })); }
    leggi(codice);
  }
}, true);

export function leggi(codice: string) { (pila.findLast((x) => x.sopra) ?? pila[pila.length - 1])?.f(codice); }

/** Finché il componente è a schermo, i codici letti arrivano a lui: l'ultimo aperto vince, e un foglio vince sulla pagina. */
export function useScanner(f: Ascolto, attivo = true, sopra = false) {
  const rif = useRef(f);
  rif.current = f;
  useEffect(() => {
    if (!attivo) return;
    const v = { f: (c: string) => rif.current(c), sopra };
    pila.push(v);
    return () => { pila.splice(pila.indexOf(v), 1); };
  }, [attivo]);
}

let audio: AudioContext | undefined;
export function bip(bene = true) {
  try {
    audio ??= new AudioContext();
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    o.frequency.value = bene ? 1250 : 220; o.type = bene ? 'sine' : 'square';
    g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (bene ? 0.09 : 0.25));
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.3);
  } catch { /* senza audio si lavora lo stesso */ }
}
