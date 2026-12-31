import { computed, signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { giornoDi } from '../calendario';
import { aggiungi, codiceVendita, gesti, modifica, righe as righeDi, togli, tuttiVia, type Riga } from '../conto';
import { TIPI, type Prodotto, type Tipo } from '../negozio';
import { chiusoAltrove, passaggio } from '../nuvola';
import { adesso, adotta, attivi, dici, mioDispositivo, negozio, popolari, registra, riconosci } from '../stato';
import { tagli } from '../resto';
import { bip } from '../scanner';
import { CercaProdotto, euro, Foglio, Fotocamera, Icona, numero, Palette, Passo, useScanner, Vuoto } from './comuni';
import { Nuovo } from './Nuovo';

/** Il conto aperto resta anche cambiando pagina. Nome e prezzo sono quelli di qui; se il prodotto non è ancora arrivato, quelli dell'altro schermo. */
const righe = computed<Riga[]>(() => righeDi(gesti.value).map((r) => { const p = negozio.value.prodotti.get(r.id); return p ? { id: r.id, q: r.q, nome: p.nome, formato: p.formato, prezzo: p.prezzo } : r; }));
const totale = computed(() => righe.value.reduce((t, r) => t + r.q * r.prezzo, 0));
const pezzi = computed(() => righe.value.reduce((n, r) => n + r.q, 0));
const nuovo = signal<string | null>(null);

const quanti = (id: string) => righe.value.find((r) => r.id === id)?.q ?? 0;
function cambia(id: string, piu: number) {
  const p = negozio.value.prodotti.get(id) ?? righe.value.find((r) => r.id === id);
  if (p && piu) modifica(piu > 0 ? aggiungi(gesti.value, p, piu) : togli(gesti.value, id, -piu));
}
export function metti(id: string, q = 1) { cambia(id, q); bip(); }

function incassa(pag: 'c' | 'e') {
  const conto = righe.value, tot = totale.value, id = codiceVendita(gesti.value);
  if (!conto.length) return;
  registra({ k: 'vendita', r: conto.map((r) => [r.id, r.q, r.prezzo]), pag, id });
  modifica(tuttiVia(gesti.value), { id, d: mioDispositivo(), tot, pag });
  dici(`Incassati ${euro(tot)}${pag === 'c' ? '' : ' con carta'}`, { nome: 'Annulla', fai: () => {
    registra({ k: 'annulla', rif: id });
    // Se intanto è cominciato il conto di un altro cliente, non ci si mescola dentro quello annullato.
    if (pezzi.value) dici('Vendita annullata. C’è già un altro conto aperto: se serve, ripassa i prodotti.');
    else for (const r of conto) cambia(r.id, r.q);
  } });
}

export function letto(codice: string) {
  const x = riconosci(codice);
  if (x) metti(x.id, x.q); else { bip(false); nuovo.value = codice; }
}

/** I tasti rapidi: prima quel che non è tabacco, che spesso non ha un codice da leggere, poi i più venduti. */
const rapidi = computed(() => {
  const pop = popolari.value, conta = (p: Prodotto) => pop.get(p.id) ?? 0, v = [...attivi.value].sort((a, b) => conta(b) - conta(a));
  return [...v.filter((p) => p.tipo === 'X'), ...v.filter((p) => p.tipo !== 'X')].slice(0, 7);
});

export function Cassa() {
  const neg = negozio.value, [foto, scatta] = useState(false), [altri, apri] = useState(false), [ultimi, vedi] = useState(false);
  useScanner(letto);
  const altrove = chiusoAltrove.value;
  useEffect(() => { if (altrove) { dici(`Incassati ${euro(altrove.tot)} dall’altro schermo`); chiusoAltrove.value = null; } }, [altrove]);
  const g = neg.giornate.get(giornoDi(adesso.value)), n = pezzi.value;
  return (
    <div class="pag cassa">
      <section class="banco">
        <div class="tab scontrino">
          <header class="testa"><h1>Conto <small>{n ? `${n} ${n === 1 ? 'pezzo' : 'pezzi'}` : 'vuoto'}</small></h1>
            <div class="gesti"><button type="button" onClick={() => vedi(true)}><Icona n="orologio" />Oggi {euro(g?.incasso ?? 0)}</button><button type="button" class="quadro" onClick={() => scatta(true)} aria-label="Leggi con la fotocamera"><Icona n="foto" /></button></div></header>
          {passaggio.value === 'solo' && <p class="striscia attento" role="alert"><Icona n="nuvola" /><span><b>Manca internet: il conto non passa da uno schermo all’altro.</b> Incassa dove hai passato i prodotti.</span></p>}
          <div class="righe-conto">
            {[...righe.value].reverse().map((p) => { const { id, q } = p, s = neg.quantita(id); return (
              <div key={id}><span><b class="nome">{p.nome}{p.formato.includes('morbido') && <em> morbide</em>}</b><small>{euro(p.prezzo)} l’uno{s.nota && s.q <= 5 && <mark>{s.q <= 0 ? 'risultano finite' : `ultime ${s.q}`}</mark>}</small></span>
                <Passo piccolo v={q} cambia={(x) => cambia(id, x - q)} etichetta={p.nome} /><Palette v={numero((q * p.prezzo) / 100, 2)} di={euro(q * p.prezzo)} /></div>); })}
            {!n && <p class="invito"><b>Passa un prodotto allo scanner</b>{passaggio.value === 'pari' ? 'anche dall’altro schermo, oppure toccalo qui sotto.' : 'oppure toccalo qui sotto.'}</p>}
          </div>
        </div>
        <div class="rapidi">{rapidi.value.map((p) => <Tasto key={p.id} p={p} />)}<button type="button" class="tasto cerca-altro" onClick={() => apri(true)}><Icona n="cerca" /><b>Cerca altro</b></button></div>
      </section>
      <Pagamento />
      {altri && <Altri chiudi={() => apri(false)} foto={() => scatta(true)} />}
      {foto && <Fotocamera continua chiudi={() => scatta(false)} />}
      {nuovo.value && <Nuovo codice={nuovo.value} chiudi={() => { nuovo.value = null; }} fatto={metti} />}
      {ultimi && <Ultimi chiudi={() => vedi(false)} />}
    </div>
  );
}

/** Totale, resto e pagamento: sempre nello stesso posto, con un pezzo o con venti. */
function Pagamento() {
  const t = totale.value, vuoto = !pezzi.value, [dato, metti] = useState(0), resto = dato > t && t ? dato - t : 0, soldi = tagli(t);
  if (!t && dato) metti(0);
  const paga = (come: 'c' | 'e') => { incassa(come); metti(0); };
  return (
    <aside class={`pagamento${vuoto ? ' fermo' : ''}`}>
      <div class="tab totale"><h2>Totale in euro</h2><Palette v={numero(t / 100, 2)} di={euro(t)} classe="grande" /></div>
      <div class="dato"><h2>Il cliente ti dà</h2><div>
        <button type="button" aria-pressed={!resto} disabled={vuoto} onClick={() => metti(0)}>Giusti</button>
        {(vuoto ? [1000, 2000, 5000] : soldi).map((x) => <button key={x} type="button" aria-pressed={!!resto && dato === x} disabled={vuoto} onClick={() => metti(x)}>{x / 100} €</button>)}</div></div>
      <div class="tab resto" role="status"><h2>Resto</h2><Palette v={numero(resto / 100, 2)} di={euro(resto)} /></div>
      <div class="paga"><button type="button" class="pieno" disabled={vuoto} onClick={() => paga('c')}><Icona n="contanti" s={34} />Contanti</button><button type="button" class="pieno chiaro" disabled={vuoto} onClick={() => paga('e')}><Icona n="carta" s={34} />Carta</button></div>
    </aside>
  );
}

function Tasto({ p }: { p: Prodotto }) {
  const q = quanti(p.id), s = negozio.value.quantita(p.id);
  return <button type="button" class={`tasto${q ? ' su' : ''}`} onClick={() => metti(p.id)}><b>{p.nome}{p.formato.includes('morbido') && <em> morbide</em>}</b><span>{euro(p.prezzo)}{s.nota && s.q <= 5 && <small class={s.q <= 0 ? 'zero' : ''}>{s.q <= 0 ? 'finite' : `ultime ${s.q}`}</small>}</span>{q ? <i>{q}</i> : null}</button>;
}

/** Per chi non ha il codice sottomano: si cerca o si tocca, e il foglio resta aperto finché serve. */
function Altri({ chiudi, foto }: { chiudi: () => void; foto: () => void }) {
  const [tipo, filtra] = useState<Tipo | 'tutti'>('tutti'), pop = popolari.value, tipi = (Object.keys(TIPI) as Tipo[]).filter((t) => attivi.value.some((p) => p.tipo === t));
  const tasti = attivi.value.filter((p) => tipo === 'tutti' || p.tipo === tipo).sort((a, b) => (pop.get(b.id) ?? 0) - (pop.get(a.id) ?? 0)).slice(0, tipo === 'tutti' ? 48 : 200);
  return (
    <Foglio titolo="Aggiungi al conto" chiudi={chiudi} largo piede={<><span class="sotto">{pezzi.value ? `${pezzi.value} nel conto` : 'Conto vuoto'}</span><button type="button" class="pieno" onClick={chiudi}>Torna al conto</button></>}>
      <div class="cerca-riga"><CercaProdotto autofocus segnaposto="Cerca per nome o codice" scegli={(s) => metti('mio' in s ? s.mio.id : adotta(s.voce))} />
        <button type="button" class="quadro" onClick={() => { chiudi(); foto(); }} aria-label="Leggi con la fotocamera"><Icona n="foto" /></button></div>
      <div class="filtri">{(['tutti', ...tipi] as const).map((t) => <button key={t} type="button" aria-pressed={t === tipo} onClick={() => filtra(t)}>{t === 'tutti' ? 'Più venduti' : TIPI[t]}</button>)}</div>
      {tasti.length ? <div class="tasti-cassa">{tasti.map((p) => <Tasto key={p.id} p={p} />)}</div>
        : <Vuoto titolo="Ancora nessun prodotto"><p>Passa un pacchetto allo scanner: nome e prezzo ci sono già. Oppure cercalo qui sopra.</p></Vuoto>}
    </Foglio>
  );
}

function Ultimi({ chiudi }: { chiudi: () => void }) {
  const neg = negozio.value, oggi = giornoDi(adesso.value), v = neg.vendite.filter((x) => giornoDi(x.t) === oggi).reverse(), g = neg.giornate.get(oggi);
  return (
    <Foglio titolo="Vendite di oggi" chiudi={chiudi} largo>
      <div class="totali piccoli"><p><b>{euro(g?.incasso ?? 0)}</b><span>incasso</span></p><p><b>{euro(g?.contanti ?? 0)}</b><span>contanti</span></p><p><b>{euro((g?.incasso ?? 0) - (g?.contanti ?? 0))}</b><span>carta</span></p></div>
      {v.length ? <ul class="righe semplici tab">{v.slice(0, 150).map((x) => <li key={x.id}><div class="chi"><b>{x.r.map(([id, q]) => `${q > 1 ? q + ' × ' : ''}${neg.prodotti.get(id)?.nome ?? '?'}`).join(', ')}</b><span class="sotto">{new Date(x.t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })} · {x.pag === 'c' ? 'contanti' : 'carta'}</span></div><span class="prezzo">{euro(x.tot)}</span>
        <button type="button" class="tondo" aria-label="Annulla questa vendita" onClick={() => { registra({ k: 'annulla', rif: x.id }); dici('Vendita annullata, merce di nuovo sullo scaffale.'); }}><Icona n="annulla" /></button></li>)}</ul> : <Vuoto titolo="Oggi ancora nessuna vendita" />}
    </Foglio>
  );
}
