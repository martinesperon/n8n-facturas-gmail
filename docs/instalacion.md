# Instalación

Probado con n8n 3.5.8, con la respuesta de Claude simulada: la lectura con la API real todavía no se probó.

Vas a conectar cinco cuentas: Gmail, Google Sheets, Google Drive, Anthropic (Claude) y Slack. Telegram es opcional, para las alertas de error.

## 1. Google (Gmail, Sheets y Drive)

**En n8n Cloud:** en cada credencial, tocá **Sign in with Google** y listo.

**En un n8n propio** hace falta una app de Google, una sola vez:

1. En [console.cloud.google.com](https://console.cloud.google.com) creá un proyecto y habilitá **Gmail API**, **Google Sheets API** y **Google Drive API**.
2. En **Google Auth Platform → Clients**, creá un cliente de tipo **Web application**. En **Authorized redirect URIs** pegá la dirección que muestra n8n en la credencial (*OAuth Redirect URL*).
3. En n8n: **Credentials → Create**, una de cada tipo: **Gmail OAuth2**, **Google Sheets OAuth2** y **Google Drive OAuth2**. Las tres usan el mismo *Client ID* y *Client Secret*.

> Si la app de Google queda en modo *Testing*, el permiso vence cada 7 días y hay que volver a conectar las credenciales.

## 2. Anthropic (Claude)

1. En [platform.claude.com](https://platform.claude.com) creá una cuenta de API (es aparte de claude.ai), cargá crédito en **Billing** y creá una clave en **API keys**.
2. En n8n: **Credentials → Create → Anthropic** y pegá la clave en **API Key**.

**Costo:** usa Claude Haiku 5.5, que cobra USD 0,10 por millón de tokens de entrada y USD 0,50 por millón de salida ([precios](https://platform.claude.com/docs/en/about-claude/pricing)). Son alrededor de USD 1 cada 1.000 facturas de una página. Es una estimación: depende de cuánto texto tenga cada PDF.

**Privacidad:** el PDF completo se envía a la API de Anthropic para leerlo.

## 3. Planilla y carpeta

1. Creá una planilla de Google con una hoja llamada `Facturas` y pegá estos títulos en la primera fila, uno por columna:

   | Estado | Motivo | Proveedor | ID fiscal | Número | Fecha | Vencimiento | Moneda | Total | PDF | Recibida | Remitente | Huella |
   |---|---|---|---|---|---|---|---|---|---|---|---|---|

   En la versión en inglés, la hoja se llama `Invoices`:

   | Status | Notes | Supplier | Tax ID | Number | Issue date | Due date | Currency | Total | PDF | Received | Sender | Fingerprint |
   |---|---|---|---|---|---|---|---|---|---|---|---|---|

2. Creá una carpeta en Google Drive para archivar los PDF.

La columna **Huella** identifica cada archivo y sirve para detectar repetidos. Podés ocultarla, pero no la borres.

## 4. Slack

1. En [api.slack.com/apps](https://api.slack.com/apps): **Create New App → From scratch**.
2. **OAuth & Permissions → Bot Token Scopes:** `chat:write`.
3. **Install to Workspace** y copiá el *Bot User OAuth Token* (`xoxb-…`) en n8n: **Credentials → Create → Slack API → Access Token**. En **Signature Secret** va el *Signing Secret* de **Basic Information** (n8n lo pide para guardar).
4. Creá el canal `#facturas` e invitá a la app: `/invite @nombre-de-la-app`.

## 5. Subir los workflows

```bash
cp .env.example .env      # y completalo
node scripts/subir.mjs workflows/es/*.json
```

El script asigna solo las credenciales. Después revisá el workflow y activalo en n8n.

Sin scripts: importá los JSON desde n8n y reemplazá a mano los textos `PEGÁ_ACÁ_…` (`PASTE_YOUR_…` en la versión en inglés).

## 6. Probarlo

```bash
node --test pruebas/logica.test.mjs                                    # la lógica, sin cuentas
node scripts/enviar-prueba.mjs es valida repetida sin-pdf ilegible     # mails reales, con el workflow activo
```

n8n revisa el correo cada minuto. Resultado esperado:

| Prueba | Planilla | Slack |
|---|---|---|
| `valida` | Una fila **Cargada** | ✅ Factura nueva |
| `repetida` | Nada nuevo | 🔁 Ya estaba cargada |
| `sin-pdf` | Nada | 📭 Mail sin factura en PDF |
| `ilegible` | Una fila **Para revisar**, sin datos inventados | ⚠️ Factura para revisar |

## Cómo decide qué guardar

- Claude lee el PDF y copia cada dato junto con el texto exacto de donde lo sacó.
- El workflow busca ese texto en el PDF. Si no está, el dato queda vacío y la factura pasa a **Para revisar**.
- Una factura sin fecha de vencimiento también queda **Para revisar**.
- Es **repetida** si llega el mismo archivo, o si coinciden el proveedor (por nombre o ID fiscal) y el número.
- Un `$` sin aclarar se toma como la moneda del país configurado: ARS en español y USD en inglés. Las fechas como 03/04/2026 se leen día/mes en español y mes/día en inglés. Se cambia en `monedaLocal` y `ordenFecha`, en `scripts/generar-workflows.mjs`.

## Antes de usarlo con clientes reales

- **n8n tiene que estar en línea** todo el tiempo (n8n Cloud o un servidor).
- **Solo procesa mails que llegan después de activarlo.** Los anteriores hay que reenviarlos.
- **Los escaneos siempre quedan Para revisar.** Sin texto adentro del PDF no hay con qué comprobar lo que leyó la IA; su lectura aparece en el motivo como "sin confirmar".
- **Si Claude no responde** (sin crédito, por ejemplo), la factura se archiva y queda Para revisar. Para volver a leerla, borrá esa fila y reenviá el mail.
- **Si falla Google**, los datos llegan por Slack para cargarlos a mano.
- **La dirección es pública:** cualquiera que la conozca puede mandar un PDF. Revisá siempre al proveedor antes de pagar; el workflow no aprueba ni paga nada.
