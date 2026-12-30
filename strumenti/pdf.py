"""Lettore minimale di tabelle PDF (solo libreria standard)."""
import re, zlib


def celle_pdf(data):
    """Restituisce le righe del PDF come liste di celle, da sinistra a destra."""
    objs = {}

    def inflate(b):
        try:
            return zlib.decompressobj().decompress(b)
        except zlib.error:
            return b""

    for m in re.finditer(rb"(?<!\d)(\d+)\s+(\d+)\s+obj\b", data):
        body = data[m.end():data.find(b"endobj", m.end())]
        s = re.search(rb"stream\r?\n", body)
        if s:
            head, raw = body[:s.start()], body[s.end():]
            objs[int(m.group(1))] = (head, inflate(raw) if b"FlateDecode" in head else raw)
        else:
            objs[int(m.group(1))] = (body, None)
    for _, (h, s) in list(objs.items()):
        if s and b"/ObjStm" in h:
            cnt = int(re.search(rb"/N\s+(\d+)", h).group(1))
            first = int(re.search(rb"/First\s+(\d+)", h).group(1))
            nums = list(map(int, s[:first].split()[:cnt * 2]))
            for i in range(cnt):
                nxt = nums[2 * i + 3] if i + 1 < cnt else len(s) - first
                objs.setdefault(nums[2 * i], (s[first + nums[2 * i + 1]:first + nxt], None))

    def ref(h, key):
        m = re.search(rb"/" + key + rb"\s+(\d+)\s+\d+\s+R", h)
        return int(m.group(1)) if m else None

    def dict_at(h, key):
        m = re.search(rb"/" + key + rb"\s*", h)
        if not m:
            return b""
        r = re.match(rb"(\d+)\s+\d+\s+R", h[m.end():])
        if r:
            return objs.get(int(r.group(1)), (b"", None))[0]
        i = j = m.end()
        d = 0
        while j < len(h):
            if h[j:j + 2] == b"<<":
                d += 1; j += 2
            elif h[j:j + 2] == b">>":
                d -= 1; j += 2
                if d == 0:
                    break
            else:
                j += 1
        return h[i:j]

    u16 = lambda x: bytes.fromhex(x.decode()).decode("utf-16-be", "ignore")
    cache = {}

    def cmap(font):
        if font not in cache:
            h = objs.get(font, (b"", None))[0]
            t, mp = ref(h, rb"ToUnicode"), {}
            c = objs.get(t, (b"", None))[1] or b""
            for blk in re.findall(rb"beginbfchar(.*?)endbfchar", c, re.S):
                for a, b in re.findall(rb"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]*)>", blk):
                    mp[int(a, 16)] = u16(b)
            for blk in re.findall(rb"beginbfrange(.*?)endbfrange", c, re.S):
                for a, b, d in re.findall(rb"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(<[0-9A-Fa-f]+>|\[.*?\])", blk, re.S):
                    lo, hi = int(a, 16), int(b, 16)
                    if d[:1] == b"<":
                        base = int(d[1:-1], 16)
                        for k in range(lo, min(hi, lo + 65535) + 1):
                            mp[k] = chr(base + k - lo)
                    else:
                        for k, v in enumerate(re.findall(rb"<([0-9A-Fa-f]*)>", d)):
                            mp[lo + k] = u16(v)
            cache[font] = (mp, b"Identity-H" in h)
        return cache[font]

    esc = {b"n": b"\n", b"r": b"\r", b"t": b"\t"}

    def lit(b):
        def f(m):
            g = m.group(1)
            return bytes([int(g, 8) & 255]) if g[:1].isdigit() else esc.get(g, g)
        return re.sub(rb"\\([0-7]{1,3}|.)", f, b, flags=re.S)

    def dec(b, font):
        mp, two = font
        if two:
            return "".join(mp.get(int.from_bytes(b[i:i + 2], "big"), "") for i in range(0, len(b), 2))
        return "".join(mp.get(c) or bytes([c]).decode("cp1252", "ignore") for c in b)

    tok = re.compile(rb"/([^\s/<>\[\]()]+)\s+[-\d.]+\s+Tf|\[((?:\((?:\\.|[^\\)])*\)|<[^>]*>|[^\]()<>])*)\]\s*TJ"
                     rb"|(\((?:\\.|[^\\)])*\)|<[0-9A-Fa-f\s]*>)\s*(?:Tj|'|\")|([-\d.]+)\s+([-\d.]+)\s+T[dD]\b"
                     rb"|((?:[-\d.]+\s+){4})([-\d.]+)\s+([-\d.]+)\s+Tm|(\bBT\b)", re.S)
    pagine = []

    def walk(n, seen):
        if n is None or n in seen:
            return
        seen.add(n)
        h = objs.get(n, (b"", None))[0]
        k = re.search(rb"/Kids\s*\[(.*?)\]", h, re.S)
        if k:
            for x in re.findall(rb"(\d+)\s+\d+\s+R", k.group(1)):
                walk(int(x), seen)
        elif re.search(rb"/Type\s*/Page\b", h):
            pagine.append(h)

    for _, (h, _s) in list(objs.items()):
        if re.search(rb"/Type\s*/Catalog", h):
            walk(ref(h, rb"Pages"), set())

    righe = []
    for h in pagine:
        fonts = {k: cmap(int(v)) for k, v in
                 re.findall(rb"/([^\s/<>\[\]()]+)\s+(\d+)\s+\d+\s+R", dict_at(dict_at(h, rb"Resources"), rb"Font"))}
        m = re.search(rb"/Contents\s*(\[.*?\]|\d+\s+\d+\s+R)", h, re.S)
        if not m:
            continue
        c = b"\n".join(objs.get(int(x), (b"", b""))[1] or b"" for x in re.findall(rb"(\d+)\s+\d+\s+R", m.group(1)))
        pezzi, font, x, y = [], ({}, False), 0.0, 0.0
        for t in tok.finditer(c):
            if t.group(1):
                font = fonts.get(t.group(1), ({}, False))
            elif t.group(9):
                x = y = 0.0
            elif t.group(7):
                x, y = float(t.group(7)), float(t.group(8))
            elif t.group(4):
                x, y = x + float(t.group(4)), y + float(t.group(5))
            else:
                src = t.group(2) if t.group(2) is not None else t.group(3)
                s = ""
                for a in re.finditer(rb"\(((?:\\.|[^\\)])*)\)|<([0-9A-Fa-f\s]*)>|(-?\d+\.?\d*)", src or b"", re.S):
                    if a.group(1) is not None:
                        s += dec(lit(a.group(1)), font)
                    elif a.group(2) is not None:
                        s += dec(bytes.fromhex(re.sub(rb"\s", b"", a.group(2)).decode()), font)
                if s:
                    pezzi.append((y, x, s))
        per_riga = {}
        for y, x, s in pezzi:
            chiave = next((k for k in per_riga if abs(k - y) < 2), y)
            per_riga.setdefault(chiave, []).append((x, s))
        for y in sorted(per_riga, reverse=True):
            celle = {}
            for x, s in per_riga[y]:
                celle[x] = celle.get(x, "") + s
            righe.append([(x, celle[x]) for x in sorted(celle)])
    return righe
