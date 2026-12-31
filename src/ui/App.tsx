import { useEffect, useState } from 'preact/hooks';
import { configurata, entra, osserva, statoNuvola, utente } from '../nuvola';
import { apriDemo, apriNegozio, avviso, errore, esci, modo, pagina, vai } from '../stato';
import { Andamento } from './Andamento';
import { Cassa, letto } from './Cassa';
import { Icona, Palette, useScanner } from './comuni';
import { Impostazioni } from './Impostazioni';
import { Nota } from './Nota';
import { Scaffale } from './Scaffale';

const VOCI = [['cassa', 'Cassa'], ['nota', 'Nota'], ['scaffale', 'Scaffale'], ['andamento', 'Andamento']] as const;

/** Il segno di Levata: una paletta del tabellone. */
export const Insegna = ({ s = 44 }: { s?: number }) => (
  <svg class="insegna" width={s} height={s} viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="7" fill="#17191b" /><path d="M12 5h24a3 3 0 0 1 3 3v15.400H9V8a3 3 0 0 1 3-3z" fill="#3b4044" /><path d="M9 24.600h30V40a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3z" fill="#2b2f32" /><path d="M17.500 11h6.500v20.500h8V37H17.500z" fill="#ffc917" /><path d="M9 23.400h30v1.200H9z" fill="#17191b" /></svg>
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
        <button type="button" class="marchio" onClick={() => vai('nota')} aria-label="Levata, vai alla nota">Levata</button>
        {VOCI.map(([k, n]) => <a key={k} href={`#/${k}`} aria-current={p === k ? 'page' : undefined}><Icona n={k} s={23} /><span>{n}</span></a>)}
        <a class="ultima" href="#/impostazioni" aria-current={p === 'impostazioni' ? 'page' : undefined}><Icona n="impostazioni" s={23} /><span>Impostazioni</span>{configurata && modo.value === 'negozio' && <i class={`rete ${statoNuvola.value.replace(' ', '-')}`} title={statoNuvola.value} />}</a>
      </nav>
      {modo.value === 'demo' && <p class="demo"><span><b>Demo.</b> Negozio e vendite inventati, prezzi veri: prova pure tutto.</span><button type="button" onClick={esci}>Esci</button></p>}
      <main>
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
  return <div class="avvisi" role="status">{a && <p class={a.tono ?? ''}>{a.testo}{a.azione && <button type="button" onClick={() => { avviso.value = null; a.azione!.fai(); }}>{a.azione.nome}</button>}</p>}</div>;
}

function Ingresso() {
  const [attende, metti] = useState(''), apri = (f: () => Promise<void>, t: string) => async () => { metti(t); try { await f(); } catch (e) { console.warn(e); errore.value = (e as { code?: string }).code?.includes('popup') ? 'Finestra di accesso chiusa: riprova.' : 'Non riuscito: controlla la connessione e riprova.'; } metti(''); };
  const negato = statoNuvola.value === 'negato', serveAccesso = configurata && (!utente.value || negato);
  return (
    <div class="ingresso">
      <div class="ingresso-testo">
        <p class="nome">Levata</p>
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

/** Un pezzo di nota sul tabellone: le palette girano una volta sola, all'apertura. */
function Vetrina() {
  const righe: [string, string, string, string][] = [['ven| 2', 'Marlboro Rosse', '3 giorni', '7'], ['mer| 7', 'Terea Amber', '1 giorno', '4'], ['mar|13', 'Camel Blue', 'mai', '4'], ['mer|14', 'Winston Blue', 'mai', '3'], ['ven|16', 'MS Bionde', 'mai', '1']];
  return (
    <div class="vetrina tab" aria-hidden="true"><div class="vetrina-testa"><b>Nota di giovedì</b><span>arriva lunedì</span></div>
      <div class="vetrina-riga capo"><span>Finisce</span><span>Marca</span><span>Resti senza</span><span>Stecche</span></div>
      {righe.map(([g, n, s, q], i) => <div class={`vetrina-riga${s === 'mai' ? '' : ' tarda'}`} key={n} style={{ '--ritardo': `${i * 160}ms` }}><Palette v={g} /><b>{n}</b><span class="senza">{s}</span><Palette v={q} /></div>)}
    </div>
  );
}
