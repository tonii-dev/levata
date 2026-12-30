/** I numeri dell'andamento: stessi dati della nota, letti da economista. */
import { dataBreve, giornoDi, iso, istante, settimana } from './calendario';
import { AGGIO, guadagno, TIPI, type Negozio, type Prodotto, type Tipo } from './negozio';
import { ritmo, stima } from './nota';

export interface Voce { p: Prodotto; q: number; prima: number; valore: number; guadagno: number; persi: number; persoEuro: number }
export interface Analisi {
  da: number; a: number; completo: boolean;
  incasso: number; incassoPrima: number; guadagno: number; pacchetti: number; pacchettiPrima: number; persoEuro: number;
  settimane: { nome: string; corto: string; pacchetti: number; incasso: number; parziale: boolean }[];
  voci: Voce[];
  mix: { nome: string; v: number }[];
  /** giorno della settimana × ora: scontrini medi */
  calore: number[][];
  prezzi: { p: Prodotto; quando: number; da: number; a: number; effetto: number | null }[];
}

export function analizza(n: Negozio, ora: number, giorni: number): Analisi {
  const oggi = giornoDi(ora), a = oggi, da = oggi - giorni + 1, r = ritmo(n, ora);
  const somma = (id: string, x: number, y: number) => { let s = 0; for (let g = x; g <= y; g++) s += n.domanda(id, g); return s; };
  const voci: Voce[] = [];
  for (const p of n.prodotti.values()) {
    const q = somma(p.id, da, a), prima = somma(p.id, da - giorni, da - 1);
    if (!q && !prima) continue;
    // Vendite perse: tempo senza merce × ritmo normale di quel prodotto.
    let persi = 0;
    const media = p.tipo === 'X' ? 0 : stima(n, p, r, ora).media;
    for (const m of n.mancate.get(p.id) ?? []) for (let g = Math.max(da, giornoDi(m.da)); g <= Math.min(a, giornoDi(m.a ?? ora)); g++) {
      const x = giornoDi(m.da) === g ? r.quota(m.da) : 0, y = giornoDi(m.a ?? ora) === g ? r.quota(m.a ?? ora) : 1;
      persi += Math.max(0, y - x) * r.peso[settimana(g)]! * media;
    }
    voci.push({ p, q, prima, valore: q * p.prezzo, guadagno: guadagno(p, q, p.prezzo), persi, persoEuro: persi * p.prezzo * AGGIO });
  }
  voci.sort((x, y) => y.valore - x.valore);
  const tot = (x: number, y: number, k: 'incasso' | 'guadagno') => { let s = 0; for (let g = x; g <= y; g++) s += n.giornate.get(g)?.[k] ?? 0; return s; };
  const tab = (p: Prodotto) => p.tipo !== 'X', nSett = Math.max(1, Math.round(giorni / 7));
  const settimane = Array.from({ length: nSett }, (_, i) => {
    const x = a - 7 * (nSett - i) + 1, y = x + 6;
    let q = 0; for (const v of voci) if (tab(v.p)) q += somma(v.p.id, x, y);
    return { nome: `${dataBreve(x)} - ${dataBreve(y)}`, corto: dataBreve(x), pacchetti: Math.round(q), incasso: tot(x, y, 'incasso'), parziale: x < r.inizio };
  });
  const mix = new Map<Tipo, number>();
  for (const v of voci) mix.set(v.p.tipo, (mix.get(v.p.tipo) ?? 0) + v.valore);
  const calore = Array.from({ length: 7 }, () => Array(24).fill(0) as number[]), giorniAperti = Array(7).fill(0) as number[];
  for (const g of n.giornate.keys()) if (g >= da && g <= a) giorniAperti[settimana(g)]!++;
  for (let i = n.vendite.length - 1; i >= 0; i--) { const v = n.vendite[i]!; const g = giornoDi(v.t); if (g < da) break; calore[settimana(g)]![new Date(v.t).getHours()]! += 1 / Math.max(1, giorniAperti[settimana(g)]!); }

  const prezzi: Analisi['prezzi'] = [];
  for (const [id, storia] of n.prezzi) for (let i = 1; i < storia.length; i++) {
    const [t, nuovo] = storia[i]!, vecchio = storia[i - 1]![1], g = giornoDi(t), p = n.prodotti.get(id)!;
    const dopo = Math.min(28, oggi - g);
    const m = (x: number, y: number) => { let s = 0, e = 0; for (let k = x; k < y; k++) { const w = r.peso[settimana(k)]!; if (!w || !r.registrati.has(k)) continue; s += n.domanda(id, k); e += w; } return e > 5 ? s / e : null; };
    const x = m(g - 28, g), y = dopo >= 7 ? m(g + 1, g + 1 + dopo) : null;
    prezzi.push({ p, quando: g, da: vecchio, a: nuovo, effetto: x && y !== null ? y / x - 1 : null });
  }
  prezzi.sort((x, y) => y.quando - x.quando);
  return {
    da, a, completo: r.inizio <= da - giorni,
    incasso: tot(da, a, 'incasso'), incassoPrima: tot(da - giorni, da - 1, 'incasso'), guadagno: tot(da, a, 'guadagno'),
    pacchetti: voci.reduce((s, v) => s + (tab(v.p) ? v.q : 0), 0), pacchettiPrima: voci.reduce((s, v) => s + (tab(v.p) ? v.prima : 0), 0),
    persoEuro: voci.reduce((s, v) => s + v.persoEuro, 0), settimane, voci,
    mix: [...mix].sort((x, y) => y[1] - x[1]).map(([t, v]) => ({ nome: TIPI[t], v })), calore, prezzi,
  };
}

const campo = (x: string | number) => (typeof x === 'number' ? String(x).replace('.', ',') : /[;"\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x);
/** Vendite giorno per giorno, pronte per Excel o per un'analisi. */
export function csvVendite(n: Negozio): string {
  const righe: (string | number)[][] = [['data', 'codice AAMS', 'prodotto', 'categoria', 'vendute', 'stimate dalla conta', 'prezzo', 'valore', 'ore senza merce']];
  const ids = [...n.prodotti.values()];
  for (const p of ids) {
    const giorni = new Set([...(n.venduto.get(p.id)?.keys() ?? []), ...(n.stimato.get(p.id)?.keys() ?? [])]), storia = n.prezzi.get(p.id) ?? [];
    for (const m of n.mancate.get(p.id) ?? []) for (let g = giornoDi(m.da); g <= giornoDi(m.a ?? Date.now()); g++) giorni.add(g);
    for (const g of [...giorni].sort((a, b) => a - b)) {
      const v = n.venduto.get(p.id)?.get(g) ?? 0, s = n.stimato.get(p.id)?.get(g) ?? 0, fine = istante(g + 1);
      const prezzo = (storia.filter(([t]) => t < fine).at(-1)?.[1] ?? p.prezzo) / 100;
      let ore = 0; for (const m of n.mancate.get(p.id) ?? []) ore += Math.max(0, Math.min(fine, m.a ?? Date.now()) - Math.max(istante(g), m.da)) / 3_600_000;
      righe.push([iso(g), p.aams ?? '', p.nome, TIPI[p.tipo], v, Math.round(s * 100) / 100, prezzo, Math.round((v + s) * prezzo * 100) / 100, Math.round(ore * 10) / 10]);
    }
  }
  return '\ufeff' + righe.map((r) => r.map(campo).join(';')).join('\r\n');
}

/** Testo da incollare in Claude insieme ai dati. */
export function domandaEconomista(x: Analisi): string {
  const pct = (a: number, b: number) => (b ? `${a >= b ? '+' : ''}${Math.round((a / b - 1) * 100)}%` : 'n.d.');
  const r = x.voci.slice(0, 60).map((v) => `${v.p.nome};${TIPI[v.p.tipo]};${(v.p.prezzo / 100).toFixed(2)};${Math.round(v.q)};${x.completo ? Math.round(v.prima) : ''};${v.persi.toFixed(1)}`);
  return `Sei un economista che analizza le vendite di una tabaccheria italiana. L'aggio è il 10% del prezzo, i prezzi sono fissati dallo Stato.
Periodo: ${iso(x.da)} - ${iso(x.a)}. Incasso ${(x.incasso / 100).toFixed(0)} euro${x.completo ? ` (${pct(x.incasso, x.incassoPrima)} sul periodo prima)` : ''}, confezioni di tabacco ${Math.round(x.pacchetti)}, guadagno perso per merce finita circa ${(x.persoEuro / 100).toFixed(0)} euro.

Confezioni per settimana: ${x.settimane.map((s) => `${s.corto}: ${s.pacchetti}${s.parziale ? ' (parziale)' : ''}`).join(', ')}
Cambi di prezzo: ${x.prezzi.length ? x.prezzi.slice(0, 20).map((p) => `${p.p.nome} ${iso(p.quando)} ${(p.da / 100).toFixed(2)}→${(p.a / 100).toFixed(2)}${p.effetto === null ? '' : ` vendite ${Math.round(p.effetto * 100)}%`}`).join('; ') : 'nessuno registrato'}

prodotto;categoria;prezzo;vendute;vendute nel periodo prima;vendite perse stimate
${r.join('\n')}

Dimmi: 1) cosa sta davvero cambiando e cosa è solo rumore; 2) quali prodotti sostituiscono altri (prezzo, formato, stick riscaldati); 3) dove tengo troppa o troppa poca scorta; 4) tre decisioni concrete per il prossimo mese, con l'effetto atteso in euro. Segnala dove i dati non bastano.`;
}
