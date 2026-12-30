import { useState } from 'preact/hooks';
import { daIso, dataBreve, GIORNI, giornoDi, iso } from '../calendario';
import { configurata, esciNuvola, impostaSoci, soci, statoNuvola, utente } from '../nuvola';
import { TIPI, type Evento, type Impostazioni as Imp, type Tipo } from '../negozio';
import { daVoce, idDi } from '../listino';
import { adesso, dici, esci, impostaConferme, listino, modo, negozio, registra, ripristina, vai, type DaConfermare } from '../stato';
import { Icona, numero, scarica } from './comuni';

const Giorno = ({ v, cambia, nome }: { v: number; cambia: (n: number) => void; nome: string }) => (
  <label>{nome}<select value={v} onChange={(e) => cambia(+e.currentTarget.value)}>{[1, 2, 3, 4, 5, 6, 0].map((g) => <option key={g} value={g}>{GIORNI[g]}</option>)}</select></label>
);
const NUVOLA: Record<string, string> = { spenta: 'Solo su questo dispositivo', accesso: 'Da collegare', negato: 'Accesso negato', invio: 'Sincronizzo…', pari: 'Tutto sincronizzato', 'senza rete': 'Senza rete: salvo qui e invio dopo' };

export function Impostazioni() {
  const i = negozio.value.imp, cambia = (c: Partial<Imp>) => registra({ k: 'impostazioni', c });
  const l = listino.value, [sicuro, chiedi] = useState(false);
  return (
    <div class="pag stretta impostazioni">
      <h1>Impostazioni</h1>
      <section class="riquadro"><h2>Quando fai la nota e quando arriva</h2>
        <div class="modulo due">
          <Giorno nome="Regolare, la faccio di" v={i.notaR} cambia={(v) => cambia({ notaR: v })} /><Giorno nome="e arriva di" v={i.consegnaR} cambia={(v) => cambia({ consegnaR: v })} />
          <Giorno nome="Straordinaria, la faccio di" v={i.notaS} cambia={(v) => cambia({ notaS: v })} /><Giorno nome="e arriva di" v={i.consegnaS} cambia={(v) => cambia({ consegnaS: v })} />
          <label>Ora limite per l'invio<select value={i.oraLimite} onChange={(e) => cambia({ oraLimite: +e.currentTarget.value })}>{Array.from({ length: 13 }, (_, k) => k + 7).map((h) => <option key={h} value={h}>{h}:00</option>)}</select></label>
        </div>
        <p class="sotto">La scadenza segue la regola Logista: la regolare entro due giorni lavorativi prima della consegna, la straordinaria entro il giorno prima. Le feste nazionali sono già considerate.</p>
        <button type="button" onClick={() => scarica('promemoria-nota.ics', promemoria(i), 'text/calendar')}><Icona n="orologio" />Aggiungi il promemoria al calendario</button>
      </section>
      <section class="riquadro"><h2>Negozio</h2>
        <div class="modulo due"><label>Nome<input value={i.nome} onChange={(e) => cambia({ nome: e.currentTarget.value.trim() || 'Il mio tabacchino' })} /></label><span />
          <label>Apro alle<select value={i.apre} onChange={(e) => cambia({ apre: +e.currentTarget.value })}>{[4, 5, 6, 7, 8, 9, 10].map((h) => <option key={h} value={h}>{h}:00</option>)}</select></label>
          <label>Chiudo alle<select value={i.chiude} onChange={(e) => cambia({ chiude: +e.currentTarget.value })}>{[13, 17, 18, 19, 20, 21, 22, 23, 24].map((h) => <option key={h} value={h}>{h}:00</option>)}</select></label></div>
        <fieldset class="giorni"><legend>Giorni di chiusura</legend>{[1, 2, 3, 4, 5, 6, 0].map((g) => <button key={g} type="button" aria-pressed={i.chiuso.includes(g)} onClick={() => cambia({ chiuso: i.chiuso.includes(g) ? i.chiuso.filter((x) => x !== g) : [...i.chiuso, g] })}>{GIORNI[g]!.slice(0, 3)}</button>)}</fieldset>
      </section>
      <section class="riquadro"><h2>I tuoi dati</h2>
        <p>Porta dentro l'elenco prodotti o una copia di sicurezza. {modo.value === 'demo' ? 'Nella demo resta tutto finto.' : `Qui ci sono ${numero(negozio.value.eventi.length)} registrazioni.`}</p>
        <div class="gesti"><label class="bottone"><Icona n="piu" />Importa un file<input type="file" accept="application/json,.json" onChange={async (e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) await importa(f); }} /></label>
          <button type="button" onClick={() => scarica(`levata-copia-${iso(giornoDi(adesso.value))}.json`, JSON.stringify({ tipo: 'levata-copia', v: 1, eventi: negozio.value.eventi }), 'application/json')}><Icona n="scarica" />Copia di sicurezza</button></div>
      </section>
      <section class="riquadro"><h2>Dispositivi e accesso</h2>
        <p><b>{modo.value === 'demo' ? 'Demo' : NUVOLA[statoNuvola.value]}</b>{utente.value && ` · ${utente.value.email}`}</p>
        {!configurata && modo.value !== 'demo' && <p class="sotto">Per ora i dati stanno solo su questo dispositivo. Fai spesso una copia di sicurezza finché non colleghi il database con accesso Google.</p>}
        {soci.value?.proprietario && <Soci />}
        <div class="gesti">{utente.value && <button type="button" onClick={() => esciNuvola()}>Esci dall'account</button>}
          {modo.value === 'demo' ? <button type="button" class="pieno" onClick={esci}>Chiudi la demo</button> : !configurata && (sicuro ? <button type="button" onClick={esci}>I dati restano qui: esci</button> : <button type="button" onClick={() => chiedi(true)}>Torna alla schermata iniziale</button>)}</div>
      </section>
      <section class="riquadro"><h2>Listino ADM</h2>{l ? <><p>{numero(l.voci.length)} prodotti con codice, prezzo e peso ufficiali.</p><ul class="codici">{(Object.keys(l.date) as Tipo[]).map((t) => <li key={t}>{TIPI[t]}: {dataBreve(daIso(l.date[t]!))} {l.date[t]!.slice(0, 4)}</li>)}</ul></> : <p>Non ancora caricato.</p>}<button type="button" onClick={() => vai('scaffale/listino')}>Apri il listino</button></section>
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
        const v = p.aams && l.perCodice.get(p.aams);
        if (!v) { dubbi.push({ barcode: p.barcode, nome: p.nome, candidati: p.candidati ?? [] }); continue; }
        const mio = neg.prodotti.get(idDi(v[0]));
        corpi.push({ k: 'prodotto' as const, p: idDi(v[0]), c: { ...(mio ? {} : daVoce(v)), alias: p.nome, barcode: [...(mio?.barcode ?? []), p.barcode], attivo: true } });
      }
      if (corpi.length) registra(...corpi);
      impostaConferme(dubbi);
      dici(`${corpi.length} prodotti importati${dubbi.length ? `, ${dubbi.length} da abbinare` : ''}.`);
      vai(dubbi.length ? 'scaffale/conferme' : 'scaffale');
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
