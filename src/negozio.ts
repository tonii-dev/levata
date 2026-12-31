/**
 * Il negozio è la somma dei suoi eventi. Ogni dispositivo aggiunge eventi e non riscrive mai quelli degli altri:
 * due casse aperte insieme non possono cancellarsi i dati, e chi era senza internet si riallinea dopo.
 */
import { chiaveNota, giornoDi, istante, type Calendario, type TipoNota } from './calendario';

export type Tipo = 'S' | 'R' | 'T' | 'C' | 'G' | 'A' | 'F' | 'X';
export const TIPI: Record<Tipo, string> = {
  S: 'Sigarette', R: 'Stick riscaldati', T: 'Trinciati', C: 'Sigaretti', G: 'Sigari', A: 'Pipa e narghilè', F: 'Fiuto e mastico', X: 'Altri articoli',
};

export interface Prodotto {
  id: string;
  nome: string;
  /** il nome che aveva nel vecchio elenco: serve solo alla ricerca */
  alias?: string;
  aams?: string;
  tipo: Tipo;
  /** centesimi */
  prezzo: number;
  /** grammi convenzionali per confezione */
  peso: number;
  formato: string;
  logista: boolean;
  /** codici abbinati a mano: quelli noti stanno già nel listino */
  barcode: string[];
  /** come sopra, ma stampati sulla stecca: valgono tutte le confezioni che contiene */
  stecche?: string[];
  /** confezioni per stecca o collo: si ordina a multipli di questo */
  collo: number;
  /** data del listino ADM da cui vengono prezzo e nome */
  listino?: string;
  /** costo in centesimi, solo per gli articoli non di monopolio */
  costo?: number;
  attivo: boolean;
  /** resta vendibile ma non entra nella nota */
  fuoriNota?: boolean;
}

export interface Impostazioni extends Calendario {
  chiuso: number[];
  apre: number; chiude: number;
  /** quanto stare larghi con la scorta */
  scorta: 'stretta' | 'giusta' | 'larga';
  nome: string;
  pronto: boolean;
}
export const PREDEFINITE: Impostazioni = {
  notaR: 4, consegnaR: 1, notaS: 2, consegnaS: 3, oraLimite: 11,
  chiuso: [0], apre: 7, chiude: 20, scorta: 'giusta', nome: 'Il mio tabacchino', pronto: false,
};

interface Base { id: string; t: number; d: string; n: number }
export type Corpo =
  | { k: 'vendita'; r: [string, number, number][]; pag: 'c' | 'e' }
  | { k: 'annulla'; rif: string }
  | { k: 'conta'; p: string; q: number }
  | { k: 'rettifica'; p: string; q: number; perche: string }
  /** decisi = prodotti tenuti bassi apposta (tetto di spesa, settimana fiacca): dopo l'invio non si ripropongono */
  | { k: 'ordine'; tipo: TipoNota; consegna: number; successiva: number; r: [string, number][]; decisi?: string[] }
  /** alle = quando la merce è arrivata davvero, se la conferma viene dopo */
  | { k: 'arrivo'; rif: string; r: [string, number][]; alle?: number }
  | { k: 'prodotto'; p: string; c: Partial<Omit<Prodotto, 'id'>> }
  | { k: 'impostazioni'; c: Partial<Impostazioni> }
  /** quantità corretta a mano nella nota in preparazione; null = torna al consiglio */
  | { k: 'ritocco'; nota: string; p: string; q: number | null };
export type Evento = Base & Corpo;

export interface Ordine {
  id: string; t: number; tipo: TipoNota; consegna: number; successiva: number;
  r: [string, number][];
  arrivato?: { t: number; r: [string, number][] };
}
export interface Vendita { id: string; t: number; r: [string, number, number][]; pag: 'c' | 'e'; tot: number }
export interface Giacenza {
  q: number;
  /** falso finché non è stata contata o non è arrivata merce: il numero non vale nulla */
  nota: boolean;
  conta?: number;
  /** da quando il numero è affidabile */
  dal?: number;
}
export interface Giornata { incasso: number; contanti: number; scontrini: number; guadagno: number; pezzi: number }

export const AGGIO = 0.1;
/** Guadagno lordo in centesimi su una vendita. */
export const guadagno = (p: Prodotto | undefined, q: number, prezzo: number) =>
  !p || p.tipo !== 'X' ? q * prezzo * AGGIO : p.costo ? q * (prezzo - p.costo) : 0;

const somma = <K>(m: Map<K, number>, k: K, v: number) => m.set(k, (m.get(k) ?? 0) + v);
const di = <K, V>(m: Map<K, V>, k: K, nuovo: () => V): V => {
  let v = m.get(k);
  if (v === undefined) m.set(k, (v = nuovo()));
  return v;
};

export class Negozio {
  eventi: Evento[] = [];
  private visti = new Set<string>();
  private annullati = new Set<string>();

  prodotti!: Map<string, Prodotto>;
  /** codice abbinato a mano → prodotto, e se è quello della stecca */
  perBarcode!: Map<string, { p: string; stecca: boolean }>;
  giacenze!: Map<string, Giacenza>;
  /** prodotto → giorno → confezioni passate in cassa */
  venduto!: Map<string, Map<number, number>>;
  /** prodotto → giorno → confezioni mancanti alla conta, quindi vendute senza scanner */
  stimato!: Map<string, Map<number, number>>;
  /** prodotto → periodi senza merce; fine assente = manca ancora */
  mancate!: Map<string, { da: number; a?: number }[]>;
  prezzi!: Map<string, [number, number][]>;
  ordini!: Map<string, Ordine>;
  vendite!: Vendita[];
  giornate!: Map<number, Giornata>;
  ore!: number[];
  ritocchi!: Map<string, Map<string, number>>;
  imp!: Impostazioni;

  constructor(eventi: Evento[] = []) {
    this.vuoto();
    this.aggiungi(eventi);
  }

  private vuoto() {
    this.prodotti = new Map(); this.perBarcode = new Map(); this.giacenze = new Map();
    this.venduto = new Map(); this.stimato = new Map(); this.mancate = new Map(); this.prezzi = new Map();
    this.ordini = new Map(); this.vendite = []; this.giornate = new Map(); this.ore = Array(24).fill(0);
    this.ritocchi = new Map(); this.imp = { ...PREDEFINITE };
  }

  /** Aggiunge eventi in qualsiasi ordine; quelli già visti vengono ignorati. Restituisce i nuovi. */
  aggiungi(nuovi: Evento[]): Evento[] {
    const veri = nuovi.filter((e) => !this.visti.has(e.id) && this.visti.add(e.id));
    if (!veri.length) return veri;
    veri.sort(prima);
    const ultimo = this.eventi[this.eventi.length - 1];
    const inCoda = !ultimo || prima(ultimo, veri[0]!) <= 0;
    let rifai = !inCoda;
    for (const e of veri) if (e.k === 'annulla') { this.annullati.add(e.rif); rifai = true; }
    for (const e of veri) this.eventi.push(e);
    if (rifai) {
      if (!inCoda) this.eventi.sort(prima);
      this.vuoto();
      for (const e of this.eventi) this.applica(e);
    } else for (const e of veri) this.applica(e);
    return veri;
  }

  /** Questo evento c'è già? */
  ha(id: string) { return this.visti.has(id); }

  private giac(p: string) { return di(this.giacenze, p, () => ({ q: 0, nota: false }) as Giacenza); }

  private aFineScorta(p: string, t: number, g: Giacenza) {
    const m = di(this.mancate, p, () => []);
    const aperta = m[m.length - 1];
    if (g.nota && g.q <= 0) { if (!aperta || aperta.a !== undefined) m.push({ da: t }); }
    else if (aperta && aperta.a === undefined) aperta.a = t;
  }

  private applica(e: Evento) {
    if (this.annullati.has(e.id)) return;
    switch (e.k) {
      case 'vendita': {
        const g = giornoDi(e.t), giornata = di(this.giornate, g, () => ({ incasso: 0, contanti: 0, scontrini: 0, guadagno: 0, pezzi: 0 }));
        let tot = 0;
        for (const [p, q, prezzo] of e.r) {
          tot += q * prezzo;
          giornata.guadagno += guadagno(this.prodotti.get(p), q, prezzo);
          giornata.pezzi += q;
          somma(di(this.venduto, p, () => new Map<number, number>()), g, q);
          const s = this.giac(p);
          // Venduta quando risultava finita: allora non era finita, la mancanza comincia (forse) adesso.
          const aperta = this.mancate.get(p)?.at(-1);
          if (aperta && aperta.a === undefined) aperta.da = e.t;
          s.q -= q;
          this.aFineScorta(p, e.t, s);
        }
        giornata.incasso += tot; giornata.scontrini++;
        if (e.pag === 'c') giornata.contanti += tot;
        this.ore[new Date(e.t).getHours()]! += 1;
        this.vendite.push({ id: e.id, t: e.t, r: e.r, pag: e.pag, tot });
        break;
      }
      case 'conta': {
        const s = this.giac(e.p), mancano = s.q - e.q;
        if (s.nota && s.conta !== undefined && mancano > 0) this.spalma(e.p, s.conta, e.t, mancano, e.q <= 0);
        s.q = e.q; s.nota = true; s.conta = e.t; s.dal ??= e.t;
        this.aFineScorta(e.p, e.t, s);
        break;
      }
      case 'rettifica': {
        const s = this.giac(e.p);
        s.q += e.q;
        this.aFineScorta(e.p, e.t, s);
        break;
      }
      case 'ordine': {
        this.ordini.set(e.id, { id: e.id, t: e.t, tipo: e.tipo, consegna: e.consegna, successiva: e.successiva, r: e.r });
        // Quel che era deciso a mano è già partito: da qui in poi contano solo le aggiunte scritte dopo.
        const m = di(this.ritocchi, chiaveNota(e), () => new Map<string, number>());
        for (const p of [...m.keys(), ...(e.decisi ?? [])]) m.set(p, 0);
        break;
      }
      case 'arrivo': {
        const o = this.ordini.get(e.rif);
        if (o?.arrivato) break; // già scaricato da un altro dispositivo: non si conta due volte
        const t = vale(e);
        if (o) o.arrivato = { t, r: e.r };
        for (const [p, q] of e.r) {
          const s = this.giac(p);
          // Se risultava sotto zero, sotto zero non poteva essere: si riparte dalla merce appena arrivata.
          s.q = Math.max(0, s.q) + q;
          this.aFineScorta(p, t, s);
        }
        break;
      }
      case 'prodotto': {
        const v = this.prodotti.get(e.p);
        const p: Prodotto = { id: e.p, nome: e.p, tipo: 'X', prezzo: 0, peso: 0, formato: '', logista: false, barcode: [], collo: 1, attivo: true, ...v, ...e.c };
        this.prodotti.set(e.p, p);
        if (e.c.prezzo !== undefined && e.c.prezzo !== v?.prezzo) di(this.prezzi, e.p, () => []).push([e.t, e.c.prezzo]);
        if (e.c.barcode || e.c.stecche) {
          for (const b of [...(v?.barcode ?? []), ...(v?.stecche ?? [])]) if (this.perBarcode.get(b)?.p === e.p) this.perBarcode.delete(b);
          for (const b of p.barcode) this.perBarcode.set(b, { p: e.p, stecca: false });
          for (const b of p.stecche ?? []) this.perBarcode.set(b, { p: e.p, stecca: true });
        }
        break;
      }
      case 'impostazioni': this.imp = { ...this.imp, ...e.c }; break;
      case 'ritocco': {
        const m = di(this.ritocchi, e.nota, () => new Map<string, number>());
        if (e.q === null) m.delete(e.p); else m.set(e.p, e.q);
        break;
      }
    }
  }

  /** Distribuisce sui giorni di apertura le vendite scoperte contando lo scaffale. */
  private spalma(p: string, da: number, a: number, q: number, finita: boolean) {
    const g0 = giornoDi(da), g1 = giornoDi(a), giorni: number[] = [];
    // Scaffale vuoto: non si sa quando è finita, si assume che sia mancata nell'ultimo quarto del periodo.
    const fine = finita && g1 - g0 >= 4 ? g1 - Math.floor((g1 - g0) / 4) : g1;
    for (let g = g0 + (new Date(da).getHours() >= 12 ? 1 : 0); g <= fine; g++) if (this.aperto(g)) giorni.push(g);
    if (!giorni.length) giorni.push(g1);
    const m = di(this.stimato, p, () => new Map<number, number>());
    for (const g of giorni) somma(m, g, q / giorni.length);
    if (fine < g1) di(this.mancate, p, () => []).push({ da: istante(fine + 1), a });
  }

  aperto(g: number) { return !this.imp.chiuso.includes((((g + 4) % 7) + 7) % 7); }
  attivi() { return [...this.prodotti.values()].filter((p) => p.attivo); }
  quantita(p: string) { return this.giacenze.get(p) ?? { q: 0, nota: false }; }
  /** Confezioni ordinate e non ancora arrivate. */
  inArrivo(p: string, entro = Infinity) {
    let q = 0;
    for (const o of this.ordini.values()) if (!o.arrivato && o.consegna <= entro) for (const [id, n] of o.r) if (id === p) q += n;
    return q;
  }
  ordiniAperti() { return [...this.ordini.values()].filter((o) => !o.arrivato).sort((a, b) => a.consegna - b.consegna); }
  /** Prodotti di questa consegna contati dal giorno in cui doveva arrivare: nel numero la merce nuova poteva già esserci. */
  contatiDopo(o: Ordine, r: [string, number][]) { return r.filter(([p, q]) => q > 0 && (this.giacenze.get(p)?.conta ?? 0) >= istante(o.consegna)).map(([p]) => p); }
  /**
   * Da quando vale la merce di un ordine confermato adesso: dall'inizio del giorno di consegna, così le vendite fatte prima di
   * confermare si tolgono dalla merce nuova. Se nel frattempo hai contato, prima o dopo la conta secondo se c'era già.
   */
  oraArrivo(o: Ordine, r: [string, number][], ora: number, cera?: boolean) {
    const conte = this.contatiDopo(o, r).map((p) => this.giacenze.get(p)!.conta!), inizio = istante(o.consegna);
    const t = !conte.length || cera === undefined ? inizio : cera ? Math.min(inizio, ...conte.map((x) => x - 1)) : Math.max(...conte) + 1;
    return Math.max(o.t + 1, Math.min(t, ora));
  }
  domanda(p: string, g: number) { return (this.venduto.get(p)?.get(g) ?? 0) + (this.stimato.get(p)?.get(g) ?? 0); }
}

/** Quando un evento conta: la merce vale da quando è arrivata, il resto da quando è stato registrato. */
const vale = (e: Evento) => (e.k === 'arrivo' ? e.alle ?? e.t : e.t);
const prima = (a: Evento, b: Evento) => vale(a) - vale(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
