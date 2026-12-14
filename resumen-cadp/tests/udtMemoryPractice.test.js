import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { UDT_PRACTICE_EXERCISES } from '../src/data/udtPracticeData.js';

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

let cachedMod = null;
async function loadModule() {
  if (!cachedMod) {
    cachedMod = await import(componentUrl);
  }
  return cachedMod;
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

  // Intentar ACKNOWLEDGE_AND_ADVANCE sin haber fallado no avanza
  state = udtPracticeReducer(state, { type: 'ACKNOWLEDGE_AND_ADVANCE' });
  assert.equal(state.currentStageIndex, 0);
  assert.equal(state.unlockedStageIndex, 0);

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
