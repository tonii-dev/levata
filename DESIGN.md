# Levata: il tabellone della stazione

La nota delle sigarette è un tabellone delle partenze: ogni marca ha un giorno in cui finisce, e chi finisce prima sta in alto.

## Regole

- **I dati stanno sui moduli neri, i comandi sull'acciaio.** Un modulo è la classe `.tab`: ridefinisce i colori, e quel che contiene si adegua da solo.
- **Il giallo ha due soli significati:** «guarda qui» e «questo gesto chiude il lavoro» (Contanti, Invia la nota). Su fondo chiaro è sempre uno sfondo con testo nero, mai un colore di testo.
- **Le cifre che contano sono su palette** (`Palette` in `src/ui/comuni.tsx`). Girano solo quelle che cambiano, e stanno ferme per chi ha chiesto meno movimento. La riga a metà si vede solo in quelle grandi.
- **In cassa totale, resto e pagamento non si spostano mai**, con un pezzo o con venti.

## Colori

| Nome | Chiaro | Scuro | Uso |
|---|---|---|---|
| `--nero` | `#17191b` | `#17191b` | moduli, voce attiva del menu |
| `--giallo` | `#ffc917` | `#ffc917` | attenzione, azione principale |
| `--fondo` | `#cdd3d6` | `#2c3134` | la pagina |
| `--barra` | `#eef1f2` | `#1f2325` | menu, testata e piede dei fogli |
| `--tasto` | `#f3f5f6` | `#434b4f` | bottoni e campi |
| `--tenue` | `#474e53` | `#c0c8cc` | testo secondario |

## Caratteri

Sofia Sans per l'interfaccia. Sofia Sans Extra Condensed, 700–800, per nomi delle marche, cifre e scritta «Levata». Sono dentro l'app: funzionano senza internet.

## Misure

I tasti di cassa e nota sono di almeno 44 px, il più e il meno 48 × 52. Gli angoli sono di 6 px sui comandi e 8 sui moduli. Schermi provati: 1920×1080, 1440×900, 1366×768, 1280×720, touch 1024×768 e 1180×820, tablet 820×1180, telefono 390×844 e 360×740.

## Immagini

`docs/nota.jpg` è una fotografia della demo. `public/icona.svg` è disegnata a mano; `icona-192.png` e `icona-512.png` ne sono la copia.
