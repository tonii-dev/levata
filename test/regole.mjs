/** Prova le regole del database sull'emulatore: `firebase emulators:start --project demo-levata`, poi `node test/regole.mjs`. */
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
import { collection, connectFirestoreEmulator, deleteDoc, deleteField, doc, getDoc, getDocs, getFirestore, serverTimestamp, setDoc, setLogLevel, updateDoc } from 'firebase/firestore';

setLogLevel('silent');
await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-levata/databases/(default)/documents', { method: 'DELETE' });

async function persona(nome, verificata = true) {
  const app = initializeApp({ apiKey: 'prova', projectId: 'demo-levata' }, nome), au = getAuth(app), db = getFirestore(app);
  connectAuthEmulator(au, 'http://127.0.0.1:9099', { disableWarnings: true }); connectFirestoreEmulator(db, '127.0.0.1', 8080);
  if (nome !== 'nessuno') await signInWithCredential(au, GoogleAuthProvider.credential(JSON.stringify({ sub: nome, email: `${nome}@prova.test`, email_verified: verificata })));
  return { db, uid: au.currentUser?.uid, neg: doc(db, 'shops', 'main'), conto: doc(db, 'shops', 'main', 'cassa', 'conto'), log: (id) => doc(db, 'shops', 'main', 'log', id), tutto: () => getDocs(collection(db, 'shops', 'main', 'log')) };
}
let bene = 0, male = 0;
async function prova(nome, atteso, f) {
  let esito = 'si'; try { await f(); } catch (e) { esito = e.code === 'permission-denied' ? 'no' : `errore ${e.code ?? e.message}`; }
  if (esito === atteso) bene++; else { male++; console.log(`SBAGLIATO  ${nome}: atteso ${atteso}, ottenuto ${esito}`); }
}
const pezzo = (d, ev) => ({ d, c: 0, at: serverTimestamp(), ev: JSON.stringify(ev) });

const [nessuno, titolare, socio, estraneo] = await Promise.all(['nessuno', 'titolare', 'socio', 'estraneo'].map((n) => persona(n)));
await prova('senza accesso non si legge', 'no', () => getDoc(nessuno.neg));
await prova('senza accesso non si crea', 'no', () => setDoc(nessuno.neg, { owner: 'x', members: [] }));
await prova('non si crea a nome di altri', 'no', () => setDoc(titolare.neg, { owner: 'altro', members: [] }));
await prova('non si crea un secondo negozio', 'no', () => setDoc(doc(titolare.db, 'shops', 'altro'), { owner: titolare.uid, members: [] }));
await prova('il primo diventa titolare', 'si', () => setDoc(titolare.neg, { owner: titolare.uid, members: [] }));
await prova('nessuno può prendersi il negozio dopo', 'no', () => setDoc(estraneo.neg, { owner: estraneo.uid, members: [] }));
await prova('un estraneo non legge il negozio', 'no', () => getDoc(estraneo.neg));
await prova('un estraneo non legge le vendite', 'no', () => estraneo.tutto());
await prova('un estraneo non scrive vendite', 'no', () => setDoc(estraneo.log('e-0'), pezzo('e', [1])));
await prova('il titolare scrive', 'si', () => setDoc(titolare.log('t-0'), pezzo('t', [1])));
await prova('il pezzo si allunga', 'si', () => setDoc(titolare.log('t-0'), pezzo('t', [1, 2, 3])));
await prova('il pezzo non si accorcia', 'no', () => setDoc(titolare.log('t-0'), pezzo('t', [])));
await prova('un altro dispositivo non lo riscrive', 'no', () => setDoc(titolare.log('t-0'), pezzo('z', [1, 2, 3, 4])));
await prova('niente campi in più', 'no', () => setDoc(titolare.log('t-1'), { ...pezzo('t', [1]), altro: 1 }));
await prova('non si cancella lo storico', 'no', () => deleteDoc(titolare.log('t-0')));
await prova('non si cancella il negozio', 'no', () => deleteDoc(titolare.neg));
await prova('il socio non autorizzato resta fuori', 'no', () => socio.tutto());
await prova('il titolare autorizza', 'si', () => updateDoc(titolare.neg, { members: ['socio@prova.test'] }));
await prova('ora il socio legge', 'si', () => socio.tutto());
await prova('e scrive', 'si', () => setDoc(socio.log('s-0'), pezzo('s', [1])));
const gesto = { p: 'a1', q: 1, t: 1, n: 'MS', f: '', c: 560 };
await prova('il conto si apre', 'si', () => setDoc(titolare.conto, { g: { x: gesto } }, { merge: true }));
await prova('il socio ci aggiunge un pacchetto', 'si', () => setDoc(socio.conto, { g: { y: gesto } }, { merge: true }));
await prova('lo legge', 'si', async () => { const g = (await getDoc(socio.conto)).data().g; if (!g.x || !g.y) throw new Error('mancano pacchetti'); });
await prova('e lo incassa', 'si', () => setDoc(socio.conto, { g: { x: deleteField(), y: deleteField() }, u: { id: 'v', d: 's', tot: 1120, pag: 'c' } }, { merge: true }));
await prova('un estraneo non vede il conto', 'no', () => getDoc(estraneo.conto));
await prova('un estraneo non tocca il conto', 'no', () => setDoc(estraneo.conto, { g: { z: gesto } }, { merge: true }));
await prova('senza accesso il conto è chiuso', 'no', () => getDoc(nessuno.conto));
await prova('niente campi in più nel conto', 'no', () => setDoc(titolare.conto, { altro: 1 }, { merge: true }));
await prova('un solo conto', 'no', () => setDoc(doc(titolare.db, 'shops', 'main', 'cassa', 'altro'), { g: {} }));
await prova('il conto non si cancella', 'no', () => deleteDoc(titolare.conto));
await prova('ma non cambia gli accessi', 'no', () => updateDoc(socio.neg, { members: ['socio@prova.test', 'estraneo@prova.test'] }));
await prova('la proprietà non si trasferisce', 'no', () => updateDoc(titolare.neg, { owner: socio.uid }));
await prova('le altre raccolte sono chiuse', 'no', () => getDoc(doc(titolare.db, 'altro', 'x')));
await prova('il titolare toglie il socio', 'si', () => updateDoc(titolare.neg, { members: [] }));
await prova('e il socio non legge più', 'no', () => getDocs(collection(socio.db, 'shops', 'main', 'log')));
console.log(`regole: ${bene} giuste, ${male} sbagliate`);
process.exit(male ? 1 : 0);
