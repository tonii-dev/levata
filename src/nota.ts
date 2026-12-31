/**
 * Il calcolo della nota.
 *
 * 1. Per ogni prodotto si stima quante confezioni si venderebbero in un giorno medio: vendite divise per il tempo in cui
 *    la merce c'era davvero. I giorni senza merce non abbassano la stima: è l'errore classico, più una marca finisce e
 *    meno se ne riordina.
 * 2. I giorni recenti pesano di più (dimezzano ogni quattro settimane) e ogni giorno della settimana ha il suo peso.
 * 3. Si prevede cosa resterà quando arriva la merce, contando anche gli ordini già inviati.
 * 4. Si ordina quanto basta fino alla consegna regolare successiva, più una scorta che cresce con l'incertezza.
 *
 * Regolare e straordinaria usano lo stesso calcolo: cambia solo il periodo da coprire.
 */
import { chiaveNota, finestra, GIORNO, giornoDi, istante, nomeGiorno, quando, settimana, type Finestra, type TipoNota } from './calendario';
import { AGGIO, type Impostazioni, type Negozio, type Prodotto } from './negozio';

const MEMORIA = 28, STORIA = 120;
export const PRUDENZA: Record<Impostazioni['scorta'], number> = { stretta: 0.84, giusta: 1.64, larga: 2.33 };

export interface Ritmo {
  /** peso di ogni giorno della settimana, media 1 sui giorni di apertura */
  peso: number[];
  /** quota di vendite già fatte a una certa ora */
  quota: (t: number) => number;
  /** primo giorno con dati */
  inizio: number;
  /** giorni in cui il negozio ha registrato qualcosa */
  registrati: Set<number>;
}

export function ritmo(n: Negozio, ora: number): Ritmo {
  const oggi = giornoDi(ora), perGiorno = new Map<number, number>();
  for (const mappa of [n.venduto, n.stimato]) for (const m of mappa.values()) for (const [g, q] of m) if (g >= oggi - STORIA) perGiorno.set(g, (perGiorno.get(g) ?? 0) + q);
  const tot = Array(7).fill(0) as number[], num = Array(7).fill(0) as number[];
  for (const [g, q] of perGiorno) if (g < oggi && g >= oggi - 70) { tot[settimana(g)]! += q; num[settimana(g)]! += 1; }
  const media = tot.reduce((a, b) => a + b, 0) / Math.max(1, num.reduce((a, b) => a + b, 0));
  // Con pochi dati ogni giorno vale quasi uguale; tre settimane di prudenza prima di crederci.
  const peso = tot.map((t, i) => (n.imp.chiuso.includes(i) ? 0 : media > 0 ? (t / media + 3) / (num[i]! + 3) : 1));
  const aperti = peso.filter((x) => x > 0), m = aperti.reduce((a, b) => a + b, 0) / Math.max(1, aperti.length);
  const { apre, chiude } = n.imp;
  const ore = n.ore.map((v, h) => (h >= apre && h < chiude ? v + 5 : 0)), totOre = ore.reduce((a, b) => a + b, 0) || 1;
  const cumulo = [0];
  ore.forEach((v, h) => cumulo.push(cumulo[h]! + v / totOre));
  return {
    peso: peso.map((x) => (m > 0 ? x / m : x)),
    quota: (t) => { const d = new Date(t), h = d.getHours(); return cumulo[h]! + (cumulo[h + 1]! - cumulo[h]!) * (d.getMinutes() / 60); },
    inizio: perGiorno.size ? Math.min(...perGiorno.keys()) : oggi,
    registrati: new Set(perGiorno.keys()),
  };
}

export interface Stima {
  /** confezioni in un giorno medio di apertura */
  media: number;
  /** varianza della stima della media */
  incerta: number;
  /** quanto le vendite ballano rispetto al caso puro */
  salti: number;
  /** giorni utili osservati */
  giorni: number;
  /** giorni recenti (ultimi 14 di apertura) in cui è mancata, anche in parte */
  senza: number;
  /** ultime due settimane rispetto alle sei prima, es. 0.2 = +20% */
  andamento: number | null;
}

/** Quante ne ordini di solito a settimana: finché mancano le vendite è l'indizio migliore, e non lo devi scrivere tu. */
function ordinato(n: Negozio, id: string): number | null {
  const arrivate = [...n.ordini.values()].filter((o) => o.tipo === 'R' && o.arrivato).sort((a, b) => a.t - b.t);
  const da = arrivate.findIndex((o) => o.r.some(([p]) => p === id));
  if (da < 0) return null;
  const ultime = arrivate.slice(da).slice(-4);
  return ultime.reduce((s, o) => s + (o.r.find(([p]) => p === id)?.[1] ?? 0), 0) / ultime.length;
}

export function stima(n: Negozio, p: Prodotto, r: Ritmo, ora: number): Stima {
  const oggi = giornoDi(ora), buchi = n.mancate.get(p.id) ?? [];
  const nascita = Math.min(...[...(n.venduto.get(p.id)?.keys() ?? []), ...(n.stimato.get(p.id)?.keys() ?? []), giornoDi(n.quantita(p.id).dal ?? ora)]);
  const inizio = Math.max(r.inizio, oggi - STORIA, nascita);
  let vend = 0, esp = 0, giorni = 0, senza = 0, vicino = 0, espV = 0, lontano = 0, espL = 0;
  const oss: [number, number][] = [];
  for (let g = inizio; g <= oggi; g++) {
    const w = r.peso[settimana(g)]!;
    // Negozio chiuso o giornata non registrata: non dice nulla sulla domanda.
    if (w <= 0 || (!r.registrati.has(g) && g < oggi)) continue;
    const a = istante(g), b = g === oggi ? ora : istante(g + 1);
    let c = g === oggi ? r.quota(ora) : 1;
    const intero = c;
    for (const m of buchi) {
      const da = Math.max(a, m.da), al = Math.min(b, m.a ?? ora);
      if (al > da) c -= (al >= istante(g + 1) ? 1 : r.quota(al)) - (da <= a ? 0 : r.quota(da));
    }
    c = Math.max(0, c);
    const q = n.domanda(p.id, g), e = w * c, eta = oggi - g;
    if (g > oggi - 15 && intero - c > 0.15) senza++;
    if (e <= 0.02 && q <= 0) continue;
    const d = Math.pow(0.5, eta / MEMORIA);
    vend += d * q; esp += d * e; giorni += Math.min(1, c);
    oss.push([q, e]);
    if (eta <= 14) { vicino += q; espV += e; } else if (eta <= 56) { lontano += q; espL += e; }
  }
  // Partenza: quanto ordini di solito, altrimenti molto poco. Pesa pochi giorni, poi vincono i dati.
  const solito = giorni < 14 ? ordinato(n, p.id) : null, aperti = Math.max(1, 7 - n.imp.chiuso.length);
  const k = solito !== null ? 4 : 1.5, m0 = solito !== null ? solito / aperti : 0.15;
  const media = (m0 * k + vend) / (k + esp);
  let q2 = 0, att = 0;
  for (const [q, e] of oss) { const mu = media * e; if (mu > 0.01) { q2 += (q - mu) ** 2 / mu; att++; } }
  const salti = Math.min(6, Math.max(1, (q2 + 8 * 1.6) / (att + 8)));
  const vA = espV > 3 ? vicino / espV : null, lA = espL > 6 ? lontano / espL : null;
  return {
    media, incerta: (salti * media) / (k + esp), salti, giorni, senza,
    andamento: vA !== null && lA !== null && lA > 0.3 ? vA / lA - 1 : null,
  };
}

export type Segnale = 'conta' | 'buca' | 'mancata' | 'diverso' | 'pochi' | 'sale' | 'scende' | 'arrivo' | 'fuori';

export interface Riga {
  p: Prodotto;
  giac: number; nota: boolean;
  arrivo: number;
  stima: Stima;
  /** istante in cui finisce del tutto senza ordinare (merce in arrivo compresa) */
  finisce: number | null;
  /** periodi senza merce: se non si ordina, e con la quantità scelta */
  vuoti: Vuoto[]; vuotiCon: Vuoto[];
  /** confezioni previste dalla consegna alla successiva, e scorta di sicurezza */
  previste: number; scorta: number;
  /** colli consigliati, scelti (dopo ritocchi e budget) */
  consiglio: number; colli: number;
  ritoccata: boolean; tagliata: boolean;
  /** mai contata, mai venduta e nessuna indicazione: non si propone niente */
  cieca: boolean;
  segnali: Segnale[];
  motivo: string;
  daGuardare: boolean;
  /** costo in centesimi e chili convenzionali della riga */
  costo: number; kg: number;
}
export interface Nota {
  chiave: string; f: Finestra; righe: Riga[];
  tot: { kg: number; colli: number; confezioni: number; costo: number; valore: number };
  tagliate: number;
}
export interface Opzioni {
  /** es. 1.2 per una settimana di festa, 0.7 per una fiacca */
  fattore?: number;
  /** centesimi */
  budget?: number;
}

const plurale = (n: number, uno: string, tanti: string) => `${n} ${n === 1 ? uno : tanti}`;
export const unita = (p: Prodotto, n: number) =>
  p.collo === 1 ? plurale(n, 'confezione', 'confezioni') : p.tipo === 'S' || p.tipo === 'R' ? plurale(n, 'stecca', 'stecche') : plurale(n, 'collo', 'colli');
export const pacchetti = (p: Prodotto, n: number) => (p.tipo === 'S' || p.tipo === 'R' ? plurale(n, 'pacchetto', 'pacchetti') : plurale(n, 'confezione', 'confezioni'));

/** Periodo senza merce; `a` manca se nessun arrivo lo chiude. */
export interface Vuoto { da: number; a: number | null }

/** I periodi in cui q confezioni non bastano, con gli arrivi previsti lungo la strada. */
function vuoti(q: number, media: number, r: Ritmo, ora: number, arrivi: Map<number, number>, fattore: number): Vuoto[] {
  const oggi = giornoDi(ora), v: Vuoto[] = [];
  let resta = q, aperto: Vuoto | undefined;
  const apri = (da: number) => { if (!aperto) v.push(aperto = { da, a: null }); };
  if (resta <= 0) apri(ora);
  for (let g = oggi; g < oggi + 60; g++) {
    const entra = arrivi.get(g) ?? 0;
    if (entra > 0) { if (aperto) { aperto.a = Math.max(ora, istante(g, 9)); aperto = undefined; } resta += entra; }
    const w = r.peso[settimana(g)]! * fattore * media;
    const gia = g === oggi ? r.quota(ora) : 0, uso = w * (1 - gia);
    if (uso > 0 && resta <= uso && !aperto) {
      // Ora del giorno in cui la quota di vendite consuma l'ultimo pacchetto.
      const bersaglio = gia + Math.max(0, resta) / w;
      let h = g === oggi ? new Date(ora).getHours() : 0;
      while (h < 23 && r.quota(istante(g, h, 59)) < bersaglio) h++;
      apri(Math.max(ora, istante(g, h)));
    }
    resta = Math.max(0, resta - uso);
  }
  return v;
}
/** Giorni in cui, con la quantità scelta, la marca manca da qui alla consegna dopo. */
export function giorniSenza(x: Pick<Riga, 'vuotiCon'>, f: { successiva: number }): number {
  const ultimo = istante(f.successiva, 9);
  return x.vuotiCon.reduce((s, v) => s + Math.max(0, Math.min(v.a ?? ultimo, ultimo) - v.da), 0) / GIORNO;
}
const fine = (v: Vuoto[]) => { const u = v.at(-1); return u && u.a === null ? u.da : null; };

export function calcolaNota(n: Negozio, tipo: TipoNota, ora: number, opz: Opzioni = {}): Nota {
  const f = finestra(n.imp, tipo, ora), r = ritmo(n, ora), oggi = giornoDi(ora), z = PRUDENZA[n.imp.scorta], fattore = opz.fattore ?? 1;
  const chiave = chiaveNota(f), ritocchi = n.ritocchi.get(chiave);
  /** nota già mandata per questa consegna: quel che resta sono solo aggiunte, il confronto col solito non vale */
  const mandata = [...n.ordini.values()].some((o) => o.tipo === tipo && o.consegna === f.consegna);
  const vecchi = [...n.ordini.values()].filter((o) => o.tipo === tipo).sort((a, b) => b.t - a.t).slice(0, 6);
  const peso = (da: number, a: number) => { let s = 0; for (let g = da; g < a; g++) s += r.peso[settimana(g)]!; return s * fattore; };
  const attesa = peso(oggi, f.consegna) - r.quota(ora) * r.peso[settimana(oggi)]! * fattore, copertura = peso(f.consegna, f.successiva);

  const righe: Riga[] = [];
  for (const p of n.attivi()) {
    if (p.tipo === 'X' || p.fuoriNota) continue;
    const s = stima(n, p, r, ora), g = n.quantita(p.id);
    const arrivi = new Map<number, number>();
    for (const o of n.ordiniAperti()) for (const [id, q] of o.r) if (id === p.id) { const d = Math.max(oggi, o.consegna); arrivi.set(d, (arrivi.get(d) ?? 0) + q); }
    let prima = 0, dopo = 0;
    for (const [d, q] of arrivi) if (d < f.consegna) prima += q; else if (d < f.successiva) dopo += q;
    const reale = Math.max(0, g.q);
    // Quel che resta all'arrivo: le vendite perse nel frattempo non si recuperano ordinando di più.
    const resta = Math.max(0, reale + prima - s.media * attesa);
    const previste = s.media * copertura;
    const scorta = z * Math.sqrt(s.salti * previste + s.incerta * copertura * copertura + (g.nota ? 0 : 1));
    const serve = previste + scorta - resta - dopo;
    // Un collo in più solo se serve davvero: per un pacchetto mancante su dieci non si apre una stecca.
    const cieca = !g.nota && !n.venduto.get(p.id)?.size && ordinato(n, p.id) === null;
    const consiglio = cieca || s.media < 0.02 || serve <= 0 ? 0 : Math.max(0, Math.ceil(serve / p.collo - 0.12));
    const ritocco = ritocchi?.get(p.id), v = cieca ? [] : vuoti(reale, s.media, r, ora, arrivi, fattore);
    righe.push({
      cieca,
      p, giac: g.q, nota: g.nota, arrivo: prima + dopo, stima: s, previste, scorta, consiglio,
      colli: ritocco ?? consiglio, ritoccata: ritocco !== undefined && ritocco !== consiglio, tagliata: false,
      finisce: fine(v), vuoti: v, vuotiCon: v, segnali: [], motivo: '', daGuardare: false, costo: 0, kg: 0,
    });
  }

  // Budget: si tolgono colli partendo da chi, senza, resta scoperto più tardi. I ritocchi a mano non si toccano.
  let tagliate = 0;
  const costoCollo = (x: Riga) => x.p.collo * x.p.prezzo * (1 - AGGIO);
  if (opz.budget) {
    let spesa = righe.reduce((a, x) => a + x.colli * costoCollo(x), 0);
    const giorniCoperti = (x: Riga, colli: number) => (Math.max(0, x.giac) + x.arrivo + colli * x.p.collo) / Math.max(0.05, x.stima.media);
    while (spesa > opz.budget) {
      let scelto: Riga | undefined, meglio = -1;
      for (const x of righe) if (x.colli > 0 && !x.ritoccata) { const c = giorniCoperti(x, x.colli - 1); if (c > meglio) { meglio = c; scelto = x; } }
      if (!scelto) break;
      scelto.colli--; scelto.tagliata = true; tagliate++;
      spesa -= costoCollo(scelto);
    }
  }

  for (const x of righe) {
    const { p, stima: s } = x, su: Segnale[] = [];
    if (x.cieca) {
      x.segnali = ['conta', ...(p.logista ? [] : ['fuori' as const])];
      x.kg = (x.colli * p.collo * p.peso) / 1000; x.costo = x.colli * costoCollo(x);
      x.motivo = 'Mai contata: contala e ti dico quanto ordinare.';
      continue;
    }
    const conf = x.colli * p.collo, arrivi = new Map<number, number>();
    for (const o of n.ordiniAperti()) for (const [id, q] of o.r) if (id === p.id) { const d = Math.max(oggi, o.consegna); arrivi.set(d, (arrivi.get(d) ?? 0) + q); }
    if (conf) { arrivi.set(f.consegna, (arrivi.get(f.consegna) ?? 0) + conf); x.vuotiCon = vuoti(Math.max(0, x.giac), s.media, r, ora, arrivi, fattore); }
    x.kg = (conf * p.peso) / 1000; x.costo = conf * p.prezzo * (1 - AGGIO);

    const passati = vecchi.map((o) => o.r.find(([id]) => id === p.id)?.[1] ?? 0).map((q) => q / p.collo).filter((q) => q > 0).sort((a, b) => a - b);
    const solito = passati.length >= 3 ? passati[Math.floor(passati.length / 2)]! : null;
    const vende = s.media * r.peso.filter((w) => w > 0).length >= 0.8;
    if (!x.nota || x.giac < 0) su.push('conta');
    if (vende && x.finisce !== null && giornoDi(x.finisce) < f.consegna) su.push('buca');
    if (s.senza >= 2) su.push('mancata');
    if (solito !== null && !mandata && tipo === 'R' && (x.consiglio >= solito * 2 && x.consiglio - solito >= 2 || (x.consiglio <= solito / 2.5 && solito - x.consiglio >= 3))) su.push('diverso');
    if (s.giorni < 8 && x.consiglio > 0) su.push('pochi');
    if (s.andamento !== null && s.media > 0.6) { if (s.andamento >= 0.35) su.push('sale'); else if (s.andamento <= -0.35) su.push('scende'); }
    if (x.arrivo > 0) su.push('arrivo');
    if (!p.logista) su.push('fuori');
    x.segnali = su;
    x.daGuardare = su.includes('conta') && (vende || x.giac < 0) || su.includes('diverso') || (su.includes('pochi') && x.consiglio > 1);
    x.motivo = motivo(x, f, oggi, solito);
  }
  const urg = (x: Riga) => (x.daGuardare ? 0 : 1) * 1e15 + (x.finisce ?? 9e14);
  righe.sort((a, b) => urg(a) - urg(b) || a.p.nome.localeCompare(b.p.nome));

  const tot = { kg: 0, colli: 0, confezioni: 0, costo: 0, valore: 0 };
  for (const x of righe) {
    tot.kg += x.kg; tot.colli += x.colli; tot.confezioni += x.colli * x.p.collo; tot.costo += x.costo;
    tot.valore += x.colli * x.p.collo * x.p.prezzo;
  }
  return { chiave, f, righe, tot, tagliate };
}

const parteDelGiorno = (t: number) => { const h = new Date(t).getHours(); return h < 13 ? ' mattina' : h < 18 ? ' pomeriggio' : ' sera'; };

function motivo(x: Riga, f: Finestra, oggi: number, solito: number | null): string {
  const { p, stima: s } = x, su = new Set(x.segnali), frasi: string[] = [];
  if (!x.nota) frasi.push('Non so quante ne hai: contale e il conto diventa preciso.');
  else if (x.giac < 0) frasi.push(`Risultano −${-x.giac}: impossibile, conta lo scaffale.`);
  if (su.has('buca') && x.finisce !== null) {
    const g = giornoDi(x.finisce);
    frasi.push(x.giac <= 0 ? `È già finita e la merce arriva ${quando(f.consegna, oggi)}.`
      : `Finisce ${quando(g, oggi)}${g === oggi ? '' : parteDelGiorno(x.finisce)}, la merce arriva ${quando(f.consegna, oggi)}.`);
  }
  const attesa = x.vuoti.find((v) => v.a !== null);
  if (attesa && !su.has('buca')) { const g = giornoDi(attesa.da), k = giornoDi(attesa.a!); frasi.push(`${attesa.da <= istante(oggi, 23, 59) && x.giac <= 0 ? 'È finita' : `Finisce ${quando(g, oggi)}`}, ma ${quando(k, oggi)} arriva quella già ordinata.`); su.delete('arrivo'); }
  if (su.has('mancata')) frasi.push(`È mancata ${s.senza} giorni nelle ultime due settimane: ne ho tenuto conto.`);
  if (su.has('diverso') && solito !== null) frasi.push(`Di solito ne ordini ${unita(p, Math.round(solito))}.`);
  if (su.has('sale')) frasi.push(`Vende il ${Math.round(s.andamento! * 100)}% in più rispetto al mese scorso.`);
  if (su.has('scende')) frasi.push(`Vende il ${Math.round(-s.andamento! * 100)}% in meno rispetto al mese scorso.`);
  if (su.has('arrivo')) frasi.push(`${unita(p, Math.round(x.arrivo / p.collo))} già in arrivo: le ho sottratte.`);
  if (su.has('pochi')) frasi.push('La conosco da pochi giorni, stima prudente.');
  if (x.tagliata) frasi.push('Ridotta per restare nel budget.');
  if (!frasi.length) {
    const sett = s.media * 6;
    if (x.colli === 0) frasi.push(x.finisce === null ? 'Ne hai per oltre un mese.' : `Ti basta fino a ${quando(giornoDi(x.finisce), oggi)}.`);
    else frasi.push(`Ne vendi circa ${sett < 1.5 ? 'una' : Math.round(sett)} a settimana: così arrivi a ${nomeGiorno(f.successiva)} con un po' di scorta.`);
  }
  return frasi.slice(0, 2).join(' ');
}

/** Prodotti tenuti sotto il consiglio dal tetto di spesa o da una settimana fiacca: è una scelta, dopo l'invio non va rimessa in discussione. */
export const decisi = (n: Nota, opz: Opzioni) => n.righe.filter((x) => x.tagliata || (opz.fattore ?? 1) < 1).map((x) => x.p.id);

/** Righe per il file Logista: solo prodotti che Logista distribuisce. Il resto si ordina a parte. */
export function perLogista(n: Nota) {
  const scelte = n.righe.filter((x) => x.colli > 0);
  return { file: scelte.filter((x) => x.p.logista && x.p.aams), aParte: scelte.filter((x) => !x.p.logista || !x.p.aams) };
}
