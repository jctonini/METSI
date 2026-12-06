// Importa las respuestas de los alumnos que exporta Examen online (docs/formato-exportacion.md de ese repo):
//   { "formato": "examen-online/respuestas", "version": 1, "examen": {…}, "preguntas": [{ posicion, tipo, opciones, correctas }],
//     "intentos": [{ registro, nombre, email, estado, entregado, respuestas: [{ pregunta, marcadas }] }] }
// Las respuestas ya vienen traducidas a la clave original: `marcadas` son posiciones de opciones desde 0.
// Lógica pura (corre también en Node). Devuelve { ok, errors, avisos, hojas: [{ nombre, registro, estado, answers }] }.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MetsiRespuestas = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const FORMAT = 'examen-online/respuestas', VERSION = 1;
  const isInt = (v) => typeof v === 'number' && Number.isInteger(v);

  // key: la clave del examen cargado en la app, [{ correct: [índices] }]. Sirve para avisar si no parece el mismo examen.
  function parse(text, numQuestions, numOptions, key) {
    let d;
    try { d = JSON.parse(String(text).replace(/^﻿/, '')); } catch (e) { return { ok: false, errors: ['El archivo no es un JSON válido: ' + e.message] }; }
    if (!d || typeof d !== 'object' || Array.isArray(d) || d.formato !== FORMAT) return { ok: false, errors: [`Falta "formato": "${FORMAT}" (¿es el archivo de respuestas de Examen online?).`] };
    if (d.version !== VERSION) return { ok: false, errors: [`La versión ${d.version} del archivo no se conoce (esta app lee la ${VERSION}).`] };
    const errors = [], avisos = [];
    const pregs = Array.isArray(d.preguntas) ? d.preguntas : [];
    if (pregs.length !== numQuestions) errors.push(`El archivo tiene ${pregs.length} preguntas y el examen cargado tiene ${numQuestions}. Importá primero el examen que corresponde.`);
    const texto = pregs.findIndex((p) => p && p.tipo === 'texto');
    if (texto >= 0) errors.push(`La pregunta ${texto + 1} es de texto largo: todavía no se pueden importar.`);
    const distinta = pregs.findIndex((p) => p && p.tipo !== 'texto' && Array.isArray(p.opciones) && p.opciones.length !== numOptions);
    if (distinta >= 0) errors.push(`La pregunta ${distinta + 1} tiene ${pregs[distinta].opciones.length} opciones y el examen cargado tiene ${numOptions}.`);
    if (!Array.isArray(d.intentos)) errors.push('Falta la lista "intentos".');
    if (errors.length) return { ok: false, errors };
    if (key) {
      const dif = pregs.filter((p, i) => key[i] && JSON.stringify([...(p.correctas || [])].sort()) !== JSON.stringify([...key[i].correct].sort())).length;
      if (dif) avisos.push(`La clave de ${dif} pregunta${dif > 1 ? 's' : ''} del archivo no coincide con la clave cargada en la app.`);
    }
    const hojas = [], vistos = new Set();
    d.intentos.forEach((it, n) => {
      const who = `Alumno ${n + 1}: `;
      if (!it || typeof it !== 'object') { errors.push(who + 'la entrada no es válida.'); return; }
      const registro = it.registro == null ? '' : String(it.registro).trim(), nombre = it.nombre == null ? '' : String(it.nombre).trim();
      if (!registro && !nombre) { errors.push(who + 'no tiene ni registro ni nombre.'); return; }
      if (registro && vistos.has(registro)) { errors.push(who + `el registro ${registro} está repetido en el archivo.`); return; }
      vistos.add(registro);
      const answers = Array.from({ length: numQuestions }, () => []);
      for (const r of Array.isArray(it.respuestas) ? it.respuestas : []) {
        if (!r || !isInt(r.pregunta) || r.pregunta < 0 || r.pregunta >= numQuestions || !Array.isArray(r.marcadas) || r.marcadas.some((m) => !isInt(m) || m < 0 || m >= numOptions)) {
          errors.push(who + 'una respuesta apunta a una pregunta u opción que no existe.'); return;
        }
        answers[r.pregunta] = [...new Set(r.marcadas)].sort((a, b) => a - b);
      }
      hojas.push({ nombre, registro, estado: it.estado || '', answers });
    });
    if (errors.length) return { ok: false, errors };
    return { ok: true, errors: [], avisos, hojas };
  }

  return { parse, FORMAT, VERSION };
});
