import { render } from 'preact';
import '@fontsource-variable/archivo/standard.css';
import './stile.css';
import { avvia, dici } from './stato';
import { App } from './ui/App';

render(<App />, document.getElementById('app')!);
void avvia();

// L'app si apre anche senza internet; le versioni nuove si installano da sole alla riapertura.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const c = navigator.serviceWorker, primaVolta = !c.controller;
  c.register(import.meta.env.BASE_URL + 'sw.js').catch(console.warn);
  c.addEventListener('controllerchange', () => { if (!primaVolta) dici('È pronta una versione nuova.', { nome: 'Aggiorna', fai: () => location.reload() }); });
}
