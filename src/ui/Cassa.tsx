import { computed, signal } from '@preact/signals';
import { useState } from 'preact/hooks';
import { giornoDi } from '../calendario';
import { TIPI, type Prodotto, type Tipo } from '../negozio';
import { abbinaBarcode, adesso, adotta, attivi, dici, negozio, popolari, registra } from '../stato';
import { bip } from '../scanner';
import { CercaProdotto, euro, Foglio, Fotocamera, Icona, Passo, useScanner, Vuoto } from './comuni';

/** Lo scontrino aperto resta anche cambiando pagina. */
const carrello = signal<Map<string, number>>(new Map());
const totale = computed(() => { let t = 0; for (const [id, q] of carrello.value) t += q * (negozio.value.prodotti.get(id)?.prezzo ?? 0); return t; });
const pezzi = computed(() => [...carrello.value.values()].reduce((a, b) => a + b, 0));
const nuovo = signal<string | null>(null);

export function metti(id: string, q = 1) {
  const m = new Map(carrello.value), v = (m.get(id) ?? 0) + q;
  if (v > 0) m.set(id, v); else m.delete(id);
  carrello.value = m;
  bip();
}
const quantita = (id: string, q: number) => { const m = new Map(carrello.value); if (q > 0) m.set(id, q); else m.delete(id); carrello.value = m; };

function incassa(pag: 'c' | 'e') {
  const neg = negozio.value, r = [...carrello.value].map(([id, q]) => [id, q, neg.prodotti.get(id)!.prezzo] as [string, number, number]);
  if (!r.length) return;
  const prima = carrello.value, tot = totale.value, [e] = registra({ k: 'vendita', r, pag });
  carrello.value = new Map();
  dici(`Incassati ${euro(tot)}${pag === 'c' ? '' : ' con carta'}`, { nome: 'Annulla', fai: () => { registra({ k: 'annulla', rif: e!.id }); carrello.value = prima; } });
}

export function letto(codice: string) {
  const id = negozio.value.perBarcode.get(codice);
  if (id) metti(id); else { bip(false); nuovo.value = codice; }
}

export function Cassa() {
  const neg = negozio.value, [tipo, filtra] = useState<Tipo | 'tutti'>('tutti'), [foto, scatta] = useState(false), [conto, apri] = useState(false), [ultimi, vedi] = useState(false);
  useScanner(letto);
  const pop = popolari.value, tipi = (Object.keys(TIPI) as Tipo[]).filter((t) => attivi.value.some((p) => p.tipo === t));
  const tasti = attivi.value.filter((p) => tipo === 'tutti' || p.tipo === tipo).sort((a, b) => (pop.get(b.id) ?? 0) - (pop.get(a.id) ?? 0)).slice(0, tipo === 'tutti' ? 48 : 200);
  const g = neg.giornate.get(giornoDi(adesso.value));
  return (
    <div class="pag cassa">
      <section class="principale">
        <h1 class="nascosto">Cassa</h1>
        <div class="cerca-riga"><CercaProdotto segnaposto="Cerca o passa lo scanner" scegli={(s) => metti('mio' in s ? s.mio.id : adotta(s.voce))} />
          <button type="button" class="tondo grande" onClick={() => scatta(true)} aria-label="Leggi con la fotocamera"><Icona n="foto" /></button></div>
        <div class="filtri">{(['tutti', ...tipi] as const).map((t) => <button key={t} type="button" aria-pressed={t === tipo} onClick={() => filtra(t)}>{t === 'tutti' ? 'Più venduti' : TIPI[t]}</button>)}</div>
        {tasti.length ? <div class="tasti-cassa">{tasti.map((p) => <Tasto key={p.id} p={p} />)}</div>
          : <Vuoto titolo="Ancora nessun prodotto"><p>Cerca qui sopra: trovi tutto il listino ADM con i prezzi. Oppure passa un codice allo scanner.</p></Vuoto>}
      </section>
      <aside class={`conto${conto ? ' aperto' : ''}`}>
        <button type="button" class="maniglia" aria-expanded={conto} onClick={() => apri(!conto)}><span>{pezzi.value ? `${pezzi.value} ${pezzi.value === 1 ? 'pezzo' : 'pezzi'}` : 'Scontrino vuoto'}</span><b>{euro(totale.value)}</b></button>
        <div class="righe-conto">
          {[...carrello.value].reverse().map(([id, q]) => { const p = neg.prodotti.get(id)!; return <div key={id}><span><b>{p.nome}</b><small>{euro(p.prezzo)}</small></span><Passo piccolo v={q} cambia={(n) => quantita(id, n)} etichetta={p.nome} /><b class="prezzo">{euro(q * p.prezzo)}</b></div>; })}
          {!pezzi.value && <p class="sotto centro">Passa un prodotto allo scanner o tocca un tasto.</p>}
        </div>
        <Resto />
        <div class="paga"><button type="button" class="pieno" disabled={!pezzi.value} onClick={() => { incassa('c'); apri(false); }}>Contanti</button><button type="button" class="pieno scuro" disabled={!pezzi.value} onClick={() => { incassa('e'); apri(false); }}>Carta</button></div>
        <button type="button" class="oggi" onClick={() => vedi(true)}>Oggi {euro(g?.incasso ?? 0)} · {g?.scontrini === 1 ? 'uno scontrino' : `${g?.scontrini ?? 0} scontrini`}</button>
      </aside>
      {foto && <Fotocamera continua chiudi={() => scatta(false)} />}
      {nuovo.value && <Nuovo codice={nuovo.value} />}
      {ultimi && <Ultimi chiudi={() => vedi(false)} />}
    </div>
  );
}

function Tasto({ p }: { p: Prodotto }) {
  const q = carrello.value.get(p.id), s = negozio.value.quantita(p.id);
  return <button type="button" class={`tasto t-${p.tipo}${q ? ' su' : ''}`} onClick={() => metti(p.id)}><b>{p.nome}{p.formato.includes('morbido') && <em> morbide</em>}</b><span>{euro(p.prezzo)}{s.nota && s.q <= 5 && <small class={s.q <= 0 ? 'zero' : ''}>{s.q <= 0 ? 'finite' : `ultime ${s.q}`}</small>}</span>{q ? <i>{q}</i> : null}</button>;
}

function Resto() {
  const [dato, metti] = useState(0), t = totale.value;
  if (!t) { if (dato) metti(0); return null; }
  const tagli = [500, 1000, 2000, 5000, 10000].filter((x) => x > t).slice(0, 4);
  return <div class="resto"><span class="sotto">Ti danno</span>{tagli.map((x) => <button key={x} type="button" aria-pressed={dato === x} onClick={() => metti(dato === x ? 0 : x)}>{x / 100} €</button>)}{dato > t && <p>Resto <b>{euro(dato - t)}</b></p>}</div>;
}

/** Codice mai visto: si sceglie una volta dal listino e da lì in poi lo riconosce. */
function Nuovo({ codice }: { codice: string }) {
  const [altro, apri] = useState(false), [nome, m1] = useState(''), [prezzo, m2] = useState(''), chiudi = () => { nuovo.value = null; };
  const cent = Math.round(+prezzo.replace(',', '.') * 100);
  return (
    <Foglio titolo="Codice nuovo: che prodotto è?" chiudi={chiudi}>
      <p>Il codice <b>{codice}</b> non è ancora abbinato. Sceglilo una volta sola: prezzo e codice AAMS arrivano dal listino.</p>
      <CercaProdotto autofocus scegli={(s) => { const id = 'mio' in s ? s.mio.id : adotta(s.voce, { barcode: [codice] }); if ('mio' in s) abbinaBarcode(id, codice); chiudi(); metti(id); }} />
      {!altro ? <button type="button" class="regola" onClick={() => apri(true)}>Non è un tabacco: crea un articolo</button>
        : <form class="modulo" onSubmit={(e) => { e.preventDefault(); if (!nome.trim() || !(cent > 0)) return; const id = 'x' + crypto.randomUUID().slice(0, 8); registra({ k: 'prodotto', p: id, c: { nome: nome.trim(), tipo: 'X', prezzo: cent, barcode: [codice], collo: 1, attivo: true } }); chiudi(); metti(id); }}>
          <label>Nome<input required value={nome} onInput={(e) => m1(e.currentTarget.value)} /></label><label>Prezzo<input required inputMode="decimal" value={prezzo} onInput={(e) => m2(e.currentTarget.value)} placeholder="1,50" /></label><button type="submit" class="pieno">Crea e aggiungi</button></form>}
    </Foglio>
  );
}

function Ultimi({ chiudi }: { chiudi: () => void }) {
  const neg = negozio.value, oggi = giornoDi(adesso.value), v = neg.vendite.filter((x) => giornoDi(x.t) === oggi).reverse(), g = neg.giornate.get(oggi);
  return (
    <Foglio titolo="Vendite di oggi" chiudi={chiudi} largo>
      <div class="totali piccoli"><p><b>{euro(g?.incasso ?? 0)}</b><span>incasso</span></p><p><b>{euro(g?.contanti ?? 0)}</b><span>contanti</span></p><p><b>{euro((g?.incasso ?? 0) - (g?.contanti ?? 0))}</b><span>carta</span></p></div>
      {v.length ? <ul class="righe semplici">{v.slice(0, 150).map((x) => <li key={x.id}><div class="chi"><b>{x.r.map(([id, q]) => `${q > 1 ? q + ' × ' : ''}${neg.prodotti.get(id)?.nome ?? '?'}`).join(', ')}</b><span class="sotto">{new Date(x.t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })} · {x.pag === 'c' ? 'contanti' : 'carta'}</span></div><span class="prezzo">{euro(x.tot)}</span>
        <button type="button" class="tondo" aria-label="Annulla questa vendita" onClick={() => { registra({ k: 'annulla', rif: x.id }); dici('Vendita annullata, merce di nuovo sullo scaffale.'); }}><Icona n="annulla" /></button></li>)}</ul> : <Vuoto titolo="Oggi ancora nessuna vendita" />}
    </Foglio>
  );
}
