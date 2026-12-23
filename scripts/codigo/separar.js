// Arma un ítem por cada PDF adjunto. Un mail sin PDF también sigue, para poder avisar.
const ZONA = CONFIG.zona;
const salida = [];

// Gmail entrega primero lo más nuevo: se ordena para cargar las facturas como llegaron
const mails = $input.all().sort((a, b) => new Date(a.json.date || 0) - new Date(b.json.date || 0));

for (const mail of mails) {
  const m = mail.json;
  const datosDelMail = {
    remitente: m.from?.value?.[0]?.address || m.from?.text || '',
    asunto: m.subject || '',
    // sv-SE da el formato 2026-12-23 10:30
    recibida: new Date(m.date || Date.now()).toLocaleString('sv-SE', { timeZone: ZONA }).slice(0, 16),
  };
  const pdfs = Object.values(mail.binary || {}).filter((a) => a.mimeType === 'application/pdf' || /\.pdf$/i.test(a.fileName || ''));

  if (!pdfs.length) salida.push({ json: { ...datosDelMail, tienePdf: false } });
  for (const pdf of pdfs) {
    salida.push({ json: { ...datosDelMail, tienePdf: true, archivo: pdf.fileName || 'factura.pdf' }, binary: { data: pdf } });
  }
}
return salida;
