/** Collegare PC, touch e telefono: dal primo nasce un codice, sugli altri lo si scrive. */
import { useState } from 'preact/hooks';
import { leggibile } from '../cifra';
import { crea, entra, Errore, portaTutto, salva, type Guasto, type Legame } from '../legame';
import { apriNegozio, quantiEventi, ricomincia } from '../stato';
import { Foglio, Icona, numero } from './comuni';

const GUASTI: Record<Guasto, string> = {
  rete: 'Non riesco a raggiungere il database: controlla internet e riprova.',
  progetto: 'Non trovo questo progetto Firebase, o non ha un Realtime Database. Controlla il nome.',
  chiuso: 'Questo database non accetta scritture: le sue regole sono chiuse.',
  codice: 'Codice non trovato in questo progetto. Ricontrollalo sull’altro dispositivo.',
  occupato: 'In questo progetto c’è già un negozio Levata. Se è il tuo, entra con il suo codice.',
};

export const Codice = ({ l }: { l: Legame }) => (
  <div class="tab codice"><p>Sull’altro dispositivo apri Levata, tocca <b>Ho un codice</b> e scrivi:</p>
    <dl><dt>Progetto</dt><dd>{l.progetto}</dd><dt>Codice</dt><dd>{leggibile(l.codice)}</dd></dl></div>
);

export function Collega({ inizio, chiudi }: { inizio: 'crea' | 'entra'; chiudi: () => void }) {
  const [modo, cambia] = useState(inizio), [progetto, m1] = useState(''), [codice, m2] = useState(''), [attende, aspetta] = useState(false), [male, segna] = useState<Guasto | null>(null);
  const [fatto, chiuso] = useState<Legame | null>(null), [prove, chiedi] = useState<{ l: Legame; n: number } | null>(null);
  const fai = async (f: () => Promise<void>) => { aspetta(true); segna(null); try { await f(); } catch (e) { console.warn(e); segna(e instanceof Errore ? e.che : 'rete'); } aspetta(false); };
  const nuovo = (comunque: boolean) => fai(async () => { const l = await crea(progetto, comunque); await portaTutto(l); await salva(l); chiuso(l); });
  const dentro = async (l: Legame, butta: boolean) => { if (butta) await ricomincia(); else await portaTutto(l); await salva(null); await apriNegozio(); await salva(l); chiudi(); };
  const prova = () => fai(async () => { const l = await entra(progetto, codice), n = await quantiEventi(); if (n) chiedi({ l, n }); else await dentro(l, false); });

  if (fatto) return <Foglio titolo="Collegato" chiudi={chiudi} piede={<button type="button" class="pieno" onClick={chiudi}>Ho finito</button>}>
    <Codice l={fatto} /><p>Il codice apre i dati del negozio: dallo solo a chi ci lavora. Lo ritrovi qui nelle impostazioni.</p></Foglio>;
  if (prove) return <Foglio titolo="Qui ci sono già dei dati" chiudi={chiudi}>
    <p>Su questo dispositivo ci sono {numero(prove.n)} registrazioni. Se erano prove, cancellale: altrimenti si sommano a quelle del negozio.</p>
    <ul class="scelte"><li><button type="button" disabled={attende} onClick={() => fai(() => dentro(prove.l, true))}><span><b>Erano prove: cancellale ed entra</b><span class="sotto">Da qui spariscono per sempre. Quelle del negozio restano.</span></span></button></li>
      <li><button type="button" disabled={attende} onClick={() => fai(() => dentro(prove.l, false))}><span><b>Sono vere: uniscile al negozio</b><span class="sotto">Vendite, conte e prodotti di qui vanno anche sugli altri.</span></span></button></li></ul></Foglio>;
  return (
    <Foglio titolo={modo === 'crea' ? 'Collega altri dispositivi' : 'Entra nel negozio'} chiudi={chiudi}>
      <p>{modo === 'crea' ? 'Scrivi il nome del tuo progetto Firebase. Levata prepara un codice da usare sugli altri dispositivi: i dati partono cifrati, e senza codice non li legge nessuno.' : 'Li trovi sul dispositivo già collegato, in Impostazioni → Dispositivi.'}</p>
      <form class="modulo" onSubmit={(e) => { e.preventDefault(); if (modo === 'crea') void nuovo(false); else void prova(); }}>
        <label>Progetto Firebase<input required autofocus autocomplete="off" autocapitalize="none" spellcheck={false} value={progetto} onInput={(e) => m1(e.currentTarget.value)} placeholder="nome-del-progetto" /></label>
        {modo === 'entra' && <label>Codice<input required class="in-codice" autocomplete="off" autocapitalize="characters" spellcheck={false} value={codice} onInput={(e) => m2(e.currentTarget.value)} placeholder="XXXX-XXXX-XXXX" /></label>}
        {male && <p class="striscia attento" role="alert"><Icona n="brace" /><span>{GUASTI[male]}</span></p>}
        {male === 'occupato' && modo === 'crea' ? <div class="gesti"><button type="button" class="pieno" onClick={() => { segna(null); cambia('entra'); }}>Ho il codice</button><button type="button" disabled={attende} onClick={() => nuovo(true)}>Fanne uno nuovo, separato</button></div>
          : <button type="submit" class="pieno" disabled={attende}>{attende ? 'Un momento…' : modo === 'crea' ? 'Collega' : 'Entra'}</button>}
      </form>
    </Foglio>
  );
}
