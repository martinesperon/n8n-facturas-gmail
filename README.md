# 🧾 Facturas desde Gmail

**Usa IA para leer las facturas en PDF que llegan por mail, las carga en una planilla, las archiva en Drive y avisa al equipo por Slack.**

Automatización hecha con **n8n**, **Gmail**, **Claude (IA)**, **Google Sheets**, **Google Drive** y **Slack** para estudios, comercios y cualquier negocio que reciba facturas de proveedores.

![Demo: del mail a la planilla, Drive y Slack](docs/capturas/demo.gif)

▶️ **[Ver el video de 50 segundos](https://youtu.be/Ej2L9baOl1Q)** · [English version](https://youtu.be/DHAvhAlAD1k)

> **Estado de la demo:** La lectura con IA está integrada en los workflows. En las pruebas, la respuesta de la IA fue simulada.

---

## El problema

- Alguien abre cada mail, descarga el PDF y **copia los datos a mano**.
- Las facturas quedan **perdidas en la bandeja de entrada** y se pagan tarde.
- A veces la misma factura llega dos veces y **se carga dos veces**.

## La solución

| Dónde | Qué pasa |
|---|---|
| **Gmail** | Llega un mail con una o varias facturas en PDF. |
| **Google Sheets** | Aparece una fila con proveedor, número, fecha, vencimiento y total. |
| **Google Drive** | El PDF queda archivado con un nombre ordenado: `2026-12-15 - Proveedor - Número.pdf`. |
| **Slack** | El equipo recibe el resumen con el link al PDF. |

## Cómo funciona

```mermaid
flowchart LR
  A["✉️ Mail con PDF"] --> B["🤖 Claude lee<br/>la factura"]
  B --> C["🔎 Cada dato se compara<br/>con el texto del PDF"]
  C --> D{"¿Ya estaba<br/>cargada?"}
  D -- "No" --> E["📁 PDF a Drive<br/>📊 Datos a Sheets"]
  D -- "Sí" --> F["🔁 No se duplica"]
  E --> G["💬 Aviso por Slack"]
  F --> G
  A -. "Sin PDF" .-> G
  E -. "Google falla" .-> H["🛟 Los datos llegan<br/>igual por Slack"]
```

## Detalles que hacen la diferencia

- **Lectura con IA:** Claude recibe el PDF y extrae proveedor, número, fecha, vencimiento, moneda y total.
- **No inventa datos:** lo que lee la IA se compara con el texto del PDF. Si algo no figura, queda vacío y la factura se marca **Para revisar**.
- **Pensado para distintos diseños:** no usa una plantilla por proveedor.
- **Sin duplicados:** reconoce el mismo archivo y también el mismo número del mismo proveedor.
- **Ninguna factura se pierde:** si Google falla, los datos llegan por Slack para cargarlos a mano.
- **Seguro:** lo que viene en un mail o PDF se trata siempre como texto, nunca como fórmula, link ni instrucción.

## Qué se puede adaptar

Los datos que se extraen, la moneda, las columnas y los avisos. También se puede conectar a Outlook, Telegram o un sistema contable con API.

## Tecnologías

**n8n** · Claude API · Gmail API · Google Sheets API · Google Drive API · Slack API · Telegram Bot API · JavaScript · Docker

## Contenido

| Carpeta | Qué hay |
|---|---|
| `workflows/es` · `workflows/en` | Workflows para importar en n8n, en español e inglés |
| `scripts/` | Generador de los workflows, subida a n8n y envío de mails de prueba |
| `ejemplos/` | Facturas ficticias en PDF |
| `pruebas/` | Pruebas automáticas de la lógica |
| `docs/instalacion.md` | Cómo instalarlo paso a paso |
| `video/` | Scripts que editan el video de la demo y generan la música |

---

## ¿Querés algo así para tu negocio?

Armo automatizaciones a medida: conecto las herramientas que ya usás para que las tareas repetitivas se hagan solas.

- 💼 **Workana:** [workana.com/freelancer/martin-esperon](https://www.workana.com/freelancer/009aa7d8aa1149875d57fd5fcace7550)
- 🟢 **Fiverr:** [fiverr.com/martinesperon](https://www.fiverr.com/martinesperon)
- ✨ **Contra:** [contra.com/martin_esperon](https://contra.com/martin_esperon_9c2u0b93)
- 🇪🇸 **Malt:** [malt.com/profile/martinesperon](https://www.malt.com/profile/martinesperon)
- 🔗 **LinkedIn:** [linkedin.com/in/martín-esperon](https://www.linkedin.com/in/mart%C3%ADn-esperon-302377259/)
- ✉️ **Mail:** [martin.esperon133@gmail.com](mailto:martin.esperon133@gmail.com)

---

## 🇬🇧 In English

**Uses AI to read the PDF invoices that arrive by email, adds them to a spreadsheet, archives them in Google Drive and notifies the team on Slack.** Claude extracts the supplier, number, dates, currency and total, and every detail is checked against the text of the PDF: anything that cannot be verified is left empty and marked **Needs review**. Repeated invoices are detected and not added twice. Import the workflows from `workflows/en`. [Watch the 50-second demo](https://youtu.be/DHAvhAlAD1k).

> **Demo status:** AI reading is built into the workflows. In the tests, the AI response was simulated.

**Want something like this for your business?** Reach me on [Fiverr](https://www.fiverr.com/martinesperon), [Contra](https://contra.com/martin_esperon_9c2u0b93) or [Malt](https://www.malt.com/profile/martinesperon).
