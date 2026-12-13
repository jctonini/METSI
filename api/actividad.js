// POST {accion, cantidad}: la app avisa de lo que hizo el docente (exportar, importar, cargar fotos) para el registro de actividad.
// Lo informa el navegador: sirve como registro, no como prueba (a diferencia de los ingresos y los cambios de usuarios, que anota el servidor).
// Solo se guardan la acción (de una lista fija) y una cantidad: nunca nombres, registros, fotos ni títulos.
// Excepción: «ingreso_fallido» lo avisa la pantalla de ingreso, sin sesión (nadie ingresó todavía). No hay forma de comprobar que sea cierto,
// así que se limita (30 cada 10 minutos en total, para que nadie llene el registro), solo se acepta un email con forma de email
// (para no guardar una contraseña escrita por error en ese campo) y vale como pista, no como prueba.
const { tokenFromRequest, verifyToken } = require('../server/auth.js');
const { apply: securityHeaders } = require('../server/headers.js');
const { cliente, registrar } = require('../server/actividad.js');

const ACCIONES = ['exportar_csv', 'exportar_tsv', 'sincronizar_drive', 'importar_examen', 'importar_respuestas', 'cargar_fotos'];
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,120}\.[^\s@]{2,}$/, MOTIVOS = ['incorrecto', 'desactivado'];
const MAX_FALLIDOS = 30, VENTANA_MS = 10 * 60 * 1000;
const send = (res, code, obj) => {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
};

module.exports = async (req, res, deps) => {
  const env = (deps && deps.env) || process.env;
  securityHeaders(res, env);
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(res, 405, { error: 'Método no permitido' }); }
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  b = b || {};
  if (b.accion === 'ingreso_fallido') {
    const email = String(b.email || '').trim().toLowerCase();
    if (!EMAIL.test(email) || email.length > 160 || !MOTIVOS.includes(b.motivo)) return send(res, 400, { error: 'Datos no válidos' });
    const sb = cliente(env, deps);
    try {
      const desde = new Date((deps && deps.ahora ? deps.ahora() : Date.now()) - VENTANA_MS).toISOString();
      const { data } = await sb.from('actividad').select('id').eq('accion', 'ingreso_fallido').gte('fecha', desde).limit(MAX_FALLIDOS);
      if (data && data.length < MAX_FALLIDOS) await registrar(sb, { id: null, email }, 'ingreso_fallido', { motivo: b.motivo });
    } catch (e) { /* el registro no frena nada */ }
    return send(res, 200, { ok: true }); // siempre igual, haya o no registro
  }
  const me = await verifyToken(tokenFromRequest(req), env, deps);
  if (!me) return send(res, 401, { error: 'Sesión no válida' });
  if (!ACCIONES.includes(b.accion)) return send(res, 400, { error: 'Acción no válida' });
  const n = b.cantidad === undefined ? null : b.cantidad;
  if (n !== null && !(Number.isInteger(n) && n >= 0 && n <= 100000)) return send(res, 400, { error: 'Cantidad no válida' });
  await registrar(cliente(env, deps), me, b.accion, n === null ? null : { cantidad: n });
  return send(res, 200, { ok: true });
};
