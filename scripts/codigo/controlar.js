// Controla lo que leyó la IA. Un dato solo se guarda si figura en el texto del PDF;
// si no, queda vacío y la factura se marca para revisar. Nunca se completa a ojo.
const T = CONFIG.textos;
const MONEDA_LOCAL = CONFIG.monedaLocal;  // la que se asume cuando el PDF solo dice "$"
const ORDEN_FECHA = CONFIG.ordenFecha;    // cómo leer fechas ambiguas como 03/04/2026
const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: CONFIG.zona });

const { payload, ...origen } = $('@huella').first().json;
const textoPdf = String($('@texto').first().json.text ?? '').trim();
const respuesta = $input.first().json;

let ia = null;
try {
  if (respuesta.stop_reason === 'end_turn') ia = JSON.parse(respuesta.content.find((b) => b.type === 'text').text);
} catch (e) { /* respuesta incompleta: se marca para revisar */ }

// ── ¿El dato figura en el PDF? ──
const normalizar = (s) => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[‐‑‒–—−]/g, '-').toLowerCase();
const pdf = normalizar(textoPdf);
const figura = (literal) => {
  const letras = [...normalizar(literal).replace(/\s+/g, '')];
  if (!letras.length) return false;
  const patron = letras.map((c) => c.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&')).join('\\s*');
  // Un número tiene que aparecer entero: "210,00" no vale si el PDF dice "1.210,00"
  const antes = /\d/.test(letras[0]) ? '(?<!\\d)(?<!\\d[.,])' : '';
  const despues = /\d/.test(letras.at(-1)) ? '(?!\\d)(?![.,]\\d)' : '';
  return new RegExp(antes + patron + despues).test(pdf);
};

const MESES = [['ene', 'jan'], ['feb', 'fev'], ['mar'], ['abr', 'apr'], ['may', 'mai'], ['jun'], ['jul'], ['ago', 'aug'], ['sep', 'set'], ['oct', 'out'], ['nov'], ['dic', 'dec', 'dez']];
const fechaOk = (iso, literal) => {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!partes || !figura(literal)) return false;
  const [anio, mes, dia] = partes.slice(1).map(Number);
  const real = new Date(Date.UTC(anio, mes - 1, dia));
  if (real.getUTCMonth() !== mes - 1 || real.getUTCDate() !== dia) return false;

  const esAnio = (n) => Number(n) === anio || (n.length === 2 && Number(n) === anio % 100);
  const numeros = normalizar(literal).match(/\d+/g) || [];
  const conNombre = (normalizar(literal).match(/[a-z]{3,}/g) || []).some((p) => MESES[mes - 1].includes(p.slice(0, 3)));
  if (conNombre) return numeros.length >= 2 && numeros.some((n) => Number(n) === dia) && numeros.some(esAnio);

  if (numeros.length < 3) return false;
  const [a, b, c] = numeros;
  if (a.length === 4) return esAnio(a) && Number(b) === mes && Number(c) === dia;
  if (!esAnio(c)) return false;
  const [x, y] = [Number(a), Number(b)];
  if (x <= 12 && y <= 12 && x !== y) return ORDEN_FECHA === 'DMY' ? x === dia && y === mes : x === mes && y === dia;
  return (x === dia && y === mes) || (x === mes && y === dia);
};

const importe = (literal) => {
  const n = (String(literal ?? '').match(/\d[\d.,'\s]*/) || [''])[0].replace(/[\s']/g, '').replace(/[.,]$/, '');
  const decimales = /[.,](\d{1,2})$/.exec(n)?.[1] ?? '';
  const entero = n.slice(0, decimales ? -decimales.length - 1 : undefined).replace(/[.,]/g, '');
  return entero ? Number(`${entero}.${decimales || 0}`) : NaN;
};
const totalOk = ia?.total > 0 && figura(ia.total_literal) && Math.abs(importe(ia.total_literal) - ia.total) < 0.005;

const monedaDelTexto = (literal) => {
  const s = normalizar(literal).replace(/\s+/g, '');
  if (/usd|us\$|u\$s|u\$d|dolar|dollar/.test(s)) return 'USD';
  if (/eur|€/.test(s)) return 'EUR';
  if (/gbp|£/.test(s)) return 'GBP';
  const codigo = /\b(ars|brl|clp|uyu|mxn|cop|pen|cad|aud|chf)\b/.exec(normalizar(literal))?.[1];
  if (codigo) return codigo.toUpperCase();
  if (/ar\$/.test(s)) return 'ARS';
  if (/r\$/.test(s)) return 'BRL';
  return /\$|pesos?/.test(s) ? MONEDA_LOCAL : '';
};
const numeroOk = (n) => /\d/.test(n || '') && (figura(n)
  // Punto de venta y número pueden estar impresos por separado
  || n.split(/[^\p{L}\p{N}]+/u).filter(Boolean).every(figura));

// ── Datos que se guardan ──
const limpio = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
const leido = {
  proveedor: [limpio(ia?.proveedor), ia?.proveedor?.trim().length > 1 && figura(ia.proveedor)],
  numero: [limpio(ia?.numero), numeroOk(ia?.numero)],
  fecha: [limpio(ia?.fecha), fechaOk(ia?.fecha, ia?.fecha_literal)],
  vencimiento: [limpio(ia?.vencimiento), fechaOk(ia?.vencimiento, ia?.vencimiento_literal)],
  moneda: [limpio(ia?.moneda).toUpperCase(), Boolean(ia?.moneda) && figura(ia.moneda_literal) && monedaDelTexto(ia.moneda_literal) === ia.moneda.toUpperCase()],
  total: [ia?.total ?? '', totalOk],
};
const datos = Object.fromEntries(Object.entries(leido).map(([campo, [valor, ok]]) => [campo, ok ? valor : '']));
datos.idFiscal = ia?.id_fiscal && figura(ia.id_fiscal) ? limpio(ia.id_fiscal) : '';

// ── Motivos para revisar ──
const motivos = [];
const faltan = Object.keys(leido).filter((c) => datos[c] === '');
if (!ia) motivos.push(T.sinLectura);
else {
  if (!ia.es_factura) motivos.push(T.noEsFactura);
  if (ia.cantidad_facturas > 1) motivos.push(T.variasFacturas);
  if (!textoPdf) motivos.push(T.sinTexto);
  if (faltan.length) motivos.push(`${T.falta}: ${faltan.map((c) => T.campos[c]).join(', ')}`);
  const sinConfirmar = faltan.filter((c) => leido[c][0] !== '').map((c) => `${T.campos[c]} ${leido[c][0]}`);
  if (sinConfirmar.length) motivos.push(`${T.sinConfirmar}: ${sinConfirmar.join(', ')}`);
}
if (datos.fecha && datos.fecha > hoy) motivos.push(T.fechaFutura);
if (datos.fecha && datos.vencimiento && datos.vencimiento < datos.fecha) motivos.push(T.venceAntes);

const paraArchivo = (s) => s.replace(/[\\/:*?"<>|]+/g, '-');
const nombreDrive = motivos.length
  ? `${T.revisar} - ${paraArchivo(origen.archivo).replace(/\.pdf$/i, '')} (${origen.huella.slice(0, 6)}).pdf`
  : `${datos.fecha} - ${paraArchivo(datos.proveedor)} - ${paraArchivo(datos.numero)}.pdf`;

return [{ json: { ...origen, ...datos, revisar: motivos.length > 0, estado: motivos.length ? T.revisar : T.cargada, motivo: motivos.join('. '), nombreDrive } }];
