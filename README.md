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
- **Conta dello scaffale**: un elenco e un numero per riga, un pacchetto vale uno e una stecca dieci. Bastano due conte per stimare le vendite, anche senza usare la cassa.
- **Andamento**: chi sale e chi scende, guadagno perso quando la merce finisce, effetto dei cambi di prezzo, dati pronti per un'analisi con Claude.

## Dati

I dati del negozio restano sul dispositivo, e questa repository non ne contiene. Per usare più dispositivi si collega un progetto Firebase:

1. Crea un progetto su [console.firebase.google.com](https://console.firebase.google.com), attiva **Authentication → Google** e crea un database **Firestore**.
2. In **Authentication → Impostazioni → Domini autorizzati** aggiungi il dominio dell'app.
3. Incolla [`firestore.rules`](firestore.rules) nella scheda **Regole** e pubblica.
4. Copia la configurazione dell'app web in [`src/firebase.config.ts`](src/firebase.config.ts).
5. Entra subito con Google: **il primo che entra diventa il titolare**, poi autorizza gli altri dalle impostazioni.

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
- `strumenti/listino.py`: rigenera `public/listino.json` dai PDF pubblicati da ADM e Logista (`python strumenti/listino.py`). Lo fa da solo ogni mattina `.github/workflows/listino.yml`: se i prezzi sono cambiati li salva e ripubblica l'app, se qualcosa non torna si ferma e resta il listino di prima.
- `strumenti/codici.csv`: i codici a barre, che ADM non pubblica. In parte vengono da [miikaron/sigarette](https://github.com/miikaron/sigarette) (licenza MIT, Copyright (c) 2023 Angelo). Per aggiungerne uno basta una riga.
- `test/regole.mjs`: prova le regole di accesso sull'emulatore Firebase.

Vite, TypeScript, Preact. Prezzi e codici vengono dai listini pubblici dell'Agenzia delle Dogane e dei Monopoli; Levata non è collegata ad ADM né a Logista. Prima di inviare un ordine controlla sempre quantità e scadenze sul portale.

Progettato e scritto con Claude Opus 5.6.
