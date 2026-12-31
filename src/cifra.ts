/**
 * Il database può essere aperto a tutti: quel che ci finisce è chiuso con il codice del negozio, che resta sui dispositivi.
 * Chi non ha il codice non legge niente, e quel che scrive viene scartato perché non si apre.
 */
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';

/** Senza I, L, O, U: sullo schermo si confondono. */
const LETTERE = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const nuovoCodice = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => LETTERE[b & 31]).join('');
export const pulisci = (codice: string) => codice.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');
export const leggibile = (codice: string) => codice.match(/.{1,4}/g)?.join('-') ?? '';

/** Dal codice nascono la chiave e il nome della stanza nel database. È lento apposta: chi prova a indovinare ci mette secoli. */
export async function daCodice(codice: string): Promise<{ chiave: Uint8Array; stanza: string }> {
  const t = new TextEncoder(), k = await crypto.subtle.importKey('raw', t.encode(pulisci(codice)), 'PBKDF2', false, ['deriveBits']);
  const b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: t.encode('levata/1'), iterations: 600_000 }, k, 384));
  return { chiave: b.slice(0, 32), stanza: [...b.slice(32)].map((x) => x.toString(16).padStart(2, '0')).join('') };
}

export interface Cifra { chiudi(x: unknown, posto: string): string; apri<T>(s: unknown, posto: string): T | undefined }
/** Ogni scritta vale solo nel posto in cui è nata: spostata altrove non si apre. */
export function cifra(chiave: Uint8Array): Cifra {
  const t = new TextEncoder(), d = new TextDecoder();
  return {
    chiudi(x, posto) {
      const seme = crypto.getRandomValues(new Uint8Array(24)), c = xchacha20poly1305(chiave, seme, t.encode(posto)).encrypt(t.encode(JSON.stringify(x)));
      let s = '';
      for (const b of [seme, c]) for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
      return btoa(s);
    },
    apri<T>(s: unknown, posto: string) {
      if (typeof s !== 'string') return undefined;
      try {
        const b = Uint8Array.from(atob(s), (x) => x.charCodeAt(0));
        return JSON.parse(d.decode(xchacha20poly1305(chiave, b.subarray(0, 24), t.encode(posto)).decrypt(b.subarray(24)))) as T;
      } catch { return undefined; }
    },
  };
}
