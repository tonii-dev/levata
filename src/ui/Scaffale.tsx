import { useMemo, useState } from 'preact/hooks';
import { daIso, dataBreve, giornoDi } from '../calendario';
import { cerca, formato, type Voce } from '../listino';
import { TIPI, type Prodotto, type Tipo } from '../negozio';
import { abbinaBarcode, adesso, adotta, attivi, daConfermare, dici, elencoListino, elencoMiei, impostaConferme, listino, negozio, pagina, prezziCambiati, registra, vai } from '../stato';
import { CercaProdotto, euro, Foglio, Icona, numero, Passo, Segmenti, Sotto, useScanner, Vuoto } from './comuni';
import { Conta } from './Conta';
import { Barre } from './Grafici';

type Scheda = 'miei' | 'listino' | 'conferme';

export function Scaffale() {
  const sotto = pagina.value.split('/')[1] as Scheda | undefined, conferme = daConfermare.value.length;
  const scheda: Scheda = sotto === 'listino' || (sotto === 'conferme' && conferme) ? sotto : 'miei';
  const [conta, apriConta] = useState(false), [aperto, apri] = useState<string | null>(null);
  useScanner((c) => { const id = negozio.value.perBarcode.get(c); if (id) apri(id); else dici(`Codice ${c} non abbinato: passalo in cassa per riconoscerlo.`, undefined, 'male'); });
  return (
    <div class="pag scaffale">
      <header class="testa"><h1>Scaffale</h1><button type="button" class="pieno" onClick={() => apriConta(true)}><Icona n="scaffale" />Conta</button></header>
      <Segmenti etichetta="Vista" v={scheda} cambia={(v) => vai(v === 'miei' ? 'scaffale' : `scaffale/${v}`)}
        voci={[['miei', `I miei (${attivi.value.length})`], ['listino', 'Listino ADM'], ...(conferme ? [['conferme', `Abbina (${conferme})`] as [Scheda, string]] : [])]} />
      {scheda === 'miei' ? <Miei apri={apri} /> : scheda === 'listino' ? <Catalogo apri={apri} /> : <Conferme />}
      {conta && <Conta chiudi={() => apriConta(false)} />}
      {aperto && negozio.value.prodotti.get(aperto) && <SchedaProdotto p={negozio.value.prodotti.get(aperto)!} chiudi={() => apri(null)} />}
    </div>
  );
}

function Filtri({ t, cambia, tipi }: { t: Tipo | 'tutti'; cambia: (t: Tipo | 'tutti') => void; tipi: Tipo[] }) {
  return <div class="filtri">{(['tutti', ...tipi] as const).map((x) => <button key={x} type="button" aria-pressed={x === t} onClick={() => cambia(x)}>{x === 'tutti' ? 'Tutti' : TIPI[x]}</button>)}</div>;
}
const CampoCerca = ({ q, metti, segnaposto }: { q: string; metti: (q: string) => void; segnaposto: string }) => (
  <div class="cerca"><label><Icona n="cerca" /><input type="search" value={q} placeholder={segnaposto} aria-label={segnaposto} onInput={(e) => metti(e.currentTarget.value)} /></label></div>
);

function Miei({ apri }: { apri: (id: string) => void }) {
  const [q, metti] = useState(''), [t, filtra] = useState<Tipo | 'tutti'>('tutti'), cambiati = prezziCambiati.value, neg = negozio.value;
  const base = q.trim() ? cerca(q, elencoMiei.value, 300) : attivi.value, r = base.filter((p) => t === 'tutti' || p.tipo === t);
  if (!attivi.value.length) return <Vuoto titolo="Lo scaffale è vuoto"><p>Aggiungi i prodotti che vendi dal listino ADM: codice, prezzo e peso sono già compilati.</p><div class="gesti"><button type="button" class="pieno" onClick={() => vai('scaffale/listino')}>Apri il listino</button></div></Vuoto>;
  return <>
    {cambiati.length > 0 && <div class="striscia attento"><Icona n="brace" /><span><b>{cambiati.length === 1 ? 'Un prezzo è cambiato' : `${cambiati.length} prezzi sono cambiati`}</b> nel listino ADM: {cambiati.slice(0, 3).map((x) => `${x.p.nome} ${euro(x.p.prezzo)} → ${euro(x.nuovo)}`).join(', ')}{cambiati.length > 3 && '…'}</span>
      <div class="gesti"><button type="button" class="pieno" onClick={() => { registra(...cambiati.map((x) => ({ k: 'prodotto' as const, p: x.p.id, c: { prezzo: x.nuovo } }))); dici('Prezzi aggiornati.'); }}>Aggiorna i prezzi</button></div></div>}
    <CampoCerca q={q} metti={metti} segnaposto="Cerca tra i miei" />
    <Filtri t={t} cambia={filtra} tipi={(Object.keys(TIPI) as Tipo[]).filter((x) => attivi.value.some((p) => p.tipo === x))} />
    <ul class="righe semplici">{r.map((p) => { const s = neg.quantita(p.id); return (
      <li key={p.id}><button type="button" class="chi" onClick={() => apri(p.id)}><b>{p.nome}</b><Sotto p={p} /></button><span class={`giac${!s.nota ? ' ignota' : s.q <= 0 ? ' zero' : ''}`}>{s.nota ? s.q : '?'}</span><span class="prezzo">{euro(p.prezzo)}</span></li>); })}</ul>
    {!r.length && <p class="sotto centro">Nessun prodotto trovato.</p>}
  </>;
}

const ORDINE: Tipo[] = ['S', 'R', 'T', 'C', 'G', 'A', 'F'];
function Catalogo({ apri }: { apri: (id: string) => void }) {
  const l = listino.value, [q, metti] = useState(''), [t, filtra] = useState<Tipo | 'tutti'>('S'), [quanti, piu] = useState(80), neg = negozio.value;
  const r = useMemo<Voce[]>(() => !l ? [] : q.trim().length > 1 ? cerca(q, elencoListino.value.filter((x) => t === 'tutti' || x.v[2] === t), 500) : l.voci.filter((v) => t === 'tutti' || v[2] === t), [l, q, t]);
  if (!l) return <Vuoto titolo="Carico il listino…" />;
  const data = t === 'tutti' ? l.date.S : l.date[t];
  return <>
    <CampoCerca q={q} metti={(x) => { metti(x); piu(80); if (x && !q) filtra('tutti'); }} segnaposto={`Cerca tra ${numero(l.voci.length)} prodotti`} />
    <Filtri t={t} cambia={(x) => { filtra(x); piu(80); }} tipi={ORDINE} />
    <p class="sotto">{numero(r.length)} prodotti{data && ` · listino ufficiale ADM del ${dataBreve(daIso(data))} ${data.slice(0, 4)}`}</p>
    <ul class="righe semplici">{r.slice(0, quanti).map((v) => { const mio = neg.prodotti.get('a' + v[0]), ho = mio?.attivo; return (
      <li key={v[0]}><div class="chi"><b>{v[1]}</b><span class="sotto">{[formato({ tipo: v[2], formato: v[5] }), `cod. ${v[0]}`, !v[6] && 'non da Logista'].filter(Boolean).join(' · ')}</span></div><span class="prezzo">{euro(v[3])}</span>
        {ho ? <button type="button" class="tondo ho" aria-label={`${v[1]}: apri`} onClick={() => apri('a' + v[0])}><Icona n="fatto" /></button> : <button type="button" class="tondo" aria-label={`Aggiungi ${v[1]} ai miei`} onClick={() => { adotta(v); dici(`${v[1]} aggiunto ai tuoi.`); }}><Icona n="piu" /></button>}</li>); })}</ul>
    {r.length > quanti && <button type="button" class="altri" onClick={() => piu(quanti + 200)}>Mostra altri</button>}
  </>;
}

/** Codici importati col nome «di casa»: si sceglie il prodotto ufficiale con un tocco. */
function Conferme() {
  const lista = daConfermare.value, l = listino.value, x = lista[0], [a, altro] = useState(false);
  if (!x || !l) return null;
  const fatto = () => { altro(false); impostaConferme(daConfermare.value.slice(1)); };
  const scegli = (v: Voce) => { adotta(v, { alias: x.nome, barcode: [x.barcode] }); fatto(); };
  return (
    <section class="conferma">
      <p class="sotto">Ne restano {lista.length}</p><h2>«{x.nome.toLowerCase()}»</h2><p class="sotto">codice a barre {x.barcode}</p>
      <ul class="scelte">{x.candidati.map((c) => l.perCodice.get(c)).filter((v): v is Voce => !!v).map((v) => <li key={v[0]}><button type="button" onClick={() => scegli(v)}><span><b>{v[1]}</b><span class="sotto">{formato({ tipo: v[2], formato: v[5] })} · cod. {v[0]}</span></span><span class="prezzo">{euro(v[3])}</span></button></li>)}</ul>
      {a || !x.candidati.length ? <CercaProdotto key={x.barcode} autofocus segnaposto="Cerca il prodotto giusto" scegli={(s) => { if ('mio' in s) { abbinaBarcode(s.mio.id, x.barcode); fatto(); } else scegli(s.voce); }} /> : <button type="button" onClick={() => altro(true)}>È un altro prodotto</button>}
      <div class="gesti"><button type="button" onClick={() => impostaConferme([...lista.slice(1), x])}>Più tardi</button><button type="button" onClick={fatto}>Non lo vendo più</button></div>
    </section>
  );
}

function SchedaProdotto({ p, chiudi }: { p: Prodotto; chiudi: () => void }) {
  const neg = negozio.value, g = neg.quantita(p.id), oggi = giornoDi(adesso.value), [q, metti] = useState(''), [codice, m2] = useState('');
  const cambia = (c: Partial<Prodotto>) => registra({ k: 'prodotto', p: p.id, c });
  const sett = Array.from({ length: 12 }, (_, i) => { const a = oggi - 7 * (12 - i) + 1; let s = 0; for (let d = a; d < a + 7; d++) s += neg.domanda(p.id, d); return { nome: `dal ${dataBreve(a)}`, corto: dataBreve(a), v: Math.round(s) }; });
  const prezzi = neg.prezzi.get(p.id) ?? [];
  useScanner((c) => { const di = neg.perBarcode.get(c); if (di && di !== p.id) dici(`Quel codice è già di ${neg.prodotti.get(di)?.nome}.`, undefined, 'male'); else { abbinaBarcode(p.id, c); dici('Codice a barre abbinato.'); } });
  return (
    <Foglio titolo={p.nome} chiudi={chiudi} largo>
      <p><Sotto p={p} /></p>
      <div class="totali piccoli"><p><b>{g.nota ? g.q : '?'}</b><span>sullo scaffale</span></p><p><b>{neg.inArrivo(p.id)}</b><span>in arrivo</span></p><p><b>{euro(p.prezzo)}</b><span>prezzo</span></p></div>
      <form class="contale" onSubmit={(e) => { e.preventDefault(); if (q === '') return; registra({ k: 'conta', p: p.id, q: +q }); metti(''); dici('Giacenza aggiornata.'); }}><label>Quante ne hai davvero?<input inputMode="numeric" value={q} onInput={(e) => metti(e.currentTarget.value.replace(/\D/g, ''))} placeholder={String(Math.max(0, g.q))} /></label><button type="submit" disabled={q === ''}>Segna</button></form>
      <h3>Vendute per settimana</h3><Barre dati={sett} unita="confezioni" alto={120} />
      <div class="modulo">
        <label>Come la chiami tu<input value={p.alias ?? ''} placeholder="es. rosse dure" onChange={(e) => cambia({ alias: e.currentTarget.value.trim() })} /></label>
        {(p.tipo === 'X' || !p.aams) && <><label>Nome<input value={p.nome} onChange={(e) => { const v = e.currentTarget.value.trim(); if (v) cambia({ nome: v }); }} /></label><label>Prezzo<input inputMode="decimal" value={numero(p.prezzo / 100, 2)} onChange={(e) => { const v = Math.round(+e.currentTarget.value.replace(',', '.') * 100); if (v > 0) cambia({ prezzo: v }); }} /></label><label>Costo<input inputMode="decimal" value={p.costo ? numero(p.costo / 100, 2) : ''} onChange={(e) => cambia({ costo: Math.max(0, Math.round(+e.currentTarget.value.replace(',', '.') * 100)) || 0 })} /></label></>}
        {p.tipo !== 'X' && <><label>Si ordina a multipli di<Passo piccolo v={p.collo} cambia={(v) => cambia({ collo: Math.max(1, v) })} etichetta="multipli" /></label><label>Vendute di solito a settimana<input inputMode="numeric" value={p.tipica ?? ''} placeholder="se lo sai" onChange={(e) => { const v = e.currentTarget.value.replace(/\D/g, ''); cambia({ tipica: v ? +v : undefined }); }} /></label></>}
      </div>
      <h3>Codici a barre</h3>
      <ul class="codici">{p.barcode.map((b) => <li key={b}>{b}<button type="button" aria-label={`Togli ${b}`} onClick={() => cambia({ barcode: p.barcode.filter((x) => x !== b) })}><Icona n="chiudi" s={14} /></button></li>)}</ul>
      <form class="contale" onSubmit={(e) => { e.preventDefault(); if (codice.length > 5) { abbinaBarcode(p.id, codice); m2(''); } }}><label>Aggiungi: passa lo scanner o scrivi<input inputMode="numeric" value={codice} onInput={(e) => m2(e.currentTarget.value.replace(/\D/g, ''))} /></label><button type="submit" disabled={codice.length < 6}>Aggiungi</button></form>
      {prezzi.length > 1 && <><h3>Prezzi</h3><ul class="codici">{prezzi.map(([t, c]) => <li key={t}>{dataBreve(giornoDi(t))}: {euro(c)}</li>)}</ul></>}
      <div class="gesti">{p.tipo !== 'X' && <button type="button" onClick={() => cambia({ fuoriNota: !p.fuoriNota })}>{p.fuoriNota ? 'Rimetti nella nota' : 'Non proporla nella nota'}</button>}<button type="button" class="male" onClick={() => { cambia({ attivo: false }); chiudi(); dici(`${p.nome} tolto dallo scaffale.`, { nome: 'Annulla', fai: () => registra({ k: 'prodotto', p: p.id, c: { attivo: true } }) }); }}>Non la vendo più</button></div>
    </Foglio>
  );
}
