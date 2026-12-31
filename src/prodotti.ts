/** Prodotti che arrivano da un altro programma: si riconoscono dal codice a barre, gli altri restano da confermare. */
import { daVoce, idDi } from './listino';
import type { Corpo } from './negozio';
import { daConfermare, impostaConferme, listino, negozio, registra, type DaConfermare } from './stato';

export interface Arrivo { barcode: string; nome: string; aams?: string; candidati?: string[]; /** quanti ce ne sono, se si sa */ pacchetti?: number }

export function accogli(prodotti: Arrivo[]): { presi: number; dubbi: number; contati: number } {
  const l = listino.value!, neg = negozio.value, corpi: Corpo[] = [], dubbi: DaConfermare[] = [], scorte = new Map<string, number>();
  let presi = 0;
  for (const p of prodotti) {
    let id = neg.perBarcode.get(p.barcode)?.p;
    if (!id) {
      const noto = l.perBarre.get(p.barcode), v = noto?.v ?? (p.aams && l.perCodice.get(p.aams));
      if (!v) { dubbi.push({ barcode: p.barcode, nome: p.nome, candidati: p.candidati ?? [] }); continue; }
      id = idDi(v[0]);
      const mio = neg.prodotti.get(id);
      if (!mio?.attivo || !noto) { corpi.push({ k: 'prodotto', p: id, c: { ...(mio ? {} : daVoce(v)), alias: p.nome, barcode: [...(mio?.barcode ?? []), ...(noto ? [] : [p.barcode])], attivo: true } }); presi++; }
    }
    if (p.pacchetti) scorte.set(id, (scorte.get(id) ?? 0) + p.pacchetti);
  }
  // Una giacenza che Levata conosce già è più fresca di quella del vecchio programma.
  const conte = [...scorte].filter(([id]) => !neg.quantita(id).nota);
  for (const [p, q] of conte) corpi.push({ k: 'conta', p, q });
  if (corpi.length) registra(...corpi);
  impostaConferme([...daConfermare.value.filter((x) => !dubbi.some((y) => y.barcode === x.barcode)), ...dubbi]);
  return { presi, dubbi: dubbi.length, contati: conte.length };
}
