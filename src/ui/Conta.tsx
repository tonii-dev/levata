/** Conta veloce: un prodotto alla volta, tastierone, e avanti. Con lo scanner salta al prodotto passato. */
import { useMemo, useState } from 'preact/hooks';
import { istante, giornoDi } from '../calendario';
import { adesso, attivi, dici, negozio, registra } from '../stato';
import { Foglio, Icona, Segmenti, Sotto, useScanner, Vuoto } from './comuni';

export function Conta({ chiudi, solo = [] }: { chiudi: () => void; solo?: string[] }) {
  const neg = negozio.value;
  const [quali, scegli] = useState<'dubbi' | 'tutti'>(solo.length ? 'dubbi' : 'tutti');
  // L'elenco si fissa all'apertura: contando non deve cambiare sotto le dita.
  const elenco = useMemo(() => {
    const tutti = attivi.peek().filter((p) => p.tipo !== 'X'), s = new Set(solo);
    return (quali === 'dubbi' ? tutti.filter((p) => s.has(p.id)) : tutti).map((p) => p.id);
  }, [quali]);
  const [i, vai] = useState(0), [stecche, metti1] = useState(''), [sfusi, metti2] = useState(''), [campo, su] = useState<'stecche' | 'sfusi'>('stecche');
  const p = neg.prodotti.get(elenco[i] ?? '');
  const inizio = useMemo(() => Date.now(), []), fatti = elenco.filter((id) => (neg.quantita(id).conta ?? 0) >= inizio).length;
  const spostati = (n: number) => { vai(n); metti1(''); metti2(''); su('stecche'); };

  useScanner((c) => {
    const id = neg.perBarcode.get(c), k = id ? elenco.indexOf(id) : -1;
    spostati(k >= 0 ? k : i);
    if (k < 0) dici('Questo codice non è tra i prodotti da contare.', undefined, 'male');
  });
  if (!p) return (
    <Foglio titolo="Conta lo scaffale" chiudi={chiudi} piede={<button type="button" class="pieno" onClick={chiudi}>Chiudi</button>}>
      <Vuoto titolo={fatti ? 'Conta finita' : 'Niente da contare'}><p>{fatti ? `Hai contato ${fatti} prodotti: la nota ora usa questi numeri.` : 'Aggiungi prima qualche prodotto dallo scaffale.'}</p></Vuoto>
    </Foglio>
  );
  const uno = p.collo === 1, tot = (+stecche || 0) * p.collo + (+sfusi || 0), g = neg.quantita(p.id);
  const ultima = g.conta ? giornoDi(adesso.value) - giornoDi(istante(giornoDi(g.conta))) : null;
  const premi = (k: string) => {
    const [v, m] = campo === 'stecche' && !uno ? [stecche, metti1] : [sfusi, metti2];
    m(k === '←' ? v.slice(0, -1) : (v + k).replace(/^0+(?=\d)/, '').slice(0, 4));
  };
  const conferma = () => { registra({ k: 'conta', p: p.id, q: tot }); spostati(i + 1); };
  const nome = p.tipo === 'S' || p.tipo === 'R' ? ['Stecche', 'Pacchetti sfusi'] : ['Colli', 'Confezioni sfuse'];
  return (
    <Foglio titolo="Conta lo scaffale" chiudi={chiudi} piede={<><button type="button" onClick={() => spostati(Math.max(0, i - 1))} disabled={!i}>Indietro</button><button type="button" onClick={() => spostati(i + 1)}>Salta</button><button type="button" class="pieno" onClick={conferma}>{stecche || sfusi ? `Sono ${tot}, avanti` : 'Zero, avanti'}</button></>}>
      <div class="conta" autofocus onKeyDown={(e) => { if (/^\d$/.test(e.key)) premi(e.key); else if (e.key === 'Backspace') premi('←'); else if (e.key === 'Enter') { e.preventDefault(); conferma(); } else if (e.key === 'Tab' && !uno) { e.preventDefault(); su(campo === 'stecche' ? 'sfusi' : 'stecche'); } }} tabIndex={-1}>
        {solo.length > 0 && <Segmenti etichetta="Cosa contare" v={quali} cambia={(v) => { scegli(v); vai(0); }} voci={[['dubbi', `Solo i dubbi (${solo.length})`], ['tutti', 'Tutto lo scaffale']]} />}
        <progress value={i} max={elenco.length} aria-label={`Prodotto ${i + 1} di ${elenco.length}`} />
        <h3>{p.nome}</h3><p><Sotto p={p} /><span class="sotto"> · {g.nota ? `me ne risultano ${g.q}${ultima !== null ? `, contate ${ultima === 0 ? 'oggi' : `${ultima} giorni fa`}` : ''}` : 'mai contate'}</span></p>
        <div class="campi">
          {!uno && <button type="button" class={campo === 'stecche' ? 'su' : ''} onClick={() => su('stecche')}><b>{stecche || '0'}</b>{nome[0]} da {p.collo}</button>}
          <button type="button" class={campo === 'sfusi' || uno ? 'su' : ''} onClick={() => su('sfusi')}><b>{sfusi || '0'}</b>{nome[1]}</button>
        </div>
        <div class="tasti">{['1', '2', '3', '4', '5', '6', '7', '8', '9', '←', '0'].map((k) => <button key={k} type="button" onClick={() => premi(k)} aria-label={k === '←' ? 'Cancella una cifra' : k}>{k}</button>)}
          <button type="button" onClick={() => (campo === 'stecche' && !uno ? su('sfusi') : conferma())} aria-label={campo === 'stecche' && !uno ? 'Passa agli sfusi' : 'Conferma'}><Icona n={campo === 'stecche' && !uno ? 'avanti' : 'fatto'} /></button></div>
      </div>
    </Foglio>
  );
}
