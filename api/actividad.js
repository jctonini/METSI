// POST {accion, cantidad}: la app avisa de lo que hizo el docente (exportar, importar, cargar fotos) para el registro de actividad.
// Lo informa el navegador: sirve como registro, no como prueba (a diferencia de los ingresos y los cambios de usuarios, que anota el servidor).
// Solo se guardan la acción (de una lista fija) y una cantidad: nunca nombres, registros, fotos ni títulos.
const { tokenFromRequest, verifyToken } = require('../server/auth.js');
const { apply: securityHeaders } = require('../server/headers.js');
const { cliente, registrar } = require('../server/actividad.js');

const ACCIONES = ['exportar_csv', 'exportar_tsv', 'sincronizar_drive', 'importar_examen', 'importar_respuestas', 'cargar_fotos'];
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
  const me = await verifyToken(tokenFromRequest(req), env, deps);
  if (!me) return send(res, 401, { error: 'Sesión no válida' });
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  b = b || {};
  if (!ACCIONES.includes(b.accion)) return send(res, 400, { error: 'Acción no válida' });
  const n = b.cantidad === undefined ? null : b.cantidad;
  if (n !== null && !(Number.isInteger(n) && n >= 0 && n <= 100000)) return send(res, 400, { error: 'Cantidad no válida' });
  await registrar(cliente(env, deps), me, b.accion, n === null ? null : { cantidad: n });
  return send(res, 200, { ok: true });
};
