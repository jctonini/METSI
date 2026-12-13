// Pestaña "Usuarios" (solo administrador): altas, bajas y cambio de contraseña, usando /api/users.
(function () {
  const App = window.MetsiApp;
  const $ = (id) => document.getElementById(id);
  let me = '';

  async function api(method, body, query) {
    const res = await fetch('/api/users' + (query || ''), {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (await App.authToken()) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Error ' + res.status);
    return data;
  }
  const say = (t, bad) => { const s = $('users-status'); s.textContent = t || ''; s.style.color = bad ? 'var(--danger)' : ''; };
  const act = async (fn) => { try { say(''); await fn(); await render(); } catch (e) { say(e.message, true); } };

  const ACCION = { ingreso: 'Ingresó', salida: 'Salió', usuario_alta: 'Creó un usuario', usuario_activar: 'Reactivó un usuario', usuario_desactivar: 'Desactivó un usuario', usuario_clave: 'Cambió una contraseña', usuario_rol: 'Cambió un rol', usuario_borrar: 'Borró un usuario', exportar_csv: 'Descargó el CSV de resultados', exportar_tsv: 'Copió los resultados para Excel', sincronizar_drive: 'Sincronizó con Drive', importar_examen: 'Importó un examen', importar_respuestas: 'Importó respuestas de Examen online', cargar_fotos: 'Cargó fotos', ingreso_fallido: 'Intento de ingreso fallido' };
  const UNIDAD = { exportar_csv: ['hoja', 'hojas'], exportar_tsv: ['hoja', 'hojas'], importar_examen: ['pregunta', 'preguntas'], importar_respuestas: ['hoja', 'hojas'], cargar_fotos: ['foto', 'fotos'] };
  let pagina = 0;
  // Las fechas son días del navegador (hora local); el servidor las recibe como instantes.
  const rango = () => {
    const d = $('act-desde').value, h = $('act-hasta').value;
    return ($('act-usuario').value ? '&usuario=' + encodeURIComponent($('act-usuario').value) : '') + (d ? '&desde=' + encodeURIComponent(new Date(d + 'T00:00:00').toISOString()) : '') + (h ? '&hasta=' + encodeURIComponent(new Date(h + 'T23:59:59.999').toISOString()) : '');
  };
  const detalleDe = (f) => { const d = f.detalle || {}; if (f.accion === 'ingreso_fallido') return (d.motivo === 'desactivado' ? 'usuario desactivado' : 'email o contraseña incorrectos') + ' (lo avisa la pantalla de ingreso)'; return [d.usuario || d.id, d.rol, d.cantidad != null ? d.cantidad + ' ' + ((UNIDAD[f.accion] || ['', ''])[d.cantidad === 1 ? 0 : 1]) : ''].filter(Boolean).join(' · ').trim(); };
  async function actividad() {
    const r = await api('GET', null, '?actividad=1&pagina=' + pagina + rango());
    const tb = $('actividad-body'); tb.textContent = '';
    r.actividad.forEach((f) => {
      const tr = document.createElement('tr');
      [new Date(f.fecha).toLocaleString('es-AR'), f.email || '', ACCION[f.accion] || f.accion, detalleDe(f)].forEach((t) => { const td = document.createElement('td'); td.textContent = t; tr.appendChild(td); });
      tb.appendChild(tr);
    });
    const desde = r.total ? pagina * r.porPagina + 1 : 0, hasta = Math.min(r.total, (pagina + 1) * r.porPagina);
    $('act-pag').textContent = desde + '–' + hasta + ' de ' + r.total;
    $('act-ant').disabled = pagina === 0; $('act-sig').disabled = hasta >= r.total;
  }
  const verPagina = (n) => { pagina = Math.max(0, n); actividad().catch((e) => say(e.message, true)); };
  $('act-ant').addEventListener('click', () => verPagina(pagina - 1));
  $('act-sig').addEventListener('click', () => verPagina(pagina + 1));
  ['act-usuario', 'act-desde', 'act-hasta'].forEach((id) => $(id).addEventListener('change', () => verPagina(0)));
  $('act-csv').addEventListener('click', () => act(async () => {
    const { actividad: filas } = await api('GET', null, '?actividad=1&todo=1' + rango());
    const rows = [['Fecha', 'Usuario', 'Acción', 'Detalle'], ...filas.map((f) => [new Date(f.fecha).toLocaleString('es-AR'), f.email || '', ACCION[f.accion] || f.accion, detalleDe(f)])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + window.MetsiCsv.toDelimited(rows, ';')], { type: 'text/csv;charset=utf-8' }));
    const z = (n) => String(n).padStart(2, '0'), h = new Date(); // AAAAMMDDHHMMSS, hora del navegador
    a.download = h.getFullYear() + z(h.getMonth() + 1) + z(h.getDate()) + z(h.getHours()) + z(h.getMinutes()) + z(h.getSeconds()) + ' - metsi-actividad.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    say(filas.length + ' registros descargados.');
  }));

  async function render() {
    actividad().catch(() => {}); // (página actual) si falla, la lista de usuarios igual se muestra
    const { users, me: id } = await api('GET');
    me = id;
    const sel = $('act-usuario'), actual = sel.value; // el filtro de usuario ofrece los usuarios de hoy
    sel.length = 1;
    users.forEach((u) => { const o = document.createElement('option'); o.value = o.textContent = u.email; sel.appendChild(o); });
    sel.value = actual;
    const tb = $('users-body');
    tb.textContent = '';
    users.forEach((u) => {
      const tr = document.createElement('tr');
      const cell = (t) => { const td = document.createElement('td'); td.textContent = t; tr.appendChild(td); return td; };
      cell(u.email + (u.id === me ? ' (vos)' : ''));
      cell(u.role === 'admin' ? 'Admin' : 'Docente');
      cell(u.active ? 'Activo' : 'Desactivado');
      const td = cell('');
      const btn = (label, fn, cls) => {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = label; b.className = 'small' + (cls ? ' ' + cls : '');
        b.addEventListener('click', fn); td.appendChild(b);
      };
      btn('Contraseña', () => {
        const p = prompt('Nueva contraseña para ' + u.email + ' (mínimo 8 caracteres):');
        if (p) act(async () => { await api('PATCH', { id: u.id, password: p }); say('Contraseña cambiada.'); });
      });
      if (u.id !== me) {
        btn(u.active ? 'Desactivar' : 'Reactivar', () => act(() => api('PATCH', { id: u.id, active: !u.active })));
        btn('Borrar', () => { if (confirm('¿Borrar a ' + u.email + '? No se puede deshacer.')) act(() => api('DELETE', { id: u.id })); }, 'danger');
      }
      tb.appendChild(tr);
    });
  }

  $('user-add').addEventListener('click', () => act(async () => {
    await api('POST', { email: $('user-email').value, password: $('user-pass').value, role: $('user-role').value });
    $('user-email').value = ''; $('user-pass').value = '';
    say('Usuario creado. Pasale el email y la contraseña por un canal seguro.');
  }));

  Object.assign(App, { renderUsers: () => render().catch((e) => say(e.message, true)) });
})();
