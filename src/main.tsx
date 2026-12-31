import { render } from 'preact';
import '@fontsource-variable/sofia-sans/wght.css';
import '@fontsource-variable/sofia-sans-extra-condensed/wght.css';
import './stile.css';
import { aggiornaListino, avvia, dici } from './stato';
import { avviaNuvola } from './nuvola';
import { App } from './ui/App';

render(<App />, document.getElementById('app')!);
void avvia();
avviaNuvola();

// L'app si apre anche senza internet; le versioni nuove si installano da sole alla riapertura.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const c = navigator.serviceWorker;
  let primaVolta = !c.controller;
  // Ogni ora si guarda se è uscito qualcosa: così i prezzi nuovi arrivano anche a chi non chiude mai la cassa.
  c.register(import.meta.env.BASE_URL + 'sw.js').then((r) => { setInterval(() => { r.update().catch(() => {}); }, 3_600_000); }).catch(console.warn);
  c.addEventListener('controllerchange', () => { if (primaVolta) { primaVolta = false; return; } void aggiornaListino(); dici('È pronta una versione nuova.', { nome: 'Aggiorna', fai: () => location.reload() }); });
}
