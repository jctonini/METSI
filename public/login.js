// Pantalla de ingreso: inicia sesión en Supabase y deja el token en la cookie `metsi-at`,
// que las funciones de Vercel validan antes de servir la app.
(function () {
  const $ = (id) => document.getElementById(id);
  const msg = (t) => { $('msg').textContent = t || ''; };
  // Solo se vuelve a rutas internas (evita redirecciones a otros sitios).
  const next = (() => {
    const n = new URLSearchParams(location.search).get('next') || '/';
    return /^\/(?![\/\\])/.test(n) ? n : '/';
  })();

  // La cookie la crea el servidor (HttpOnly). Si /api/session no responde, se usa el método anterior para no dejar a nadie afuera.
  async function setCookie(session) {
    try {
      const r = await fetch('/api/session', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ access_token: session.access_token }) });
      if (r.ok) return;
    } catch (e) { /* se usa el respaldo */ }
    const age = Math.max(60, Math.floor(session.expires_at - Date.now() / 1000));
    document.cookie = 'metsi-at=' + session.access_token + '; Path=/; Max-Age=' + age + '; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
  }

  // Ojito: muestra u oculta la contraseña. Al enviar el formulario vuelve a quedar oculta.
  const mostrar = (ver) => {
    $('password').type = ver ? 'text' : 'password';
    $('ver').setAttribute('aria-pressed', String(ver));
    const t = ver ? 'Ocultar la contraseña' : 'Mostrar la contraseña';
    $('ver').setAttribute('aria-label', t); $('ver').title = t;
    $('ojo-abierto').hidden = ver; $('ojo-tachado').hidden = !ver;
  };
  $('ver').addEventListener('click', () => mostrar($('password').type === 'password'));

  async function start() {
    const cfg = await (await fetch('/api/config', { cache: 'no-store' })).json();
    if (!cfg.url || !cfg.anonKey) throw new Error('El servidor no tiene configurado Supabase.');
    const sb = window.supabase.createClient(cfg.url, cfg.anonKey);
    // Si ya había una sesión en este navegador, se renueva y se entra sin pedir la contraseña.
    const { data } = await sb.auth.getSession();
    if (data.session) { await setCookie(data.session); location.replace(next); return; }
    $('go').disabled = false; $('go').textContent = 'Ingresar';
    $('login').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      msg(''); $('go').disabled = true; mostrar(false);
      const { data: d, error } = await sb.auth.signInWithPassword({ email: $('email').value.trim(), password: $('password').value });
      if (error || !d.session) {
        const desactivado = !!error && /banned/i.test(error.message);
        // Avisa al servidor para el registro de actividad (la pantalla no tiene sesión: es solo una pista). Nunca se manda la contraseña.
        fetch('/api/actividad', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'ingreso_fallido', email: $('email').value, motivo: desactivado ? 'desactivado' : 'incorrecto' }) }).catch(() => {});
        msg(error && /banned/i.test(error.message) ? 'Este usuario está desactivado.' : 'Email o contraseña incorrectos.');
        $('go').disabled = false;
        return;
      }
      await setCookie(d.session);
      location.replace(next);
    });
  }
  start().catch((e) => { msg(e.message || 'No se pudo cargar el ingreso.'); });
})();
