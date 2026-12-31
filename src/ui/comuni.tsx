import type { ComponentChildren } from 'preact';
import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import { cerca, formato, type Voce } from '../listino';
import type { Prodotto } from '../negozio';
import { unita, type Nota, type Riga } from '../nota';
import { bip, leggi, useScanner } from '../scanner';
import { elencoListino, elencoMiei } from '../stato';

const EUR = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const EUR0 = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' });
export const euro = (c: number) => EUR.format(c / 100);
export const euroTondi = (c: number) => EUR0.format(c / 100);
export const numero = (n: number, d = 0) => n.toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' });
export const kg = (n: number) => `${numero(n, 2)} kg`;

const VIE: Record<string, string> = {
  nota: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h5', cassa: 'M4 10h16v10H4zM7 10V5h10v5M8 14h2M12 14h1M15 14h1M8 17h8', scaffale: 'M4 4h16M4 12h16M4 20h16M6 4v8M10 6v6M14 4v8M18 7v5M7 13v7M12 14v6M17 13v7',
  andamento: 'M4 19V5M4 19h16M8 15l4-5 3 3 5-7', impostazioni: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 5.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM12 2.8v2.7M12 18.5v2.7M2.8 12h2.700M18.5 12h2.700M5.5 5.5l1.900 1.900M16.6 16.6l1.900 1.900M5.5 18.5l1.900-1.900M16.6 7.4l1.900-1.900', regola: 'M4 7h8M17 7h3M14.5 4.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM4 17h3M12 17h8M9.5 14.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z', sale: 'M12 19V6M6.500 11.500L12 6l5.500 5.500', scende: 'M12 5v13M6.500 12.500L12 18l5.500-5.500', cerca: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4 4',
  piu: 'M12 5v14M5 12h14', meno: 'M5 12h14', chiudi: 'M6 6l12 12M18 6L6 18', fatto: 'M5 12.5l4.5 4.5L19 7.5', camion: 'M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  brace: 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-5 1-9z', foto: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z', scarica: 'M12 4v11M7 11l5 5 5-5M5 20h14', copia: 'M9 9h11v11H9zM5 15H4V4h11v1',
  stampa: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z', invia: 'M4 12l16-8-6 16-3-7z', indietro: 'M15 5l-7 7 7 7', avanti: 'M9 5l7 7-7 7', orologio: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4l3 2', codice: 'M4 6v12M7 6v12M10 6v12M14 6v12M17 6v12M20 6v12', annulla: 'M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3', nuvola: 'M7 18a4 4 0 0 1 0-8 5.5 5.5 0 0 1 10.5 .5A3.8 3.8 0 0 1 17 18z',
};
export const Icona = ({ n, s = 20 }: { n: keyof typeof VIE | string; s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={VIE[n]} /></svg>
);

/** − numero + : il numero si può anche scrivere. */
export function Passo({ v, cambia, etichetta, unita: u, piccolo, max = 999 }: { v: number; cambia: (n: number) => void; etichetta: string; unita?: string; piccolo?: boolean; max?: number }) {
  return (
    <div class={`passo${piccolo ? ' piccolo' : ''}${v > 0 ? ' pieno' : ''}`} role="group" aria-label={etichetta}>
      <button type="button" onClick={() => cambia(Math.max(0, v - 1))} disabled={v <= 0} aria-label={`Uno in meno, ${etichetta}`}><Icona n="meno" /></button>
      <label>
        <input inputMode="numeric" value={v} aria-label={`Quantità, ${etichetta}`} onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => { const n = Math.min(max, Math.max(0, Math.round(Number(e.currentTarget.value.replace(',', '.')) || 0))); e.currentTarget.value = String(n); cambia(n); }}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        {u && <span>{u}</span>}
      </label>
      <button type="button" onClick={() => cambia(Math.min(max, v + 1))} aria-label={`Uno in più, ${etichetta}`}><Icona n="piu" /></button>
    </div>
  );
}

/** Foglio che sale dal basso sul telefono e sta al centro sul PC. */
export function Foglio({ titolo, chiudi, children, largo, piede }: { titolo: string; chiudi: () => void; children: ComponentChildren; largo?: boolean; piede?: ComponentChildren }) {
  const rif = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const d = rif.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={rif} class={`foglio${largo ? ' largo' : ''}`} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); chiudi(); }} onClick={(e) => { if (e.target === rif.current) chiudi(); }}>
      <div class="foglio-dentro">
        <header><h2 id={id}>{titolo}</h2><button type="button" class="tondo" onClick={chiudi} aria-label="Chiudi"><Icona n="chiudi" /></button></header>
        <div class="foglio-corpo">{children}</div>
        {piede && <footer>{piede}</footer>}
      </div>
    </dialog>
  );
}

/**
 * La merce come una sigaretta che si consuma: la carta è quel che hai, la brace è il giorno in cui finisce,
 * la parte blu è quel che stai ordinando. Il tratteggio è il periodo senza merce.
 */
export function Sigaretta({ x, f, ora }: { x: Riga; f: Nota['f']; ora: number }) {
  const tot = scala(f) - ora;
  const pos = (t: number | null) => (t === null ? 100 : Math.max(0, Math.min(100, ((t - ora) / tot) * 100)));
  const pezzi = (v: Riga['vuoti']) => v.map((z) => [pos(z.da), pos(z.a)] as const).filter(([a, b]) => b > a);
  const senza = pezzi(x.vuoti), con = pezzi(x.vuotiCon);
  // Dove senza ordine sarebbe vuoto: prima il blu di quel che ordini, sopra il tratteggio di quel che manca comunque.
  return (
    <div class="sig" role="img" aria-label={x.finisce === null ? 'Basta per tutto il periodo' : x.motivo}>
      <i class="filtro" />
      <div class="corpo">
        <i class="carta" />
        {senza.map(([a, b]) => <i class={x.colli ? 'nuova' : 'niente-carta'} style={{ left: `${a}%`, width: `${b - a}%` }} />)}
        {con.map(([a, b]) => <><i class="niente-carta" style={{ left: `${a}%`, width: `${b - a}%` }} /><i class="vuoto" style={{ left: `${a}%`, width: `${b - a}%` }} /></>)}
        {con.map(([a]) => <i class="brace" style={{ left: `${a}%` }} />)}
        <i class="tacca" style={{ left: `${pos(consegnaMs(f))}%` }} />
        <i class="tacca" style={{ left: `${pos(successivaMs(f))}%` }} />
      </div>
    </div>
  );
}
const MS = 86_400_000, locale = (g: number) => { const d = new Date(g * MS); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 9).getTime(); };
export const consegnaMs = (f: Nota['f']) => locale(f.consegna);
export const successivaMs = (f: Nota['f']) => locale(f.successiva);
export const scala = (f: Nota['f']) => successivaMs(f) + 3 * MS;

export const Sotto = ({ p, codice = true }: { p: Pick<Prodotto, 'aams' | 'tipo' | 'formato'>; codice?: boolean }) => (
  <span class="sotto">{[formato(p), codice && p.aams && `cod. ${p.aams}`].filter(Boolean).join(' · ')}</span>
);
export const coda = (p: Prodotto, n: number) => unita(p, n).replace(/^\S+ /, '');

export type Scelta = { mio: Prodotto } | { voce: Voce };
/** Cerca tra i miei prodotti e poi in tutto il listino ADM. */
export function CercaProdotto({ scegli, autofocus, segnaposto = 'Cerca: marlboro rosse, ms dure, 395…', soloMiei }: { scegli: (s: Scelta) => void; autofocus?: boolean; segnaposto?: string; soloMiei?: boolean }) {
  const [q, metti] = useState(''), [su, sposta] = useState(0), rif = useRef<HTMLInputElement>(null);
  const trovati = useMemo<Scelta[]>(() => {
    if (q.trim().length < 2) return [];
    const miei = cerca(q, elencoMiei.value, 12), ho = new Set(elencoMiei.value.map((x) => x.v.aams));
    const altri = soloMiei ? [] : cerca(q, elencoListino.value, 40).filter((v) => !ho.has(v[0])).slice(0, 14);
    return [...miei.map((mio) => ({ mio })), ...altri.map((voce) => ({ voce }))];
  }, [q, elencoMiei.value, elencoListino.value]);
  const prendi = (s: Scelta) => { metti(''); sposta(0); scegli(s); if (matchMedia('(pointer:fine)').matches) rif.current?.focus(); };
  return (
    <div class="cerca">
      <label><Icona n="cerca" /><input ref={rif} type="search" value={q} placeholder={segnaposto} aria-label="Cerca un prodotto" autocomplete="off" autofocus={autofocus}
        onInput={(e) => { metti(e.currentTarget.value); sposta(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); sposta(Math.min(trovati.length - 1, su + 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); sposta(Math.max(0, su - 1)); }
          if (e.key === 'Enter' && trovati[su]) { e.preventDefault(); prendi(trovati[su]!); }
          if (e.key === 'Escape' && q) { e.stopPropagation(); metti(''); }
        }} /></label>
      {q.trim().length >= 2 && (
        <ul class="trovati">
          {trovati.map((s, i) => {
            const p = 'mio' in s ? s.mio : { nome: s.voce[1], aams: s.voce[0], tipo: s.voce[2], prezzo: s.voce[3], formato: s.voce[5] } as Prodotto;
            return <li key={'mio' in s ? s.mio.id : s.voce[0]}><button type="button" class={i === su ? 'su' : ''} onClick={() => prendi(s)}>
              <span><b>{p.nome}</b><Sotto p={p} /></span><span class="prezzo">{euro(p.prezzo)}{'voce' in s && <small>dal listino</small>}</span></button></li>;
          })}
          {!trovati.length && <li class="niente">Nessun prodotto con «{q}». Prova con la marca o con il codice AAMS.</li>}
        </ul>
      )}
    </div>
  );
}

/** Lettura con la fotocamera: si carica solo quando serve. */
export function Fotocamera({ chiudi, continua }: { chiudi: () => void; continua?: boolean }) {
  const rif = useRef<HTMLVideoElement>(null), [stato, metti] = useState('Avvio la fotocamera…');
  useEffect(() => {
    let vivo = true, flusso: MediaStream | undefined;
    (async () => {
      try {
        flusso = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } });
        const v = rif.current!; v.srcObject = flusso; await v.play();
        const { lettore } = await import('../fotocamera');
        const det = await lettore();
        metti('Inquadra il codice a barre');
        let ultimo = '', quando = 0;
        while (vivo) {
          const c = (await det.detect(v).catch(() => []))[0]?.rawValue;
          if (c && (c !== ultimo || performance.now() - quando > 2500)) {
            ultimo = c; quando = performance.now(); bip(); navigator.vibrate?.(40);
            if (!continua) { chiudi(); leggi(c); return; }
            leggi(c); metti(`Letto ${c}`);
          }
          await new Promise((r) => setTimeout(r, 120));
        }
      } catch (e) {
        metti((e as Error).name === 'NotAllowedError' ? 'La fotocamera è bloccata: consentila nelle impostazioni del browser.' : 'Fotocamera non disponibile su questo dispositivo.');
      }
    })();
    return () => { vivo = false; flusso?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return <Foglio titolo="Leggi il codice" chiudi={chiudi}><div class="foto"><video ref={rif} playsInline muted /><i /></div><p role="status" class="centro">{stato}</p></Foglio>;
}

export function Segmenti<T extends string>({ v, cambia, voci, etichetta }: { v: T; cambia: (v: T) => void; voci: [T, ComponentChildren][]; etichetta: string }) {
  return <div class="segmenti" role="radiogroup" aria-label={etichetta}>{voci.map(([k, n]) => <button key={k} type="button" role="radio" aria-checked={k === v} onClick={() => cambia(k)}>{n}</button>)}</div>;
}
export const Vuoto = ({ titolo, children }: { titolo: string; children?: ComponentChildren }) => <div class="vuoto-pagina"><h3>{titolo}</h3>{children}</div>;

export function scarica(nome: string, dati: BlobPart, tipo: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([dati], { type: tipo }));
  a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
}
export { useScanner };
