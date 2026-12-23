// Sube workflows (archivos JSON) a n8n usando su API.
//
// Uso (desde la raíz del proyecto):
//   node scripts/subir.mjs workflows/es/*.json
//   node scripts/subir.mjs --actualizar workflows/es/workflow-facturas-gmail.json
//
// - Lee la configuración del archivo .env
// - Reemplaza los marcadores PEGÁ_ACÁ_… (o PASTE_YOUR_… en inglés) por los datos del .env
// - Configura el Error workflow que indica "meta.errorWorkflowName" en el JSON
// - A cada nodo sin credencial le asigna la credencial de su tipo que ya tengas
//   en n8n (Gmail, Anthropic, Google Drive, Google Sheets, Slack, Telegram)
// - Si ya existe un workflow con el mismo nombre:
//     sin --actualizar → no lo toca
//     con --actualizar → lo reemplaza, conservando las credenciales que
//                        ya tenía elegidas en n8n
// - El workflow de alertas de error, si ya existe, no se toca nunca: puede estar
//   compartido con otros proyectos

import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const archivoEnv = join(raiz, '.env');
if (existsSync(archivoEnv)) process.loadEnvFile(archivoEnv);

const URL_N8N = (process.env.N8N_URL || 'http://localhost:5678').replace(/\/$/, '');
const API_KEY = process.env.N8N_API_KEY;

const E = process.env;
const MARCADORES = {
  'PEGÁ_ACÁ_TU_MAIL_DE_FACTURAS': ['FACTURAS_EMAIL', E.FACTURAS_EMAIL],
  'PEGÁ_ACÁ_EL_ID_DE_TU_PLANILLA': ['GOOGLE_SHEET_ID', E.GOOGLE_SHEET_ID],
  'PEGÁ_ACÁ_EL_ID_DE_TU_CARPETA': ['DRIVE_FOLDER_ID', E.DRIVE_FOLDER_ID],
  'PEGÁ_ACÁ_TU_CANAL_DE_SLACK': ['SLACK_CHANNEL', E.SLACK_CHANNEL],
  'PEGÁ_ACÁ_TU_CHAT_ID': ['TELEGRAM_CHAT_ID', E.TELEGRAM_CHAT_ID],
  PASTE_YOUR_INVOICES_EMAIL_HERE: ['INVOICES_EMAIL', E.INVOICES_EMAIL],
  PASTE_YOUR_SPREADSHEET_ID_HERE: ['GOOGLE_SHEET_ID', E.GOOGLE_SHEET_ID],
  PASTE_YOUR_FOLDER_ID_HERE: ['DRIVE_FOLDER_ID', E.DRIVE_FOLDER_ID],
  PASTE_YOUR_SLACK_CHANNEL_HERE: ['SLACK_CHANNEL', E.SLACK_CHANNEL],
  PASTE_YOUR_CHAT_ID_HERE: ['TELEGRAM_CHAT_ID', E.TELEGRAM_CHAT_ID],
};

// Qué tipo de credencial usa cada tipo de nodo
const CREDENCIAL_POR_NODO = {
  'n8n-nodes-base.telegram': 'telegramApi',
  'n8n-nodes-base.gmail': 'gmailOAuth2',
  'n8n-nodes-base.gmailTrigger': 'gmailOAuth2',
  'n8n-nodes-base.googleDrive': 'googleDriveOAuth2Api',
  'n8n-nodes-base.googleSheets': 'googleSheetsOAuth2Api',
  'n8n-nodes-base.slack': 'slackApi',
};
const tipoDeCredencial = (nodo) => (nodo.type === 'n8n-nodes-base.httpRequest'
  ? nodo.parameters?.nodeCredentialType
  : CREDENCIAL_POR_NODO[nodo.type]);

// Campos de "settings" que acepta la API pública de n8n
const SETTINGS_PERMITIDOS = [
  'executionOrder', 'timezone', 'errorWorkflow', 'saveManualExecutions',
  'saveExecutionProgress', 'saveDataErrorExecution', 'saveDataSuccessExecution',
  'executionTimeout', 'callerPolicy',
];

const args = process.argv.slice(2);
const actualizar = args.includes('--actualizar');
const archivos = args.filter((a) => !a.startsWith('--'));

function salir(msg) {
  console.error('✖ ' + msg);
  process.exit(1);
}

if (!API_KEY) salir('Falta N8N_API_KEY en el archivo .env (n8n → Settings → n8n API).');
if (archivos.length === 0) salir('Indicá al menos un archivo JSON. Ej: node scripts/subir.mjs workflows/es/*.json');

async function api(metodo, ruta, cuerpo) {
  const res = await fetch(URL_N8N + '/api/v1' + ruta, {
    method: metodo,
    headers: { 'X-N8N-API-KEY': API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  }).catch((e) => salir(`No se pudo conectar con ${URL_N8N} (${e.cause?.code || e.message}). ¿Está abierto Docker Desktop y levantado n8n?`));
  const texto = await res.text();
  if (!res.ok) {
    if (res.status === 401) salir('La API key no es válida (401). Revisá N8N_API_KEY en .env.');
    salir(`${metodo} ${ruta} → ${res.status}: ${texto.slice(0, 500)}`);
  }
  return texto ? JSON.parse(texto) : {};
}

async function listarTodo(ruta) {
  const todos = [];
  let cursor;
  do {
    const r = await api('GET', `${ruta}?limit=250${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`);
    todos.push(...r.data);
    cursor = r.nextCursor;
  } while (cursor);
  return todos;
}

function leerWorkflow(ruta) {
  let texto = readFileSync(resolve(ruta), 'utf8');
  for (const [marcador, [variable, valor]] of Object.entries(MARCADORES)) {
    if (!texto.includes(marcador)) continue;
    if (!valor) console.warn(`  ⚠ ${ruta} usa ${marcador} pero falta ${variable} en .env`);
    else texto = texto.split(marcador).join(valor);
  }
  const wf = JSON.parse(texto);
  const settings = Object.fromEntries(
    Object.entries(wf.settings || {}).filter(([k]) => SETTINGS_PERMITIDOS.includes(k)),
  );
  return {
    cuerpo: { name: wf.name, nodes: wf.nodes, connections: wf.connections, settings },
    nombreAlertas: wf.meta?.errorWorkflowName,
    esAlertas: wf.nodes.some((n) => n.type === 'n8n-nodes-base.errorTrigger'),
  };
}

const vacio = (rl) => !rl || rl.value === '' || rl.value == null;

// Al actualizar: conserva las credenciales y selecciones hechas en n8n
function conservarDeLaVersionAnterior(nuevo, anterior) {
  const porNombre = new Map(anterior.nodes.map((n) => [n.name, n]));
  let credenciales = 0;
  for (const nodo of nuevo.nodes) {
    const viejo = porNombre.get(nodo.name);
    if (!viejo || viejo.type !== nodo.type) continue;
    if (viejo.credentials && !nodo.credentials) {
      nodo.credentials = viejo.credentials;
      credenciales++;
    }
    for (const [param, valor] of Object.entries(nodo.parameters || {})) {
      const previo = viejo.parameters?.[param];
      if (valor?.__rl && vacio(valor) && previo?.__rl && !vacio(previo)) nodo.parameters[param] = previo;
    }
  }
  return credenciales;
}

// A cada nodo sin credencial le asigna la primera credencial de su tipo que haya en n8n
function asignarCredenciales(nuevo, credenciales) {
  const porTipo = new Map();
  for (const c of credenciales) if (!porTipo.has(c.type)) porTipo.set(c.type, { id: c.id, name: c.name });
  let asignadas = 0;
  const faltan = new Set();
  for (const nodo of nuevo.nodes) {
    const tipo = tipoDeCredencial(nodo);
    if (!tipo || nodo.credentials?.[tipo]) continue;
    if (porTipo.has(tipo)) {
      nodo.credentials = { ...(nodo.credentials || {}), [tipo]: porTipo.get(tipo) };
      asignadas++;
    } else faltan.add(tipo);
  }
  return { asignadas, faltan: [...faltan] };
}

const existentes = await listarTodo('/workflows');
const credenciales = await listarTodo('/credentials');
const porNombre = new Map(existentes.map((w) => [w.name, w]));

// Primero los workflows de alertas, así los demás pueden apuntar a ellos
const pendientes = archivos
  .map((ruta) => ({ ruta, ...leerWorkflow(ruta) }))
  .sort((a, b) => b.esAlertas - a.esAlertas);

for (const { ruta, cuerpo, nombreAlertas, esAlertas } of pendientes) {
  if (nombreAlertas) {
    const alertas = porNombre.get(nombreAlertas);
    if (alertas) cuerpo.settings.errorWorkflow = alertas.id;
    else console.warn(`  ⚠ No existe el workflow "${nombreAlertas}": subilo para tener alertas de error.`);
  }

  const previo = porNombre.get(cuerpo.name);
  if (previo && esAlertas) {
    console.log(`• "${cuerpo.name}" ya existe: no lo toco (puede estar compartido con otros proyectos).`);
    continue;
  }
  if (previo && !actualizar) {
    console.log(`• "${cuerpo.name}" ya existe: no lo toco (usá --actualizar para reemplazarlo).`);
    continue;
  }

  const notasDeCambio = [];
  if (previo) {
    const completo = await api('GET', `/workflows/${previo.id}`);
    notasDeCambio.push(`${conservarDeLaVersionAnterior(cuerpo, completo)} credenciales conservadas`);
  }
  const { asignadas, faltan } = asignarCredenciales(cuerpo, credenciales);
  if (asignadas) notasDeCambio.push(`${asignadas} credenciales asignadas automáticamente`);

  const resultado = previo
    ? await api('PUT', `/workflows/${previo.id}`, cuerpo)
    : await api('POST', '/workflows', cuerpo);
  console.log(`✔ ${previo ? 'Actualizado' : 'Creado'} "${cuerpo.name}"  ← ${ruta}`);
  if (notasDeCambio.length) console.log(`  ↳ ${notasDeCambio.join(', ')}`);
  if (cuerpo.settings.errorWorkflow) console.log(`  ↳ Error workflow: ${nombreAlertas}`);
  if (faltan.length) console.log(`  ⚠ Falta crear en n8n una credencial de tipo: ${faltan.join(', ')}`);
  console.log(`  ↳ ${URL_N8N}/workflow/${resultado.id}`);

  porNombre.set(resultado.name, resultado);
  existentes.push(resultado);
}
