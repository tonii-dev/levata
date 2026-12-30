import { useState } from 'preact/hooks';
import { GIORNI_CORTI, GIORNI } from '../calendario';
import { numero } from './comuni';

/** Barre verticali, una sola misura. Il valore compare al passaggio o al tocco; l'ultima e la più alta sono scritte. */
export function Barre({ dati, unita, alto = 180, scrivi = (v: number) => numero(v) }: { dati: { nome: string; corto: string; v: number; tenue?: boolean }[]; unita: string; alto?: number; scrivi?: (v: number) => string }) {
  const [su, tocca] = useState<number | null>(null), max = Math.max(1, ...dati.map((d) => d.v)), picco = dati.findIndex((d) => d.v === max), ogni = Math.ceil(dati.length / 6);
  return (
    <figure class="barre" style={{ height: `${alto}px` }} onPointerLeave={() => tocca(null)}>
      <div class="colonne">{dati.map((d, i) => (
        <button type="button" key={i} class={`${su === i ? 'su' : ''}${d.tenue ? ' tenue' : ''}`} onPointerEnter={() => tocca(i)} onFocus={() => tocca(i)} onClick={() => tocca(i)} onBlur={() => tocca(null)} aria-label={`${d.nome}: ${scrivi(d.v)} ${unita}`}>
          {(su === null ? i === picco || i === dati.length - 1 : false) && d.v > 0 && <span style={{ bottom: `${(d.v / max) * 100}%` }}>{scrivi(d.v)}</span>}
          <i style={{ height: `${(d.v / max) * 100}%` }} /></button>))}</div>
      <div class="sotto-asse">{dati.map((d, i) => <span key={i}>{(dati.length - 1 - i) % ogni === 0 ? d.corto : ''}</span>)}</div>
      {su !== null && dati[su] && <figcaption style={{ left: `${Math.min(82, Math.max(18, ((su + 0.5) / dati.length) * 100))}%` }}><b>{scrivi(dati[su]!.v)}</b> {unita}<br />{dati[su]!.nome}{dati[su]!.tenue && ' (dati parziali)'}</figcaption>}
    </figure>
  );
}

/** Quanto è pieno il negozio: una tinta sola, più scuro = più scontrini. */
export function Calore({ dati, apre, chiude }: { dati: number[][]; apre: number; chiude: number }) {
  const [su, tocca] = useState<[number, number] | null>(null);
  const ore = Array.from({ length: chiude - apre }, (_, i) => apre + i), giorni = [1, 2, 3, 4, 5, 6, 0].filter((g) => dati[g]!.some((x) => x > 0)), max = Math.max(0.01, ...giorni.flatMap((g) => ore.map((h) => dati[g]![h]!)));
  return (
    <div class="calore" onPointerLeave={() => tocca(null)}>
      <table><thead><tr><th><span class="nascosto">Giorno</span></th>{ore.map((h) => <th key={h}>{h % 2 ? '' : h}</th>)}</tr></thead>
        <tbody>{giorni.map((g) => <tr key={g}><th>{GIORNI_CORTI[g]}</th>{ore.map((h) => <td key={h} onPointerEnter={() => tocca([g, h])} onClick={() => tocca([g, h])}><i style={{ opacity: 0.07 + 0.93 * (dati[g]![h]! / max) }} /><span class="nascosto">{numero(dati[g]![h]!, 1)}</span></td>)}</tr>)}</tbody></table>
      <p class="sotto" role="status">{su ? `${GIORNI[su[0]]} dalle ${su[1]} alle ${su[1] + 1}: in media ${numero(dati[su[0]]![su[1]]!, 1)} scontrini` : 'Tocca una casella per il numero di scontrini.'}</p>
    </div>
  );
}

export function Righe({ dati, scrivi }: { dati: { nome: string; v: number; nota?: string }[]; scrivi: (v: number) => string }) {
  const max = Math.max(1, ...dati.map((d) => d.v));
  return <ul class="oriz">{dati.map((d) => <li key={d.nome}><span>{d.nome}{d.nota && <small>{d.nota}</small>}</span><i><b style={{ width: `${(d.v / max) * 100}%` }} /></i><span class="prezzo">{scrivi(d.v)}</span></li>)}</ul>;
}
