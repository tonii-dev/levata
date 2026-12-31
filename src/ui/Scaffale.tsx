import { useMemo, useState } from 'preact/hooks';
import { daIso, dataBreve, giornoDi } from '../calendario';
import { cerca, formato, idDi, type Voce } from '../listino';
import { TIPI, type Prodotto, type Tipo } from '../negozio';
import { abbinaBarcode, adesso, adotta, attivi, dici, elencoListino, elencoMiei, identifica, listino, negozio, pagina, puoEssereStecca, registra, riconosci, vai } from '../stato';
import { coda, euro, Foglio, Icona, numero, Palette, Passo, Segmenti, Sotto, useScanner, Vuoto } from './comuni';
import { Conta } from './Conta';
import { Barre } from './Grafici';
import { Nuovo } from './Nuovo';

type Scheda = 'miei' | 'listino';

export function Scaffale() {
  const scheda: Scheda = pagina.value.split('/')[1] === 'listino' ? 'listino' : 'miei';
  const [conta, apriConta] = useState(false), [aperto, apri] = useState<string | null>(null), [ignoto, chiedi] = useState<string | null>(null);
  useScanner((c) => { const x = riconosci(c); if (x) apri(x.id); else chiedi(c); });
  return (
    <div class="pag scaffale">
      <header class="testa"><h1>Scaffale</h1><button type="button" class="pieno" onClick={() => apriConta(true)}><Icona n="scaffale" />Quanti ne ho</button></header>
      <Segmenti etichetta="Vista" v={scheda} cambia={(v) => vai(v === 'miei' ? 'scaffale' : `scaffale/${v}`)}
        voci={[['miei', `I miei (${attivi.value.length})`], ['listino', 'Listino ADM']]} />
      {scheda === 'miei' ? <Miei apri={apri} conta={() => apriConta(true)} /> : <Catalogo apri={apri} />}
      {ignoto && <Nuovo codice={ignoto} chiudi={() => chiedi(null)} fatto={apri} />}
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

function Miei({ apri, conta }: { apri: (id: string) => void; conta: () => void }) {
  const [q, metti] = useState(''), [t, filtra] = useState<Tipo | 'tutti'>('tutti'), neg = negozio.value;
  const base = q.trim() ? cerca(q, elencoMiei.value, 300) : attivi.value, r = base.filter((p) => t === 'tutti' || p.tipo === t);
  if (!attivi.value.length) return <Vuoto titolo="Lo scaffale è vuoto"><p>Passa i prodotti allo scanner e scrivi quanti ne hai. Nome, codice e prezzo ci sono già.</p><div class="gesti"><button type="button" class="pieno" onClick={conta}>Comincia</button></div></Vuoto>;
  return <>

    <CampoCerca q={q} metti={metti} segnaposto="Cerca tra i miei" />
    <Filtri t={t} cambia={filtra} tipi={(Object.keys(TIPI) as Tipo[]).filter((x) => attivi.value.some((p) => p.tipo === x))} />
    <ul class="righe semplici tab">{r.map((p) => { const s = neg.quantita(p.id); return (
      <li key={p.id}><button type="button" class="chi" onClick={() => apri(p.id)}><b>{p.nome}</b><Sotto p={p} /></button><span class={`giac${!s.nota ? ' ignota' : s.q <= 0 ? ' zero' : ''}`} title={s.nota ? 'Quanti ne hai' : 'Mai contato'}>{s.nota ? <Palette v={s.q < 0 ? `−${-s.q}` : String(s.q)} di={`ne hai ${s.q}`} /> : <span class="sotto">mai contato</span>}</span><span class="prezzo">{euro(p.prezzo)}</span></li>); })}</ul>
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
    <ul class="righe semplici tab">{r.slice(0, quanti).map((v) => { const id = idDi(v[0]), ho = neg.prodotti.get(id)?.attivo; return (
      <li key={v[0]}><div class="chi"><b>{v[1]}</b><span class="sotto">{[formato({ tipo: v[2], formato: v[5] }), `cod. ${v[0]}`, v[7] && `barre ${v[7].split(' ')[0]}`, !v[6] && 'non da Logista'].filter(Boolean).join(' · ')}</span></div><span class="prezzo">{euro(v[3])}</span>
        {ho ? <button type="button" class="tondo ho" aria-label={`${v[1]}: apri`} onClick={() => apri(id)}><Icona n="fatto" /></button> : <button type="button" class="tondo" aria-label={`Aggiungi ${v[1]} ai miei`} onClick={() => { adotta(v); dici(`${v[1]} aggiunto ai tuoi.`); }}><Icona n="piu" /></button>}</li>); })}</ul>
    {r.length > quanti && <button type="button" class="altri" onClick={() => piu(quanti + 200)}>Mostra altri</button>}
  </>;
}

/** Un solo dato da scrivere: quanti ne hai. Il resto arriva dal listino o si calcola; le eccezioni stanno sotto «Altro». */
function SchedaProdotto({ p, chiudi }: { p: Prodotto; chiudi: () => void }) {
  const neg = negozio.value, g = neg.quantita(p.id), oggi = giornoDi(adesso.value), [q, metti] = useState('');
  const noti = (p.aams && listino.value?.perCodice.get(p.aams)?.[7]?.split(' ').filter(Boolean)) || [], arrivo = neg.inArrivo(p.id), [ignoto, chiedi] = useState<string | null>(null);
  const stecche = p.stecche ?? [], cambia = (c: Partial<Prodotto>) => registra({ k: 'prodotto', p: p.id, c });
  const sett = Array.from({ length: 12 }, (_, i) => { const a = oggi - 7 * (12 - i) + 1; let s = 0; for (let d = a; d < a + 7; d++) s += neg.domanda(p.id, d); return { nome: `dal ${dataBreve(a)}`, corto: dataBreve(a), v: Math.round(s) }; });
  useScanner((c) => {
    const x = identifica(c);
    if (!x && puoEssereStecca(c, p.collo)) chiedi(c);
    else if (!x) { abbinaBarcode(p.id, c); dici('Codice a barre abbinato.'); }
    else dici(x.id === p.id ? 'È proprio questo.' : `Quel codice è di ${neg.prodotti.get(x.id)?.nome ?? x.voce?.[1]}.`, undefined, x.id === p.id ? undefined : 'male');
  }, true, true);
  return <>
    <Foglio titolo={p.nome} chiudi={chiudi}>
      <p class="sotto">{[formato(p), p.aams && `cod. ${p.aams}`, euro(p.prezzo), arrivo > 0 && `${arrivo} in arrivo`].filter(Boolean).join(' · ')}</p>
      <form class="contale grande" onSubmit={(e) => { e.preventDefault(); if (q === '') return; registra({ k: 'conta', p: p.id, q: +q }); chiudi(); dici(`${p.nome}: ora ${q}.`); }}><label>Quanti ne hai?<input inputMode="numeric" value={q} onInput={(e) => metti(e.currentTarget.value.replace(/\D/g, ''))} placeholder={g.nota ? String(g.q) : 'mai contati'} /></label><button type="submit" class={q === '' ? '' : 'pieno'} disabled={q === ''}>Salva</button></form>
      {!p.aams && <div class="modulo due"><label>Nome<input value={p.nome} onChange={(e) => { const v = e.currentTarget.value.trim(); if (v) cambia({ nome: v }); }} /></label><label>Prezzo<input inputMode="decimal" value={numero(p.prezzo / 100, 2)} onChange={(e) => { const v = Math.round(+e.currentTarget.value.replace(',', '.') * 100); if (v > 0) cambia({ prezzo: v }); }} /></label></div>}
      {sett.some((x) => x.v > 0) && <div><h3>Vendute per settimana</h3><Barre dati={sett} unita="confezioni" alto={110} /></div>}
      <details class="altro"><summary>Altro</summary>
        {noti.length + p.barcode.length + stecche.length > 0 ? <ul class="codici">{noti.map((b) => <li key={b}>{b}</li>)}{p.barcode.filter((b) => !noti.includes(b)).map((b) => <li key={b}>{b}<button type="button" aria-label={`Togli ${b}`} onClick={() => cambia({ barcode: p.barcode.filter((x) => x !== b) })}><Icona n="chiudi" s={14} /></button></li>)}
          {stecche.map((b) => <li key={b}>{b} · {coda(p, 1)}<button type="button" aria-label={`Togli ${b}`} onClick={() => cambia({ stecche: stecche.filter((x) => x !== b) })}><Icona n="chiudi" s={14} /></button></li>)}</ul>
          : <p class="sotto">Codice a barre: passa il pacchetto allo scanner adesso.</p>}
        {p.tipo !== 'X' && <label class="fianco">Si ordina a multipli di<Passo piccolo v={p.collo} cambia={(v) => cambia({ collo: Math.max(1, v) })} etichetta="multipli" /></label>}
        <div class="gesti">{p.tipo !== 'X' && <button type="button" onClick={() => cambia({ fuoriNota: !p.fuoriNota })}>{p.fuoriNota ? 'Rimetti nella nota' : 'Non proporlo nella nota'}</button>}<button type="button" class="male" onClick={() => { cambia({ attivo: false }); chiudi(); dici(`${p.nome} tolto dallo scaffale.`, { nome: 'Annulla', fai: () => registra({ k: 'prodotto', p: p.id, c: { attivo: true } }) }); }}>Non lo vendo più</button></div>
      </details>
    </Foglio>
    {ignoto && <Nuovo codice={ignoto} di={p.id} chiudi={() => chiedi(null)} fatto={() => dici('Codice a barre abbinato.')} />}
  </>;
}
