// Prepara el pedido a Claude: el PDF, las instrucciones y el formato exacto de la respuesta
const item = $input.first();
const pdf = await this.helpers.getBinaryDataBuffer(0, 'data');

const texto = { type: ['string', 'null'] };
const campos = {
  es_factura: { type: 'boolean' },
  cantidad_facturas: { type: 'integer' },
  proveedor: texto,
  id_fiscal: texto,
  numero: texto,
  fecha: texto,
  fecha_literal: texto,
  vencimiento: texto,
  vencimiento_literal: texto,
  moneda: texto,
  moneda_literal: texto,
  total: { type: ['number', 'null'] },
  total_literal: texto,
};

return [{
  json: {
    ...item.json,
    payload: {
      model: CONFIG.modelo,
      max_tokens: 4000,
      system: CONFIG.instrucciones,
      messages: [{ role: 'user', content: [
        { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdf.toString('base64') } },
        { type: 'text', text: CONFIG.pedido },
      ] }],
      output_config: {
        effort: 'low',
        format: { type: 'json_schema', schema: { type: 'object', properties: campos, required: Object.keys(campos), additionalProperties: false } },
      },
    },
  },
  binary: item.binary,
}];
