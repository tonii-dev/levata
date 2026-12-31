import { useState } from 'preact/hooks';
import { daIso, dataBreve, GIORNI, giornoDi, iso } from '../calendario';
import { condividi, configurata, esciNuvola, impostaSoci, insieme, soci, statoNuvola, utente } from '../nuvola';
import type { Evento, Impostazioni as Imp } from '../negozio';
import { daVoce, idDi } from '../listino';
import { adesso, dici, esci, impostaConferme, listino, modo, negozio, registra, ripristina, vai, type DaConfermare } from '../stato';
import { Icona, numero, scarica } from './comuni';

const Giorno = ({ v, cambia, nome }: { v: number; cambia: (n: number) => void; nome: string }) => (
  <label>{nome}<select value={v} onChange={(e) => cambia(+e.currentTarget.value)}>{[1, 2, 3, 4, 5, 6, 0].map((g) => <option key={g} value={g}>{GIORNI[g]}</option>)}</select></label>
);
const NUVOLA: Record<string, string> = { spenta: 'Solo su questo dispositivo', accesso: 'Da collegare', negato: 'Accesso negato', invio: 'Sincronizzo…', pari: 'Tutto sincronizzato', 'senza rete': 'Senza rete: salvo qui e invio dopo' };

export function Impostazioni() {
  const i = negozio.value.imp, cambia = (c: Partial<Imp>) => registra({ k: 'impostazioni', c });
  const l = listino.value, [sicuro, chiedi] = useState(false), [modifica, apri] = useState(false);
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
        <p>{modo.value === 'demo' ? 'Nella demo è tutto finto.' : configurata ? 'Una copia in più non fa mai male.' : 'Stanno solo su questo dispositivo: ogni tanto salva una copia.'}</p>
        <div class="gesti"><label class="bottone"><Icona n="piu" />Carica un file<input type="file" accept="application/json,.json" onChange={async (e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) await importa(f); }} /></label>
          <button type="button" onClick={() => scarica(`levata-copia-${iso(giornoDi(adesso.value))}.json`, JSON.stringify({ tipo: 'levata-copia', v: 1, eventi: negozio.value.eventi }), 'application/json')}><Icona n="scarica" />Copia di sicurezza</button></div>
      </section>
      <section class="riquadro"><h2>Dispositivi e accesso</h2>
        <p><b>{modo.value === 'demo' ? 'Demo' : NUVOLA[statoNuvola.value]}</b>{utente.value && ` · ${utente.value.email}`}</p>
        {configurata && modo.value === 'negozio' && <div class="modulo"><label>Il conto aperto in cassa<select value={insieme.value ? 'si' : 'no'} onChange={(e) => condividi(e.currentTarget.value === 'si')}><option value="si">Lo stesso su tutti i dispositivi</option><option value="no">Solo su questo dispositivo</option></select></label></div>}
        {soci.value?.proprietario && <Soci />}
        <div class="gesti">{utente.value && <button type="button" onClick={() => esciNuvola()}>Esci dall'account</button>}
          {modo.value === 'demo' ? <button type="button" class="pieno" onClick={esci}>Chiudi la demo</button> : !configurata && (sicuro ? <button type="button" onClick={esci}>I dati restano qui: esci</button> : <button type="button" onClick={() => chiedi(true)}>Torna alla schermata iniziale</button>)}</div>
      </section>
      {l?.date.S && <p class="sotto centro">Listino ADM del {dataBreve(daIso(l.date.S))} {l.date.S.slice(0, 4)}: {numero(l.voci.length)} prodotti. I prezzi si aggiornano da soli.</p>}
    </div>
  );
}

function Soci() {
  const [testo, metti] = useState(soci.value!.members.join('\n'));
  return <form class="modulo" onSubmit={(e) => { e.preventDefault(); impostaSoci(testo.split(/[\s,;]+/)).then(() => dici('Accessi aggiornati.'), () => dici('Non salvato: controlla la connessione.', undefined, 'male')); }}>
    <label>Chi altro può entrare (una email Google per riga)<textarea rows={3} value={testo} onInput={(e) => metti(e.currentTarget.value)} /></label><button type="submit">Salva gli accessi</button></form>;
}

async function importa(f: File) {
  try {
    const j = JSON.parse(await f.text()) as { tipo?: string; prodotti?: { barcode: string; nome: string; aams?: string; candidati?: string[] }[]; eventi?: Evento[] };
    const l = listino.value;
    if (j.tipo === 'levata-prodotti' && j.prodotti && l) {
      const neg = negozio.value, corpi = [], dubbi: DaConfermare[] = [];
      for (const p of j.prodotti) {
        if (neg.perBarcode.has(p.barcode)) continue;
        const noto = l.perBarre.get(p.barcode), v = noto?.v ?? (p.aams && l.perCodice.get(p.aams));
        if (!v) { dubbi.push({ barcode: p.barcode, nome: p.nome, candidati: p.candidati ?? [] }); continue; }
        const mio = neg.prodotti.get(idDi(v[0]));
        corpi.push({ k: 'prodotto' as const, p: idDi(v[0]), c: { ...(mio ? {} : daVoce(v)), alias: p.nome, barcode: [...(mio?.barcode ?? []), ...(noto ? [] : [p.barcode])], attivo: true } });
      }
      if (corpi.length) registra(...corpi);
      impostaConferme(dubbi);
      dici(`${corpi.length} prodotti aggiunti ai tuoi.`);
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
