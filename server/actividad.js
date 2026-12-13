// Registro de actividad (auditoría): lo escribe solo el servidor y nunca frena la acción principal.
// No guardar contraseñas ni datos de alumnos en `detalle`.
const cliente = (env, deps) => {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const createClient = (deps && deps.createClient) || require('@supabase/supabase-js').createClient;
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
};

async function registrar(sb, quien, accion, detalle) {
  try { if (sb) await sb.from('actividad').insert({ usuario_id: quien.id, email: quien.email, accion, detalle: detalle || null }); } catch (e) { /* el registro no frena la acción */ }
}

// El navegador vuelve a llamar a /api/session cada vez que renueva la cookie (al cargar la app, al renovarse el token):
// el ingreso se anota una sola vez por inicio de sesión de Supabase (claim session_id, que no cambia al renovar).
// shortcut: un token sin session_id (no pasa con Supabase Auth) se anota en cada llamada.
async function ingreso(sb, quien) {
  try {
    if (sb && quien.sid) {
      const { data } = await sb.from('actividad').select('id').eq('accion', 'ingreso').eq('detalle->>sesion', quien.sid).limit(1);
      if (data && data.length) return;
    }
  } catch (e) { /* ante la duda, se anota */ }
  await registrar(sb, quien, 'ingreso', quien.sid ? { sesion: quien.sid } : null);
}

// Lo de más de 12 meses se borra al consultar. Devuelve una página de 50 (la más nueva primero) y el total,
// o todo lo que cae en el rango de fechas (`todo`, para exportar). desde/hasta: fechas ISO ya validadas.
const POR_PAGINA = 50, TOPE_EXPORTAR = 20000; // shortcut: el export corta en 20.000 filas; subir el tope si el log crece
async function listar(sb, { ahora, pagina, desde, hasta, usuario, todo }) {
  await sb.from('actividad').delete().lt('fecha', new Date(ahora - 365 * 864e5).toISOString());
  const base = () => {
    let q = sb.from('actividad').select('fecha,email,accion,detalle', { count: 'exact' }).order('fecha', { ascending: false });
    if (desde) q = q.gte('fecha', desde);
    if (hasta) q = q.lte('fecha', hasta);
    if (usuario) q = q.eq('email', usuario);
    return q;
  };
  if (!todo) {
    const r = await base().range(pagina * POR_PAGINA, pagina * POR_PAGINA + POR_PAGINA - 1);
    return r.error ? { error: r.error } : { data: r.data, total: r.count || 0, porPagina: POR_PAGINA };
  }
  const filas = [];
  for (let i = 0; i < TOPE_EXPORTAR; i += 1000) { // Supabase entrega como mucho 1000 filas por consulta
    const r = await base().range(i, i + 999);
    if (r.error) return { error: r.error };
    filas.push(...r.data);
    if (r.data.length < 1000) break;
  }
  return { data: filas, total: filas.length };
}

module.exports = { cliente, registrar, ingreso, listar };
