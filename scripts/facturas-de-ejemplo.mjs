// Genera las facturas ficticias de ejemplos/ (PDF) con Chrome en modo invisible.
//
// Uso:  node scripts/facturas-de-ejemplo.mjs
// Si Chrome no está en la ruta habitual, indicala en CHROME_PATH.
//
// Empresas, números fiscales e importes son inventados.

import { writeFileSync, mkdirSync, mkdtempSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const correr = promisify(execFile);
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
  .find((r) => r && existsSync(r));
if (!CHROME) { console.error('✖ No encontré Chrome. Indicá la ruta en CHROME_PATH.'); process.exit(1); }

const AVISO = { es: 'Documento ficticio de prueba. Sin validez fiscal.', en: 'Fictitious sample document. Not a real invoice.' };
const tabla = (encabezados, filas) => `<table><tr>${encabezados.map((h) => `<th>${h}</th>`).join('')}</tr>${filas.map((f) => `<tr>${f.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`;

// Tres diseños distintos, como pasa con los proveedores de verdad
const ESTILOS = {
  clasica: `body{font:13px Arial;color:#111} .cab{display:flex;border:1px solid #111} .cab>div{flex:1;padding:14px} .cab>div+div{border-left:1px solid #111} h1{font-size:20px;margin:0 0 8px} .cli{border:1px solid #111;border-top:0;padding:12px;margin-bottom:18px} table{width:100%;border-collapse:collapse} th{background:#ddd} th,td{border:1px solid #111;padding:7px;text-align:left} .tot{margin:18px 0 0 auto;width:270px;border:1px solid #111;padding:12px} .tot b{font-size:16px}`,
  moderna: `body{font:14px 'Segoe UI',Arial;color:#243} .cab{display:flex;justify-content:space-between;background:#0f766e;color:#fff;padding:26px;border-radius:10px} h1{margin:0;font-size:26px} .cli{padding:22px 4px} table{width:100%;border-collapse:collapse} th{color:#0f766e;border-bottom:2px solid #0f766e} th,td{padding:10px 4px;text-align:left} td{border-bottom:1px solid #dde} .tot{text-align:right;margin-top:22px} .tot b{font-size:22px;color:#0f766e}`,
  simple: `body{font:14px Georgia;color:#222} .cab{border-bottom:3px double #222;padding-bottom:14px;display:flex;justify-content:space-between} h1{font-size:24px;margin:0} .cli{padding:18px 0} table{width:100%;border-collapse:collapse} th,td{padding:8px 0;text-align:left;border-bottom:1px dotted #999} .tot{margin-top:20px;text-align:right} .tot b{font-size:18px}`,
};
const pagina = (lang, estilo, { izq, der, cliente, items, total }) => `<!doctype html><html lang="${lang}"><meta charset="utf-8"><title>-</title>
<style>@page{size:A4;margin:16mm} body{margin:0} ${ESTILOS[estilo]} .pie{margin-top:46px;font-size:11px;color:#777}</style>
<div class="cab"><div>${izq}</div><div>${der}</div></div><div class="cli">${cliente}</div>${items}<div class="tot">${total}</div><div class="pie">${AVISO[lang]}</div></html>`;

const FACTURAS = {
  es: {
    'distribuidora-del-sur': pagina('es', 'clasica', {
      izq: '<h1>Distribuidora del Sur S.R.L.</h1>Av. Ficticia 1234, Bahía Blanca<br>CUIT: 30-00000001-0<br>Responsable inscripto',
      der: '<h1>FACTURA A</h1>Punto de Venta: 00003 &nbsp; Comp. Nro: 00000127<br>Fecha de Emisión: 15/12/2026<br>Fecha de Vto. para el pago: 30/12/2026',
      cliente: 'Cliente: Estudio Norte<br>CUIT: 30-00000099-0<br>Condición de venta: Cuenta corriente',
      items: tabla(['Descripción', 'Cantidad', 'Precio unit.', 'Subtotal'], [['Resma A4 75 g', '20', '7.500,00', '150.000,00'], ['Tóner negro', '2', '85.000,00', '170.000,00']]),
      total: 'Importe neto gravado: $ 320.000,00<br>IVA 21%: $ 67.200,00<br><b>Importe Total: $ 387.200,00</b><br><small>Fecha de Vto. de CAE: 25/12/2026</small>',
    }),
    'imprenta-lumen': pagina('es', 'moderna', {
      izq: '<h1>Imprenta Lumen</h1>hola@imprenta-lumen.example', der: 'Factura<br><h1>B-0008-00004521</h1>',
      cliente: '<b>Para:</b> Estudio Norte<br><b>Emitida:</b> 18 de diciembre de 2026<br><b>Pagar antes del:</b> 5 de enero de 2027',
      items: tabla(['Detalle', 'Importe'], [['1.000 folletos a color', '$ 96.500'], ['Diseño de tarjeta', '$ 32.000']]),
      total: 'IVA incluido<br><b>Total a pagar: ARS 128.500,00</b>',
    }),
    'nube-clara': pagina('es', 'simple', {
      izq: '<h1>Nube Clara S.A.S.</h1>NIT 900.000.001-0', der: 'Factura de servicios<br><b>N° NC-2026-0912</b>',
      cliente: 'Cliente: Estudio Norte<br>Fecha: 20/12/2026<br>Vencimiento: 20/01/2027',
      items: tabla(['Servicio', 'Período', 'Importe'], [['Hosting empresarial', 'Diciembre 2026', 'USD 49,00'], ['Copias de seguridad', 'Diciembre 2026', 'USD 12,50']]),
      total: '<b>Total: USD 61,50</b>',
    }),
    'sin-vencimiento': pagina('es', 'simple', {
      izq: '<h1>Ferretería El Tornillo</h1>CUIT: 20-00000002-0', der: 'Factura C<br><b>0001-00000889</b>',
      cliente: 'Cliente: Estudio Norte<br>Fecha: 21/12/2026',
      items: tabla(['Artículo', 'Cantidad', 'Importe'], [['Juego de llaves', '1', '$ 41.300,00'], ['Cinta aisladora', '4', '$ 6.800,00']]),
      total: '<b>Total: $ 48.100,00</b>',
    }),
  },
  en: {
    'harbor-office-supply': pagina('en', 'clasica', {
      izq: '<h1>Harbor Office Supply LLC</h1>100 Sample Street, Portland, ME<br>EIN: 00-0000001',
      der: '<h1>INVOICE</h1>Invoice No: HOS-20418<br>Invoice date: 12/15/2026<br>Due date: 01/14/2027',
      cliente: 'Bill to: North Studio<br>Terms: Net 30',
      items: tabla(['Description', 'Qty', 'Unit price', 'Amount'], [['Ergonomic chair', '2', '$289.00', '$578.00'], ['Desk lamp', '4', '$39.50', '$158.00']]),
      total: 'Subtotal: $736.00<br>Sales tax (5.5%): $40.48<br><b>Total due: $776.48</b>',
    }),
    'brightline-studio': pagina('en', 'moderna', {
      izq: '<h1>Brightline Studio</h1>billing@brightline-studio.example', der: 'Invoice<br><h1>INV-2026-0147</h1>',
      cliente: '<b>Billed to:</b> North Studio<br><b>Issued:</b> December 18, 2026<br><b>Payment due:</b> January 2, 2027',
      items: tabla(['Item', 'Amount'], [['Landing page design', '$1,850.00'], ['Icon set', '$320.00']]),
      total: '<b>Amount due: USD 2,170.00</b>',
    }),
    'no-due-date': pagina('en', 'simple', {
      izq: '<h1>Maple Street Printing</h1>EIN: 00-0000002', der: 'Invoice<br><b>#5583</b>',
      cliente: 'Customer: North Studio<br>Date: December 21, 2026',
      items: tabla(['Item', 'Qty', 'Amount'], [['Business cards', '500', '$84.00'], ['Posters', '10', '$125.00']]),
      total: '<b>Total: $209.00</b>',
    }),
  },
};
const ILEGIBLES = { es: ['distribuidora-del-sur', 'escaneo-ilegible'], en: ['harbor-office-supply', 'unreadable-scan'] };

const temporal = mkdtempSync(join(tmpdir(), 'facturas-'));
let perfil = 0;
const chrome = (...args) => correr(CHROME, ['--headless', '--disable-gpu', '--no-first-run', `--user-data-dir=${join(temporal, 'perfil' + perfil++)}`, ...args], { timeout: 60000 });
const guardar = (nombre, html) => { const ruta = join(temporal, nombre + '.html'); writeFileSync(ruta, html); return pathToFileURL(ruta).href; };
const aPdf = (lang, nombre, html) => chrome('--no-pdf-header-footer', `--print-to-pdf=${join(raiz, 'ejemplos', lang, nombre + '.pdf')}`, guardar(`${lang}-${nombre}`, html));

const tareas = [];
for (const [lang, facturas] of Object.entries(FACTURAS)) {
  mkdirSync(join(raiz, 'ejemplos', lang), { recursive: true });
  for (const [nombre, html] of Object.entries(facturas)) tareas.push(aPdf(lang, nombre, html));

  // Escaneo ilegible: una foto muy borrosa de la factura, sin texto adentro del PDF
  const [base, nombre] = ILEGIBLES[lang];
  tareas.push((async () => {
    const foto = join(temporal, `${lang}.png`);
    await chrome('--window-size=800,1100', `--screenshot=${foto}`, guardar(`${lang}-borrosa`, facturas[base].replace('</style>', 'html{filter:blur(7px) contrast(.6);background:#ccc;padding:30px}</style>')));
    await aPdf(lang, nombre, `<!doctype html><title>-</title><style>@page{size:A4;margin:0}body{margin:0}img{width:100%;transform:rotate(1.5deg)}</style><img src="${pathToFileURL(foto).href}">`);
  })());
}
await Promise.all(tareas);
console.log('✔ ejemplos/es y ejemplos/en');
