/** Scrive un .xlsx vero (zip senza compressione) senza librerie: al portale bastano due colonne. */
const TAB = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc(b: Uint8Array) { let c = 0xffffffff; for (const x of b) c = TAB[(c ^ x) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

function zip(file: [string, string][]): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder(), parti: Uint8Array[] = [], indice: Uint8Array[] = [];
  let pos = 0;
  for (const [nome, testo] of file) {
    const n = enc.encode(nome), d = enc.encode(testo), c = crc(d);
    const testa = (centrale: boolean) => {
      const v = new DataView(new ArrayBuffer(centrale ? 46 : 30));
      let o = 0;
      const u16 = (x: number) => { v.setUint16(o, x, true); o += 2; }, u32 = (x: number) => { v.setUint32(o, x, true); o += 4; };
      u32(centrale ? 0x02014b50 : 0x04034b50); if (centrale) u16(20);
      u16(20); u16(0x0800); u16(0); u16(0); u16(0x5a21); u32(c); u32(d.length); u32(d.length); u16(n.length); u16(0);
      if (centrale) { u16(0); u16(0); u16(0); u32(0); u32(pos); }
      return new Uint8Array(v.buffer);
    };
    indice.push(testa(true), n);
    const l = testa(false);
    parti.push(l, n, d);
    pos += l.length + n.length + d.length;
  }
  const lung = indice.reduce((a, b) => a + b.length, 0), fine = new DataView(new ArrayBuffer(22));
  fine.setUint32(0, 0x06054b50, true); fine.setUint16(8, file.length, true); fine.setUint16(10, file.length, true);
  fine.setUint32(12, lung, true); fine.setUint32(16, pos, true);
  const tutto = [...parti, ...indice, new Uint8Array(fine.buffer)], out = new Uint8Array(tutto.reduce((a, b) => a + b.length, 0));
  let o = 0;
  for (const p of tutto) { out.set(p, o); o += p.length; }
  return out;
}

const xml = (s: string) => s.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!);
const TESTA = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

export function xlsx(foglio: string, righe: (string | number)[][], larghezze: number[]): Uint8Array<ArrayBuffer> {
  const cella = (v: string | number, r: number, c: number) => {
    const rif = `${String.fromCharCode(65 + c)}${r + 1}`, stile = r === 0 ? ' s="1"' : '';
    return typeof v === 'number' ? `<c r="${rif}"${stile}><v>${v}</v></c>` : `<c r="${rif}" t="inlineStr"${stile}><is><t>${xml(v)}</t></is></c>`;
  };
  const dati = righe.map((r, i) => `<row r="${i + 1}">${r.map((v, c) => cella(v, i, c)).join('')}</row>`).join('');
  const m = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const pk = 'http://schemas.openxmlformats.org/package/2006', ct = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return zip([
    ['[Content_Types].xml', `${TESTA}<Types xmlns="${pk}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${ct}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${ct}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${ct}.styles+xml"/></Types>`],
    ['_rels/.rels', `${TESTA}<Relationships xmlns="${pk}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${TESTA}<workbook xmlns="${m}" xmlns:r="${rel}"><sheets><sheet name="${xml(foglio)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${TESTA}<Relationships xmlns="${pk}/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${TESTA}<styleSheet xmlns="${m}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>`],
    ['xl/worksheets/sheet1.xml', `${TESTA}<worksheet xmlns="${m}"><cols>${larghezze.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${dati}</sheetData></worksheet>`],
  ]);
}
