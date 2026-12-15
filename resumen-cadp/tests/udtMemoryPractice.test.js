import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { UDT_PRACTICE_EXERCISES, UDT_CLASSIC_TRAPS } from '../src/data/udtPracticeData.js';

const esbuildUrl = import.meta.resolve('esbuild');
const jsxLoaderHook = `
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from ${JSON.stringify(esbuildUrl)};

export async function resolve(specifier, context, nextResolve) {
  if ((specifier.startsWith('./') || specifier.startsWith('../')) && !path.extname(specifier) && context.parentURL) {
    const parentPath = fileURLToPath(context.parentURL);
    const parentDir = path.dirname(parentPath);
    for (const ext of ['.jsx', '.js']) {
      const candidate = path.resolve(parentDir, specifier + ext);
      if (fs.existsSync(candidate)) {
        return { url: pathToFileURL(candidate).href, shortCircuit: true };
      }
    }
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url.endsWith('.jsx')) {
    const source = fs.readFileSync(fileURLToPath(url), 'utf8');
    const { code } = await esbuild.transform(source, {
      loader: 'jsx',
      jsx: 'automatic',
      format: 'esm',
      sourcefile: url
    });
    return { format: 'module', shortCircuit: true, source: code };
  }
  return nextLoad(url, context);
}
`;

register(
  `data:text/javascript;base64,${Buffer.from(jsxLoaderHook, 'utf8').toString('base64')}`,
  import.meta.url
);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const componentUrl = pathToFileURL(
  path.resolve(__dirname, '../src/components/UdtMemoryPractice.jsx')
).href;
const calculatorUrl = pathToFileURL(
  path.resolve(__dirname, '../src/components/UdtMemoryCalculator.jsx')
).href;

let cachedMod = null;
async function loadModule() {
  if (!cachedMod) {
    cachedMod = await import(componentUrl);
  }
  return cachedMod;
}

let cachedCalculatorMod = null;
async function loadCalculatorModule() {
  if (!cachedCalculatorMod) {
    cachedCalculatorMod = await import(calculatorUrl);
  }
  return cachedCalculatorMod;
}

function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    }
  };
}

test('Datos limpios (udtPracticeData.js) - 4 ejercicios con respuestas exactas, 7 trampas y Pascal sin comentarios ni spoilers', () => {
  const expectedAnswers = {
    'mayo-2025': { static: 95, dynamic: 158, ut: 74 },
    'octubre-2025': { static: 110, dynamic: 266, ut: 126 },
    'diciembre-2025': { static: 147, dynamic: 914, ut: 208 },
    'febrero-2024': { static: 342, dynamic: 1330, ut: 121 }
  };

  assert.equal(UDT_PRACTICE_EXERCISES.length, 4);
  assert.deepEqual(
    UDT_PRACTICE_EXERCISES.map((e) => e.id),
    ['mayo-2025', 'octubre-2025', 'diciembre-2025', 'febrero-2024']
  );
  assert.equal(UDT_CLASSIC_TRAPS.length, 7);

  for (const exercise of UDT_PRACTICE_EXERCISES) {
    const expected = expectedAnswers[exercise.id];
    assert.equal(exercise.stages.static.expected, expected.static);
    assert.equal(exercise.stages.dynamic.expected, expected.dynamic);
    assert.equal(exercise.stages.ut.expected, expected.ut);

    assert.doesNotMatch(exercise.pascalCode, /\{|\(\*|\/\//, `${exercise.id}: sin comentarios Pascal`);
    assert.doesNotMatch(exercise.pascalCode, /\bbytes?\b/i, `${exercise.id}: sin spoilers de bytes`);
    assert.doesNotMatch(exercise.pascalCode, /\bUD?T\b/, `${exercise.id}: sin spoilers de UT/UDT`);
  }
});

test('Exporta constantes UDT_PRACTICE_STORAGE_KEY, PRACTICE_STAGES y STAGE_META según especificación', async () => {
  const {
    UDT_PRACTICE_STORAGE_KEY,
    PRACTICE_STAGES,
    STAGE_META
  } = await loadModule();

  assert.equal(UDT_PRACTICE_STORAGE_KEY, 'cadp_udt_practice_completed');
  assert.deepEqual(PRACTICE_STAGES, ['static', 'dynamic', 'ut']);

  assert.equal(STAGE_META.static.label, '1. Estática');
  assert.equal(STAGE_META.static.unit, 'bytes');
  assert.equal(STAGE_META.static.acknowledgeLabel, 'Entendido, seguir a Dinámica →');

  assert.equal(STAGE_META.dynamic.label, '2. Dinámica');
  assert.equal(STAGE_META.dynamic.unit, 'bytes');
  assert.equal(STAGE_META.dynamic.acknowledgeLabel, 'Entendido, seguir a UT →');

  assert.equal(STAGE_META.ut.label, '3. Tiempo (UT)');
  assert.equal(STAGE_META.ut.unit, 'UT');
  assert.equal(STAGE_META.ut.acknowledgeLabel, 'Entendido, finalizar ejercicio');
});

test('AC1 - readCompletedUdtExercises y writeCompletedUdtExercises manejan Node/SSR, mocks, null y JSON inválido sin lanzar excepciones', async () => {
  const {
    UDT_PRACTICE_STORAGE_KEY,
    readCompletedUdtExercises,
    writeCompletedUdtExercises
  } = await loadModule();

  // En Node sin window/localStorage (o storage null/undefined) no debe lanzar
  assert.deepEqual(readCompletedUdtExercises(), []);
  assert.deepEqual(readCompletedUdtExercises(null), []);
  assert.doesNotThrow(() => writeCompletedUdtExercises(['mayo-2025'], null));
  assert.doesNotThrow(() => writeCompletedUdtExercises(['mayo-2025']));

  // Valor null en storage o JSON inválido o no-array
  const storageEmpty = createMemoryStorage();
  assert.deepEqual(readCompletedUdtExercises(storageEmpty), []);

  const storageInvalidJson = createMemoryStorage({
    [UDT_PRACTICE_STORAGE_KEY]: '{not-valid-json'
  });
  assert.deepEqual(readCompletedUdtExercises(storageInvalidJson), []);

  const storageNonArray = createMemoryStorage({
    [UDT_PRACTICE_STORAGE_KEY]: JSON.stringify({ id: 'mayo-2025' })
  });
  assert.deepEqual(readCompletedUdtExercises(storageNonArray), []);

  // Deduplicación y filtrado de IDs que no pertenecen a UDT_PRACTICE_EXERCISES
  const storageMixed = createMemoryStorage({
    [UDT_PRACTICE_STORAGE_KEY]: JSON.stringify([
      'mayo-2025',
      'inexistente',
      123,
      null,
      'mayo-2025',
      'octubre-2025'
    ])
  });
  assert.deepEqual(readCompletedUdtExercises(storageMixed), ['mayo-2025', 'octubre-2025']);

  // Escritura y relectura con mock de storage
  const storage = createMemoryStorage();
  writeCompletedUdtExercises(
    ['diciembre-2025', 'no-existe', 'diciembre-2025', 'febrero-2024'],
    storage
  );
  assert.deepEqual(
    JSON.parse(storage.getItem(UDT_PRACTICE_STORAGE_KEY)),
    ['diciembre-2025', 'febrero-2024']
  );
  assert.deepEqual(readCompletedUdtExercises(storage), ['diciembre-2025', 'febrero-2024']);

  // Storage que lanza errores en getItem/setItem
  const throwingStorage = {
    getItem() {
      throw new Error('SecurityError');
    },
    setItem() {
      throw new Error('QuotaExceededError');
    }
  };
  assert.deepEqual(readCompletedUdtExercises(throwingStorage), []);
  assert.doesNotThrow(() => writeCompletedUdtExercises(['mayo-2025'], throwingStorage));

  // Ruta de navegador (globalThis.window.localStorage operativo y getter con SecurityError)
  const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, 'window');
  const originalWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
  try {
    const browserStorage = createMemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: { localStorage: browserStorage }
    });

    writeCompletedUdtExercises(['mayo-2025', 'invalido', 'mayo-2025']);
    assert.deepEqual(readCompletedUdtExercises(), ['mayo-2025']);

    const restrictedWindow = {};
    Object.defineProperty(restrictedWindow, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Blocked', 'SecurityError');
      }
    });
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: restrictedWindow
    });

    assert.deepEqual(readCompletedUdtExercises(), []);
    assert.doesNotThrow(() => writeCompletedUdtExercises(['mayo-2025']));
  } finally {
    if (hadWindow && originalWindowDescriptor) {
      Object.defineProperty(globalThis, 'window', originalWindowDescriptor);
    } else {
      delete globalThis.window;
    }
  }
});

test('Estado inicial createInitialUdtPracticeState configura valores por defecto y valida IDs', async () => {
  const { createInitialUdtPracticeState } = await loadModule();

  const initial = createInitialUdtPracticeState();
  assert.deepEqual(initial, {
    selectedExerciseId: 'mayo-2025',
    currentStageIndex: 0,
    unlockedStageIndex: 0,
    inputValue: '',
    stageStatus: 'idle',
    exerciseOutcome: 'in_progress',
    stageHistory: {},
    completedIds: [],
    trapsOpen: false,
    lastFeedback: null,
    validationError: null
  });

  const custom = createInitialUdtPracticeState({
    initialExerciseId: 'febrero-2024',
    completedIds: ['octubre-2025', 'fake-id', 'octubre-2025']
  });
  assert.equal(custom.selectedExerciseId, 'febrero-2024');
  assert.deepEqual(custom.completedIds, ['octubre-2025']);

  const fallback = createInitialUdtPracticeState({ initialExerciseId: 'invalido' });
  assert.equal(fallback.selectedExerciseId, 'mayo-2025');
});

test('AC2 - Impide avanzar sin acertar o ACKNOWLEDGE_AND_ADVANCE; acertar Etapas 1 -> 2 -> 3 completa el ejercicio y agrega a completedIds sin duplicados', async () => {
  const {
    createInitialUdtPracticeState,
    udtPracticeReducer
  } = await loadModule();

  const mayo = UDT_PRACTICE_EXERCISES.find((e) => e.id === 'mayo-2025');
  let state = createInitialUdtPracticeState({
    initialExerciseId: 'mayo-2025',
    completedIds: ['octubre-2025']
  });

  // Intentar ACKNOWLEDGE_AND_ADVANCE o acción inexistente para saltar etapas no avanza
  state = udtPracticeReducer(state, { type: 'ACKNOWLEDGE_AND_ADVANCE' });
  assert.equal(state.currentStageIndex, 0);
  assert.equal(state.unlockedStageIndex, 0);
  state = udtPracticeReducer(state, { type: 'SELECT_STAGE', stageIndex: 2 });
  assert.equal(state.currentStageIndex, 0);
  assert.equal(state.unlockedStageIndex, 0);

  // Enviar la respuesta de la Etapa 2 mientras se está en Etapa 1 se evalúa contra Etapa 1 (no salta etapas)
  state = udtPracticeReducer(state, { type: 'SET_INPUT', value: String(mayo.stages.dynamic.expected) });
  state = udtPracticeReducer(state, { type: 'SUBMIT_ANSWER' });
  assert.equal(state.currentStageIndex, 0);
  assert.equal(state.unlockedStageIndex, 0);
  assert.equal(state.stageStatus, 'incorrect');
  state = udtPracticeReducer(state, { type: 'RETRY_STAGE' });
  assert.equal(state.stageStatus, 'idle');

  // Enviar entrada inválida (vacía, negativa, decimal, texto) no avanza ni marca 'incorrect'
  for (const invalid of ['', '   ', '-5', '95.5', 'abc']) {
    state = udtPracticeReducer(state, { type: 'SET_INPUT', value: invalid });
    state = udtPracticeReducer(state, { type: 'SUBMIT_ANSWER' });
    assert.equal(state.currentStageIndex, 0);
    assert.equal(state.unlockedStageIndex, 0);
    assert.equal(state.stageStatus, 'idle');
    assert.ok(state.validationError, `Debe informar error de validación para '${invalid}'`);
  }

  // Acertar Etapa 1 (Estática = 95) -> desbloquea y avanza a Etapa 2
  state = udtPracticeReducer(state, { type: 'SET_INPUT', value: String(mayo.stages.static.expected) });
  assert.equal(state.validationError, null);
  state = udtPracticeReducer(state, { type: 'SUBMIT_ANSWER' });

  assert.equal(state.currentStageIndex, 1);
  assert.equal(state.unlockedStageIndex, 1);
  assert.equal(state.stageStatus, 'idle');
  assert.equal(state.inputValue, '');
  assert.equal(state.exerciseOutcome, 'in_progress');
  assert.deepEqual(state.stageHistory.static, { status: 'correct', userAnswer: 95 });
  assert.equal(state.lastFeedback?.type, 'correct');

  // Acertar Etapa 2 (Dinámica = 158) -> desbloquea y avanza a Etapa 3
  state = udtPracticeReducer(state, { type: 'SET_INPUT', value: String(mayo.stages.dynamic.expected) });
  state = udtPracticeReducer(state, { type: 'SUBMIT_ANSWER' });

  assert.equal(state.currentStageIndex, 2);
  assert.equal(state.unlockedStageIndex, 2);
  assert.equal(state.stageStatus, 'idle');
  assert.equal(state.inputValue, '');
  assert.equal(state.exerciseOutcome, 'in_progress');
  assert.deepEqual(state.stageHistory.dynamic, { status: 'correct', userAnswer: 158 });
  assert.equal(state.lastFeedback?.type, 'correct');

  // Acertar Etapa 3 (UT = 74) -> exerciseOutcome === 'completed' y añade a completedIds
  state = udtPracticeReducer(state, { type: 'SET_INPUT', value: String(mayo.stages.ut.expected) });
  state = udtPracticeReducer(state, { type: 'SUBMIT_ANSWER' });

  assert.equal(state.currentStageIndex, 2);
  assert.equal(state.stageStatus, 'correct');
  assert.equal(state.exerciseOutcome, 'completed');
  assert.deepEqual(state.stageHistory.ut, { status: 'correct', userAnswer: 74 });
  assert.deepEqual(state.completedIds, ['octubre-2025', 'mayo-2025']);

  // Reiniciar y volver a completar no debe duplicar en completedIds
  state = udtPracticeReducer(state, { type: 'RESET_EXERCISE' });
  state = udtPracticeReducer(state, { type: 'SET_INPUT', value: '95' });
  state = udtPracticeReducer(state, { type: 'SUBMIT_ANSWER' });
  state = udtPracticeReducer(state, { type: 'SET_INPUT', value: '158' });
  state = udtPracticeReducer(state, { type: 'SUBMIT_ANSWER' });
  state = udtPracticeReducer(state, { type: 'SET_INPUT', value: '74' });
  state = udtPracticeReducer(state, { type: 'SUBMIT_ANSWER' });
  assert.deepEqual(state.completedIds, ['octubre-2025', 'mayo-2025']);
});

test('AC3 - Fallo, RETRY_STAGE, SET_INPUT tras error, ACKNOWLEDGE_AND_ADVANCE (etapas 1, 2 y 3) y RESET_EXERCISE', async () => {
  const {
    createInitialUdtPracticeState,
    udtPracticeReducer
  } = await loadModule();

  let state = createInitialUdtPracticeState({
    initialExerciseId: 'mayo-2025',
    completedIds: ['octubre-2025']
  });

  // Fallo en Etapa 1
  state = udtPracticeReducer(state, { type: 'SET_INPUT', value: '90' });
  state = udtPracticeReducer(state, { type: 'SUBMIT_ANSWER' });
  assert.equal(state.stageStatus, 'incorrect');
  assert.equal(state.currentStageIndex, 0);
  assert.equal(state.unlockedStageIndex, 0);
  assert.deepEqual(state.stageHistory.static, { status: 'incorrect', userAnswer: 90 });

  // Editar input tras fallo limpia el estado de error visual
  state = udtPracticeReducer(state, { type: 'SET_INPUT', value: '91' });
  assert.equal(state.stageStatus, 'idle');
  assert.equal(state.inputValue, '91');

  // Volver a fallar y usar RETRY_STAGE -> limpia input y vuelve a 'idle'
  state = udtPracticeReducer(state, { type: 'SUBMIT_ANSWER' });
  assert.equal(state.stageStatus, 'incorrect');
  state = udtPracticeReducer(state, { type: 'RETRY_STAGE' });
  assert.equal(state.stageStatus, 'idle');
  assert.equal(state.inputValue, '');
  assert.equal(state.currentStageIndex, 0);

  // Fallar en Etapa 1 y usar ACKNOWLEDGE_AND_ADVANCE -> marca reviewed y avanza a Etapa 2
  state = udtPracticeReducer(state, { type: 'SET_INPUT', value: '88' });
  state = udtPracticeReducer(state, { type: 'SUBMIT_ANSWER' });
  assert.equal(state.stageStatus, 'incorrect');
  state = udtPracticeReducer(state, { type: 'ACKNOWLEDGE_AND_ADVANCE' });

  assert.equal(state.currentStageIndex, 1);
  assert.equal(state.unlockedStageIndex, 1);
  assert.equal(state.stageStatus, 'idle');
  assert.equal(state.inputValue, '');
  assert.equal(state.stageHistory.static.status, 'reviewed');

  // Fallar en Etapa 2 y usar ACKNOWLEDGE_AND_ADVANCE -> marca reviewed y avanza a Etapa 3
  state = udtPracticeReducer(state, { type: 'SET_INPUT', value: '0' });
  state = udtPracticeReducer(state, { type: 'SUBMIT_ANSWER' });
  assert.equal(state.stageStatus, 'incorrect');
  state = udtPracticeReducer(state, { type: 'ACKNOWLEDGE_AND_ADVANCE' });

  assert.equal(state.currentStageIndex, 2);
  assert.equal(state.unlockedStageIndex, 2);
  assert.equal(state.stageStatus, 'idle');
  assert.equal(state.stageHistory.dynamic.status, 'reviewed');

  // Fallar en Etapa 3 y usar ACKNOWLEDGE_AND_ADVANCE -> fija exerciseOutcome === 'reviewed' sin marcar completado
  state = udtPracticeReducer(state, { type: 'SET_INPUT', value: '12' });
  state = udtPracticeReducer(state, { type: 'SUBMIT_ANSWER' });
  assert.equal(state.stageStatus, 'incorrect');
  state = udtPracticeReducer(state, { type: 'ACKNOWLEDGE_AND_ADVANCE' });

  assert.equal(state.currentStageIndex, 2);
  assert.equal(state.stageStatus, 'reviewed');
  assert.equal(state.exerciseOutcome, 'reviewed');
  assert.equal(state.stageHistory.ut.status, 'reviewed');
  assert.deepEqual(state.completedIds, ['octubre-2025']);

  // RESET_EXERCISE reinicia a Etapa 1 preservando completedIds y trapsOpen
  state = udtPracticeReducer(state, { type: 'TOGGLE_TRAPS' });
  assert.equal(state.trapsOpen, true);

  state = udtPracticeReducer(state, { type: 'RESET_EXERCISE' });
  assert.equal(state.selectedExerciseId, 'mayo-2025');
  assert.equal(state.currentStageIndex, 0);
  assert.equal(state.unlockedStageIndex, 0);
  assert.equal(state.stageStatus, 'idle');
  assert.equal(state.exerciseOutcome, 'in_progress');
  assert.equal(state.inputValue, '');
  assert.deepEqual(state.stageHistory, {});
  assert.deepEqual(state.completedIds, ['octubre-2025']);
  assert.equal(state.trapsOpen, true);
});

test('SELECT_EXERCISE cambia de ejercicio y resetea el progreso actual conservando completedIds y trapsOpen', async () => {
  const {
    createInitialUdtPracticeState,
    udtPracticeReducer
  } = await loadModule();

  let state = createInitialUdtPracticeState({
    initialExerciseId: 'mayo-2025',
    completedIds: ['mayo-2025']
  });
  state = udtPracticeReducer(state, { type: 'TOGGLE_TRAPS' });
  state = udtPracticeReducer(state, { type: 'SET_INPUT', value: '95' });
  state = udtPracticeReducer(state, { type: 'SUBMIT_ANSWER' });
  assert.equal(state.currentStageIndex, 1);

  // Cambiar a ejercicio válido resetea etapa a 0
  state = udtPracticeReducer(state, { type: 'SELECT_EXERCISE', exerciseId: 'diciembre-2025' });
  assert.equal(state.selectedExerciseId, 'diciembre-2025');
  assert.equal(state.currentStageIndex, 0);
  assert.equal(state.unlockedStageIndex, 0);
  assert.equal(state.inputValue, '');
  assert.equal(state.stageStatus, 'idle');
  assert.equal(state.exerciseOutcome, 'in_progress');
  assert.deepEqual(state.stageHistory, {});
  assert.deepEqual(state.completedIds, ['mayo-2025']);
  assert.equal(state.trapsOpen, true);

  // Ignora ejercicio inválido
  const prev = state;
  state = udtPracticeReducer(state, { type: 'SELECT_EXERCISE', exerciseId: 'no-existe' });
  assert.equal(state, prev);
});

test('udtPracticeReducer es no-op ante acciones inválidas/desconocidas y cuando exerciseOutcome !== in_progress', async () => {
  const {
    createInitialUdtPracticeState,
    udtPracticeReducer
  } = await loadModule();

  let completedState = createInitialUdtPracticeState({ initialExerciseId: 'mayo-2025' });
  for (const val of ['95', '158', '74']) {
    completedState = udtPracticeReducer(completedState, { type: 'SET_INPUT', value: val });
    completedState = udtPracticeReducer(completedState, { type: 'SUBMIT_ANSWER' });
  }
  assert.equal(completedState.exerciseOutcome, 'completed');

  for (const action of [
    null,
    undefined,
    { type: 'UNKNOWN' },
    { type: 'SET_INPUT', value: '10' },
    { type: 'SUBMIT_ANSWER' },
    { type: 'RETRY_STAGE' },
    { type: 'ACKNOWLEDGE_AND_ADVANCE' }
  ]) {
    assert.equal(udtPracticeReducer(completedState, action), completedState);
  }

  let reviewedState = createInitialUdtPracticeState({ initialExerciseId: 'mayo-2025' });
  for (const wrongVal of ['0', '0', '0']) {
    reviewedState = udtPracticeReducer(reviewedState, { type: 'SET_INPUT', value: wrongVal });
    reviewedState = udtPracticeReducer(reviewedState, { type: 'SUBMIT_ANSWER' });
    reviewedState = udtPracticeReducer(reviewedState, { type: 'ACKNOWLEDGE_AND_ADVANCE' });
  }
  assert.equal(reviewedState.exerciseOutcome, 'reviewed');

  for (const action of [
    null,
    { type: 'UNKNOWN' },
    { type: 'SET_INPUT', value: '42' },
    { type: 'SUBMIT_ANSWER' },
    { type: 'RETRY_STAGE' },
    { type: 'ACKNOWLEDGE_AND_ADVANCE' }
  ]) {
    assert.equal(udtPracticeReducer(reviewedState, action), reviewedState);
  }
});

test('Export default UdtMemoryPractice renderiza estructura compatible con visualAudit en SSR', async () => {
  const { default: UdtMemoryPractice } = await loadModule();
  const html = renderToStaticMarkup(React.createElement(UdtMemoryPractice));

  assert.match(html, /lab-panel/);
  assert.match(html, /tabular-nums/);
  assert.match(html, /Final 27\/05\/2025/);
});

function findElements(node, predicate, results = []) {
  if (!node || typeof node !== 'object') {
    return results;
  }
  if (Array.isArray(node)) {
    for (const child of node) {
      findElements(child, predicate, results);
    }
    return results;
  }
  if (predicate(node)) {
    results.push(node);
  }
  if (node.props?.children) {
    findElements(node.props.children, predicate, results);
  }
  return results;
}

test('AC1 (UI) - Render por defecto muestra selector de 4 finales, Completados: 0/4, código .pas con gutter, tabla oficial de tipos, Etapa 1 activa, Etapas 2 y 3 bloqueadas y Trampas colapsadas', async () => {
  const { default: UdtMemoryPractice } = await loadModule();
  const html = renderToStaticMarkup(React.createElement(UdtMemoryPractice));

  // Contador global y los 4 finales
  assert.match(html, /Completados:\s*0\/4/);
  assert.match(html, /Final 27\/05\/2025 — Tema 1/);
  assert.match(html, /Final 14\/10\/2025 — Tema 1/);
  assert.match(html, /Final 02\/12\/2025 — Tema 1/);
  assert.match(html, /Final 20\/02\/2024 — Tema 1/);
  assert.match(html, /Reiniciar ejercicio/);

  // Código .pas limpio con gutter tabular-nums
  assert.match(html, /ejercicio4\.pas/);
  assert.match(html, /program ejercicio4;/);
  assert.match(html, /bg-lab-inset/);
  assert.match(html, /tabular-nums[^>]*select-none|select-none[^>]*tabular-nums/);

  // Tabla oficial de tipos del primer examen
  assert.match(html, /Char/);
  assert.match(html, /Integer/);
  assert.match(html, /2 B/);
  assert.match(html, /Real/);
  assert.match(html, /6 B/);
  assert.match(html, /Boolean/);
  assert.match(html, /String/);
  assert.match(html, /Longitud \+ 1 B/);
  assert.match(html, /Puntero/);
  assert.match(html, /4 B/);

  // Etapas: 1 activa, 2 y 3 bloqueadas
  assert.match(html, /1\. Estática/);
  assert.match(html, /2\. Dinámica/);
  assert.match(html, /3\. Tiempo \(UT\)/);
  assert.match(html, /data-stage-key="static"[^>]*data-stage-state="active"/);
  assert.match(html, /data-stage-key="dynamic"[^>]*data-stage-state="locked"/);
  assert.match(html, /data-stage-key="ut"[^>]*data-stage-state="locked"/);

  // Acordeón de Trampas Clásicas de Examen colapsado por defecto
  assert.match(html, /Trampas Clásicas de Examen/);
  assert.match(html, /aria-expanded="false"/);
  assert.doesNotMatch(html, new RegExp(UDT_CLASSIC_TRAPS[0].title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
});

test('AC2 (UI) - Etapa 1 usa <form onSubmit> y botón Verificar; sincroniza completedIds con localStorage bajo cadp_udt_practice_completed', async () => {
  const {
    UDT_PRACTICE_STORAGE_KEY,
    UdtMemoryPracticeView,
    createInitialUdtPracticeState,
    udtPracticeReducer,
    writeCompletedUdtExercises,
    default: UdtMemoryPractice
  } = await loadModule();

  // Verificar <form onSubmit> (soporte de tecla Enter) y botón Verificar type="submit"
  const dispatched = [];
  const state = createInitialUdtPracticeState({ initialExerciseId: 'mayo-2025' });
  const tree = UdtMemoryPracticeView({
    state,
    dispatch: (action) => dispatched.push(action)
  });

  const forms = findElements(tree, (el) => el.type === 'form');
  assert.equal(forms.length, 1, 'Debe renderizar un <form> para permitir envío con Enter');

  let prevented = false;
  forms[0].props.onSubmit({
    preventDefault() {
      prevented = true;
    }
  });
  assert.equal(prevented, true);
  assert.deepEqual(dispatched, [{ type: 'SUBMIT_ANSWER' }]);

  const submitButtons = findElements(
    forms[0],
    (el) => el.type === 'button' && el.props?.type === 'submit'
  );
  assert.equal(submitButtons.length, 1, 'Debe existir un botón submit Verificar dentro del form');

  // Input numérico cambia inputValue vía SET_INPUT
  const numberInputs = findElements(
    forms[0],
    (el) => el.type === 'input' && el.props?.type === 'number'
  );
  assert.equal(numberInputs.length, 1);
  assert.equal(numberInputs[0].props.min, '0');
  numberInputs[0].props.onChange({ target: { value: '95' } });
  assert.deepEqual(dispatched[1], { type: 'SET_INPUT', value: '95' });

  // Simular completado de ejercicio + persistencia en localStorage + recarga del componente
  const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, 'window');
  const originalWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
  try {
    const browserStorage = createMemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: { localStorage: browserStorage }
    });

    let liveState = createInitialUdtPracticeState({ initialExerciseId: 'mayo-2025' });
    for (const val of ['95', '158', '74']) {
      liveState = udtPracticeReducer(liveState, { type: 'SET_INPUT', value: val });
      liveState = udtPracticeReducer(liveState, { type: 'SUBMIT_ANSWER' });
    }
    writeCompletedUdtExercises(liveState.completedIds);

    assert.deepEqual(
      JSON.parse(browserStorage.getItem(UDT_PRACTICE_STORAGE_KEY)),
      ['mayo-2025']
    );

    const htmlReloaded = renderToStaticMarkup(React.createElement(UdtMemoryPractice));
    assert.match(htmlReloaded, /Completados:\s*1\/4/);
    assert.match(htmlReloaded, /data-exercise-id="mayo-2025"[^>]*data-completed="true"/);
  } finally {
    if (hadWindow && originalWindowDescriptor) {
      Object.defineProperty(globalThis, 'window', originalWindowDescriptor);
    } else {
      delete globalThis.window;
    }
  }
});

test('AC1/AC2 (UI) - Renderiza estados de fallo (desglose + trampa + botones), feedback verde, completado, revisado y acordeón desplegado', async () => {
  const {
    UdtMemoryPracticeView,
    createInitialUdtPracticeState,
    udtPracticeReducer
  } = await loadModule();

  // 1) Fallo en Etapa 1 -> muestra valor ingresado, tabla desglose, trampa y botones Reintentar / Entendido
  let failState = createInitialUdtPracticeState({ initialExerciseId: 'octubre-2025' });
  failState = udtPracticeReducer(failState, { type: 'SET_INPUT', value: '80' });
  failState = udtPracticeReducer(failState, { type: 'SUBMIT_ANSWER' });
  const failHtml = renderToStaticMarkup(
    React.createElement(UdtMemoryPracticeView, { state: failState, dispatch: () => {} })
  );
  assert.match(failHtml, /cuatro\.pas/);
  assert.match(failHtml, /80 bytes/);
  assert.match(failHtml, /divide-white\/\[0\.06\]/);
  assert.match(failHtml, /overflow-x-auto/);
  assert.match(failHtml, /Reintentar/);
  assert.match(failHtml, /Entendido, seguir a Dinámica →/);
  assert.match(failHtml, /Integer vale 6 B/);

  // 2) Avance con éxito a Etapa 2 -> banner verde de feedback y Etapa 2 activa
  let stage2State = createInitialUdtPracticeState({ initialExerciseId: 'mayo-2025' });
  stage2State = udtPracticeReducer(stage2State, { type: 'SET_INPUT', value: '95' });
  stage2State = udtPracticeReducer(stage2State, { type: 'SUBMIT_ANSWER' });
  const stage2Html = renderToStaticMarkup(
    React.createElement(UdtMemoryPracticeView, { state: stage2State, dispatch: () => {} })
  );
  assert.match(stage2Html, /¡Correcto! Etapa 1 \(Estática\) confirmada: 95 bytes\./);
  assert.match(stage2Html, /data-stage-key="static"[^>]*data-stage-state="correct"/);
  assert.match(stage2Html, /data-stage-key="dynamic"[^>]*data-stage-state="active"/);
  assert.match(stage2Html, /data-stage-key="ut"[^>]*data-stage-state="locked"/);

  // 3) Ejercicio completado -> banner esmeralda "¡Ejercicio completado!" y 3 métricas
  let doneState = stage2State;
  doneState = udtPracticeReducer(doneState, { type: 'SET_INPUT', value: '158' });
  doneState = udtPracticeReducer(doneState, { type: 'SUBMIT_ANSWER' });
  doneState = udtPracticeReducer(doneState, { type: 'SET_INPUT', value: '74' });
  doneState = udtPracticeReducer(doneState, { type: 'SUBMIT_ANSWER' });
  const doneHtml = renderToStaticMarkup(
    React.createElement(UdtMemoryPracticeView, { state: doneState, dispatch: () => {} })
  );
  assert.match(doneHtml, /¡Ejercicio completado!/);
  assert.match(doneHtml, /95 B/);
  assert.match(doneHtml, /158 B/);
  assert.match(doneHtml, /74 UT/);

  // 4) Ejercicio revisado -> banner ámbar y resumen
  let reviewedState = createInitialUdtPracticeState({ initialExerciseId: 'febrero-2024' });
  for (const wrong of ['1', '1', '1']) {
    reviewedState = udtPracticeReducer(reviewedState, { type: 'SET_INPUT', value: wrong });
    reviewedState = udtPracticeReducer(reviewedState, { type: 'SUBMIT_ANSWER' });
    reviewedState = udtPracticeReducer(reviewedState, { type: 'ACKNOWLEDGE_AND_ADVANCE' });
  }
  const reviewedHtml = renderToStaticMarkup(
    React.createElement(UdtMemoryPracticeView, { state: reviewedState, dispatch: () => {} })
  );
  assert.match(reviewedHtml, /ejercicio3\.pas/);
  assert.match(reviewedHtml, /revisado/i);
  assert.match(reviewedHtml, /342 B/);
  assert.match(reviewedHtml, /1330 B/);
  assert.match(reviewedHtml, /121 UT/);

  // 5) Acordeón de trampas desplegado -> muestra las 7 trampas numeradas
  const trapsOpenState = udtPracticeReducer(
    createInitialUdtPracticeState(),
    { type: 'TOGGLE_TRAPS' }
  );
  const trapsHtml = renderToStaticMarkup(
    React.createElement(UdtMemoryPracticeView, { state: trapsOpenState, dispatch: () => {} })
  );
  assert.match(trapsHtml, /aria-expanded="true"/);
  const unescapedTrapsHtml = trapsHtml.replaceAll('&gt;', '>').replaceAll('&lt;', '<').replaceAll('&amp;', '&');
  for (const trap of UDT_CLASSIC_TRAPS) {
    assert.ok(unescapedTrapsHtml.includes(trap.title), `Debe mostrar trampa: ${trap.title}`);
  }
});

test('AC3 - UdtMemoryPractice y UdtMemoryCalculator (SSR ambos modos + código fuente) cumplen estética Laboratorio Técnico Oscuro', async () => {
  const { default: UdtMemoryPractice } = await loadModule();
  const { default: UdtMemoryCalculator } = await loadCalculatorModule();

  const sourceFiles = [
    path.resolve(__dirname, '../src/components/UdtMemoryPractice.jsx'),
    path.resolve(__dirname, '../src/components/UdtMemoryCalculator.jsx')
  ];

  const practiceDirectHtml = renderToStaticMarkup(React.createElement(UdtMemoryPractice));
  const practiceModeHtml = renderToStaticMarkup(
    React.createElement(UdtMemoryCalculator, { initialMode: 'practicar' })
  );
  const calculatorModeHtml = renderToStaticMarkup(
    React.createElement(UdtMemoryCalculator, { initialMode: 'calculadora' })
  );

  // En modo práctica integrado desde UdtMemoryCalculator muestra los 4 ejercicios, 0/4, tabla oficial, Pascal sin spoilers, Etapa 1 activa y acordeón de 7 trampas colapsado
  for (const html of [practiceDirectHtml, practiceModeHtml]) {
    assert.match(html, /Completados:\s*0\/4/);
    assert.match(html, /Final 27\/05\/2025 — Tema 1/);
    assert.match(html, /Final 14\/10\/2025 — Tema 1/);
    assert.match(html, /Final 02\/12\/2025 — Tema 1/);
    assert.match(html, /Final 20\/02\/2024 — Tema 1/);
    assert.match(html, /Tabla Oficial de Tipos/);
    assert.match(html, /program ejercicio4;/);
    assert.match(html, /data-stage-key="static"[^>]*data-stage-state="active"/);
    assert.match(html, /data-stage-key="dynamic"[^>]*data-stage-state="locked"/);
    assert.match(html, /data-stage-key="ut"[^>]*data-stage-state="locked"/);
    assert.match(html, /Trampas Clásicas de Examen/);
    assert.match(html, /aria-expanded="false"/);
    assert.match(html, />7<\/span>/);

    const codeMatch = html.match(/<pre\b[^>]*>([\s\S]*?)<\/pre>/);
    assert.ok(codeMatch, 'Debe renderizar el bloque <pre> con el código Pascal');
    const renderedPascal = codeMatch[1].replace(/<[^>]+>/g, '');
    assert.doesNotMatch(renderedPascal, /\{|\(\*|\/\//);
    assert.doesNotMatch(renderedPascal, /\bbytes?\b/i);
    assert.doesNotMatch(renderedPascal, /\bUD?T\b/);
  }

  // En modo calculadora muestra simulador UDT y oculta la vista de práctica
  assert.match(calculatorModeHtml, /Simulador de Cálculo de UDT para Bucles/);
  assert.doesNotMatch(calculatorModeHtml, /Trampas Clásicas de Examen/);

  const targetsToAudit = [
    ...sourceFiles.map((p) => ({ label: path.basename(p), content: fs.readFileSync(p, 'utf8') })),
    { label: 'SSR UdtMemoryPractice', content: practiceDirectHtml },
    { label: 'SSR UdtMemoryCalculator (practicar)', content: practiceModeHtml },
    { label: 'SSR UdtMemoryCalculator (calculadora)', content: calculatorModeHtml }
  ];

  for (const { label, content } of targetsToAudit) {
    assert.doesNotMatch(content, /\bslate-\d+/, `${label}: sin slate-*`);
    assert.doesNotMatch(content, /\bpurple-\d+/, `${label}: sin purple-*`);
    assert.doesNotMatch(content, /\bfrom-blue-\d+/, `${label}: sin from-blue-*`);
    assert.doesNotMatch(content, /\bto-indigo-\d+/, `${label}: sin to-indigo-*`);
    assert.doesNotMatch(
      content,
      /\b(?:bg|text|border|ring|from|to|via)-(?:indigo|purple|pink|violet|cyan|sky|teal|orange|fuchsia|lime|green|yellow|gray|neutral|stone)-\d+/,
      `${label}: sin colores fuera de paleta`
    );
    assert.doesNotMatch(content, /\bshadow-(?:md|lg|xl|2xl|inner)\b/, `${label}: sin sombras pesadas`);
    assert.doesNotMatch(content, /\bbg-gradient-/, `${label}: sin bg-gradient-*`);
    assert.match(content, /lab-panel/, `${label}: debe usar lab-panel`);
    assert.match(content, /lab-elevated/, `${label}: debe usar lab-elevated`);
    assert.match(content, /bg-lab-inset/, `${label}: debe usar bg-lab-inset`);
    assert.match(content, /border-white\/\[0\.08\]/, `${label}: debe usar border-white/[0.08]`);
    assert.match(content, /font-mono/, `${label}: debe usar font-mono`);
    assert.match(content, /tabular-nums/, `${label}: debe usar tabular-nums`);
  }

  const practiceSource = fs.readFileSync(sourceFiles[0], 'utf8');
  assert.match(practiceSource, /font-display[^>]*tracking-tight|tracking-tight[^>]*font-display/);
  assert.match(practiceSource, /focus-visible:|lab-focus/);
});
