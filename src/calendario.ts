/** Date come numero di giorni (locale), così le somme non inciampano nell'ora legale. */
export const GIORNO = 86_400_000;

export const giornoDi = (t: number): number => {
  const d = new Date(t);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / GIORNO;
};
/** Istante locale di un giorno a una certa ora. */
export const istante = (g: number, ora = 0, minuti = 0): number => {
  const d = new Date(g * GIORNO);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), ora, minuti).getTime();
};
/** 0 = domenica … 6 = sabato */
export const settimana = (g: number): number => (((g + 4) % 7) + 7) % 7;
export const iso = (g: number): string => new Date(g * GIORNO).toISOString().slice(0, 10);
export const daIso = (s: string): number => Date.parse(s + 'T00:00:00Z') / GIORNO;

export const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
export const GIORNI_CORTI = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

export const nomeGiorno = (g: number) => GIORNI[settimana(g)]!;
export const dataBreve = (g: number) => {
  const d = new Date(g * GIORNO);
  return `${d.getUTCDate()} ${MESI[d.getUTCMonth()]!.slice(0, 3)}`;
};
export const dataLunga = (g: number) => {
  const d = new Date(g * GIORNO);
  return `${nomeGiorno(g)} ${d.getUTCDate()} ${MESI[d.getUTCMonth()]}`;
};
/** «oggi», «domani», «lunedì», poi «lunedì 11 gen» */
export const quando = (g: number, oggi: number): string => {
  const n = g - oggi;
  if (n === 0) return 'oggi';
  if (n === 1) return 'domani';
  if (n === -1) return 'ieri';
  return n > 1 && n < 7 ? nomeGiorno(g) : `${nomeGiorno(g)} ${dataBreve(g)}`;
};

function pasqua(anno: number): number {
  const a = anno % 19, b = Math.floor(anno / 100), c = anno % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mese = Math.floor((h + l - 7 * m + 114) / 31), giorno = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(anno, mese - 1, giorno) / GIORNO;
}
const FISSE: Record<string, string> = {
  '01-01': 'Capodanno', '01-06': 'Epifania', '04-25': 'Liberazione', '05-01': 'Festa dei lavoratori', '06-02': 'Festa della Repubblica',
  '08-15': 'Ferragosto', '10-04': 'San Francesco', '11-01': 'Ognissanti', '12-08': 'Immacolata', '12-25': 'Natale', '12-26': 'Santo Stefano',
};
/** Nome della festa nazionale, se c'è. San Francesco è tornato festivo dal 2026. */
export function festa(g: number): string | undefined {
  const s = iso(g), anno = +s.slice(0, 4);
  if (g === pasqua(anno)) return 'Pasqua';
  if (g === pasqua(anno) + 1) return 'Pasquetta';
  if (s.slice(5) === '10-04' && anno < 2026) return undefined;
  return FISSE[s.slice(5)];
}
export const lavorativo = (g: number) => settimana(g) !== 0 && settimana(g) !== 6 && !festa(g);

export type TipoNota = 'R' | 'S';

export interface Calendario {
  /** giorno della settimana in cui si fa la nota e in cui arriva la merce */
  notaR: number; consegnaR: number; notaS: number; consegnaS: number;
  /** ora limite d'invio, es. 11 */
  oraLimite: number;
}

/** Ultimo momento utile: regolare due giorni lavorativi prima, straordinaria il giorno prima (regola Logista). */
export function scadenza(consegna: number, tipo: TipoNota, oraLimite: number): number {
  let g = consegna;
  for (let n = tipo === 'S' ? 1 : 2; n > 0; ) if (lavorativo(--g)) n--;
  return istante(g, oraLimite);
}
/** Se la consegna cade di festa o di domenica si passa al primo giorno utile. */
export function giornoUtile(g: number): number {
  while (festa(g) || settimana(g) === 0) g++;
  return g;
}

const prossimo = (da: number, giornoSett: number) => da + ((giornoSett - settimana(da) + 7) % 7 || 7);

export interface Finestra {
  tipo: TipoNota; nota: number; consegna: number; scade: number;
  /** consegna regolare successiva: fino ad allora la merce deve bastare */
  successiva: number;
  /** la festa ha anticipato la scadenza rispetto al solito giorno della nota */
  anticipata?: string;
  /** la festa che fa slittare la consegna rispetto al solito giorno */
  spostata?: string;
}

/** Una nota si riconosce da quando arriva e da che tipo è. */
export const chiaveNota = (f: { consegna: number; tipo: TipoNota }) => `${f.consegna}${f.tipo}`;

/** La prima nota ancora inviabile di quel tipo, a partire da adesso. */
export function finestra(c: Calendario, tipo: TipoNota, ora: number): Finestra {
  const giorno = tipo === 'R' ? c.consegnaR : c.consegnaS, solito = tipo === 'R' ? c.notaR : c.notaS;
  // Si parte dalla settimana scorsa: una consegna slittata per festa può essere ancora da ordinare.
  let base = prossimo(giornoDi(ora) - 7, giorno);
  while (scadenza(giornoUtile(base), tipo, c.oraLimite) < ora) base += 7;
  const consegna = giornoUtile(base), spostata = consegna !== base ? festa(base) : undefined;
  const scade = scadenza(consegna, tipo, c.oraLimite);
  const limite = giornoDi(scade);
  let nota = base - (((settimana(base) - solito + 7) % 7) || 7);
  let anticipata: string | undefined;
  if (nota > limite) {
    for (let g = limite; g < consegna && !anticipata; g++) anticipata = festa(g);
    nota = limite;
  }
  let dopo = prossimo(tipo === 'R' ? base : consegna - 1, c.consegnaR);
  while (giornoUtile(dopo) <= consegna) dopo += 7;
  return { tipo, nota, consegna, scade, successiva: giornoUtile(dopo), ...(anticipata ? { anticipata } : {}), ...(spostata ? { spostata } : {}) };
}
