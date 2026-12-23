// Arma el aviso de Slack según cómo terminó cada mail
//COMUN
const entrada = $input.first().json;
let texto;

if (entrada.tienePdf === false) {
  texto = `📭 *${T.avisoSinPdf}*\n\n✉️ ${slack(entrada.remitente)}\n📝 ${slack(entrada.asunto)}`;
} else if (entrada.repetida) {
  const cambio = typeof entrada.total === 'number' && typeof entrada.totalAnterior === 'number' && entrada.total !== entrada.totalAnterior;
  texto = [
    `🔁 *${T.avisoRepetida}*`, '',
    entrada.proveedor || entrada.numero ? ficha(entrada) : `📎 ${slack(entrada.archivo)}`,
    ...(cambio ? [`⚠️ ${T.otroTotal}: ${slack(monto(entrada.totalAnterior, entrada.moneda))}`] : []),
    `✉️ ${slack(entrada.remitente)}`,
    ...(/^https:\/\//.test(entrada.pdfAnterior) ? ['', `<${entrada.pdfAnterior}|${T.verAnterior}>`] : []),
  ].join('\n');
} else {
  const d = $('@repetida').first().json;
  const pdf = `https://drive.google.com/file/d/${$('@drive').first().json.id}/view`;
  texto = [
    d.revisar ? `⚠️ *${T.avisoRevisar}*` : `✅ *${T.avisoNueva}*`, '',
    ficha(d),
    ...(d.revisar ? ['', `🔎 ${slack(d.motivo)}`] : []),
    '', `<${pdf}|${T.verPdf}>  ·  <https://docs.google.com/spreadsheets/d/${CONFIG.planilla}/edit|${T.verPlanilla}>`,
  ].join('\n');
}
return [{ json: { textoSlack: texto } }];
