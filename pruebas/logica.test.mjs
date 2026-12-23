// Prueba el código de los nodos sin cuentas ni conexión: simula lo que devuelven Claude, Sheets y Drive.
//
// Uso:  node --test pruebas/logica.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leer = (ruta) => JSON.parse(readFileSync(new URL(`../workflows/${ruta}`, import.meta.url), 'utf8'));
const WF = { es: leer('es/workflow-facturas-gmail.json'), en: leer('en/invoices-gmail-workflow.json') };
const AsyncFunction = (async () => {}).constructor;

// Los nodos van en el mismo orden en los dos idiomas: se ubican por posición
const POSICION = Object.fromEntries([
  ['separar', 'Separar los PDF'], ['pedido', 'Preparar lectura'], ['huella', 'Huella del archivo'], ['texto', 'Texto del PDF'], ['controlar', 'Controlar los datos'],
  ['repetida', 'Buscar repetida'], ['drive', 'Archivar PDF en Drive'], ['aviso', 'Preparar aviso'], ['rescate', 'Rescatar factura'],
].map(([k, nombre]) => [k, WF.es.nodes.findIndex((n) => n.name === nombre)]));

async function nodo(lang, clave, entrada, previos = {}) {
  const wf = WF[lang];
  const porNombre = Object.fromEntries(Object.entries(previos).map(([k, v]) => [wf.nodes[POSICION[k]].name, v]));
  const $ = (nombre) => {
    if (!(nombre in porNombre)) throw new Error(`El nodo "${nombre}" no se ejecutó`);
    return { first: () => ({ json: porNombre[nombre] }) };
  };
  const items = (Array.isArray(entrada) ? entrada : [entrada]).map((json) => (json.json ? json : { json }));
  const $input = { all: () => items, first: () => items[0] };
  return new AsyncFunction('$', '$input', wf.nodes[POSICION[clave]].parameters.jsCode)($, $input);
}

const pedido = { payload: {}, tienePdf: true, archivo: 'factura.pdf', remitente: 'ventas@proveedor.example', asunto: 'Factura', recibida: '2026-12-23 10:00', huella: 'abcdef123456' };
const BASE = {
  es_factura: true, cantidad_facturas: 1, proveedor: 'Distribuidora del Sur S.R.L.', id_fiscal: '30-00000001-0', numero: '00003-00000127',
  fecha: '2026-12-15', fecha_literal: '15/12/2026', vencimiento: '2026-12-30', vencimiento_literal: '30/12/2026',
  moneda: 'ARS', moneda_literal: '$', total: 387200, total_literal: '387.200,00',
};
const TEXTO = `Distribuidora del Sur S.R.L. CUIT: 30-00000001-0 FACTURA A Punto de Venta: 00003 Comp. Nro: 00000127
Fecha de Emisión: 15/12/2026 Fecha de Vto. para el pago: 30/12/2026 Neto: $ 320.000,00 IVA: $ 67.200,00 Importe Total: $ 387.200,00`;
const claude = (datos) => ({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(datos) }] });
const controlar = async (cambios = {}, texto = TEXTO, lang = 'es', respuesta) =>
  (await nodo(lang, 'controlar', respuesta ?? claude({ ...BASE, ...cambios }), { huella: pedido, texto: { text: texto } }))[0].json;

test('una factura correcta se carga completa', async () => {
  const d = await controlar();
  assert.equal(d.motivo, '');
  assert.equal(d.revisar, false);
  assert.equal(d.total, 387200);
  assert.equal(d.nombreDrive, '2026-12-15 - Distribuidora del Sur S.R.L. - 00003-00000127.pdf');
});

test('un dato que no figura en el PDF queda vacío', async () => {
  for (const [campo, cambios] of Object.entries({
    proveedor: { proveedor: 'Otra Empresa S.A.' },
    numero: { numero: '00003-00000999' },
    fecha: { fecha: '2026-12-14', fecha_literal: '14/12/2026' },
    vencimiento: { vencimiento: '2026-12-31' }, // el literal dice 30
    total: { total: 400000, total_literal: '400.000,00' },
    moneda: { moneda: 'EUR' },
  })) {
    const d = await controlar(cambios);
    assert.equal(d[campo], '', campo);
    assert.equal(d.revisar, true, campo);
  }
});

test('un total cortado o distinto al impreso no se acepta', async () => {
  assert.equal((await controlar({ total: 87200, total_literal: '87.200,00' })).total, '');
  assert.equal((await controlar({ total: 387.2 })).total, '');
});

test('sin vencimiento: se guarda lo demás y se marca para revisar', async () => {
  const d = await controlar({ vencimiento: null, vencimiento_literal: null });
  assert.equal(d.vencimiento, '');
  assert.equal(d.total, 387200);
  assert.match(d.motivo, /Falta: vencimiento/);
});

test('un escaneo no guarda datos sin comprobar', async () => {
  const d = await controlar({}, '');
  for (const c of ['proveedor', 'numero', 'fecha', 'vencimiento', 'moneda', 'total', 'idFiscal']) assert.equal(d[c], '', c);
  assert.match(d.motivo, /escaneo/);
  assert.match(d.motivo, /Lectura sin confirmar/);
  assert.equal(d.nombreDrive, 'Para revisar - factura (abcdef).pdf');
});

test('si Claude falla, rechaza o se corta, queda para revisar', async () => {
  for (const r of [{ error: { message: '529' } }, { stop_reason: 'refusal', content: [] }, { stop_reason: 'max_tokens', content: [{ type: 'text', text: '{"es' }] }]) {
    const d = await controlar({}, TEXTO, 'es', r);
    assert.equal(d.revisar, true);
    assert.equal(d.total, '');
    assert.match(d.motivo, /No se pudo leer/);
  }
});

test('avisa si no es factura, trae varias o las fechas no cierran', async () => {
  assert.match((await controlar({ es_factura: false })).motivo, /No parece una factura/);
  assert.match((await controlar({ cantidad_facturas: 2 })).motivo, /más de una/);
  assert.match((await controlar({ fecha: '2026-12-30', fecha_literal: '30/12/2026', vencimiento: '2026-12-15', vencimiento_literal: '15/12/2026' })).motivo, /Vence antes/);
  assert.match((await controlar({ fecha: '2099-01-02', fecha_literal: '2 de enero de 2099' }, `${TEXTO} 2 de enero de 2099`)).motivo, /posterior a hoy/);
});

test('fechas ambiguas según el país y meses con nombre', async () => {
  const t = `${TEXTO} 03/04/2026 April 3, 2026 3 de abril de 2026 2026-04-03`;
  const fecha = async (lang, iso, literal) => (await controlar({ fecha: iso, fecha_literal: literal }, t, lang)).fecha;
  assert.equal(await fecha('es', '2026-04-03', '03/04/2026'), '2026-04-03');
  assert.equal(await fecha('es', '2026-03-04', '03/04/2026'), '');
  assert.equal(await fecha('en', '2026-03-04', '03/04/2026'), '2026-03-04');
  for (const literal of ['April 3, 2026', '3 de abril de 2026', '2026-04-03']) assert.equal(await fecha('es', '2026-04-03', literal), '2026-04-03', literal);
  assert.equal(await fecha('es', '2026-05-03', 'April 3, 2026'), '');
});

test('importes y monedas en distintos formatos', async () => {
  for (const [literal, total, ml, moneda] of [['1.234.567,89', 1234567.89, 'USD', 'USD'], ['1,234.50', 1234.5, 'U$S', 'USD'], ['61,5', 61.5, '€', 'EUR'], ['1.234', 1234, '$', 'ARS'], ['2 500,00', 2500, 'R$', 'BRL']]) {
    const d = await controlar({ total, total_literal: literal, moneda, moneda_literal: ml }, `${TEXTO.split('Neto')[0]} Total ${ml} ${literal}`);
    assert.deepEqual([d.total, d.moneda], [total, moneda], literal);
  }
  // Un "$" solo no alcanza para asegurar que sean dólares en la versión argentina
  assert.equal((await controlar({ moneda: 'USD' })).moneda, '');
});

const fila = (datos, extra = {}) => ({ Proveedor: datos.proveedor, 'ID fiscal': datos.idFiscal, 'Número': datos.numero, Total: datos.total, PDF: 'https://drive.google.com/file/d/viejo/view', Huella: 'otra', ...extra });
const buscar = async (datos, filas) => (await nodo('es', 'repetida', filas, { controlar: datos, pedido }))[0].json;

test('detecta repetidas por archivo y por proveedor + número', async () => {
  const d = await controlar();
  assert.equal((await buscar(d, [{}])).repetida, false, 'planilla vacía');
  assert.equal((await buscar(d, [fila(d)])).repetida, true);
  assert.equal((await buscar(d, [fila(d, { Proveedor: 'DISTRIBUIDORA DEL SUR SRL', 'ID fiscal': '' })])).repetida, true);
  assert.equal((await buscar(d, [fila({}, { Huella: pedido.huella })])).repetida, true, 'mismo archivo');
  assert.equal((await buscar(d, [fila(d, { Proveedor: 'Otro', 'ID fiscal': '1' })])).repetida, false, 'otro proveedor');
});

test('factura A y B con el mismo número: se guarda y se pide mirarla', async () => {
  const d = await controlar({ numero: 'A 00003-00000127' }, `${TEXTO} A 00003-00000127`);
  const r = await buscar(d, [fila(d, { 'Número': 'B 00003-00000127' })]);
  assert.equal(r.repetida, false);
  assert.equal(r.revisar, true);
  assert.match(r.motivo, /Puede ser la misma/);
});

test('separa cada PDF y deja pasar el mail sin PDF', async () => {
  const mail = (binary) => ({ json: { from: { value: [{ address: 'a@b.example' }] }, subject: 'Hola', date: '2026-12-23T13:00:00Z' }, binary });
  const r = await nodo('es', 'separar', [
    mail({ adjunto_0: { mimeType: 'application/pdf', fileName: '1.pdf' }, adjunto_1: { mimeType: 'image/png', fileName: 'logo.png' }, adjunto_2: { mimeType: 'application/octet-stream', fileName: '2.PDF' } }),
    mail(undefined),
  ]);
  assert.deepEqual(r.map((i) => [i.json.tienePdf, i.json.archivo]), [[true, '1.pdf'], [true, '2.PDF'], [false, undefined]]);
  assert.equal(r[0].json.recibida, '2026-12-23 10:00');
});

test('avisos de Slack: cada caso, sin links ni menciones colados', async () => {
  const d = await controlar();
  const nueva = await nodo('es', 'aviso', {}, { repetida: d, drive: { id: 'XYZ' } });
  assert.match(nueva[0].json.textoSlack, /Factura nueva[\s\S]*ARS 387\.200,00[\s\S]*file\/d\/XYZ/);
  const repetida = await nodo('es', 'aviso', { ...d, repetida: true, totalAnterior: 100, pdfAnterior: 'https://drive.google.com/x' });
  assert.match(repetida[0].json.textoSlack, /no se duplicó[\s\S]*total es distinto/);
  const sinPdf = await nodo('es', 'aviso', { tienePdf: false, remitente: 'a@b.example', asunto: '<!channel> <http://malo|clic>' });
  assert.match(sinPdf[0].json.textoSlack, /sin factura en PDF/);
  assert.doesNotMatch(sinPdf[0].json.textoSlack, /<!channel>|<http/);
  const rescate = await nodo('es', 'rescate', { error: { message: 'Sin permiso' } }, { controlar: d });
  assert.match(rescate[0].json.textoSlack, /Cargala a mano[\s\S]*387\.200,00[\s\S]*Sin permiso/);
});

test('un total sin leer llega vacío a la planilla, nunca como 0', () => {
  for (const wf of Object.values(WF)) {
    const guardar = wf.nodes.find((n) => n.parameters.operation === 'append');
    const expresion = guardar.parameters.columns.value.Total.replace(/^=\{\{|\}\}$/g, '');
    const valor = (total) => new Function('$', `return (${expresion})`)(() => ({ first: () => ({ json: { total } }) }));
    assert.equal(valor(''), null);
    assert.equal(valor(387200), 387200);
  }
});
