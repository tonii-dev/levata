import { signal } from '@preact/signals';
import { useMemo, useState } from 'preact/hooks';
import { dataBreve, dataLunga, giornoDi, GIORNI_CORTI, iso, nomeGiorno, quando, settimana } from '../calendario';
import { AGGIO, type Ordine, type Prodotto } from '../negozio';
import { decisi, giorniSenza, perLogista, unita, type Nota as TNota, type Riga } from '../nota';
import { adesso, adotta, dici, finestraDi, negozio, nota, opzioni, registra, riconosci, tipoNota, tipoScelto } from '../stato';
import { xlsx } from '../xlsx';
import { CercaProdotto, euro, euroTondi, Foglio, Icona, kg, numero, Palette, Passo, scarica, Segmenti, useScanner, Vuoto } from './comuni';
import { Conta } from './Conta';
import { Nuovo } from './Nuovo';

/** Righe già guardate in questa sessione. */
const viste = signal<Set<string>>(new Set());
const foglio = signal<'invio' | 'storico' | 'conta' | null>(null);
const arrivo = signal<string | null>(null);
/** Merce da caricare di cui non so se era già nei numeri contati. */
const dubbio = signal<{ o: Ordine; r: [string, number][] } | null>(null);
const daContare = signal<string[] | null>(null);

const imposta = (n: TNota, x: Riga, q: number) => registra({ k: 'ritocco', nota: n.chiave, p: x.p.id, q: q === x.consiglio ? null : q });
const segna = (id: string) => { viste.value = new Set(viste.value).add(id); };

function resta(ms: number) {
  if (ms <= 0) return 'scaduta';
  const m = Math.floor(ms / 60_000), h = Math.floor(m / 60), g = Math.floor(h / 24);
  return g > 1 ? `mancano ${g} giorni` : g === 1 ? 'manca un giorno' : h >= 1 ? `mancano ${h} h ${m % 60} min` : `mancano ${m} minuti`;
}

/** La conta sta fuori dalla pagina: resta aperta anche quando la prima riga trasforma la pagina vuota in una nota. */
export function Nota() {
  const righe = nota.value.righe;
  return <>
    {righe.length ? <Pagina /> : <Inizio />}
    {foglio.value === 'conta' && <Conta chiudi={() => { foglio.value = null; daContare.value = null; }} solo={daContare.value ?? righe.filter((x) => x.segnali.includes('conta')).map((x) => x.p.id)} />}
  </>;
}

function Pagina() {
  const n = nota.value, neg = negozio.value, ora = adesso.value, oggi = giornoDi(ora), f = n.f;
  /** Nessuna vendita e nessuna nota alle spalle: non c'è ancora niente da cui imparare. */
  const prima = !neg.ordini.size && !neg.venduto.size && !neg.stimato.size;
  const [filtro, metti] = useState(''), [tutte, mostra] = useState(false), [ignote, mostraIgnote] = useState(false), [ignoto, chiedi] = useState<string | null>(null);
  const inviata = [...neg.ordini.values()].find((o) => o.tipo === f.tipo && o.consegna === f.consegna);
  const guarda = prima ? [] : n.righe.filter((x) => x.daGuardare && !viste.value.has(n.chiave + x.p.id));
  const mai = n.righe.filter((x) => x.cieca && !x.colli), cieche = prima ? [] : mai, chiaro = n.righe.filter((x) => !guarda.includes(x) && !cieche.includes(x));
  // La prima volta un elenco solo, in ordine alfabetico e senza previsioni: sarebbero inventate.
  const pronte = prima ? [...chiaro].sort((a, b) => a.p.nome.localeCompare(b.p.nome)) : chiaro.filter((x) => x.colli > 0 || x.ritoccata), ferme = prima ? [] : chiaro.filter((x) => x.colli === 0 && !x.ritoccata);
  const buchi = n.righe.filter((x) => x.segnali.includes('buca'));
  const straord = finestraDi('S');
  const inConsegna = neg.ordiniAperti().filter((o) => o.consegna <= oggi);

  useScanner((c) => { const x = riconosci(c); if (x) vaiA(x.id); else chiedi(c); });
  const vaiA = (id: string) => { segna(n.chiave + id); mostra(true); mostraIgnote(true); metti(''); setTimeout(() => { const el = document.getElementById('r-' + id); el?.scrollIntoView({ block: 'center', behavior: 'smooth' }); el?.classList.add('lampo'); setTimeout(() => el?.classList.remove('lampo'), 1600); }, 60); };

  const vedi = (x: Riga) => !filtro || (x.p.nome + ' ' + (x.p.alias ?? '')).toLowerCase().includes(filtro.toLowerCase());

  const riga = (x: Riga, guardata = true) => <RigaNota key={x.p.id} x={x} n={n} oggi={oggi} guardata={guardata} />;

  return (
    <div class="pag nota">
      <section class="principale">
        {f.spostata && <p class="striscia"><Icona n="camion" /><span><b>{f.spostata}:</b> la consegna slitta a {dataLunga(f.consegna)}. Verificalo sul calendario Logista.</span></p>}
        {f.anticipata && <p class="striscia attento"><Icona n="orologio" /><span><b>{f.anticipata} anticipa la scadenza</b> a {dataLunga(giornoDi(f.scade))}. Controlla sul portale che l'orario sia confermato.</span></p>}
        {inConsegna.map((o) => (
          <div class="striscia" key={o.id}><Icona n="camion" /><span><b>È arrivata la merce di {quando(o.consegna, oggi)}?</b> {riassunto(o, neg.prodotti)}</span>
            <div class="gesti"><button type="button" class="pieno" onClick={() => scaricaMerce(o)}>Tutto arrivato</button><button type="button" onClick={() => { arrivo.value = o.id; }}>Manca qualcosa</button></div></div>
        ))}
        {inviata && <div class="striscia"><Icona n="fatto" /><span><b>Nota già inviata</b> {quando(giornoDi(inviata.t), oggi)}: {riassunto(inviata, neg.prodotti)}. Le quantità qui sotto sono solo aggiunte.</span>
          <div class="gesti"><button type="button" onClick={() => { registra({ k: 'annulla', rif: inviata.id }); dici('Nota riaperta: ricordati di annullarla anche sul portale.'); }}>Riapri la nota</button></div></div>}
        {f.tipo === 'R' && buchi.length > 0 && straord.consegna < f.consegna && (
          <div class="striscia attento"><Icona n="orologio" /><span><b>{buchi.length === 1 ? 'Di un prodotto resti' : `Di ${buchi.length} prodotti resti`} senza fino a {quando(f.consegna, oggi)}.</b> Con una straordinaria {buchi.length === 1 ? 'lo' : 'li'} hai {quando(straord.consegna, oggi)}.</span>
            <div class="gesti"><button type="button" onClick={() => { tipoScelto.value = 'S'; scrollTo(0, 0); }}>Prepara la straordinaria</button></div></div>
        )}
        {prima ? <div class="striscia"><Icona n="nota" /><span><b>È la tua prima nota: le quantità mettile tu, come hai sempre fatto.</b> Dalla prossima te le propongo io.</span>
          {mai.length > 0 && <div class="gesti"><button type="button" onClick={() => { daContare.value = mai.map((x) => x.p.id); foglio.value = 'conta'; }}>Scrivi quanti ne hai</button></div>}</div>
          : cieche.length > 0 && <div class="striscia"><Icona n="scaffale" /><span><b>{cieche.length === 1 ? 'Un prodotto mai contato.' : `${cieche.length} prodotti mai contati.`}</b> Dimmi quanti ne hai e li propongo io.</span>
            <div class="gesti"><button type="button" onClick={() => { daContare.value = cieche.map((x) => x.p.id); foglio.value = 'conta'; }}>Scrivi quanti ne hai</button></div></div>}

        <div class="tab tabellone">
          <header class="testa-nota">
            <h1>Nota di {nomeGiorno(f.nota)}</h1>
            <Segmenti etichetta="Tipo di nota" v={tipoNota.value} cambia={(t) => { tipoScelto.value = t; }} voci={[['R', 'Regolare'], ['S', 'Straordinaria']]} />
            <p class={f.scade - ora < 3 * 3_600_000 ? 'giallo' : ''}>Da inviare entro {quando(giornoDi(f.scade), oggi)} alle {new Date(f.scade).getHours()}:00, {resta(f.scade - ora)}.</p>
            <p>Arriva <b>{quando(f.consegna, oggi)}</b>, deve bastare fino a <b>{quando(f.successiva, oggi)}</b>.</p>
          </header>
          <div class="cerca-riga"><CercaProdotto segnaposto="Aggiungi: cerca o passa lo scanner" scegli={(s) => {
            const id = 'mio' in s ? s.mio.id : adotta(s.voce), x = nota.value.righe.find((r) => r.p.id === id);
            if (x && x.colli === 0) registra({ k: 'ritocco', nota: n.chiave, p: id, q: 1 });
            vaiA(id);
          }} /></div>
          {!prima && (guarda.length > 0 || pronte.length > 0) && <Testata />}
          {guarda.length > 0 ? (
            <section class="gruppo guardare"><h2>Da guardare <span>{guarda.length}</span></h2><ul class="righe">{guarda.sort(ordina).map((x) => riga(x, false))}</ul></section>
          ) : !prima && pronte.length > 0 && <p class="controllato"><Icona n="fatto" />Tutto controllato: le quantità qui sotto sono pronte.</p>}
          {pronte.length > 0 && <section class="gruppo">
            <h2>{prima ? 'I tuoi prodotti' : 'Pronti'} <span>{pronte.length}</span>{pronte.length > 12 && <input type="search" placeholder="Filtra" aria-label="Filtra i prodotti pronti" value={filtro} onInput={(e) => metti(e.currentTarget.value)} />}</h2>
            <ul class={prima ? 'righe semplici' : 'righe'}>{prima ? pronte.filter(vedi).map((x) => <RigaPrima key={x.p.id} x={x} n={n} />) : pronte.filter(vedi).sort(ordina).map((x) => riga(x))}</ul>
          </section>}
          {ferme.length > 0 && <section class="gruppo">
            <button type="button" class="apri" aria-expanded={tutte} onClick={() => mostra(!tutte)}>{ferme.length === 1 ? 'Una marca non serve' : `Altre ${ferme.length} marche non servono`}</button>
            {tutte && <ul class="righe">{ferme.filter(vedi).sort(ordina).map((x) => riga(x))}</ul>}
          </section>}
          {cieche.length > 0 && <section class="gruppo">
            <button type="button" class="apri" aria-expanded={ignote} onClick={() => mostraIgnote(!ignote)}>{cieche.length === 1 ? 'Una mai contata' : `${cieche.length} mai contate`}</button>
            {ignote && <ul class="righe">{cieche.filter(vedi).map((x) => riga(x))}</ul>}
          </section>}
        </div>
      </section>

      <Riepilogo n={n} />
      {foglio.value === 'invio' && <Invio n={n} mancano={guarda.length} />}
      {foglio.value === 'storico' && <Storico />}
      {ignoto && <Nuovo codice={ignoto} chiudi={() => chiedi(null)} fatto={vaiA} />}
      {arrivo.value && neg.ordini.get(arrivo.value) && <Arrivo o={neg.ordini.get(arrivo.value)!} />}
      {dubbio.value && <Dubbio {...dubbio.value} />}
    </div>
  );
}

function Inizio() {
  return (
    <div class="pag stretta">
      <h1>La tua prima nota</h1>
      <Vuoto titolo="Passa lo scaffale allo scanner">
        <p>Ogni pacchetto vale uno, ogni stecca dieci. Nome, codice e prezzo li metto io: tu guardi solo che il numero sia giusto.</p>
        <div class="gesti"><button type="button" class="pieno" onClick={() => { foglio.value = 'conta'; }}>Comincia</button></div>
      </Vuoto>
    </div>
  );
}

type Ordinamento = 'finisce' | 'marca' | 'stecche';
const ordine = signal<Ordinamento>('finisce');
/** Il primo momento in cui la marca manca, contando la merce già in viaggio. */
const finisce = (x: Riga) => x.vuoti[0]?.da ?? null;
const ordina = (a: Riga, b: Riga) => {
  const nome = a.p.nome.localeCompare(b.p.nome);
  return ordine.value === 'marca' ? nome : ordine.value === 'stecche' ? b.colli - a.colli || nome : (finisce(a) ?? 9e15) - (finisce(b) ?? 9e15) || nome;
};
const aGiorni = (g: number) => (g < 0.02 ? 'mai' : g < 0.75 ? 'qualche ora' : Math.round(g) === 1 ? '1 giorno' : `${Math.round(g)} giorni`);

function Testata() {
  const voce = (k: Ordinamento, nome: string) => <button type="button" aria-pressed={ordine.value === k} onClick={() => { ordine.value = k; }}>{nome}{ordine.value === k && <Icona n="scende" s={16} />}</button>;
  return <div class="testata" role="group" aria-label="Metti in ordine">{voce('finisce', 'Finisce')}{voce('marca', 'Marca')}<span class="hai">Ne hai</span><span class="viaggio">In arrivo</span><span class="senza">Resti senza</span>{voce('stecche', 'Stecche')}</div>;
}

const stato = (x: Riga) => `${x.nota ? `${x.giac < 0 ? `Risultano −${-x.giac}` : `Ne hai ${x.giac}`}` : 'Mai contate'}${x.arrivo ? `, ${x.arrivo} in arrivo` : ''}`;
const Nome = ({ p }: { p: Prodotto }) => <b class="nome">{p.nome}{p.formato.includes('morbido') && <em> morbide</em>}</b>;

function Quando({ x, oggi }: { x: Riga; oggi: number }) {
  const t = finisce(x);
  if (x.cieca) return <span class="quando nulla">mai contata</span>;
  if (t === null) return <span class="quando nulla">oltre un mese</span>;
  const g = giornoDi(t);
  return <span class="quando"><Palette v={g <= oggi ? 'oggi' : `${GIORNI_CORTI[settimana(g)]}|${dataBreve(g).split(' ')[0]!.padStart(2)}`} di={`${x.giac <= 0 && g <= oggi ? 'già finita' : `finisce ${quando(g, oggi)}`}`} /></span>;
}

function RigaNota({ x, n, oggi, guardata }: { x: Riga; n: TNota; oggi: number; guardata: boolean }) {
  const [aperta, apri] = useState(false), [q, metti] = useState(''), manca = giorniSenza(x, n.f), conta = !guardata && x.segnali.includes('conta');
  const salva = () => { if (q === '') return; registra({ k: 'conta', p: x.p.id, q: Math.max(0, Math.round(+q)) }); metti(''); };
  return (
    <li id={'r-' + x.p.id} class={`${x.colli ? '' : 'spenta'}${x.ritoccata ? ' toccata' : ''}${!x.cieca && manca >= 0.02 ? ' tarda' : ''}`}>
      <Quando x={x} oggi={oggi} />
      <button type="button" class="chi" aria-expanded={aperta || !guardata} onClick={() => apri(!aperta)}><Nome p={x.p} /><span class="sotto"><span class="stato">{stato(x)}</span>{x.ritoccata && <mark>consigliate {x.consiglio}</mark>}{x.tagliata && <mark>budget</mark>}{!x.p.logista && <mark>a parte</mark>}</span></button>
      <span class={`hai${x.giac < 0 ? ' giallo' : ''}`}>{!x.nota ? '?' : x.giac < 0 ? `−${-x.giac}` : x.giac}</span><span class="viaggio">{x.arrivo}</span><span class="senza">{x.cieca ? '' : <><span class="solo-stretto">Resti senza: </span>{aGiorni(manca)}</>}</span>
      <Passo piccolo v={x.colli} cambia={(v) => imposta(n, x, v)} etichetta={x.p.nome} />
      {(aperta || !guardata) && <div class="dettagli"><p>{x.motivo} <span class="sotto">{aperta && !x.cieca && `Circa ${numero(x.stima.media, 1)} al giorno, `}{aperta && `cod. ${x.p.aams}, ${euro(x.p.prezzo)}`}</span></p>
        {conta && <form class="contale" onSubmit={(e) => { e.preventDefault(); salva(); }}>
          <label><span>Quanti ne hai?</span><input inputMode="numeric" pattern="[0-9]*" value={q} onInput={(e) => metti(e.currentTarget.value.replace(/\D/g, ''))} placeholder="pacchetti" /></label>
          <button type="submit" class={q !== '' ? 'pieno' : ''} disabled={q === ''}>Salva</button></form>}
        {!guardata && <button type="button" class="ok" onClick={() => segna(n.chiave + x.p.id)}><Icona n="fatto" />Va bene</button>}</div>}
    </li>
  );
}

/** Alla prima nota non ci sono previsioni: solo il nome e quante ne vuoi. */
const RigaPrima = ({ x, n }: { x: Riga; n: TNota }) => <li id={'r-' + x.p.id}><div class="chi"><Nome p={x.p} /><span class="sotto">{stato(x)}</span></div><Passo piccolo v={x.colli} cambia={(v) => imposta(n, x, v)} etichetta={x.p.nome} /></li>;

function Riepilogo({ n }: { n: TNota }) {
  const neg = negozio.value, o = opzioni.value, [altro, apri] = useState(false);
  const cambia = (x: Partial<typeof o>) => { opzioni.value = { ...o, ...x }; };
  return (
    <aside class="riepilogo">
      <div class="totali">
        <p class="tab"><Palette v={numero(n.tot.colli)} classe="grande" /><span>stecche</span></p><p><b>{numero(n.tot.kg, 2)}</b><span>kg convenzionali</span></p><p><b>{euroTondi(n.tot.costo)}</b><span>da pagare, circa</span></p>
      </div>
      <div class="azione"><button type="button" class="pieno grande" disabled={!n.tot.colli} onClick={() => { foglio.value = 'invio'; }}>Invia la nota</button>
        <button type="button" class="regola" aria-expanded={altro} onClick={() => apri(!altro)}><Icona n="regola" /><span>Regola</span></button></div>
      <div class={`regolazioni${altro ? ' aperte' : ''}`}>
        <fieldset><legend>Che settimana sarà?</legend><Segmenti etichetta="Che settimana sarà" v={String(o.fattore ?? 1)} cambia={(v) => cambia({ fattore: +v })} voci={[['0.75', 'Fiacca'], ['1', 'Normale'], ['1.25', 'Forte'], ['1.5', 'Festa']]} /></fieldset>
        <fieldset><legend>Scorta</legend><Segmenti etichetta="Scorta" v={neg.imp.scorta} cambia={(v) => registra({ k: 'impostazioni', c: { scorta: v } })} voci={[['stretta', 'Stretta'], ['giusta', 'Giusta'], ['larga', 'Larga']]} /></fieldset>
        <fieldset><legend>Spendi al massimo</legend><label class="budget"><span>€</span><input inputMode="numeric" placeholder="nessun limite" value={o.budget ? o.budget / 100 : ''} onChange={(e) => { const v = +e.currentTarget.value.replace(/\D/g, ''); cambia({ budget: v ? v * 100 : undefined }); }} /></label>
          {n.tagliate > 0 && <p class="sotto">Ho tolto {n.tagliate} colli da chi dura di più.</p>}</fieldset>
        <div class="gesti colonna"><button type="button" onClick={() => { foglio.value = 'conta'; }}><Icona n="scaffale" />Quanti ne ho</button><button type="button" onClick={() => { foglio.value = 'storico'; }}><Icona n="orologio" />Note passate</button></div>
      </div>
    </aside>
  );
}

// ---------- invio ----------
const elencoTesto = (titolo: string, r: { nome: string; aams?: string; q: string }[]) => `${titolo}\n${r.map((x) => `${x.aams ?? '-'}\t${x.nome}\t${x.q}`).join('\n')}`;
const pesoRiga = (p: Prodotto, conf: number) => Math.round(conf * p.peso) / 1000;
export const fileLogista = (r: { p: Prodotto; conf: number }[]) => xlsx('Ordine', [['Codice AAMS', 'Quantità'], ...r.map(({ p, conf }) => [Number(p.aams), pesoRiga(p, conf)])], [16, 14]);
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function Invio({ n, mancano }: { n: TNota; mancano: number }) {
  const { file, aParte } = useMemo(() => perLogista(n), [n]);
  const [scaricato, fatto] = useState(false);
  const righe = file.map((x) => ({ p: x.p, conf: x.colli * x.p.collo })), titolo = `Nota ${n.f.tipo === 'R' ? 'regolare' : 'straordinaria'}, consegna ${dataLunga(n.f.consegna)}`;
  const testo = elencoTesto(titolo, file.map((x) => ({ nome: nomePieno(x.p), aams: x.p.aams, q: `${unita(x.p, x.colli)}\t${numero(x.kg, 3)} kg` })));
  const chiudi = () => { foglio.value = null; };
  const senzaConta = n.righe.filter((x) => x.colli > 0 && x.segnali.includes('conta')).length;
  const invia = () => {
    const f = n.f, r = n.righe.filter((x) => x.colli > 0).map((x) => [x.p.id, x.colli * x.p.collo] as [string, number]);
    const [e] = registra({ k: 'ordine', tipo: f.tipo, consegna: f.consegna, successiva: f.successiva, r, decisi: decisi(n, opzioni.value) });
    chiudi(); tipoScelto.value = f.tipo; opzioni.value = {}; scrollTo(0, 0);
    dici(`Nota registrata: ${kg(n.tot.kg)} in arrivo ${nomeGiorno(f.consegna)}.`, { nome: 'Annulla', fai: () => registra({ k: 'annulla', rif: e!.id }) });
  };
  return (
    <Foglio titolo="Invia la nota" chiudi={chiudi} largo piede={<><button type="button" onClick={chiudi}>Torna alla nota</button><button type="button" class="pieno" onClick={invia}>Fatto, l'ho inviata</button></>}>
      {(mancano > 0 || senzaConta > 0) && <p class="striscia attento"><Icona n="orologio" /><span>{mancano > 0 && <><b>{mancano === 1 ? 'Un prodotto è ancora' : `${mancano} prodotti sono ancora`} da guardare.</b> </>}{senzaConta > 0 && `${senzaConta === 1 ? 'Di uno' : `Di ${senzaConta}`} non so quanti ne hai davvero: la quantità è una stima larga.`}</span></p>}
      <ol class="passi">
        <li><b>Prendi il file</b><p>{file.length} prodotti, {numero(file.reduce((a, x) => a + x.kg, 0), 2)} kg convenzionali.</p>
          <div class="gesti"><button type="button" class={scaricato ? '' : 'pieno'} onClick={() => { scarica(`nota-${iso(n.f.consegna)}${n.f.tipo === 'S' ? '-straordinaria' : ''}.xlsx`, fileLogista(righe), XLSX); fatto(true); }}><Icona n="scarica" />File Excel</button>
            <button type="button" onClick={() => navigator.clipboard.writeText(testo).then(() => dici('Elenco copiato'), () => dici('Copia non riuscita: usa Stampa.', undefined, 'male'))}><Icona n="copia" />Copia elenco</button>
            <button type="button" onClick={() => print()}><Icona n="stampa" />Stampa</button>
            {'share' in navigator && <button type="button" onClick={() => navigator.share({ title: titolo, text: testo }).catch(() => {})}><Icona n="invia" />Condividi</button>}</div></li>
        <li><b>Caricalo sul portale Logista</b><p>Nuovo ordine {n.f.tipo === 'R' ? 'ordinario' : 'straordinario'}, poi «Carica da File Excel». Il totale deve essere {numero(file.reduce((a, x) => a + x.kg, 0), 2)} kg. <a href="https://www.logista.it" target="_blank" rel="noreferrer">Apri Logista</a></p></li>
        <li><b>Torna qui e conferma</b><p>Così so che la merce è in arrivo e non te la faccio ordinare due volte.</p></li>
      </ol>
      {aParte.length > 0 && <div class="aparte"><h3>Da ordinare a parte</h3><p>Non risultano nel listino Logista, quindi non sono nel file.</p><ul>{aParte.map((x) => <li key={x.p.id}><span>{x.p.nome}</span><b>{unita(x.p, x.colli)}</b></li>)}</ul></div>}
      <table class="stampa"><caption>{titolo}</caption><thead><tr><th>Codice</th><th>Prodotto</th><th>Ordina</th><th>kg conv.</th></tr></thead>
        <tbody>{file.map((x) => <tr key={x.p.id}><td>{x.p.aams}</td><td>{nomePieno(x.p)}</td><td>{unita(x.p, x.colli)}</td><td>{numero(x.kg, 3)}</td></tr>)}</tbody></table>
    </Foglio>
  );
}
const nomePieno = (p: Prodotto) => p.nome + (p.formato.includes('morbido') ? ' morbido' : p.formato.endsWith('g') ? ' ' + p.formato : '');

// ---------- merce e storico ----------
function riassunto(o: Ordine, prodotti: Map<string, Prodotto>) {
  let k = 0, conf = 0;
  for (const [id, q] of o.r) { k += (q * (prodotti.get(id)?.peso ?? 0)) / 1000; conf += q; }
  return `${o.r.length} prodotti, ${numero(conf)} confezioni, ${kg(k)}`;
}
/** Se dal giorno della consegna hai contato qualcuno di questi prodotti si chiede, una volta sola, se la merce c'era già. */
function scaricaMerce(o: Ordine, r = o.r, cera?: boolean) {
  const neg = negozio.value;
  arrivo.value = null;
  if (cera === undefined && neg.contatiDopo(o, r).length) { dubbio.value = { o, r }; return; }
  dubbio.value = null;
  const [e] = registra({ k: 'arrivo', rif: o.id, r, alle: neg.oraArrivo(o, r, Date.now(), cera) });
  dici('Merce caricata sullo scaffale.', { nome: 'Annulla', fai: () => registra({ k: 'annulla', rif: e!.id }) });
}
function Arrivo({ o }: { o: Ordine }) {
  const [r, metti] = useState(() => new Map(o.r)), prodotti = negozio.value.prodotti, chiudi = () => { arrivo.value = null; };
  const mancano = o.r.filter(([id, q]) => (r.get(id) ?? 0) < q).length;
  return (
    <Foglio titolo="Cosa è arrivato davvero" chiudi={chiudi} largo piede={<><span class="sotto">{mancano ? `${mancano} incompleti: li ripropongo nella prossima nota` : 'Tutto come ordinato'}</span><button type="button" class="pieno" onClick={() => scaricaMerce(o, [...r].filter(([, q]) => q > 0))}>Carica la merce</button></>}>
      <ul class="righe semplici tab">{o.r.map(([id, q]) => { const p = prodotti.get(id)!, v = r.get(id) ?? 0, c = p.collo; return (
        <li key={id} class={v < q ? 'manca' : ''}><div class="chi"><b>{p.nome}</b><span class="sotto">Ordinate {unita(p, q / c)}</span></div><Passo piccolo v={v / c} cambia={(x) => metti(new Map(r).set(id, x * c))} etichetta={p.nome} /></li>); })}</ul>
    </Foglio>
  );
}
function Dubbio({ o, r }: { o: Ordine; r: [string, number][] }) {
  const neg = negozio.value, oggi = giornoDi(adesso.value), contati = neg.contatiDopo(o, r);
  const quandoContato = (id: string) => { const t = neg.quantita(id).conta!; return `${quando(giornoDi(t), oggi)} alle ${new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`; };
  return (
    <Foglio titolo="La merce c'era già quando hai contato?" chiudi={() => { dubbio.value = null; }} piede={<><button type="button" onClick={() => scaricaMerce(o, r, false)}>No, è arrivata dopo</button><button type="button" class="pieno" onClick={() => scaricaMerce(o, r, true)}>Sì, c'era già</button></>}>
      <p>Hai contato {contati.length === 1 ? 'un prodotto' : `${contati.length} prodotti`} di questa consegna prima di confermarla. Se la merce nuova era già nel numero, non la sommo due volte.</p>
      <ul class="righe semplici tab">{contati.map((id) => <li key={id}><div class="chi"><b>{neg.prodotti.get(id)?.nome}</b><span class="sotto">contato {quandoContato(id)}</span></div><span class="sotto">ora risultano {neg.quantita(id).q}</span></li>)}</ul>
    </Foglio>
  );
}
function Storico() {
  const neg = negozio.value, oggi = giornoDi(adesso.value), [vista, apri] = useState<string | null>(null);
  const tutte = [...neg.ordini.values()].sort((a, b) => b.t - a.t), o = vista ? neg.ordini.get(vista) : undefined;
  const costo = (x: Ordine) => x.r.reduce((a, [id, q]) => a + q * (neg.prodotti.get(id)?.prezzo ?? 0) * (1 - AGGIO), 0);
  const riusa = (x: Ordine) => {
    const k = nota.value.chiave, dentro = new Map(x.r);
    registra(...nota.value.righe.map((y) => ({ k: 'ritocco' as const, nota: k, p: y.p.id, q: Math.round((dentro.get(y.p.id) ?? 0) / y.p.collo) })));
    foglio.value = null; dici('Quantità copiate nella nota in corso.');
  };
  return (
    <Foglio titolo={o ? dataLunga(o.consegna) : 'Note passate'} chiudi={() => { foglio.value = null; }} largo piede={o && <><button type="button" onClick={() => apri(null)}><Icona n="indietro" />Elenco</button>
      <button type="button" onClick={() => scarica(`nota-${iso(o.consegna)}.xlsx`, fileLogista(o.r.map(([id, conf]) => ({ p: neg.prodotti.get(id)!, conf })).filter((x) => x.p?.aams && x.p.logista)), XLSX)}><Icona n="scarica" />File</button><button type="button" class="pieno" onClick={() => riusa(o)}>Riusa queste quantità</button></>}>
      {!o ? (tutte.length ? <ul class="righe semplici tab">{tutte.map((x) => <li key={x.id}><button type="button" class="chi" onClick={() => apri(x.id)}><b>{x.tipo === 'R' ? 'Regolare' : 'Straordinaria'} · arrivo {quando(x.consegna, oggi)}</b><span class="sotto">{riassunto(x, neg.prodotti)} · {x.arrivato ? 'arrivata' : 'in viaggio'}</span></button><span class="prezzo">{euroTondi(costo(x))}</span></li>)}</ul> : <Vuoto titolo="Ancora nessuna nota inviata" />)
        : <ul class="righe semplici tab">{o.r.map(([id, q]) => { const p = neg.prodotti.get(id), a = o.arrivato && (new Map(o.arrivato.r).get(id) ?? 0); return p && <li key={id}><div class="chi"><b>{p.nome}</b>{a !== undefined && a < q && <span class="sotto">Arrivate {a} su {q}</span>}</div><span class="prezzo">{unita(p, q / p.collo)}</span></li>; })}</ul>}
    </Foglio>
  );
}

