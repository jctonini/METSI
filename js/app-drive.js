// Pestaña «Drive»: sesión de Google, sincronización con reintentos y exámenes guardados en Drive.
(function () {
  const App = window.MetsiApp;
  const { toDelimited } = MetsiCsv;
  const { mergeStates } = MetsiMerge;
  const { $, state, replaceState, memory, Photos, save, loadSettings, saveSettings, clientId, escapeHtml, defaults, fixCfg } = App;

  // ---------- Drive ----------
  let gisPromise = null, syncing = false, autoTimer = null;
  let syncError = null, retryTimer = null, retryAt = 0, retryCount = 0; // fallo de la última sincronización y reintento automático
  const RETRY_DELAYS = [15000, 30000, 60000, 120000, 300000]; // espera entre reintentos automáticos (el último se repite)

  function loadGis() {
    if (!gisPromise) {
      gisPromise = new Promise((res, rej) => {
        if (window.google && google.accounts && google.accounts.oauth2) return res();
        const sc = document.createElement('script');
        sc.src = 'https://accounts.google.com/gsi/client';
        sc.onload = res;
        sc.onerror = () => { gisPromise = null; rej(new Error('No se pudo cargar el acceso de Google. Revisá la conexión.')); };
        document.head.appendChild(sc);
      });
    }
    return gisPromise;
  }

  // Pide un token a Google. Con sesión abierta y permiso ya dado no muestra nada; si el navegador exige
  // interacción (ventana bloqueada), falla y el administrador de token pasa a 'needs-login' (botón Reconectar).
  function requestGoogleToken() {
    const id = clientId();
    if (!id) return Promise.reject(new Error('Falta el ID de cliente de Google (pestaña Drive).'));
    return loadGis().then(() => new Promise((res, rej) => {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: id,
        scope: 'https://www.googleapis.com/auth/drive.file',
        callback: (r) => (r.error ? rej(new Error(r.error_description || r.error)) : res(r)),
        error_callback: (e) => rej(new Error('No se completó el inicio de sesión de Google (' + ((e && e.type) || 'cancelado') + ').')),
      });
      client.requestAccessToken({ prompt: '' });
    }));
  }

  const auth = MetsiAuth.createTokenManager({ request: requestGoogleToken, onChange: () => updateSyncBar() });
  const hasToken = () => auth.has();
  const getToken = () => auth.get();

  const drive = MetsiDrive.createDrive({
    fetch: (...a) => fetch(...a),
    getToken,
    refreshToken: () => auth.refresh(), // si Drive responde 401, se pide un token nuevo y se reintenta una vez
    onRetry: (err, n) => { if (syncing) setStatus(`Sin conexión con Drive: reintentando (${n})…`, 'warn-text'); },
  });
  let rootFolderId = null;
  let examFolder = null; // { examId, id }: carpeta del examen ya encontrada en esta sesión
  const datosMd5 = new Map(); // carpeta -> huella (md5) de datos.json tal como lo dejó o lo leyó esta app
  const ensureRoot = async () => rootFolderId || (rootFolderId = await drive.ensureRootFolder());
  const autoFolderName = () => `${state.cfg.title || 'Examen'} · ${new Date(state.examCreatedAt).toISOString().slice(0, 10)}`;
  // Si el docente le puso un nombre propio a la carpeta, se respeta: la sincronización no lo pisa con el automático.
  const folderName = () => state.driveFolderCustom || autoFolderName();

  // ¿Hay algo que todavía no está en Drive?
  function pendingCount() {
    const t = state.lastSync || 0;
    const sheets = state.sheets.filter((x) => !x.failed && ((x.updatedAt || 0) > t || !x.photoId && memory.get(x.id))).length;
    return sheets + (state.cfgUpdatedAt > t ? 1 : 0);
  }

  function setStatus(text, kind) {
    const el = $('sync-status');
    el.textContent = text;
    el.className = kind || '';
  }

  function updateSyncBar() {
    if (syncing) return;
    const bar = $('syncbar');
    if (!clientId()) {
      bar.hidden = false;
      setStatus('Drive sin configurar: los resultados quedan solo en este dispositivo.', 'muted');
      $('sync-btn').textContent = 'Configurar';
      return;
    }
    bar.hidden = false;
    const n = pendingCount();
    const needsLogin = auth.status() === 'needs-login';
    $('sync-btn').textContent = needsLogin ? 'Reconectar con Google' : '☁ Sincronizar';
    const saved = n ? ` Tus cambios (${n}) quedan guardados en este dispositivo.` : '';
    if (needsLogin) setStatus('La sesión de Google venció y no se pudo renovar sola.' + saved + ' Tocá «Reconectar con Google».', 'error');
    else if (syncError) {
      const secs = Math.max(0, Math.round((retryAt - Date.now()) / 1000));
      setStatus('No se pudo sincronizar: ' + syncError + '.' + saved + (retryTimer ? ` Se reintenta solo en ${secs < 60 ? secs + ' s' : Math.round(secs / 60) + ' min'}.` : ''), 'error');
    } else if (!state.lastSync) setStatus(n ? 'Todavía no sincronizado con Drive.' : 'Conectado a Drive (sin datos para subir).', n ? 'warn-text' : 'muted');
    else if (n) setStatus(`Cambios sin sincronizar (${n}).`, 'warn-text');
    else setStatus('Sincronizado con Drive ✔ ' + new Date(state.lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), 'ok-text');
    // Si ya hay sesión abierta, los cambios suben solos a los pocos segundos.
    clearTimeout(autoTimer);
    if (n && hasToken() && !syncError) autoTimer = setTimeout(() => syncNow().catch(() => {}), 2500);
  }

  function dataPayload() {
    return {
      version: 1, examId: state.examId, examCreatedAt: state.examCreatedAt,
      cfg: state.cfg, key: state.key, cfgUpdatedAt: state.cfgUpdatedAt, cfgHash: state.cfgHash,
      sheets: state.sheets.filter((x) => !x.failed), deleted: state.deleted,
    };
  }

  function refreshAll() {
    App.fillConfig(); App.syncKeyToConfig(); App.renderKey();
    App.renderSheet(); App.renderCards(); App.renderResults();
  }

  function clearRetry() { clearTimeout(retryTimer); retryTimer = null; retryCount = 0; }

  // Tras un fallo, vuelve a sincronizar sola con espera creciente (15 s, 30 s, 1 min, 2 min, 5 min…).
  function scheduleRetry() {
    clearTimeout(retryTimer);
    if (!pendingCount()) { retryTimer = null; return; }
    const ms = RETRY_DELAYS[Math.min(retryCount, RETRY_DELAYS.length - 1)];
    retryCount++;
    retryAt = Date.now() + ms;
    retryTimer = setTimeout(() => { retryTimer = null; syncNow().catch(() => {}); }, ms);
  }

  // Al volver la conexión se reintenta enseguida.
  window.addEventListener('online', () => {
    if (clientId() && syncError && !syncing && auth.status() !== 'needs-login') { clearRetry(); syncNow().catch(() => {}); }
  });

  async function syncNow() {
    if (syncing) return;
    syncing = true;
    clearTimeout(retryTimer); retryTimer = null;
    setStatus('Sincronizando con Drive…', 'muted');
    try {
      const root = await ensureRoot();
      // La carpeta del examen se busca una vez por sesión; después se reutiliza.
      let folderId = examFolder && examFolder.examId === state.examId ? examFolder.id : await drive.findExamFolder(root, state.examId);
      if (!folderId) folderId = await drive.createExamFolder(root, state.examId, folderName());
      else if (state.driveFolderName && state.driveFolderName !== folderName()) await drive.renameFolder(folderId, folderName());
      examFolder = { examId: state.examId, id: folderId };
      await drive.prime(folderId); // una sola consulta con lo que ya hay (en vez de una por archivo)

      state.driveFolderId = folderId; // para el botón «Abrir carpeta del examen en Drive»
      // Si datos.json no cambió desde lo último que esta app escribió o leyó, no se baja (con 80 hojas son varios MB).
      const got = await drive.readJsonIfChanged(folderId, 'datos.json', datosMd5.get(folderId));
      const remote = got.changed ? got.data : null;
      if (got.md5) datosMd5.set(folderId, got.md5);
      if (remote && remote.examId === state.examId) {
        const clean = MetsiSanitize.cleanRemote(remote);
        if (!clean) throw new Error('El archivo datos.json de Drive no tiene el formato esperado: no se sincronizó para no pisarlo.');
        const before = state.cfgUpdatedAt;
        replaceState(fixCfg(Object.assign(defaults(), mergeStates(state, clean))));
        if (state.cfgUpdatedAt !== before) { App.fillConfig(); App.renderKey(); }
      }

      // Las fotos nuevas suben de a 3 a la vez.
      const uploaded = [];
      const pending = state.sheets.filter((sh) => !(sh.failed || sh.photoId) && memory.get(sh.id) && memory.get(sh.id).thumbBlob);
      await MetsiBatch.mapLimit(pending, 3, async (sh) => {
        sh.photoId = await drive.upsertFile(folderId, `hoja-${sh.id}.jpg`, 'image/jpeg', memory.get(sh.id).thumbBlob, { examId: state.examId, sheetId: sh.id });
        uploaded.push(sh.id);
      });

      await App.syncCases(folderId);
      state.lastSync = Date.now();
      state.driveFolderName = folderName();
      const written = await drive.upsertFileInfo(folderId, 'datos.json', 'application/json', JSON.stringify(dataPayload()), { examId: state.examId });
      if (written.md5Checksum) datosMd5.set(folderId, written.md5Checksum);
      await drive.upsertFile(folderId, 'resultados.csv', 'text/csv', toDelimited(App.exportRows(','), ','), { examId: state.examId });
      syncing = false;
      clearRetry();
      syncError = null;
      save();
      uploaded.forEach((id) => Photos.remove(id)); // ya están en Drive: se borra la copia local
      App.renderCards(); App.renderResults();
    } catch (e) {
      syncing = false;
      syncError = e.message || String(e);
      // Después de un error se vuelve a mirar la carpeta desde cero (por si quedó algo a medias o cambió por fuera).
      drive.forgetAll();
      datosMd5.clear(); examFolder = null;
      if (e.status === 401) auth.invalidate();
      // Los cambios siguen en este dispositivo (localStorage); se vuelve a intentar con espera creciente.
      if (auth.status() !== 'needs-login') scheduleRetry();
      updateSyncBar();
      throw e;
    } finally {
      syncing = false;
    }
  }

  // Fotos descargadas de Drive para revisar una hoja en otro dispositivo.
  async function fetchPhoto(sheet) {
    const blob = await drive.downloadBlob(sheet.photoId);
    const mem = { thumbBlob: blob }; // se guarda comprimida; se decodifica solo al mostrarla
    memory.set(sheet.id, mem);
    return mem;
  }

  async function runSync() {
    try { await syncNow(); } catch (e) { /* el estado ya muestra el error */ }
  }

  $('sync-btn').addEventListener('click', () => {
    if (!clientId()) App.showTab('drive'); else { App.registrar('sincronizar_drive'); runSync(); }
  });
  $('drive-connect').addEventListener('click', () => { persistClientId(); App.registrar('sincronizar_drive'); runSync(); });
  function persistClientId() {
    const st = loadSettings();
    st.clientId = $('drive-client').value.trim();
    saveSettings(st);
    updateSyncBar();
  }
  $('drive-client').addEventListener('change', persistClientId);

  async function renderDriveExams() {
    const box = $('drive-exams');
    box.innerHTML = '<p class="muted">Buscando…</p>';
    try {
      const exams = await drive.listExams(await ensureRoot());
      if (!exams.length) { box.innerHTML = '<p class="muted">Todavía no hay exámenes guardados en Drive.</p>'; return; }
      box.innerHTML = '';
      exams.forEach((ex) => {
        const row = document.createElement('div');
        row.className = 'exam-row';
        const cur = ex.examId === state.examId;
        row.innerHTML = `<span><b>${escapeHtml(ex.name)}</b>${cur ? ' <span class="muted">(el que tenés abierto)</span>' : ''}<br><span class="muted">modificado ${new Date(ex.modifiedTime).toLocaleString()}</span></span>`;
        const btn = document.createElement('button');
        btn.textContent = cur ? 'Actualizar' : 'Abrir';
        btn.addEventListener('click', () => openFromDrive(ex));
        const ren = document.createElement('button');
        ren.textContent = 'Renombrar'; ren.title = 'Cambiar el nombre de la carpeta en Drive';
        ren.addEventListener('click', () => renameExamFolder(ex));
        row.appendChild(btn); row.appendChild(ren);
        box.appendChild(row);
      });
    } catch (e) {
      box.innerHTML = `<p class="error">No se pudo leer Drive: ${escapeHtml(e.message || e)}</p>`;
    }
  }
  $('drive-list').addEventListener('click', renderDriveExams);

  // Cambia el nombre de la carpeta del examen en Drive. Vacío = volver al nombre automático (título + fecha, solo del examen abierto).
  async function renameExamFolder(ex) {
    const cur = ex.examId === state.examId;
    const typed = prompt('Nuevo nombre de la carpeta en Drive' + (cur ? ' (vacío: nombre automático con el título y la fecha)' : ''), ex.name);
    if (typed === null) return;
    const name = typed.trim();
    if (!name && !cur) { alert('Para volver al nombre automático, abrí primero ese examen.'); return; }
    const final = name || autoFolderName();
    if (final === ex.name) return;
    try {
      await drive.renameFolder(ex.folderId, final);
      if (cur) { state.driveFolderCustom = name; state.driveFolderName = final; save(); }
      await renderDriveExams();
    } catch (e) { alert('No se pudo renombrar la carpeta: ' + (e.message || e)); }
  }

  async function openFromDrive(ex) {
    if (ex.examId === state.examId) { await runSync(); refreshAll(); return; }
    if (pendingCount() && !confirm('Hay cambios de este dispositivo sin sincronizar. Se subirán a Drive antes de abrir el otro examen. ¿Seguir?')) return;
    try {
      if (pendingCount()) await syncNow();
      const remote = await drive.readJson(ex.folderId, 'datos.json');
      if (!remote) { alert('Ese examen no tiene datos guardados.'); return; }
      const clean = MetsiSanitize.cleanRemote(remote);
      if (!clean) { alert('Los datos de ese examen en Drive no tienen el formato esperado, así que no se abrieron.'); return; }
      memory.clear();
      replaceState(fixCfg(Object.assign(defaults(), clean, { lastSync: Date.now(), driveFolderName: ex.name })));
      state.sheets.forEach((sh) => { sh.id = String(sh.id); });
      state.driveFolderCustom = ex.name !== autoFolderName() ? ex.name : ''; // una carpeta con otro nombre se respeta
      save();
      refreshAll();
      App.showTab('results');
    } catch (e) { alert('No se pudo abrir el examen: ' + (e.message || e)); }
  }

  $('new-exam').addEventListener('click', async () => {
    if (!confirm('Se cierra este examen y se empieza uno nuevo con la misma configuración. Los resultados del actual quedan guardados (en Drive, si lo sincronizaste). ¿Seguir?')) return;
    if (clientId() && pendingCount()) {
      try { await syncNow(); } catch (e) { if (!confirm('No se pudo sincronizar con Drive. Si seguís, los cambios pendientes de este examen se pierden. ¿Seguir igual?')) return; }
    }
    const keep = { cfg: state.cfg, key: state.key };
    memory.clear();
    replaceState(Object.assign(defaults(), { cfg: JSON.parse(JSON.stringify(keep.cfg)), key: JSON.parse(JSON.stringify(keep.key)) }));
    save();
    refreshAll();
    App.showTab('scan');
  });

  // «Elegir fotos desde Drive»: el selector de Google habilita las fotos marcadas y se bajan de a una al procesarlas.
  $('pick-drive').addEventListener('click', async () => {
    const cfg = { apiKey: window.METSI_GOOGLE_API_KEY, appId: window.METSI_GOOGLE_APP_ID };
    const missing = MetsiPicker.missingConfig(cfg);
    if (!clientId()) { alert('Primero conectá Google Drive en la pestaña Drive.'); App.showTab('drive'); return; }
    if (missing.length) { alert('Falta configurar ' + missing.join(' y ') + ' en js/config.js (ver README, sección «Elegir fotos desde Drive»).'); return; }
    try {
      const settings = App.loadSettings();
      const picked = await MetsiPicker.pickImages(cfg, await getToken(), settings.pickFolder, (id) => App.saveSettings(Object.assign(App.loadSettings(), { pickFolder: id })));
      if (!picked.length) return;
      await App.processFiles(picked.map((p) => ({
        name: p.name,
        load: async () => new File([await drive.downloadBlob(p.id)], p.name, { type: p.mimeType }),
      })), 'Bajando y procesando');
    } catch (e) { alert('No se pudo abrir Drive: ' + (e.message || e)); }
  });

  // Abrir una carpeta de Drive en una pestaña nueva (la del examen, con las hojas y los casos, o la de las últimas fotos elegidas).
  const openFolder = (id) => window.open('https://drive.google.com/drive/folders/' + encodeURIComponent(id), '_blank', 'noopener');
  $('open-drive-exam').addEventListener('click', () => {
    if (!state.driveFolderId) { alert('Todavía no hay carpeta de este examen en Drive: conectá Drive en la pestaña Drive y sincronizá una vez.'); return; }
    openFolder(state.driveFolderId);
  });
  $('open-drive-photos').addEventListener('click', () => {
    const f = loadSettings().pickFolder;
    if (!f) { alert('Todavía no elegiste fotos desde Drive: usá «Elegir fotos desde Drive» y acá se abre esa carpeta.'); return; }
    openFolder(f);
  });

  Object.assign(App, { drive, hasToken, setStatus, updateSyncBar, fetchPhoto, loadGis, syncNow });
})();
