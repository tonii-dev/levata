"""Costruisce public/listino.json dai listini ufficiali ADM (solo libreria standard).

  python strumenti/listino.py                    scarica i PDF da adm.gov.it
  python strumenti/listino.py --da CARTELLA      usa i PDF in CARTELLA, scaricando solo quelli che mancano

Ogni voce: [codice AAMS, nome, tipo, prezzo in centesimi, grammi convenzionali, formato, Logista 1/0], e se noti
           codici a barre, codici della stecca, confezioni per collo (ADM non li pubblica: stanno in codici.csv)
Tipi: S sigarette, R stick riscaldati, T trinciati, C sigaretti, G sigari, A altri da fumo (pipa), F fiuto e mastico
"""
import json, os, re, sys, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

from pdf import celle_pdf

PAGINA = "https://www.adm.gov.it/portale/monopoli/tabacchi/prezzi/prezzi_pubblico"
PAGINA_LOGISTA = "https://www.adm.gov.it/portale/monopoli/tabacchi/prezzi/listino/logista-s.p.a"
TIPI = {"sigarette": "S", "riscaldati": "R", "trinciati": "T", "sigaretti": "C", "sigari": "G", "altri": "A", "fiuto": "F"}
MINIMI = {"sigarette": 200, "riscaldati": 100, "trinciati": 50, "sigaretti": 150, "sigari": 1500, "altri": 20, "fiuto": 5}
RADICE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
USCITA = os.path.join(RADICE, "public", "listino.json")
CODICI = os.path.join(RADICE, "strumenti", "codici.csv")

# ---------- nomi scritti tutti allo stesso modo ----------
MINUSCOLE = {"di", "da", "de", "del", "della", "dei", "delle", "dal", "e", "ed", "y", "of", "and", "by", "a", "al", "en", "con",
             "per", "in", "du", "des", "von", "for", "with"}
MAIUSCOLE = {"id", "usa", "uk", "aa", "ue", "eu", "og", "xo", "aj", "ajf", "cao", "cle"}
TITOLO = {"mr", "mr.", "st", "st.", "dr", "dr.", "sr", "jr", "sr.", "jr.", "nr", "nr."}
# Nel listino e' "MARLBORO KS": al banco si chiama Rosse.
NOMI_NOTI = {"395": "Marlboro Rosse", "396": "Marlboro Rosse", "819": "Marlboro Rosse 100's", "3504": "Marlboro Rosse Pocket Pack"}


def parola(w, prima):
    b = w.lower()
    if b in MAIUSCOLE or re.fullmatch(r"[ivx]{2,}\.?", b):
        return w.upper()
    if b in MINUSCOLE and not prima:
        return b
    if b in TITOLO:
        return b.capitalize()
    if re.fullmatch(r"\d+('?s|st|nd|rd|th|x[\d,.]+)", b):
        return b
    if re.search(r"\d", b) or (re.search(r"[a-z]", b) and not re.search(r"[aeiouyàèéìòùâáíóúñ]", b)):
        return w.upper()
    for sep in ("-", "/", "&", "+", "."):
        if sep in b.strip(sep):
            return sep.join(parola(x, True) if x else "" for x in w.split(sep))
    if "'" in b.strip("'"):
        i = b.index("'")
        if i <= 2 and len(b) - i > 2:
            return b[:i].capitalize() + "'" + b[i + 1:].capitalize()
    k = re.match(r"[^a-zà-ÿ]*", b).end()
    return b[:k] + b[k:k + 1].upper() + b[k + 1:]


def nome_uniforme(codice, nome, tipo):
    if codice in NOMI_NOTI:
        return NOMI_NOTI[codice]
    s = nome.replace("\u2019", "'").replace("`", "'").replace("\u00b4", "'")
    s = re.sub(r"(?<=\w)-\s+(?=\w)", "-", s)
    s = re.sub(r"(?<=\d)\s*[Xx]\s*(?=\d)", "x", s)
    s = re.sub(r"^BENSON\s*&\s*HEDGES", "BENSON & HEDGES", s)
    s = re.sub(r"^ISENZIA\s*-\s*", "ISENZIA ", s)
    if tipo == "S":
        s = re.sub(r"^DUNHILL MS\b", "MS", s, flags=re.I)
        s = re.sub(r"\b100\s*'?\s*S?(?=\s|$)", "100's", s, flags=re.I)
        s = re.sub(r"\s+(KS|KING SIZE|20'?S?)\s*$", "", s, flags=re.I)
    if tipo == "T":  # la grammatura sta gia' nel formato
        s = re.sub(r"\s+\d{2,3}\s*(GR|G)?\.?\s*$", "", s, flags=re.I)
    elif tipo in "AF":
        s = re.sub(r"\s+\d+\s*(GRAMMI|GR|G)\b\.?", "", s, flags=re.I)
    w = re.sub(r"\s+", " ", s).strip(" -").split(" ")
    return " ".join(parola(x, i == 0 or w[i - 1] == "-") for i, x in enumerate(w))


# ---------- dalle righe alle voci ----------
NUM = re.compile(r"^\d{1,3}(?:\.\d{3})*,\d{2}$")
FORMATO = re.compile(r"\s*\b(astuccio|cartoccio|scatola|busta|barattolo|latta)?\s*\b(?:da|de|a)\s*([\d.,]+)\s*"
                     r"(pezz[oi]|grammi|gr\.?|g|sigari|sigaro)\s*$", re.I)
centesimi = lambda s: int(s.replace(".", "").replace(",", ""))


def voci(righe, tipo):
    out, scarti, data = [], [], None
    testi = [re.sub(r"\s+", " ", " ".join(s.strip() for _, s in r)).strip() for r in righe]
    solo_nome = lambda i: "" if not 0 <= i < len(testi) or re.search(r"^Codice|AGGIORNATO|€|\d,\d{2}\b", testi[i]) else testi[i]
    for i, r in enumerate(righe):
        m = re.search(r"AGGIORNATO AL(?:L')?\s*(\d{1,2})/(\d{1,2})/(\d{4})", testi[i].replace("\u2019", "'"))
        if m:
            data = f"{m[3]}-{int(m[2]):02d}-{int(m[1]):02d}"
            continue
        cel = [s.strip() for _, s in r if s.strip()]
        if len(cel) >= 3 and re.fullmatch(r"\d{1,6}", cel[0]) and NUM.match(cel[-1]) and NUM.match(cel[-2]):
            kg, conf = centesimi(cel[-2]), centesimi(cel[-1])
            nome = re.sub(r"\s+", " ", " ".join(cel[1:-2])).strip()
            f = FORMATO.search(nome)
            pezzi = morbido = ""
            if f:
                nome = nome[:f.start()].strip()
                morbido = "morbido" if (f[1] or "").lower() == "cartoccio" else ""
                pezzi = f"{f[2]} g" if f[3].lower().startswith("g") else f[2]
            if not nome:  # nome lungo, spezzato sopra e sotto la riga del codice
                nome = (solo_nome(i - 1) + " " + solo_nome(i + 1)).strip()
            out.append([cel[0], nome_uniforme(cel[0], nome, tipo), tipo, conf,
                        round(conf / kg * 1000, 2) if kg else 0, f"{pezzi} {morbido}".strip()])
        elif re.match(r"^\d+\s*\D", testi[i]) and re.search(r"\d,\d{2}", testi[i]):
            scarti.append(testi[i])
    return out, scarti, data


def scarica(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (listino tabacchi)"})
    with urllib.request.urlopen(req, timeout=90) as r:
        return r.read()


SPIE = (("sigaretti", "sigaretti"), ("trinciati", "trinciati"), ("sigarette", "sigarette"), ("sigari", "sigari"),
        ("riscaldati", "inalazione"), ("altri", "altri tabacchi"), ("fiuto", "fiuto"))


def indirizzi(pagina):
    html = scarica(pagina).decode("utf-8", "ignore")
    trovati = {}
    for href, etichetta in re.findall(r'<a[^>]+href="([^"]+/documents/[^"]+|/portale/documents/[^"]+)"[^>]*>(.*?)</a>', html, re.S | re.I):
        t = re.sub(r"<[^>]+>", " ", etichetta).lower()
        nome = next((n for n, spia in SPIE if spia in t), None)
        if nome and nome not in trovati:
            trovati[nome] = urllib.parse.urljoin(pagina, href.replace("&amp;", "&"))
    return trovati


def codici_a_barre():
    with open(CODICI, encoding="utf-8") as f:
        righe = [r.rstrip("\n").split(";") for r in f if r.strip() and not r.startswith("#")]
    return {a: [pacco, stecca, int(collo or 0)] for a, pacco, stecca, collo in righe}


def controlla(nuove, date):
    """Gira da solo ogni giorno e i prezzi vanno dritti in cassa: se qualcosa non torna ci si ferma e resta il listino di prima."""
    if not os.path.exists(USCITA):
        return
    with open(USCITA, encoding="utf-8") as f:
        prima = json.load(f)
    vecchi = {v[0]: v for v in prima["voci"]}
    for tipo, data in date.items():
        if not data:
            sys.exit(f"Data del listino non trovata per il tipo {tipo}: non modifico nulla.")
        if data < (prima["date"].get(tipo) or ""):
            sys.exit(f"Il listino {tipo} del {data} è più vecchio di quello che ho: non modifico nulla.")
    if len(nuove) < len(vecchi) * 0.9:
        sys.exit(f"Da {len(vecchi)} a {len(nuove)} prodotti: troppi spariti, non modifico nulla.")
    cambiati = [(vecchi[v[0]], v) for v in nuove if v[0] in vecchi and vecchi[v[0]][3] != v[3]]
    strani = [(a, b) for a, b in cambiati if abs(b[3] - a[3]) > a[3] * 0.3]
    print(f"prezzi cambiati {len(cambiati)}, prodotti nuovi {sum(v[0] not in vecchi for v in nuove)}")
    for a, b in strani[:10]:
        print(f"     ? {b[1]}: da {a[3] / 100:.2f} a {b[3] / 100:.2f}")
    if len(strani) > 20:
        sys.exit(f"{len(strani)} prezzi cambiati di oltre il 30%: letti male? Non modifico nulla.")


def main():
    cartella = sys.argv[sys.argv.index("--da") + 1] if "--da" in sys.argv else None
    def prendi(voce):
        gruppo, nome, url = voce
        copia = os.path.join(cartella, (gruppo + "-" if gruppo else "") + nome + ".pdf") if cartella else None
        if copia and os.path.exists(copia):
            with open(copia, "rb") as f:
                return (gruppo, nome), f.read()
        dati = scarica(url)
        if copia:
            with open(copia, "wb") as f:
                f.write(dati)
        return (gruppo, nome), dati

    with ThreadPoolExecutor(8) as ex:  # tutti i PDF insieme: sono quattordici
        adm, logista = ex.map(indirizzi, (PAGINA, PAGINA_LOGISTA))
        pdf = dict(ex.map(prendi, [("", n, u) for n, u in adm.items()] + [("logista", n, u) for n, u in logista.items()]))
    tutte, date = [], {}
    for nome, tipo in TIPI.items():
        if ("", nome) not in pdf or ("logista", nome) not in pdf:
            sys.exit(f"Listino '{nome}' non trovato nelle pagine ADM: non modifico nulla.")
        v, scarti, data = voci(celle_pdf(pdf["", nome]), tipo)
        da_logista = {x[0] for x in voci(celle_pdf(pdf["logista", nome]), tipo)[0]}
        for x in v:
            x.append(1 if x[0] in da_logista else 0)
        print(f"{nome:11}{len(v):5} voci, {sum(x[6] for x in v):4} da Logista, aggiornato al {data}, non lette {len(scarti)}, "
              f"senza nome {sum(not x[1] for x in v)}, senza formato {sum(not x[5] for x in v)}")
        for s in scarti[:5]:
            print("     ?", s[:110])
        if len(v) < MINIMI[nome]:
            sys.exit(f"Troppe poche voci in '{nome}': formato cambiato? Non modifico nulla.")
        tutte += v
        date[tipo] = data
    visti, uniche = set(), []
    for v in tutte:
        if v[0] in visti:
            print("codice ripetuto, tengo il primo:", v)
            continue
        visti.add(v[0])
        uniche.append(v)
    controlla(uniche, date)
    codici = codici_a_barre()
    for v in uniche:
        v += codici.get(v[0], [])
    print("con codice a barre", sum(len(v) > 7 and bool(v[7]) for v in uniche))
    ordine = list(TIPI.values())
    uniche.sort(key=lambda v: (ordine.index(v[2]), v[1].lower(), v[5], v[0]))
    with open(USCITA, "w", encoding="utf-8", newline="\n") as f:
        f.write('{"fonte":' + json.dumps(PAGINA) + ',"date":' + json.dumps(date) + ',"voci":[\n')
        f.write(",\n".join(json.dumps(v, ensure_ascii=False, separators=(",", ":")) for v in uniche))
        f.write("\n]}\n")
    print("totale", len(uniche))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
