import { useEffect, useState } from 'preact/hooks';
import { configurata, entra, osserva, statoNuvola, utente } from '../nuvola';
import { apriDemo, apriNegozio, avviso, errore, esci, modo, pagina, vai } from '../stato';
import { Andamento } from './Andamento';
import { Cassa, letto } from './Cassa';
import { Icona, useScanner } from './comuni';
import { Impostazioni } from './Impostazioni';
import { Nota } from './Nota';
import { Scaffale } from './Scaffale';

const VOCI = [['nota', 'Nota'], ['cassa', 'Cassa'], ['scaffale', 'Scaffale'], ['andamento', 'Andamento']] as const;

/** L'insegna: la T dei tabaccai. */
export const Insegna = ({ s = 44 }: { s?: number }) => (
  <svg class="insegna" width={s} height={s} viewBox="0 0 48 48" aria-hidden="true"><rect x="1" y="1" width="46" height="46" rx="7" fill="#12306e" /><rect x="3.500" y="3.500" width="41" height="41" rx="5" fill="none" stroke="#fff" stroke-width="1.600" opacity=".55" /><path d="M11 12h26v8h-3.200c-.4-2.300-1.300-3-3.600-3h-2.700v16.500c0 1.700.6 2.200 3 2.500V38h-13v-2c2.400-.3 3-.8 3-2.500V17h-2.700c-2.300 0-3.200.7-3.600 3H11z" fill="#fff" /></svg>
);

export function App() {
  const dove = `${modo.value}/${pagina.value.split('/')[0]}`;
  useEffect(() => { scrollTo(0, 0); }, [dove]);
  // Vale anche quando l'app si riapre già dentro il negozio: è qui che riparte la sincronizzazione.
  useEffect(() => {
    if (configurata) void osserva((dentro) => {
      if (dentro && modo.value === 'ingresso') void apriNegozio();
      if (!dentro && modo.value === 'negozio') esci();
    }).catch(console.warn);
  }, []);
  if (modo.value === 'avvio') return <div class="avvio"><Insegna s={72} /></div>;
  if (modo.value === 'ingresso') return <><Ingresso /><Avvisi /></>;
  const p = pagina.value.split('/')[0];
  return (
    <div class="app">
      <nav class="menu" aria-label="Sezioni">
        <button type="button" class="marchio" onClick={() => vai('nota')} aria-label="Levata, vai alla nota"><Insegna /></button>
        {VOCI.map(([k, n]) => <a key={k} href={`#/${k}`} aria-current={p === k ? 'page' : undefined}><Icona n={k} s={23} /><span>{n}</span></a>)}
        <a class="ultima" href="#/impostazioni" aria-current={p === 'impostazioni' ? 'page' : undefined}><Icona n="impostazioni" s={23} /><span>Impostazioni</span>{configurata && modo.value === 'negozio' && <i class={`rete ${statoNuvola.value.replace(' ', '-')}`} title={statoNuvola.value} />}</a>
      </nav>
      <main>
        {modo.value === 'demo' && <p class="demo"><span><b>Demo.</b> Negozio e vendite inventati, prezzi veri. Prova tutto, non si rompe niente.</span><button type="button" onClick={esci}>Esci</button></p>}
        {errore.value && <p class="striscia attento" role="alert"><Icona n="brace" /><span>{errore.value}</span></p>}
        <ScannerOvunque pagina={p!} />
        {p === 'cassa' ? <Cassa /> : p === 'scaffale' ? <Scaffale /> : p === 'andamento' ? <Andamento /> : p === 'impostazioni' ? <Impostazioni /> : <Nota />}
      </main>
      <Avvisi />
    </div>
  );
}

/** Nelle pagine senza un uso proprio dello scanner, un codice letto apre la cassa con il prodotto già dentro. */
function ScannerOvunque({ pagina: p }: { pagina: string }) {
  useScanner((c) => { vai('cassa'); letto(c); }, p === 'andamento' || p === 'impostazioni');
  return null;
}

function Avvisi() {
  const a = avviso.value;
  return <div class="avvisi" role="status">{a && <p class={a.tono ?? ''}>{a.testo}{a.azione && <button type="button" onClick={() => { a.azione!.fai(); avviso.value = null; }}>{a.azione.nome}</button>}</p>}</div>;
}

function Ingresso() {
  const [attende, metti] = useState(''), apri = (f: () => Promise<void>, t: string) => async () => { metti(t); try { await f(); } catch (e) { console.warn(e); errore.value = (e as { code?: string }).code?.includes('popup') ? 'Finestra di accesso chiusa: riprova.' : 'Non riuscito: controlla la connessione e riprova.'; } metti(''); };
  const negato = statoNuvola.value === 'negato', serveAccesso = configurata && (!utente.value || negato);
  return (
    <div class="ingresso">
      <div class="ingresso-testo">
        <Insegna s={64} />
        <h1>La nota delle sigarette si fa da sola.</h1>
        <p>Levata sa quanto vendi, cosa sta arrivando e quando finisce ogni marca. Tu guardi i pochi casi dubbi, prendi il file per Logista e hai finito.</p>
        <div class="gesti">
          {serveAccesso ? <button type="button" class="pieno grande" disabled={!!attende} onClick={apri(entra, 'entro')}>{attende === 'entro' ? 'Apro Google…' : 'Entra con Google'}</button>
            : <button type="button" class="pieno grande" disabled={!!attende} onClick={apri(apriNegozio, 'apro')}>Apri il mio negozio</button>}
          <button type="button" class="grande" disabled={!!attende} onClick={apri(apriDemo, 'demo')}>{attende === 'demo' ? 'Preparo il negozio…' : 'Guarda la demo'}</button>
        </div>
        {negato && <p class="striscia attento" role="alert"><Icona n="brace" /><span><b>{utente.value?.email} non è autorizzato.</b> Chiedi al titolare di aggiungerti nelle impostazioni.</span></p>}
        {errore.value && !negato && <p class="striscia attento" role="alert"><Icona n="brace" /><span>{errore.value}</span></p>}
        <p class="sotto">{configurata ? 'I dati del negozio li vede solo chi autorizzi tu.' : 'I dati restano su questo dispositivo.'} Listino ufficiale ADM, 4.385 prodotti.</p>
      </div>
      <Vetrina />
    </div>
  );
}

/** Tre righe vere della nota, animate una volta sola: la sigaretta si consuma, l'ordine la riallunga. */
function Vetrina() {
  const righe: [string, string, number, number, string][] = [['Marlboro Rosse', 'Finisce sabato', 38, 88, '6'], ['Terea Amber', 'Vende il 35% in più', 52, 92, '4'], ['MS Bionde', 'Ti basta fino a lunedì', 81, 81, '0']];
  return (
    <div class="vetrina" aria-hidden="true"><div class="vetrina-testa"><b>Nota di giovedì</b><span>arriva lunedì</span></div>
      {righe.map(([n, m, a, b, q], i) => <div class="vetrina-riga" key={n} style={{ '--a': `${a}%`, '--b': `${b}%`, '--i': i }}><span><b>{n}</b><small>{m}</small></span><div class="sig"><i class="filtro" /><div class="corpo"><i class="carta" />{b > a && <i class="nuova" />}<i class="brace" /><i class="tacca" style={{ left: '55%' }} /></div></div><strong>{q}<small>stecche</small></strong></div>)}
    </div>
  );
}

