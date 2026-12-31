import { useMemo, useState } from 'preact/hooks';
import { analizza, csvVendite, domandaEconomista } from '../analisi';
import { dataBreve, iso } from '../calendario';
import { adesso, dici, negozio, vai } from '../stato';
import { euro, euroTondi, Icona, numero, Palette, scarica, Segmenti, Vuoto } from './comuni';
import { Barre, Calore, Righe } from './Grafici';

/** Variazione con il segno vero: +12%, −4%. */
const segno = (d: number) => { const n = Math.round(d * 100); return `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}%`; };
const Delta = ({ a, b }: { a: number; b: number }) => { if (!b) return null; const d = Math.round((a / b - 1) * 100); return <small class="delta">{!d ? 'come il periodo prima' : `${segno(a / b - 1)} sul periodo prima`}</small>; };

export function Andamento() {
  const [giorni, metti] = useState<'28' | '56' | '84'>('28'), [misura, cambia] = useState<'pacchetti' | 'incasso'>('pacchetti'), [tutti, mostra] = useState(false);
  const neg = negozio.value, x = useMemo(() => analizza(neg, adesso.peek(), +giorni), [neg, neg.eventi.length, giorni]);
  if (!x.voci.length) return <div class="pag stretta"><h1>Andamento</h1><Vuoto titolo="Servono un po' di vendite"><p>Appena passi i primi scontrini in cassa, o conti lo scaffale due volte, qui vedi cosa sale, cosa scende e quanto perdi quando manca la merce.</p><div class="gesti"><button type="button" class="pieno" onClick={() => vai('cassa')}>Vai alla cassa</button></div></Vuoto></div>;
  // Variazioni solo su quantità che non sono rumore.
  const mossi = x.completo ? x.voci.filter((v) => v.p.tipo !== 'X' && v.q + v.prima >= 24 && Math.abs(v.q - v.prima) > 2 * Math.sqrt(v.q + v.prima)).map((v) => ({ v, d: v.prima ? v.q / v.prima - 1 : 1 })) : [];
  const su = mossi.filter((m) => m.d > 0).sort((a, b) => b.d - a.d).slice(0, 5), giu = mossi.filter((m) => m.d < 0).sort((a, b) => a.d - b.d).slice(0, 5);
  const persi = x.voci.filter((v) => v.persi >= 1).sort((a, b) => b.persoEuro - a.persoEuro).slice(0, 6);
  return (
    <div class="pag andamento">
      <header class="testa"><h1>Andamento</h1><Segmenti etichetta="Periodo" v={giorni} cambia={metti} voci={[['28', '4 settimane'], ['56', '8'], ['84', '12']]} /></header>
      <div class="numeri tab">
        <p><span>Incasso, euro</span><Palette v={numero(x.incasso / 100)} di={euroTondi(x.incasso)} />{x.completo && <Delta a={x.incasso} b={x.incassoPrima} />}</p>
        <p><span>Guadagno circa, euro</span><Palette v={numero(x.guadagno / 100)} di={euroTondi(x.guadagno)} /><small>aggio 10% sul tabacco</small></p>
        <p><span>Confezioni di tabacco</span><Palette v={numero(x.pacchetti)} />{x.completo && <Delta a={x.pacchetti} b={x.pacchettiPrima} />}</p>
        <p><span>Perso con la merce finita, euro</span><Palette v={numero(x.persoEuro / 100)} di={euroTondi(x.persoEuro)} /><small>stima, {persi.length ? 'vedi sotto' : 'quasi niente'}</small></p>
      </div>
      <section class="riquadro tab settimane"><header><h2>Settimana per settimana</h2><Segmenti etichetta="Misura" v={misura} cambia={cambia} voci={[['pacchetti', 'Confezioni'], ['incasso', 'Incasso']]} /></header>
        <Barre dati={x.settimane.map((s) => ({ nome: s.nome, corto: s.corto, v: s[misura], tenue: s.parziale }))} unita={misura === 'pacchetti' ? 'confezioni' : 'incasso'} scrivi={misura === 'pacchetti' ? (v) => numero(v) : euroTondi} /></section>
      <section class="riquadro tab mosse"><h2>Chi sale e chi scende</h2>
        {su.length + giu.length ? <ul class="mossi">{[...su, ...giu].map(({ v, d }) => <li key={v.p.id} class={d > 0 ? 'su' : 'giu'}><span>{v.p.nome}<small>{Math.round(v.prima)} → {Math.round(v.q)}</small></span><b><Icona n={d > 0 ? 'sale' : 'scende'} s={16} />{segno(d)}</b></li>)}</ul>
          : <p class="sotto">{x.completo ? 'Nessun cambiamento vero: le differenze di questo periodo rientrano nel caso.' : 'Mi serve un periodo precedente intero per confrontare.'}</p>}</section>
      <section class="riquadro tab persi"><h2>Cosa perdi quando finisce</h2>
        {persi.length ? <Righe dati={persi.map((v) => ({ nome: v.p.nome, v: v.persoEuro, nota: `circa ${Math.round(v.persi)} confezioni non vendute` }))} scrivi={euro} /> : <p class="sotto">Nel periodo non è mancato quasi nulla.</p>}</section>
      <section class="riquadro tab mix"><h2>Da dove viene l'incasso</h2><Righe dati={x.mix} scrivi={euroTondi} /></section>
      <section class="riquadro tab gente"><h2>Quando c'è gente</h2><Calore dati={x.calore} apre={neg.imp.apre} chiude={neg.imp.chiude} /></section>
      {x.prezzi.length > 0 && <section class="riquadro tab largo"><h2>Dopo i cambi di prezzo</h2><ul class="mossi">{x.prezzi.slice(0, 8).map((c) => <li key={c.p.id + c.quando}><span>{c.p.nome}<small>{dataBreve(c.quando)}: {euro(c.da)} → {euro(c.a)}</small></span><b>{c.effetto === null ? 'presto per dirlo' : `vendite ${segno(c.effetto)}`}</b></li>)}</ul></section>}
      <section class="riquadro largo economista"><h2>Chiedi un parere da economista</h2><p>Preparo una domanda con i tuoi numeri: incollala in Claude e chiedi quello che vuoi. Per un'analisi completa allega anche il file giorno per giorno.</p>
        <div class="gesti"><button type="button" class="pieno" onClick={() => navigator.clipboard.writeText(domandaEconomista(x)).then(() => dici('Domanda copiata: incollala in Claude.'), () => dici('Copia non riuscita.', undefined, 'male'))}><Icona n="copia" />Copia la domanda</button><button type="button" onClick={() => scarica(`vendite-${iso(x.a)}.csv`, csvVendite(neg), 'text/csv')}><Icona n="scarica" />Scarica i dati</button></div></section>
      <section class="riquadro tab largo"><h2>Tutti i prodotti</h2>
        <div class="scorri"><table class="tabella"><thead><tr><th>Prodotto</th><th>Vendute</th>{x.completo && <th>Prima</th>}<th>Valore</th><th>Guadagno</th></tr></thead><tbody>{x.voci.slice(0, tutti ? 999 : 15).map((v) => <tr key={v.p.id}><td>{v.p.nome}</td><td>{numero(v.q)}</td>{x.completo && <td>{numero(v.prima)}</td>}<td>{euroTondi(v.valore)}</td><td>{euro(v.guadagno)}</td></tr>)}</tbody></table></div>
        {x.voci.length > 15 && <button type="button" class="altri" onClick={() => mostra(!tutti)}>{tutti ? 'Mostra meno' : `Mostra tutti e ${x.voci.length}`}</button>}</section>
    </div>
  );
}
