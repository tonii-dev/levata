/**
 * Conta dello scaffale: un elenco e un numero per riga. Con lo scanner si aggiunge da solo quel che si passa,
 * uno per pacchetto e dieci per stecca. Finché non premi Salva non cambia niente.
 */
import { useMemo, useRef, useState } from 'preact/hooks';
import { colloTipico, formato, idDi } from '../listino';
import { bip } from '../scanner';
import { attivi, bozza, dici, identifica, listino, negozio, salvaConta, scriviBozza } from '../stato';
import { CercaProdotto, Foglio, Fotocamera, Icona, useScanner } from './comuni';
import { Nuovo } from './Nuovo';

export function Conta({ chiudi, solo = [] }: { chiudi: () => void; solo?: string[] }) {
  const [foto, scatta] = useState(false), [ignoto, chiedi] = useState<string | null>(null), rif = useRef<HTMLUListElement>(null);
  /** Aggiunti adesso, l'ultimo in cima. Il resto dell'elenco si fissa all'apertura: non deve muoversi sotto le dita. */
  const [cima, alza] = useState<string[]>(() => Object.keys(bozza.peek()).reverse());
  const elenco = useMemo(() => { const s = new Set(solo), id = attivi.peek().filter((p) => p.tipo !== 'X').map((p) => p.id); return [...id.filter((x) => s.has(x)), ...id.filter((x) => !s.has(x))]; }, []);
  const righe = [...cima, ...elenco.filter((id) => !cima.includes(id))], scritti = Object.keys(bozza.value).length;

  const inCima = (id: string, scrivi: boolean) => {
    alza((c) => [id, ...c.filter((x) => x !== id)]);
    if (scrivi) setTimeout(() => { const el = rif.current?.querySelector<HTMLInputElement>(`[data-id="${id}"] input`); el?.focus(); el?.select(); }, 30);
  };
  const passato = (id: string, q: number) => { bip(); scriviBozza(id, (bozza.peek()[id]?.q ?? 0) + q); inCima(id, !foto); };
  useScanner((c) => { const x = identifica(c); if (x) passato(x.id, x.q); else { bip(false); chiedi(c); } }, true, true);

  const salva = () => { const n = salvaConta(); chiudi(); dici(n === 1 ? 'Salvato un prodotto.' : `Salvati ${n} prodotti.`); };
  return <>
    <Foglio titolo="Quanti ne hai?" chiudi={chiudi} largo piede={<><span class="sotto">{scritti ? 'Le righe vuote restano come sono' : ''}</span><button type="button" class={scritti ? 'pieno' : ''} onClick={scritti ? salva : chiudi}>{scritti ? `Salva ${scritti === 1 ? 'un prodotto' : `${scritti} prodotti`}` : 'Chiudi'}</button></>}>
      <div class="cerca-riga"><CercaProdotto autofocus={!righe.length} segnaposto="Passa lo scanner o cerca" scegli={(s) => inCima('mio' in s ? s.mio.id : idDi(s.voce[0]), true)} />
        <button type="button" class="tondo grande" onClick={() => scatta(true)} aria-label="Leggi con la fotocamera"><Icona n="foto" /></button></div>
      {righe.length ? <ul class="righe semplici conta" ref={rif}>{righe.map((id) => <RigaConta key={id} id={id} />)}</ul>
        : <p class="sotto">Passa ogni pacchetto o stecca allo scanner: nome, codice e prezzo li metto io. Oppure cerca il prodotto e scrivi quanti ne hai.</p>}
    </Foglio>
    {foto && <Fotocamera continua chiudi={() => scatta(false)} />}
    {ignoto && <Nuovo codice={ignoto} chiudi={() => chiedi(null)} fatto={(id) => passato(id, 1)} />}
  </>;
}

function RigaConta({ id }: { id: string }) {
  const neg = negozio.value, p = neg.prodotti.get(id), v = p ? undefined : listino.value?.perCodice.get(id.slice(1)), b = bozza.value[id], g = neg.quantita(id);
  if (!p && !v) return null;
  const nome = p?.nome ?? v![1], collo = p?.collo ?? colloTipico(v!), f = formato(p ?? { tipo: v![2], formato: v![5] });
  return (
    <li data-id={id} class={b ? 'fatta' : ''}>
      <div class="chi"><b>{nome}</b><span class="sotto">{f}{g.nota && ` · risultano ${g.q}`}</span></div>
      {collo > 1 && <button type="button" class="stecca" onClick={() => scriviBozza(id, (b?.q ?? 0) + collo)} aria-label={`Aggiungi ${collo}, ${nome}`}>+{collo}</button>}
      <input inputMode="numeric" value={b?.q ?? ''} aria-label={`Quanti, ${nome}`} onFocus={(e) => e.currentTarget.select()}
        onInput={(e) => { const t = e.currentTarget.value.replace(/\D/g, '').slice(0, 5); e.currentTarget.value = t; scriviBozza(id, t === '' ? null : +t); }}
        onKeyDown={(e) => { if (e.key !== 'Enter') return; e.preventDefault(); (e.currentTarget.closest('li')?.nextElementSibling?.querySelector('input') as HTMLInputElement | null)?.focus(); }} />
    </li>
  );
}
