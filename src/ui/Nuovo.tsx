/** Un codice a barre che non conosco: si dice una volta sola che prodotto è, da lì in poi lo riconosce ovunque. */
import { useState } from 'preact/hooks';
import { formato, type Voce } from '../listino';
import { abbinaBarcode, adotta, daConfermare, impostaConferme, listino, registra } from '../stato';
import { CercaProdotto, euro, Foglio, type Scelta } from './comuni';

export function Nuovo({ codice, chiudi, fatto }: { codice: string; chiudi: () => void; fatto: (id: string) => void }) {
  const [altro, apri] = useState(false), [nome, m1] = useState(''), [prezzo, m2] = useState('');
  const cent = Math.round(+prezzo.replace(',', '.') * 100), indizio = daConfermare.value.find((x) => x.barcode === codice);
  const probabili = (indizio?.candidati ?? []).map((c) => listino.value?.perCodice.get(c)).filter((v): v is Voce => !!v);
  const fine = (id: string) => { if (indizio) impostaConferme(daConfermare.value.filter((x) => x !== indizio)); chiudi(); fatto(id); };
  const scegli = (s: Scelta) => {
    if ('mio' in s) { abbinaBarcode(s.mio.id, codice); fine(s.mio.id); } else fine(adotta(s.voce, { barcode: [codice] }));
  };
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
