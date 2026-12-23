const T = CONFIG.textos;
// En Slack, < > y & se escapan: nada de lo que venga en un mail o PDF puede meter links ni menciones
const slack = (t) => String(t === '' || t == null ? '—' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const monto = (n, moneda) => (typeof n === 'number' ? `${moneda} ${n.toLocaleString(CONFIG.idioma, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`.trim() : '—');
const ficha = (d) => [
  `🏢 ${slack(d.proveedor)}   🧾 ${slack(d.numero)}`,
  `📅 ${T.emitida} ${slack(d.fecha)}   ⏰ ${T.vence} ${slack(d.vencimiento)}`,
  `💰 *${slack(monto(d.total, d.moneda))}*`,
].join('\n');
