/**
 * Recibe las cotizaciones de la landing y las reenvia por correo.
 *
 * Es una funcion serverless de Vercel: vive en tu propio dominio
 * (https://www.chilespacios.cl/api/cotizacion) y no depende de ningun
 * servicio de formularios. Solo usa Resend para despachar el correo.
 *
 * No tiene dependencias: usa el fetch que ya trae Node en Vercel.
 *
 * Variables de entorno (se configuran en Vercel, nunca en el codigo):
 *   RESEND_API_KEY  (obligatoria)  clave de https://resend.com
 *   MAIL_TO         (opcional)     destino; por defecto el correo de contacto
 *   MAIL_FROM       (opcional)     remitente; debe ser de un dominio verificado
 *                                  en Resend. Mientras no lo verifiques, deja
 *                                  el valor por defecto (onboarding@resend.dev).
 */

const DESTINO_POR_DEFECTO = 'contactochilespacios@gmail.com';
const REMITENTE_POR_DEFECTO = 'Chilespacios <onboarding@resend.dev>';
const LARGO_MAXIMO = 4000;

// Evita que un texto del formulario se interprete como HTML en el correo
function escapar(valor) {
  return String(valor == null ? '' : valor)
    .slice(0, LARGO_MAXIMO)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function esEmailValido(valor) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(valor || '').trim());
}

// Primer nombre, con la inicial en mayuscula: "juan pino" -> "Juan"
function primerNombre(valor) {
  const p = String(valor || '').trim().split(/\s+/)[0] || '';
  return p ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : '';
}

function enviarCorreo(apiKey, payload) {
  return fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });
}

/**
 * Responde automaticamente al cliente que acaba de cotizar.
 *
 * Si consulta por una minibodega, incluye los valores y la advertencia de
 * disponibilidad; si consulta por bodega industrial, acusa recibo sin
 * precios, porque esos se cotizan caso a caso.
 *
 * Nunca interrumpe el flujo: cualquier fallo queda en los logs de Vercel.
 */
async function responderAlCliente({ apiKey, remitente, destino, nombre, email, tipo }) {
  // El remitente de pruebas de Resend solo puede escribirle al dueno de la
  // cuenta, asi que la respuesta automatica se omite hasta que MAIL_FROM
  // apunte a un dominio verificado.
  if (/resend\.dev/i.test(remitente)) {
    console.warn('Respuesta automatica omitida: MAIL_FROM sigue en el dominio de pruebas de Resend.');
    return;
  }

  const trato = primerNombre(nombre);
  const esMinibodega = /minibodega/i.test(tipo);

  const bloqueTexto = esMinibodega
    ? [
        'Con respecto a tu consulta, te comparto los valores mensuales de nuestras minibodegas:',
        '',
        '- Minibodega de 7 m2: 2,7 UF + IVA',
        '- Minibodega de 14 m2: 4 UF + IVA',
        '- Minibodega de 28 m2: 6 UF + IVA',
        '',
        'Te recomendamos contactarnos para conocer la disponibilidad, ya que las bodegas',
        'de menor tamano tienen alta rotacion y no siempre hay unidades libres.'
      ].join('\n')
    : [
        'Con respecto a tu consulta por bodegas industriales, te contactaremos a la brevedad',
        'con una propuesta segun la superficie que necesitas. Contamos con espacios',
        'modulables de 240 a 3.000 m2, con altura de hombro de 7 metros y posibilidad de',
        'habilitar oficinas en el interior.'
      ].join('\n');

  const filasPrecio = [
    ['Minibodega de 7 m&sup2;', '2,7 UF + IVA'],
    ['Minibodega de 14 m&sup2;', '4 UF + IVA'],
    ['Minibodega de 28 m&sup2;', '6 UF + IVA']
  ];

  const bloqueHtml = esMinibodega
    ? `
      <p>Con respecto a tu consulta, te comparto los valores mensuales de nuestras minibodegas:</p>
      <table cellpadding="10" cellspacing="0" border="0" style="border-collapse:collapse;margin:16px 0">
        ${filasPrecio.map(([medida, precio], i) => `
          <tr style="background:${i % 2 ? '#ffffff' : '#f6f8f7'}">
            <td style="border:1px solid #e5e7eb;font-weight:bold">${medida}</td>
            <td style="border:1px solid #e5e7eb;white-space:nowrap">${precio}</td>
          </tr>`).join('')}
      </table>
      <p>Te recomendamos contactarnos para conocer la disponibilidad, ya que las bodegas de
      menor tama&ntilde;o tienen alta rotaci&oacute;n y no siempre hay unidades libres.</p>`
    : `
      <p>Con respecto a tu consulta por bodegas industriales, te contactaremos a la brevedad
      con una propuesta seg&uacute;n la superficie que necesitas. Contamos con espacios
      modulables de <strong>240 a 3.000 m&sup2;</strong>, con altura de hombro de 7 metros y
      posibilidad de habilitar oficinas en el interior.</p>`;

  const texto = [
    `Hola ${trato},`,
    '',
    'Muchas gracias por contactarnos a traves de chilespacios.cl.',
    '',
    bloqueTexto,
    '',
    'Quedamos atentos por si necesitas mas informacion, coordinar una visita o reservar',
    'tu espacio.',
    '',
    'Te dejamos el numero de Maite, encargada de ventas: +56 9 3186 0091',
    '',
    'Saludos cordiales,',
    'Chilespacios - Bodegas y Logistica',
    'Av. Balmaceda 6555, Valdivia',
    'https://www.chilespacios.cl'
  ].join('\n');

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;color:#1f2937;max-width:600px;line-height:1.6">
      <p>Hola ${escapar(trato)},</p>
      <p>Muchas gracias por contactarnos a trav&eacute;s de
        <a href="https://www.chilespacios.cl" style="color:#16803C">chilespacios.cl</a>.</p>
      ${bloqueHtml}
      <p>Quedamos atentos por si necesitas m&aacute;s informaci&oacute;n, coordinar una visita
      o reservar tu espacio.</p>
      <p>Te dejamos el n&uacute;mero de <strong>Maite</strong>, encargada de ventas:
        <a href="tel:+56931860091" style="color:#16803C;font-weight:bold">+56 9 3186 0091</a></p>
      <p style="margin-top:24px">Saludos cordiales,</p>
      <p style="margin:0;font-weight:bold;color:#16803C">Chilespacios &mdash; Bodegas y Log&iacute;stica</p>
      <p style="margin:4px 0 0;font-size:13px;color:#6b7280">
        Av. Balmaceda 6555, Valdivia<br>
        <a href="https://www.chilespacios.cl" style="color:#6b7280">www.chilespacios.cl</a>
      </p>
    </div>`;

  try {
    const r = await enviarCorreo(apiKey, {
      from: remitente,
      to: [email],
      reply_to: destino,        // si el cliente responde, le llega a ventas
      subject: esMinibodega
        ? 'Chilespacios: valores y disponibilidad de minibodegas'
        : 'Chilespacios: recibimos tu solicitud',
      html: html,
      text: texto
    });
    if (!r.ok) {
      const detalle = await r.text().catch(() => '');
      console.error('Respuesta automatica no enviada:', r.status, detalle);
    }
  } catch (err) {
    console.error('Respuesta automatica fallo:', err && err.message);
  }
}

module.exports = async function handler(req, res) {
  // Diagnostico: un GET informa si el envio esta configurado, sin revelar
  // la clave ni ningun dato. Sirve para saber por que no sale un correo.
  if (req.method === 'GET') {
    const hayClave = Boolean(process.env.RESEND_API_KEY);
    const remitenteActual = process.env.MAIL_FROM || REMITENTE_POR_DEFECTO;
    const dominioPropio = !/resend\.dev/i.test(remitenteActual);
    return res.status(200).json({
      servicio: 'cotizacion',
      avisoAVentas: hayClave,                   // requiere RESEND_API_KEY
      respuestaAutomatica: hayClave && dominioPropio, // requiere ademas MAIL_FROM
      remitenteEsDeDominioPropio: dominioPropio
    });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Metodo no permitido.' });
  }

  // Vercel entrega el cuerpo ya interpretado cuando viene como JSON,
  // pero se contempla el caso de que llegue como texto.
  let datos = req.body;
  if (typeof datos === 'string') {
    try {
      datos = JSON.parse(datos);
    } catch (err) {
      return res.status(400).json({ error: 'No pudimos leer los datos del formulario.' });
    }
  }
  if (!datos || typeof datos !== 'object') {
    return res.status(400).json({ error: 'No pudimos leer los datos del formulario.' });
  }

  // Campo trampa: si viene lleno, es un robot. Se responde bien a proposito,
  // para que no note que fue descartado, pero no se envia ningun correo.
  if (String(datos._honey || '').trim() !== '') {
    return res.status(200).json({ success: true });
  }

  const nombre = String(datos.nombre || '').trim();
  const email = String(datos.email || '').trim();
  const telefono = String(datos.telefono || '').trim();
  const tipo = String(datos.tipo || '').trim();
  const mensaje = String(datos.mensaje || '').trim();

  if (!nombre || !email || !telefono) {
    return res.status(400).json({ error: 'Faltan datos obligatorios.' });
  }
  if (!esEmailValido(email)) {
    return res.status(400).json({ error: 'El email no es valido.' });
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    // Falta configurar la clave en Vercel. Se registra en los logs del
    // servidor, pero al visitante no se le cuenta el detalle interno.
    console.error('Falta la variable de entorno RESEND_API_KEY');
    return res.status(500).json({ error: 'El envio no esta configurado.' });
  }

  const destino = process.env.MAIL_TO || DESTINO_POR_DEFECTO;
  const remitente = process.env.MAIL_FROM || REMITENTE_POR_DEFECTO;
  const asunto = `Cotizacion ${tipo || 'espacio'} - ${nombre}`;

  const filas = [
    ['Nombre', nombre],
    ['Email', email],
    ['Telefono', telefono],
    ['Espacio de interes', tipo || '(no indicado)'],
    ['Mensaje', mensaje || '(sin mensaje)']
  ];

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;color:#1f2937;max-width:600px">
      <h2 style="color:#16803C;margin:0 0 4px">Nueva cotizacion desde la web</h2>
      <p style="margin:0 0 16px;color:#6b7280;font-size:14px">chilespacios.cl</p>
      <table cellpadding="10" cellspacing="0" border="0" style="border-collapse:collapse;width:100%">
        ${filas.map(([etiqueta, valor], i) => `
          <tr style="background:${i % 2 ? '#ffffff' : '#f6f8f7'}">
            <td style="border:1px solid #e5e7eb;font-weight:bold;width:38%">${escapar(etiqueta)}</td>
            <td style="border:1px solid #e5e7eb">${escapar(valor).replace(/\n/g, '<br>')}</td>
          </tr>`).join('')}
      </table>
      <p style="margin-top:16px;font-size:13px;color:#6b7280">
        Responde a este correo y la respuesta le llegara directamente a ${escapar(nombre)}.
      </p>
    </div>`;

  const texto = filas.map(([etiqueta, valor]) => `${etiqueta}: ${valor}`).join('\n');

  try {
    const respuesta = await enviarCorreo(apiKey, {
      from: remitente,
      to: [destino],
      reply_to: email,          // responder el correo le escribe al cliente
      subject: asunto,
      html: html,
      text: texto
    });

    if (!respuesta.ok) {
      const detalle = await respuesta.text().catch(() => '');
      console.error('Resend respondio', respuesta.status, detalle);
      return res.status(502).json({ error: 'No pudimos enviar el correo en este momento.' });
    }
  } catch (err) {
    console.error('Fallo al contactar Resend:', err && err.message);
    return res.status(502).json({ error: 'No pudimos enviar el correo en este momento.' });
  }

  // Respuesta automatica al cliente. Va despues del aviso a ventas y en su
  // propio try: si falla, la cotizacion igual se dio por recibida, porque lo
  // critico es que el aviso llegue a ventas.
  await responderAlCliente({ apiKey, remitente, destino, nombre, email, tipo });

  return res.status(200).json({ success: true });
};
