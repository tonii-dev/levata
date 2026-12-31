import { useEffect, useState } from 'preact/hooks';
import { daIso, dataBreve, GIORNI, giornoDi, iso } from '../calendario';
import { bastaVecchi, cisonoVecchi, legame, leggiVecchi, salva } from '../legame';
import { condividi, insieme, statoNuvola } from '../nuvola';
import type { Evento, Impostazioni as Imp } from '../negozio';
import { accogli, type Arrivo } from '../prodotti';
import { adesso, dici, esci, listino, modo, negozio, registra, ripristina, vai } from '../stato';
import { Codice, Collega } from './Collega';
import { Icona, numero, scarica } from './comuni';

const Giorno = ({ v, cambia, nome }: { v: number; cambia: (n: number) => void; nome: string }) => (
  <label>{nome}<select value={v} onChange={(e) => cambia(+e.currentTarget.value)}>{[1, 2, 3, 4, 5, 6, 0].map((g) => <option key={g} value={g}>{GIORNI[g]}</option>)}</select></label>
);
const NUVOLA: Record<string, string> = { spenta: 'Solo su questo dispositivo', negato: 'Il database ha chiuso le porte: controlla le sue regole', invio: 'Sincronizzo…', pari: 'Tutto sincronizzato', 'senza rete': 'Senza rete: salvo qui e invio dopo' };

export function Impostazioni() {
  const i = negozio.value.imp, cambia = (c: Partial<Imp>) => registra({ k: 'impostazioni', c });
  const l = listino.value, [sicuro, chiedi] = useState(false), [modifica, apri] = useState(false), [collega, collegando] = useState<'crea' | 'entra' | null>(null);
  const chiusi = [1, 2, 3, 4, 5, 6, 0].filter((g) => i.chiuso.includes(g)).map((g) => GIORNI[g]);
  return (
    <div class="pag stretta impostazioni">
      <h1>Impostazioni</h1>
      <section class="riquadro"><h2>La tua settimana</h2>
        <p>Regolare di <b>{GIORNI[i.notaR]}</b>, arriva <b>{GIORNI[i.consegnaR]}</b>. Straordinaria di <b>{GIORNI[i.notaS]}</b>, arriva <b>{GIORNI[i.consegnaS]}</b>. Si invia entro le <b>{i.oraLimite}:00</b>. {chiusi.length ? <>Chiuso <b>{chiusi.join(' e ')}</b>.</> : 'Sempre aperto.'}</p>
        {modifica ? <><div class="modulo due">
          <Giorno nome="Regolare, la faccio di" v={i.notaR} cambia={(v) => cambia({ notaR: v })} /><Giorno nome="e arriva di" v={i.consegnaR} cambia={(v) => cambia({ consegnaR: v })} />
          <Giorno nome="Straordinaria, la faccio di" v={i.notaS} cambia={(v) => cambia({ notaS: v })} /><Giorno nome="e arriva di" v={i.consegnaS} cambia={(v) => cambia({ consegnaS: v })} />
          <label>Ora limite per l'invio<select value={i.oraLimite} onChange={(e) => cambia({ oraLimite: +e.currentTarget.value })}>{Array.from({ length: 13 }, (_, k) => k + 7).map((h) => <option key={h} value={h}>{h}:00</option>)}</select></label>
        </div>
        <fieldset class="giorni"><legend>Giorni di chiusura</legend>{[1, 2, 3, 4, 5, 6, 0].map((g) => <button key={g} type="button" aria-pressed={i.chiuso.includes(g)} onClick={() => cambia({ chiuso: i.chiuso.includes(g) ? i.chiuso.filter((x) => x !== g) : [...i.chiuso, g] })}>{GIORNI[g]!.slice(0, 3)}</button>)}</fieldset></> : null}
        <div class="gesti"><button type="button" onClick={() => apri(!modifica)}>{modifica ? 'Fatto' : 'Cambia'}</button><button type="button" onClick={() => scarica('promemoria-nota.ics', promemoria(i), 'text/calendar')}><Icona n="orologio" />Promemoria sul calendario</button></div>
      </section>
      <section class="riquadro"><h2>I tuoi dati</h2>
        <p>{modo.value === 'demo' ? 'Nella demo è tutto finto.' : legame.value ? 'Una copia in più non fa mai male.' : 'Stanno solo su questo dispositivo: ogni tanto salva una copia.'}</p>
        <div class="gesti"><label class="bottone"><Icona n="piu" />Carica un file<input type="file" accept="application/json,.json" onChange={async (e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) await importa(f); }} /></label>
          <button type="button" onClick={() => scarica(`levata-copia-${iso(giornoDi(adesso.value))}.json`, JSON.stringify({ tipo: 'levata-copia', v: 1, eventi: negozio.value.eventi }), 'application/json')}><Icona n="scarica" />Copia di sicurezza</button></div>
      </section>
      <section class="riquadro"><h2>Dispositivi</h2>
        <p><b>{modo.value === 'demo' ? 'Demo' : NUVOLA[statoNuvola.value]}</b></p>
        {modo.value === 'negozio' && <Dispositivi apri={collegando} />}
        <div class="gesti">{modo.value === 'demo' ? <button type="button" class="pieno" onClick={esci}>Chiudi la demo</button>
          : sicuro ? <button type="button" onClick={esci}>I dati restano qui: esci</button> : <button type="button" onClick={() => chiedi(true)}>Torna alla schermata iniziale</button>}</div>
      </section>
      {l?.date.S && <p class="sotto centro">Listino ADM del {dataBreve(daIso(l.date.S))} {l.date.S.slice(0, 4)}: {numero(l.voci.length)} prodotti. I prezzi si aggiornano da soli.</p>}
      {collega && <Collega inizio={collega} chiudi={() => collegando(null)} />}
    </div>
  );
}

function Dispositivi({ apri }: { apri: (x: 'crea' | 'entra') => void }) {
  const l = legame.value, [codice, mostra] = useState(false), [stacca, chiedi] = useState(false), [vecchi, trovati] = useState(0);
  useEffect(() => { let vivo = true; if (l) cisonoVecchi(l).then((n) => { if (vivo) trovati(n); }, console.warn); return () => { vivo = false; }; }, [l]);
  const porta = async () => {
    try { const x = accogli(await leggiVecchi(l!.url)); trovati(0); bastaVecchi(l!).catch(console.warn); dici(`${numero(x.presi)} prodotti e ${numero(x.contati)} giacenze portati in Levata.${x.dubbi ? ` Altri ${numero(x.dubbi)} non li riconosco: te li chiedo quando li passi allo scanner.` : ''}`); }
    catch (e) { console.warn(e); dici('Non riesco a leggere il vecchio gestionale: riprova.', undefined, 'male'); }
  };
  return <>
    {l ? <>
      {vecchi > 0 && <div class="striscia attento"><Icona n="copia" /><span><b>Nello stesso database c’è il vecchio gestionale, con {numero(vecchi)} prodotti.</b> Li leggo e basta: lì non cambia niente.</span><div class="gesti"><button type="button" disabled={!listino.value} onClick={porta}>Porta prodotti e giacenze</button><button type="button" onClick={() => { trovati(0); bastaVecchi(l).catch(console.warn); }}>Non servono</button></div></div>}
      <div class="modulo"><label>Il conto aperto in cassa<select value={insieme.value ? 'si' : 'no'} onChange={(e) => condividi(e.currentTarget.value === 'si')}><option value="si">Lo stesso su tutti i dispositivi</option><option value="no">Solo su questo dispositivo</option></select></label></div>
      {codice && <Codice l={l} />}
      <div class="gesti"><button type="button" onClick={() => mostra(!codice)}>{codice ? 'Nascondi il codice' : 'Collega un altro dispositivo'}</button>
        <button type="button" onClick={() => { if (!stacca) { chiedi(true); return; } void salva(null); chiedi(false); mostra(false); }}>{stacca ? 'I dati restano qui: scollega' : 'Scollega questo dispositivo'}</button></div>
    </> : <><p>Con un progetto Firebase il PC, il touch e il telefono lavorano sullo stesso negozio e sullo stesso conto.</p>
      <div class="gesti"><button type="button" onClick={() => apri('crea')}>Collega altri dispositivi</button><button type="button" onClick={() => apri('entra')}>Ho un codice</button></div></>}
  </>;
}
async function importa(f: File) {
  try {
    const j = JSON.parse(await f.text()) as { tipo?: string; prodotti?: Arrivo[]; eventi?: Evento[] };
    const l = listino.value;
    if (j.tipo === 'levata-prodotti' && j.prodotti && l) {
      dici(`${accogli(j.prodotti).presi} prodotti aggiunti ai tuoi.`);
      vai('scaffale');
    } else if (j.tipo === 'levata-copia' && Array.isArray(j.eventi)) {
      dici(`${numero(ripristina(j.eventi))} registrazioni ripristinate.`);
    } else dici(l ? 'Questo file non è un elenco prodotti né una copia di Levata.' : 'Listino non ancora caricato: riprova tra poco.', undefined, 'male');
  } catch { dici('Non riesco a leggere questo file.', undefined, 'male'); }
}

function promemoria(i: Imp): string {
  const GG = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'], ora = String(Math.max(7, i.oraLimite - 2)).padStart(2, '0'), oggi = giornoDi(adesso.value);
  const primo = (g: number) => { let d = oggi; while ((((d + 4) % 7) + 7) % 7 !== g) d++; return iso(d).replace(/-/g, ''); };
  const ev = (id: string, g: number, t: string) => ['BEGIN:VEVENT', `UID:levata-${id}`, `DTSTAMP:${iso(oggi).replace(/-/g, '')}T000000Z`, `DTSTART:${primo(g)}T${ora}0000`, 'DURATION:PT30M', `RRULE:FREQ=WEEKLY;BYDAY=${GG[g]}`, `SUMMARY:${t}`, `DESCRIPTION:Da inviare entro le ${i.oraLimite}:00`, `URL:${location.origin}${location.pathname}#/nota`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${t}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'].join('\r\n');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Levata//IT', ev('r', i.notaR, 'Nota delle sigarette'), ev('s', i.notaS, 'Serve la straordinaria?'), 'END:VCALENDAR'].join('\r\n');
}
