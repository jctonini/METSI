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

// Lo de más de 12 meses se borra al consultar; devuelve las últimas 200.
async function ultimas(sb, ahora) {
  await sb.from('actividad').delete().lt('fecha', new Date(ahora - 365 * 864e5).toISOString());
  return sb.from('actividad').select('fecha,email,accion,detalle').order('fecha', { ascending: false }).limit(200);
}

module.exports = { cliente, registrar, ingreso, ultimas };
