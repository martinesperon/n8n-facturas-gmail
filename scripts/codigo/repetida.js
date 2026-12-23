// Compara la factura con las que ya están en la planilla
const T = CONFIG.textos;
const C = CONFIG.columnas;
const datos = $('@controlar').first().json;
const filas = $input.all().map((i) => i.json).filter((f) => f[C.huella]);

const simple = (s) => String(s ?? '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
const digitos = (s) => String(s ?? '').replace(/\D/g, '');
const mismoProveedor = (f) => (datos.idFiscal && digitos(f[C.idFiscal]) === digitos(datos.idFiscal))
  || (datos.proveedor && simple(f[C.proveedor]) === simple(datos.proveedor));

const anterior = filas.find((f) => f[C.huella] === datos.huella)
  || (datos.numero && filas.find((f) => mismoProveedor(f) && simple(f[C.numero]) === simple(datos.numero)));

// Mismo proveedor y mismos dígitos, pero otra letra o formato: se guarda y se pide mirarla
const parecida = !anterior && datos.numero && filas.find((f) => mismoProveedor(f) && digitos(f[C.numero]) === digitos(datos.numero));
if (parecida) {
  datos.revisar = true;
  datos.estado = T.revisar;
  datos.motivo = [datos.motivo, `${T.parecida} ${parecida[C.numero]}`].filter(Boolean).join('. ');
}

return [{
  json: {
    ...datos,
    repetida: Boolean(anterior),
    pdfAnterior: anterior?.[C.pdf] || '',
    estadoAnterior: anterior?.[C.estado] || '',
    totalAnterior: anterior?.[C.total] ?? '',
  },
  binary: $('@pedido').first().binary,
}];
