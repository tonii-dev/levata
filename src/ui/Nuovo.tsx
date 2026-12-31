/** Un codice a barre che non conosco: si dice una volta sola che prodotto è, da lì in poi lo riconosce ovunque. */
import { useState } from 'preact/hooks';
import { daVoce, formato, idDi, type Voce } from '../listino';
import type { Prodotto } from '../negozio';
import { pacchetti } from '../nota';
import { abbinaBarcode, adotta, daConfermare, impostaConferme, listino, negozio, puoEssereStecca, registra } from '../stato';
import { CercaProdotto, coda, euro, Foglio, type Scelta } from './comuni';

const maiuscola = (s: string) => s[0]!.toUpperCase() + s.slice(1);

interface Dati { codice: string; chiudi: () => void; /** quante confezioni vale il codice: una, o la stecca intera */ fatto: (id: string, q: number) => void; /** se il prodotto si sa già, si chiede solo se è la stecca */ di?: string }
/** Un altro codice letto a finestra aperta ricomincia da capo: la risposta data per uno non deve finire sull'altro. */
export const Nuovo = (x: Dati) => <Domanda key={x.codice} {...x} />;

function Domanda({ codice, chiudi, fatto, di }: Dati) {
  const [scelto, segna] = useState<Scelta | null>(() => { const mio = di ? negozio.peek().prodotti.get(di) : undefined; return mio ? { mio } : null; });
  const [altro, apri] = useState(false), [nome, m1] = useState(''), [prezzo, m2] = useState('');
  const cent = Math.round(+prezzo.replace(',', '.') * 100), indizio = daConfermare.value.find((x) => x.barcode === codice);
  const probabili = (indizio?.candidati ?? []).map((c) => listino.value?.perCodice.get(c)).filter((v): v is Voce => !!v);
  const fine = (id: string, q = 1) => { if (indizio) impostaConferme(daConfermare.value.filter((x) => x !== indizio)); chiudi(); fatto(id, q); };
  const prodotto = (s: Scelta): Prodotto => ('mio' in s ? s.mio : negozio.peek().prodotti.get(idDi(s.voce[0])) ?? { id: idDi(s.voce[0]), ...daVoce(s.voce) });
  const abbina = (s: Scelta, stecca: boolean) => { const id = 'mio' in s ? s.mio.id : adotta(s.voce); abbinaBarcode(id, codice, stecca); fine(id, stecca ? prodotto(s).collo : 1); };
  const scegli = (s: Scelta) => { if (puoEssereStecca(codice, prodotto(s).collo)) segna(s); else abbina(s, false); };
  const p = scelto && prodotto(scelto);
  if (p) return (
    <Foglio titolo={p.nome} chiudi={chiudi}>
      <p>Che cosa hai passato allo scanner? Dimmelo una volta sola, poi lo riconosco.</p>
      <ul class="scelte">{[false, true].map((stecca) => <li key={String(stecca)}><button type="button" onClick={() => abbina(scelto, stecca)}><span><b>{stecca ? maiuscola(coda(p, 1)) : maiuscola(pacchetti(p, 1).replace(/^\S+ /, ''))}</b><span class="sotto">{stecca ? `vale ${pacchetti(p, p.collo)}` : 'vale uno'}</span></span><span class="prezzo">{euro(p.prezzo * (stecca ? p.collo : 1))}</span></button></li>)}</ul>
    </Foglio>
  );
  return (
    <Foglio titolo="Che prodotto è?" chiudi={chiudi}>
      <p>{indizio ? <>Nel vecchio elenco si chiamava <b>«{indizio.nome.toLowerCase()}»</b>. </> : <>Questo codice non lo conosco ancora. </>}Dimmelo una volta sola, poi lo riconosco.</p>
      {probabili.length > 0 && <ul class="scelte">{probabili.map((v) => <li key={v[0]}><button type="button" onClick={() => scegli({ voce: v })}><span><b>{v[1]}</b><span class="sotto">{formato({ tipo: v[2], formato: v[5] })}</span></span><span class="prezzo">{euro(v[3])}</span></button></li>)}</ul>}
      {altro ? (
        <form class="modulo due" onSubmit={(e) => { e.preventDefault(); if (!nome.trim() || !(cent > 0)) return; const id = 'x' + crypto.randomUUID().slice(0, 8); registra({ k: 'prodotto', p: id, c: { nome: nome.trim(), tipo: 'X', prezzo: cent, barcode: [codice], collo: 1, attivo: true } }); fine(id); }}>
          <label>Nome<input required autofocus value={nome} onInput={(e) => m1(e.currentTarget.value)} placeholder="Accendino" /></label><label>Prezzo<input required inputMode="decimal" value={prezzo} onInput={(e) => m2(e.currentTarget.value)} placeholder="1,50" /></label><button type="submit" class="pieno">Salva</button></form>
      ) : <><CercaProdotto autofocus scegli={scegli} /><button type="button" class="regola" onClick={() => apri(true)}>Non è tabacco</button></>}
    </Foglio>
  );
}
