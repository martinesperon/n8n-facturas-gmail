// Manda por mail las facturas de prueba, usando el Gmail conectado en n8n.
//
// Uso (desde la raíz del proyecto):
//   node scripts/enviar-prueba.mjs es valida
//   node scripts/enviar-prueba.mjs en valida repetida sin-pdf ilegible
//
// Los mails van solo a la dirección de facturas de tu .env. Para mandarlos crea en n8n
// un workflow temporal y lo borra al terminar.

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
process.loadEnvFile(join(raiz, '.env'));
const BASE = (process.env.N8N_URL || 'http://localhost:5678').replace(/\/$/, '');

const PRUEBAS = {
  es: {
    para: process.env.FACTURAS_EMAIL,
    casos: {
      valida: ['Factura de diciembre', 'Hola, les adjunto la factura. ¡Saludos!', 'distribuidora-del-sur'],
      repetida: ['Reenvío: factura de diciembre', 'Hola, por las dudas la mando de nuevo.', 'distribuidora-del-sur'],
      'sin-pdf': ['Consulta por la factura', 'Hola, ¿les llegó la factura? Me olvidé de adjuntarla.', null],
      ilegible: ['Factura escaneada', 'Hola, va la factura escaneada.', 'escaneo-ilegible'],
      'sin-vencimiento': ['Factura ferretería', 'Adjunto la factura de la compra.', 'sin-vencimiento'],
      imprenta: ['Factura Imprenta Lumen', 'Les paso la factura de los folletos.', 'imprenta-lumen'],
      nube: ['Tu factura de Nube Clara', 'Ya está disponible tu factura.', 'nube-clara'],
    },
  },
  en: {
    para: process.env.INVOICES_EMAIL,
    casos: {
      valida: ['December invoice', 'Hi, please find our invoice attached.', 'harbor-office-supply'],
      repetida: ['Resending: December invoice', 'Hi, sending it again just in case.', 'harbor-office-supply'],
      'sin-pdf': ['About our invoice', 'Hi, did you get our invoice? I forgot to attach it.', null],
      ilegible: ['Scanned invoice', 'Hi, here is the scanned invoice.', 'unreadable-scan'],
      'sin-vencimiento': ['Maple Street Printing invoice', 'Invoice attached.', 'no-due-date'],
      brightline: ['Invoice INV-2026-0147', 'Your invoice from Brightline Studio.', 'brightline-studio'],
    },
  },
};

const [lang, ...casos] = process.argv.slice(2);
const p = PRUEBAS[lang];
const salir = (msg) => { console.error('✖ ' + msg); process.exit(1); };
if (!p || !casos.length || casos.some((c) => !p.casos[c])) salir(`Uso: node scripts/enviar-prueba.mjs es|en caso…\n  Casos en español: ${Object.keys(PRUEBAS.es.casos).join(', ')}\n  Casos en inglés: ${Object.keys(PRUEBAS.en.casos).join(', ')}`);
if (!p.para) salir(`Falta ${lang === 'es' ? 'FACTURAS_EMAIL' : 'INVOICES_EMAIL'} en .env`);

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(metodo, ruta, cuerpo) {
  const r = await fetch(`${BASE}/api/v1${ruta}`, { method: metodo, headers: { 'X-N8N-API-KEY': process.env.N8N_API_KEY, 'Content-Type': 'application/json' }, body: cuerpo && JSON.stringify(cuerpo) });
  const texto = await r.text();
  if (!r.ok) throw Object.assign(new Error(`${metodo} ${ruta} → ${r.status}: ${texto.slice(0, 300)}`), { status: r.status });
  return texto ? JSON.parse(texto) : {};
}

const gmail = (await api('GET', '/credentials?limit=250')).data.find((c) => c.type === 'gmailOAuth2');
if (!gmail) salir('Falta conectar Gmail en n8n.');

// Dos caminos: con adjunto y sin adjunto
const ruta = randomUUID();
const enviar = (nombre, y, options) => ({
  id: randomUUID(), name: nombre, type: 'n8n-nodes-base.gmail', typeVersion: 2.1, position: [400, y], webhookId: randomUUID(),
  credentials: { gmailOAuth2: { id: gmail.id, name: gmail.name } },
  parameters: { sendTo: p.para, subject: '={{ $json.body.asunto }}', emailType: 'text', message: '={{ $json.body.texto }}', options: { appendAttribution: false, ...options } },
});
const wf = await api('POST', '/workflows', {
  name: 'TEMPORAL: enviar facturas de prueba (se borra solo)', settings: { executionOrder: 'v1' },
  nodes: [
    { id: randomUUID(), name: 'Pedido', type: 'n8n-nodes-base.webhook', typeVersion: 2, position: [0, 0], webhookId: ruta, parameters: { httpMethod: 'POST', path: ruta, responseMode: 'lastNode', options: {} } },
    { id: randomUUID(), name: 'Con PDF', type: 'n8n-nodes-base.if', typeVersion: 2.2, position: [200, 0], parameters: { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'loose', version: 2 }, combinator: 'and', conditions: [{ id: 'c', leftValue: '={{ $json.body.pdf }}', rightValue: 'si', operator: { type: 'string', operation: 'equals' } }] }, options: {} } },
    enviar('Enviar con PDF', -100, { attachmentsUi: { attachmentsBinary: [{ property: 'archivo' }] } }),
    enviar('Enviar sin PDF', 100, {}),
  ],
  connections: {
    Pedido: { main: [[{ node: 'Con PDF', type: 'main', index: 0 }]] },
    'Con PDF': { main: [[{ node: 'Enviar con PDF', type: 'main', index: 0 }], [{ node: 'Enviar sin PDF', type: 'main', index: 0 }]] },
  },
});

try {
  await api('POST', `/workflows/${wf.id}/activate`);
  for (const caso of casos) {
    const [asunto, texto, pdf] = p.casos[caso];
    const armar = () => {
      const f = new FormData();
      f.set('asunto', asunto); f.set('texto', texto); f.set('pdf', pdf ? 'si' : 'no');
      if (pdf) f.set('archivo', new Blob([readFileSync(join(raiz, 'ejemplos', lang, `${pdf}.pdf`))], { type: 'application/pdf' }), `${pdf}.pdf`);
      return f;
    };
    // 404: n8n todavía está publicando el workflow y no mandó nada, se puede repetir
    let r;
    for (let i = 0; i < 20; i++) {
      r = await fetch(`${BASE}/webhook/${ruta}`, { method: 'POST', body: armar() });
      if (r.status !== 404) break;
      await pausa(500);
    }
    if (!r.ok) throw new Error(`No se pudo enviar "${caso}" (${r.status}). Mirá la última ejecución en n8n.`);
    console.log(`✔ ${caso}: "${asunto}" → ${p.para}`);
  }
} finally {
  await api('POST', `/workflows/${wf.id}/deactivate`);
  for (let i = 0; i < 20; i++) {
    try { await api('DELETE', `/workflows/${wf.id}`); break; } catch (e) { if (e.status !== 409) throw e; await pausa(500); }
  }
}
