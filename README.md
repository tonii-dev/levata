# Levata

**La nota delle sigarette si fa da sola.** Gestionale per tabaccherie: nota per Logista, cassa, scaffale e andamento delle vendite. Funziona su telefono e PC, anche senza internet.

**[Apri l'app](https://tonii-dev.github.io/levata/)** · **[Guarda la demo](https://tonii-dev.github.io/levata/#/demo)** (negozio e vendite inventati, prezzi veri)

![La nota come un tabellone delle partenze: per ogni marca il giorno in cui finisce](docs/nota.jpg)

## Come si legge la nota

È un tabellone delle partenze: in alto le marche che finiscono prima.

| Colonna | Significato |
|---|---|
| Finisce | il giorno in cui la marca manca per la prima volta |
| Ne hai, In arrivo | i pacchetti sullo scaffale e quelli già ordinati |
| Resti senza | per quanto manca, con le stecche scelte; se è giallo, resti scoperto |
| Stecche | quante ne ordini: il più e il meno le cambiano, e il resto si ricalcola |

In cima ci sono solo i casi da guardare. Il resto è già pronto: scarichi il file Excel, lo carichi sul portale Logista e confermi.

## Cosa fa

- **Nota regolare e straordinaria**, con scadenza calcolata in giorni lavorativi e consegne spostate quando cadono di festa.
- **Previsione**: vendite divise per il tempo in cui la merce c'era davvero, peso diverso per ogni giorno della settimana, scorta che cresce con l'incertezza. Se di un prodotto non sa niente, lo dice e non propone nulla.
- **Regolazioni**: settimana fiacca, forte o di festa, scorta stretta o larga, tetto di spesa.
- **Merce in arrivo** sottratta dalla nota, controllo di cosa è arrivato, storico e riuso delle note passate.
- **Listino ADM completo**: 4.385 prodotti con codice, prezzo e peso (sigarette, stick, trinciati, sigari, sigaretti, tabacco da pipa e da fiuto). Prezzi e nomi si aggiornano da soli.
- **Codici a barre già dentro** per 401 prodotti, i più venduti, e per 272 stecche: passi il pacchetto e non compili niente. Un codice mai visto si abbina una volta sola.
- **Cassa** con lettore di codici a barre o fotocamera, totale che si legge da lontano, resto e annullamento.
- **Cassa su due schermi**: si passa allo scanner del PC e si incassa dal touch, con lo stesso conto. Si accende [collegando i dispositivi](#collegare-pc-e-touch).
- **Conta dello scaffale**: un elenco e un numero per riga, un pacchetto vale uno e una stecca dieci. Bastano due conte per stimare le vendite, anche senza usare la cassa.
- **Andamento**: chi sale e chi scende, guadagno perso quando la merce finisce, effetto dei cambi di prezzo, dati pronti per un'analisi con Claude.

## Dati

I dati del negozio restano sul dispositivo, e questa repository non ne contiene. Collegando un progetto Firebase, PC, touch e telefono lavorano sullo stesso negozio.

## Collegare PC e touch

Con il collegamento i prodotti passati allo scanner del PC compaiono subito sul touch in cassa, con totale e resto. Contanti o Carta si toccano da uno schermo qualsiasi: il conto si chiude su tutti, e la vendita è una sola. Se manca internet Levata avvisa, e si incassa dallo schermo dove si sono passati i prodotti.

Serve un account Google. Meglio uno del negozio, non quello personale: resta aperto sul browser della cassa, dove lo usano tutti.

1. Su [console.firebase.google.com](https://console.firebase.google.com) crea un progetto. Google Analytics non serve. Il piano gratuito Spark basta: comprende ogni giorno 50.000 letture e 20.000 scritture, e una tabaccheria con 400 clienti al giorno ne usa poche migliaia.
2. **Databases & Storage → Firestore → Create database**. Scegli l'edizione Standard, come luogo `europe-west8` (Milano), che poi non si può più cambiare, e la modalità produzione.
3. Nella scheda **Rules** di Firestore cancella quel che c'è, incolla [`firestore.rules`](firestore.rules) e pubblica.
4. **Security → Authentication → Sign-in method**: attiva **Google** e salva.
5. Sempre in Authentication, **Settings → Authorized domains**: aggiungi il dominio dell'app (`tonii-dev.github.io`), senza `https://`.
6. Nella pagina iniziale del progetto tocca l'icona web `</>`, dai un nome all'app e registrala. Compare `firebaseConfig`: i valori `apiKey`, `authDomain`, `projectId` e `appId` vanno in `PROGETTO`, dentro [`src/firebase.config.ts`](src/firebase.config.ts). Non sono segreti: a proteggere i dati sono le regole del punto 3.
7. Appena l'app è ripubblicata, entra con Google dal PC del banco: **il primo che entra diventa il titolare**. I dati che ha già vengono caricati. Poi entra dal touch con lo stesso account.

Altre persone si autorizzano da **Impostazioni → Dispositivi e accesso**. Lì si sceglie anche, dispositivo per dispositivo, se la cassa mostra il conto comune o uno suo: sul telefono conviene uno suo.

Prima di collegare un dispositivo su cui si sono fatte prove, cancella dal browser i dati del sito: altrimenti le vendite di prova finiscono nel negozio vero.

## Per chi sviluppa

```
npm ci
npm run dev      # http://127.0.0.1:8124
npm test
npm run build
```

- `src/negozio.ts`: ogni gesto è un evento immutabile; giacenze e vendite si ricavano dagli eventi.
- `src/nota.ts`: il calcolo della nota. `src/calendario.ts`: scadenze e feste.
- `src/nuvola.ts`: ogni dispositivo scrive solo i propri eventi, quindi due casse non si sovrascrivono mai.
- `src/conto.ts`: il conto aperto, condiviso tra gli schermi. È un insieme di gesti: chi incassa cancella solo quelli che ha visto, quindi un pacchetto passato in quell'istante resta nel conto dopo.
- `strumenti/listino.py`: rigenera `public/listino.json` dai PDF pubblicati da ADM e Logista (`python strumenti/listino.py`). Lo fa da solo ogni mattina `.github/workflows/listino.yml`: se i prezzi sono cambiati li salva e ripubblica l'app, se qualcosa non torna si ferma e resta il listino di prima.
- `strumenti/codici.csv`: i codici a barre, che ADM non pubblica. In parte vengono da [miikaron/sigarette](https://github.com/miikaron/sigarette) (licenza MIT, Copyright (c) 2023 Angelo). Per aggiungerne uno basta una riga.
- `test/regole.mjs`: prova le regole di accesso sull'emulatore Firebase. `npx vite --mode emulatore` apre l'app su quell'emulatore, mai su un database vero.

Vite, TypeScript, Preact. Prezzi e codici vengono dai listini pubblici dell'Agenzia delle Dogane e dei Monopoli; Levata non è collegata ad ADM né a Logista. Prima di inviare un ordine controlla sempre quantità e scadenze sul portale.

Progettato e scritto con Claude Opus 5.6.
