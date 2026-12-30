/**
 * Finché vale null l'app lavora solo sul dispositivo, senza nuvola.
 * Questi valori identificano il progetto e non sono segreti: la porta la chiudono le regole in firestore.rules.
 */
interface ConfigFirebase { apiKey: string; authDomain: string; projectId: string; appId: string }

/** Prove locali: `vite --mode emulatore` usa l'emulatore, mai un database vero. */
export const EMULATORE = import.meta.env.MODE === 'emulatore';

const PROGETTO: ConfigFirebase | null = null;

export const CONFIG: ConfigFirebase | null = EMULATORE
  ? { apiKey: 'prova', authDomain: 'demo-levata.firebaseapp.com', projectId: 'demo-levata', appId: 'prova' }
  : PROGETTO;
