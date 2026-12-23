// Google no respondió bien: los datos llegan igual por Slack para cargarlos a mano
//COMUN
const d = $('@controlar').first().json;
const e = $input.first().json.error;
const error = String(e?.message || e?.description || e || '').slice(0, 300);

// Si el PDF llegó a guardarse en Drive, se incluye el link
let subido = null;
try { subido = $('@drive').first().json; } catch (sinSubir) { /* todavía no se había subido */ }
const link = subido?.id && subido.name === d.nombreDrive ? `\n<https://drive.google.com/file/d/${subido.id}/view|${T.verPdf}>` : '';

return [{ json: { textoSlack: [
  `🛟 *${T.avisoRescate}*`, '',
  ficha(d),
  `📎 ${slack(d.archivo)}   ✉️ ${slack(d.remitente)}`,
  ...(d.motivo ? [`🔎 ${slack(d.motivo)}`] : []),
  '', `_Error: ${slack(error)}_${link}`,
].join('\n') } }];
