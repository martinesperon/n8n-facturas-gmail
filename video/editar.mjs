// Edita el video de la demo a partir de las tomas, con ffmpeg.
//
// Uso (desde la carpeta video/):
//   node editar.mjs es        → salida/demo-facturas-es.mp4 (+ versión para plataformas)
//   node editar.mjs en        → salida/demo-facturas-en.mp4 (+ versión para plataformas)
//
// Tomas que necesita en crudo/<es|en>/:
//   mail.png         el mail con la factura adjunta
//   factura.png      el PDF de la factura
//   planilla.png     las facturas cargadas en Google Sheets
//   drive.png        los PDF archivados en Google Drive
//   slack.png        el aviso de factura nueva
//   repetida.png     el aviso de factura repetida
//   lienzo.png       el workflow en n8n, ancho (se recorre con la cámara)
//
// Música: musica/fondo.mp3 si existe; si no, la sintetizada por musica.mjs.
// Las fuentes Segoe UI se copian solas desde Windows a trabajo/fonts/.

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, existsSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';

const lang = process.argv[2] || 'es';
const CONTACTO = { nombre: 'Martín Esperon', email: 'martin.esperon133@gmail.com' };
const W = 1920, H = 1080, FPS = 30;
const FONDO = '0x111827', ACENTO = '0xff6b5a', GRIS = '0x9ca3af';

// ─────────── Guion ───────────
// resaltar: recuadros sobre la toma, en píxeles de la imagen original; t = segundo en que aparecen
// nota: aclaración al pie de la escena
const GUION = {
  es: {
    salida: 'demo-facturas-es.mp4', salidaPlataformas: 'demo-facturas-es-workana-fiverr.mp4',
    hook: ['¿Cargás las facturas a mano?', 'Mirá cómo se cargan solas.'],
    mail: { dur: 3.8, titulo: 'Un proveedor te manda la factura por mail', sub: 'Vos no tenés que hacer nada más', resaltar: [{ x: 112, y: 315, w: 316, h: 212, t: 1.2 }] },
    factura: { dur: 5.4, titulo: 'La IA lee los datos de la factura', sub: 'Proveedor, número, fechas y total', nota: 'Demo: la respuesta de la IA fue simulada', resaltar: [{ x: 98, y: 104, w: 546, h: 56, t: 1 }, { x: 812, y: 168, w: 568, h: 36, t: 1.6 }, { x: 812, y: 204, w: 484, h: 60, t: 2.2 }, { x: 930, y: 768, w: 432, h: 44, t: 2.8 }] },
    planilla: { dur: 3.6, titulo: 'Los datos quedan en tu planilla', sub: 'Sin copiar ni pegar nada', resaltar: [{ x: 511, y: 141, w: 1054, h: 26, t: 1 }] },
    revisar: { dur: 3.8, titulo: 'Si algo no se puede leer, no lo inventa', sub: 'Queda vacío y marcado para revisar', resaltar: [{ x: 58, y: 114, w: 1040, h: 26, t: 1 }] },
    drive: { dur: 3.6, titulo: 'El PDF se archiva solo en Google Drive', sub: 'Con la fecha, el proveedor y el número en el nombre' },
    slack: { dur: 3.8, titulo: 'Tu equipo recibe el aviso en Slack', sub: 'Con los links al PDF y a la planilla' },
    repetida: { dur: 3.8, titulo: '¿Te la mandaron dos veces? No se duplica', sub: 'La reconoce y te avisa', resaltar: [{ x: 38, y: 14, w: 800, h: 62, t: 1.2 }] },
    lienzo: { dur: 6, titulo: 'Todo corre solo, sin copiar y pegar', sub: 'Automatización hecha con n8n' },
    rescate: { dur: 4.2, titulo: 'Y si Google falla, no se pierde nada', sub: 'Los datos llegan igual por Slack' },
    apps: ['Funciona con las apps que ya usás', 'Gmail  ·  Google Sheets  ·  Google Drive  ·  Slack', 'Outlook  ·  Telegram  ·  Excel  ·  y cientos más'],
    cierre: ['Lo adapto a tu negocio', 'Estudios contables  ·  Comercios  ·  Administraciones', 'Escribime y lo vemos', 'Automatizaciones a medida con n8n'],
    cierrePlataformas: 'Escribime por acá y lo vemos',
  },
  en: {
    salida: 'demo-facturas-en.mp4', salidaPlataformas: 'demo-facturas-en-upwork-fiverr.mp4',
    hook: ['Still typing in invoices by hand?', 'Watch them file themselves.'],
    mail: { dur: 3.8, titulo: 'A supplier emails you an invoice', sub: "That's it. You don't have to do anything else", resaltar: [{ x: 112, y: 315, w: 316, h: 212, t: 1.2 }] },
    factura: { dur: 5.4, titulo: 'AI reads the invoice details', sub: 'Supplier, number, dates and total', nota: 'Demo: the AI response was simulated', resaltar: [{ x: 98, y: 104, w: 514, h: 56, t: 1 }, { x: 812, y: 168, w: 300, h: 36, t: 1.6 }, { x: 812, y: 204, w: 310, h: 60, t: 2.2 }, { x: 930, y: 738, w: 302, h: 44, t: 2.8 }] },
    planilla: { dur: 3.6, titulo: 'The details land in your spreadsheet', sub: 'No typing, no copy-paste', resaltar: [{ x: 511, y: 141, w: 1054, h: 26, t: 1 }] },
    revisar: { dur: 3.8, titulo: "If something can't be read, it isn't made up", sub: 'It stays empty and is marked for review', resaltar: [{ x: 58, y: 114, w: 1010, h: 26, t: 1 }] },
    drive: { dur: 3.6, titulo: 'The PDF is archived in Google Drive', sub: 'Named with the date, supplier and invoice number' },
    slack: { dur: 3.8, titulo: 'Your team gets notified on Slack', sub: 'With links to the PDF and the spreadsheet' },
    repetida: { dur: 3.8, titulo: 'Sent twice? No duplicates', sub: 'It spots the repeated invoice and tells you', resaltar: [{ x: 38, y: 14, w: 896, h: 62, t: 1.2 }] },
    lienzo: { dur: 6, titulo: 'It all runs on its own, no copy-paste', sub: 'Automation built with n8n' },
    rescate: { dur: 4.2, titulo: 'And if Google fails, nothing is lost', sub: 'The details still arrive on Slack' },
    apps: ['Works with the apps you already use', 'Gmail  ·  Google Sheets  ·  Google Drive  ·  Slack', 'Outlook  ·  Telegram  ·  Excel  ·  and hundreds more'],
    cierre: ["I'll tailor it to your business", 'Accounting firms  ·  Shops  ·  Property managers', "Message me and let's talk", 'Custom automations with n8n'],
    cierrePlataformas: "Message me here and let's talk",
  },
};
const g = GUION[lang] || (console.error('Idioma: es | en'), process.exit(1));

// ─────────── Preparación ───────────
mkdirSync(join('trabajo', 'fonts'), { recursive: true });
for (const f of ['segoeui.ttf', 'segoeuib.ttf']) {
  const destino = join('trabajo', 'fonts', f);
  if (!existsSync(destino)) copyFileSync(join(process.env.WINDIR || 'C:\\Windows', 'Fonts', f), destino);
}
const crudo = (f) => join('crudo', lang, f);
const tmp = join('trabajo', 'tmp-' + lang);
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
mkdirSync('salida', { recursive: true });

const ffmpeg = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' });
const medir = (archivo) => {
  const [w, h, dur] = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'default=nw=1:nk=1', archivo]).toString().trim().split(/\s+/).map(Number);
  return { w, h, dur };
};

let nTexto = 0;
// El texto va en un archivo para no tener problemas con acentos y comillas
function texto(t, { size, y, color = 'white', bold = true }) {
  const archivo = join(tmp, `t${nTexto++}.txt`).replace(/\\/g, '/');
  writeFileSync(archivo, t, 'utf8');
  return `drawtext=fontfile=trabajo/fonts/${bold ? 'segoeuib' : 'segoeui'}.ttf:textfile=${archivo}:fontsize=${size}:fontcolor=${color}:x=(w-text_w)/2:y=${y}`;
}
const encabezado = (e) => [texto(e.titulo, { size: 58, y: 48 }), texto(e.sub, { size: 34, y: 128, color: ACENTO, bold: false })].join(',');
const fades = (dur, { entra = true, sale = true } = {}) => [
  entra && `fade=t=in:st=0:d=0.3:c=${FONDO}`, sale && `fade=t=out:st=${(dur - 0.3).toFixed(2)}:d=0.3:c=${FONDO}`,
].filter(Boolean).join(',') || 'null';
const fondo = (dur) => ['-f', 'lavfi', '-t', String(dur), '-i', `color=c=${FONDO}:s=${W}x${H}:r=${FPS}`];

let nSegmento = 0;
function render(nombre, args, dur) {
  const salida = join(tmp, `${String(nSegmento++).padStart(2, '0')}-${nombre}.mp4`);
  ffmpeg(...args, '-t', String(dur), '-r', String(FPS), '-c:v', 'libx264', '-threads', '3', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-an', salida);
  console.log(`✔ ${lang} ${nombre} (${dur.toFixed(1)} s)`);
  return salida;
}

const CAJA = { w: 1720, h: 840, y: 200 };
const encajar = (w, h, max = CAJA.h) => {
  const s = Math.min(CAJA.w / w, max / h, 1.75);
  const ancho = Math.round(w * s / 2) * 2, alto = Math.round(h * s / 2) * 2;
  return { s, w: ancho, h: alto, x: Math.round((W - ancho) / 2), y: CAJA.y + Math.round((max - alto) / 2) };
};
const marco = (c) => `drawbox=x=${c.x - 3}:y=${c.y - 3}:w=${c.w + 6}:h=${c.h + 6}:color=white@0.25:t=3`;

// ─────────── Escenas ───────────
function placa(nombre, lineas, dur) {
  return render(nombre, [...fondo(dur), '-vf', `${lineas.map((l) => texto(l.t, l)).join(',')},${fades(dur)}`], dur);
}

// Captura fija: entra deslizándose y después aparecen los recuadros
// recorte: parte de la toma que se muestra. Los recuadros van en píxeles de la toma completa.
function captura(nombre, e, { archivo: a = nombre, x = 0, w, h } = {}) {
  const archivo = crudo(`${a}.png`), m = medir(archivo);
  w ||= m.w - x; h ||= m.h;
  const c = encajar(w, h, e.nota ? 800 : CAJA.h);
  const recuadros = (e.resaltar || []).map((r) => `,drawbox=x=${Math.round(c.x + (r.x - x) * c.s)}:y=${Math.round(c.y + r.y * c.s)}:w=${Math.round(r.w * c.s)}:h=${Math.round(r.h * c.s)}:color=${ACENTO}:t=5:enable='gte(t,${r.t})'`).join('');
  const nota = e.nota ? `,${texto(e.nota, { size: 32, y: 1018, bold: false })}` : '';
  const filtro = `[0:v]crop=${w}:${h}:${x}:0,scale=${c.w}:${c.h}:flags=lanczos,pad=iw+6:ih+6:3:3:color=0x4b5563[c];`
    + `[1:v][c]overlay=x=${c.x - 3}:y='${c.y}+60*pow(max(0\\,1-t/0.45)\\,3)-3':eval=frame${recuadros}${nota},${encabezado(e)},${fades(e.dur)}[out]`;
  return render(nombre, ['-loop', '1', '-framerate', String(FPS), '-t', String(e.dur), '-i', archivo, ...fondo(e.dur), '-filter_complex', filtro, '-map', '[out]'], e.dur);
}

// n8n: la cámara recorre el workflow de izquierda a derecha
function lienzo() {
  const e = g.lienzo, m = medir(crudo('lienzo.png'));
  const alto = 745, ancho = Math.round(alto * CAJA.w / 760 / 2) * 2, c = { w: CAJA.w, h: 760, x: 100, y: 240 };
  const p = `min(1\\,max(0\\,(t-0.7)/${e.dur - 1.6}))`;
  const filtro = `[0:v]crop=${ancho}:${alto}:x='(${m.w - ancho})*(${p})*(${p})*(3-2*(${p}))':y=0,scale=${c.w}:${c.h}:flags=lanczos[c];`
    + `[1:v][c]overlay=${c.x}:${c.y},${marco(c)},${encabezado(e)},${fades(e.dur)}[out]`;
  return render('n8n', ['-loop', '1', '-framerate', String(FPS), '-t', String(e.dur), '-i', crudo('lienzo.png'), ...fondo(e.dur), '-filter_complex', filtro, '-map', '[out]'], e.dur);
}

// n8n: acercamiento a la rama que rescata la factura
function rescate() {
  const e = g.rescate, r = { x: 1740, y: 60, w: 1400, h: 684 }, c = encajar(r.w, r.h);
  const caja = { x: 2542, y: 440, w: 486, h: 274 };
  const filtro = `[0:v]crop=${r.w}:${r.h}:${r.x}:${r.y},scale=${c.w}:${c.h}:flags=lanczos[c];[1:v][c]overlay=${c.x}:${c.y},${marco(c)},`
    + `drawbox=x=${Math.round(c.x + (caja.x - r.x) * c.s)}:y=${Math.round(c.y + (caja.y - r.y) * c.s)}:w=${Math.round(caja.w * c.s)}:h=${Math.round(caja.h * c.s)}:color=${ACENTO}:t=5:enable='gte(t,1)',${encabezado(e)},${fades(e.dur)}[out]`;
  return render('rescate', ['-loop', '1', '-framerate', String(FPS), '-t', String(e.dur), '-i', crudo('lienzo.png'), ...fondo(e.dur), '-filter_complex', filtro, '-map', '[out]'], e.dur);
}

// ─────────── Armado: versión normal y versión para plataformas ───────────
const igual = (s) => ({ normal: s, plataformas: s });

const partes = [
  igual(placa('hook', [{ t: g.hook[0], size: 78, y: 400 }, { t: g.hook[1], size: 46, y: 530, color: ACENTO, bold: false }], 3.3)),
  igual(captura('mail', g.mail)),
  igual(captura('factura', g.factura, { h: 900 })),
  igual(captura('planilla', g.planilla, { x: 508, h: 246 })),
  igual(captura('revisar', g.revisar, { archivo: 'planilla', w: 1100, h: 246 })),
  igual(captura('drive', g.drive)),
  igual(captura('slack', g.slack)),
  igual(captura('repetida', g.repetida)),
  igual(lienzo()),
  igual(rescate()),
  igual(placa('apps', [
    { t: g.apps[0], size: 76, y: 330 },
    { t: g.apps[1], size: 44, y: 500, color: ACENTO, bold: false },
    { t: g.apps[2], size: 44, y: 575, color: ACENTO, bold: false },
  ], 4)),
  {
    // Con mail: YouTube y GitHub. Sin contacto: las plataformas prohíben compartirlo.
    normal: placa('cierre-contacto', [
      { t: g.cierre[0], size: 84, y: 230 }, { t: g.cierre[1], size: 42, y: 370, color: GRIS, bold: false },
      { t: g.cierre[2], size: 52, y: 500, color: ACENTO }, { t: CONTACTO.nombre, size: 60, y: 660 },
      { t: CONTACTO.email, size: 42, y: 750, color: GRIS, bold: false }, { t: g.cierre[3], size: 30, y: 950, color: GRIS, bold: false },
    ], 5),
    plataformas: placa('cierre-plataformas', [
      { t: g.cierre[0], size: 84, y: 260 }, { t: g.cierre[1], size: 42, y: 400, color: GRIS, bold: false },
      { t: g.cierrePlataformas, size: 52, y: 540, color: ACENTO }, { t: CONTACTO.nombre, size: 60, y: 700 },
      { t: g.cierre[3], size: 30, y: 950, color: GRIS, bold: false },
    ], 5),
  },
];

// ─────────── Unir y poner música ───────────
const TEMA = join('musica', 'fondo.mp3');
let musica = join('trabajo', 'musica.wav'), entrada = 1.5;
if (existsSync(TEMA)) {
  musica = join(tmp, 'musica-fondo.wav');
  entrada = 0.3; // el tema ya tiene su propia entrada
  ffmpeg('-t', '60', '-i', TEMA, '-af', 'loudnorm=I=-18:TP=-2:LRA=11', '-ar', '44100', musica);
} else if (!existsSync(musica)) execFileSync('node', ['musica.mjs'], { stdio: 'inherit' });

for (const [version, archivo] of [['normal', g.salida], ['plataformas', g.salidaPlataformas]]) {
  const lista = join(tmp, `lista-${version}.txt`), mudo = join(tmp, `mudo-${version}.mp4`), final = join('salida', archivo);
  writeFileSync(lista, partes.map((p) => `file '${p[version].split(/[\\/]/).pop()}'`).join('\n'));
  ffmpeg('-f', 'concat', '-safe', '0', '-i', lista, '-c', 'copy', mudo);
  const { dur } = medir(mudo);
  ffmpeg('-i', mudo, '-i', musica, '-filter_complex', `[1:a]atrim=0:${dur.toFixed(2)},afade=t=in:d=${entrada},afade=t=out:st=${(dur - 3).toFixed(2)}:d=3[a]`,
    '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', final);
  console.log(`🎬 ${final} (${dur.toFixed(1)} s)`);
}
