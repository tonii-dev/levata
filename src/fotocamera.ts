/** Lettore di codici a barre dalla fotocamera: quello del telefono se c'è (Android), altrimenti ZXing servito dal nostro sito. */
import wasm from 'zxing-wasm/reader/zxing_reader.wasm?url';

const FORMATI = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] as const;
interface Lettore { detect(v: ImageBitmapSource): Promise<{ rawValue: string }[]> }

export async function lettore(): Promise<Lettore> {
  const N = (globalThis as { BarcodeDetector?: { new (o: { formats: string[] }): Lettore; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector;
  if (N && (await N.getSupportedFormats().catch(() => [] as string[])).includes('ean_13')) return new N({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] });
  const { BarcodeDetector, prepareZXingModule } = await import('barcode-detector/ponyfill');
  prepareZXingModule({ overrides: { locateFile: (f: string, p: string) => (f.endsWith('.wasm') ? wasm : p + f) } });
  return new BarcodeDetector({ formats: [...FORMATI] });
}
