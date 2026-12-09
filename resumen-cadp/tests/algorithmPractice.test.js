import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  PRACTICE_CHALLENGES,
  getChallengeById,
  evaluateChallenge
} from '../src/data/practiceChallenges.js';
import { ALGORITHMS } from '../src/data/algorithmsData.js';

const esbuildUrl = import.meta.resolve('esbuild');
const jsxLoaderHook = `
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import esbuild from ${JSON.stringify(esbuildUrl)};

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
  path.resolve(__dirname, '../src/components/AlgorithmPractice.jsx')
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

function renderPractice(Component, props = {}) {
  return renderToStaticMarkup(React.createElement(Component, props));
}

test('AC1 - Renderiza los 10 algoritmos canónicos, editor con numeración de líneas y botón Ejecutar y Simular', async () => {
  const { default: AlgorithmPractice } = await loadModule();
  const html = renderPractice(AlgorithmPractice);

  assert.equal(PRACTICE_CHALLENGES.length, 10);
  for (const challenge of PRACTICE_CHALLENGES) {
    assert.ok(
      html.includes(challenge.title),
      `Debe mostrar el título del algoritmo '${challenge.title}'`
    );
  }

  assert.match(html, /Ejecutar y Simular/);
  assert.match(html, /<textarea/);
  assert.match(html, /font-mono/);
  assert.match(html, />1</);
  assert.match(html, />2</);
  assert.match(html, />3</);
  assert.match(html, /Pista/);
  assert.match(html, /Ver solución/);
  assert.match(html, /Reiniciar/);
  assert.match(html, /lg:grid-cols-12/);
});

test('AC1 - Soporta selección controlada por props y guarda borradores independientes por algoritmo', async () => {
  const {
    default: AlgorithmPractice,
    createInitialPracticeState,
    practiceReducer
  } = await loadModule();

  // Renderizado controlado apuntando al último algoritmo (vector)
  const html = renderPractice(AlgorithmPractice, {
    selectedAlgoId: 'vector-insertar-corrimiento',
    onSelectAlgoId: () => {}
  });
  assert.match(html, /insertarEnVector/);

  // Borradores independientes en estado
  let state = createInitialPracticeState('insertar-ordenado', []);
  assert.equal(
    state.draftsByAlgo['insertar-ordenado'],
    getChallengeById('insertar-ordenado').starterCode
  );

  const customInsertCode = 'procedure insertarOrdenado(var l: lista; d: dato);\nbegin\nend;';
  state = practiceReducer(state, {
    type: 'UPDATE_CODE',
    algoId: 'insertar-ordenado',
    code: customInsertCode
  });
  state = practiceReducer(state, {
    type: 'SELECT_ALGO',
    algoId: 'eliminar-repetidos'
  });

  assert.equal(state.selectedAlgoId, 'eliminar-repetidos');
  assert.equal(state.draftsByAlgo['insertar-ordenado'], customInsertCode);
  assert.equal(
    state.draftsByAlgo['eliminar-repetidos'],
    getChallengeById('eliminar-repetidos').starterCode
  );
});

test('AC2 - Simulación resalta línea activa (azul/ámbar) o error (rojo) y los controles de reproducción funcionan', async () => {
  const {
    PracticeView,
    createInitialPracticeState,
    practiceReducer
  } = await loadModule();

  const challenge = getChallengeById('insertar-ordenado');
  const successEval = evaluateChallenge(challenge.id, challenge.solutionCode);

  let state = createInitialPracticeState(challenge.id, []);
  state = practiceReducer(state, {
    type: 'UPDATE_CODE',
    algoId: challenge.id,
    code: challenge.solutionCode
  });
  state = practiceReducer(state, {
    type: 'EVALUATE_CODE',
    algoId: challenge.id,
    result: successEval
  });

  assert.equal(state.currentStepByAlgo[challenge.id], 0);
  assert.equal(state.isPlaying, true);

  // Avanzar paso a paso y pausar
  state = practiceReducer(state, { type: 'NEXT_STEP', algoId: challenge.id });
  assert.equal(state.currentStepByAlgo[challenge.id], 1);
  assert.equal(state.isPlaying, false);

  state = practiceReducer(state, { type: 'PREV_STEP', algoId: challenge.id });
  assert.equal(state.currentStepByAlgo[challenge.id], 0);

  // Reproducir hasta el último paso y verificar auto-pausa al llegar al final
  state = practiceReducer(state, { type: 'PLAY', algoId: challenge.id });
  assert.equal(state.isPlaying, true);
  const totalSteps = successEval.trace.length;
  for (let i = 0; i < totalSteps - 1; i += 1) {
    state = practiceReducer(state, { type: 'TICK_PLAY', algoId: challenge.id });
  }
  assert.equal(state.currentStepByAlgo[challenge.id], totalSteps - 1);
  assert.equal(state.isPlaying, false, 'Debe auto-pausarse al llegar al último paso');

  // Reproducir desde el último paso reinicia en 0
  state = practiceReducer(state, { type: 'TOGGLE_PLAY', algoId: challenge.id });
  assert.equal(state.currentStepByAlgo[challenge.id], 0);
  assert.equal(state.isPlaying, true);

  // Pausar y Reiniciar reproducción
  state = practiceReducer(state, { type: 'PAUSE' });
  assert.equal(state.isPlaying, false);
  state = practiceReducer(state, { type: 'NEXT_STEP', algoId: challenge.id });
  state = practiceReducer(state, { type: 'RESET_PLAYBACK', algoId: challenge.id });
  assert.equal(state.currentStepByAlgo[challenge.id], 0);
  assert.equal(state.isPlaying, false);

  // Verificar resaltado de línea activa en el HTML renderizado
  state = practiceReducer(state, { type: 'NEXT_STEP', algoId: challenge.id });
  const htmlActive = renderPractice(PracticeView, {
    state,
    activeAlgoId: challenge.id,
    dispatch: () => {},
    onRunSimulate: () => {}
  });
  assert.match(htmlActive, /Paso 2 de/);
  assert.match(htmlActive, /Paso Anterior/);
  assert.match(htmlActive, /Paso Siguiente/);
  assert.match(htmlActive, /Reproducir/);
  assert.match(htmlActive, /bg-blue-500\/15|bg-amber-500\/20/);

  // Verificar resaltado en rojo cuando el paso actual tiene error (RTE 216)
  const buggyCode = `procedure insertarOrdenado(var l: lista; d: dato);
var
  nue, act, ant: lista;
begin
  new(nue);
  nue^.elem := d;
  act := l;
  ant := l;
  while (act^.elem < d) and (act <> nil) do
  begin
    ant := act;
    act := act^.sig;
  end;
  if (act = l) then l := nue else ant^.sig := nue;
  nue^.sig := act;
end;`;
  const failEval = evaluateChallenge('insertar-ordenado', buggyCode);
  assert.equal(failEval.passed, false);
  const errorIndex = failEval.trace.findIndex((s) => Boolean(s.error));
  assert.ok(errorIndex >= 0);

  let errState = createInitialPracticeState('insertar-ordenado', []);
  errState = practiceReducer(errState, {
    type: 'UPDATE_CODE',
    algoId: 'insertar-ordenado',
    code: buggyCode
  });
  errState = practiceReducer(errState, {
    type: 'EVALUATE_CODE',
    algoId: 'insertar-ordenado',
    result: failEval
  });
  for (let i = 0; i < errorIndex; i += 1) {
    errState = practiceReducer(errState, { type: 'NEXT_STEP', algoId: 'insertar-ordenado' });
  }
  const htmlErr = renderPractice(PracticeView, {
    state: errState,
    activeAlgoId: 'insertar-ordenado',
    dispatch: () => {},
    onRunSimulate: () => {}
  });
  assert.match(htmlErr, /bg-red-500\/20/);
  assert.match(htmlErr, /RTE 216/);
});

test('AC3 - Al aprobar todos los casos muestra "¡Perfecto! ¡Pasado!", persiste en localStorage y muestra check verde', async () => {
  const {
    COMPLETED_STORAGE_KEY,
    PracticeView,
    createInitialPracticeState,
    practiceReducer,
    readCompletedAlgorithms,
    saveCompletedAlgorithms
  } = await loadModule();

  assert.equal(COMPLETED_STORAGE_KEY, 'cadp_practice_completed_v1');

  const memoryStorage = createMemoryStorage();
  assert.deepEqual(readCompletedAlgorithms(memoryStorage), []);

  // Tolerancia ante JSON corrupto
  const corruptStorage = createMemoryStorage({
    [COMPLETED_STORAGE_KEY]: '{not-valid-json'
  });
  assert.deepEqual(readCompletedAlgorithms(corruptStorage), []);

  const challenge = getChallengeById('corte-de-control');
  const passEval = evaluateChallenge(challenge.id, challenge.solutionCode);
  assert.equal(passEval.passed, true);

  let state = createInitialPracticeState(challenge.id, readCompletedAlgorithms(memoryStorage));
  state = practiceReducer(state, {
    type: 'EVALUATE_CODE',
    algoId: challenge.id,
    result: passEval
  });

  assert.ok(state.completedIds.includes(challenge.id));
  saveCompletedAlgorithms(state.completedIds, memoryStorage);

  // Simular recarga leyendo nuevamente desde localStorage
  const reloadedCompleted = readCompletedAlgorithms(memoryStorage);
  assert.deepEqual(reloadedCompleted, ['corte-de-control']);

  const reloadedState = createInitialPracticeState('insertar-ordenado', reloadedCompleted);
  const htmlPassed = renderPractice(PracticeView, {
    state,
    activeAlgoId: challenge.id,
    dispatch: () => {},
    onRunSimulate: () => {}
  });
  assert.match(htmlPassed, /¡Perfecto! ¡Pasado!/);

  // El selector mantiene el check verde tras recargar aunque estemos viendo otro algoritmo
  const htmlReloaded = renderPractice(PracticeView, {
    state: reloadedState,
    activeAlgoId: 'insertar-ordenado',
    dispatch: () => {},
    onRunSimulate: () => {}
  });
  assert.match(htmlReloaded, /data-completed="true"/);
  assert.match(htmlReloaded, /text-emerald-400/);
});

test('AC4 - Al fallar (sintaxis, fuga, caso borde) muestra diagnóstico rojo/ámbar y permite animar cualquier test de la tabla', async () => {
  const {
    PracticeView,
    createInitialPracticeState,
    practiceReducer
  } = await loadModule();

  // 1) Error de sintaxis
  const syntaxEval = evaluateChallenge('insertar-ordenado', 'procedure broken(\nbegin\nend;');
  assert.equal(syntaxEval.passed, false);
  assert.equal(syntaxEval.error.type, 'syntax');

  let syntaxState = createInitialPracticeState('insertar-ordenado', []);
  syntaxState = practiceReducer(syntaxState, {
    type: 'EVALUATE_CODE',
    algoId: 'insertar-ordenado',
    result: syntaxEval
  });
  assert.equal(syntaxState.isPlaying, false);

  const htmlSyntax = renderPractice(PracticeView, {
    state: syntaxState,
    activeAlgoId: 'insertar-ordenado',
    dispatch: () => {},
    onRunSimulate: () => {}
  });
  assert.match(htmlSyntax, /Error de Sintaxis/i);
  assert.match(htmlSyntax, /border-red-500/);

  // 2) Error en caso borde + selección de cualquier test de la tabla
  const missingHeadCheckCode = `procedure insertarOrdenado(var l: lista; d: dato);
var
  nue, act, ant: lista;
begin
  new(nue);
  nue^.elem := d;
  act := l;
  ant := l;
  while (act <> nil) and (act^.elem < d) do
  begin
    ant := act;
    act := act^.sig;
  end;
  ant^.sig := nue;
  nue^.sig := act;
end;`;
  const edgeEval = evaluateChallenge('insertar-ordenado', missingHeadCheckCode);
  assert.equal(edgeEval.passed, false);
  assert.ok(edgeEval.testResults.length >= 4);

  let state = createInitialPracticeState('insertar-ordenado', []);
  state = practiceReducer(state, {
    type: 'EVALUATE_CODE',
    algoId: 'insertar-ordenado',
    result: edgeEval
  });

  // Seleccionar explícitamente el caso principal (aprobado) y luego un caso borde fallido
  state = practiceReducer(state, {
    type: 'SELECT_TEST',
    algoId: 'insertar-ordenado',
    testId: 'main'
  });
  assert.equal(state.selectedTestIdByAlgo['insertar-ordenado'], 'main');
  assert.equal(state.currentStepByAlgo['insertar-ordenado'], 0);

  state = practiceReducer(state, {
    type: 'SELECT_TEST',
    algoId: 'insertar-ordenado',
    testId: 'edge-empty'
  });
  assert.equal(state.selectedTestIdByAlgo['insertar-ordenado'], 'edge-empty');
  assert.equal(state.currentStepByAlgo['insertar-ordenado'], 0);

  const htmlEdge = renderPractice(PracticeView, {
    state,
    activeAlgoId: 'insertar-ordenado',
    dispatch: () => {},
    onRunSimulate: () => {}
  });
  assert.match(htmlEdge, /Casos de Prueba/);
  assert.match(htmlEdge, /Lista vacía: \[\] \+ 15/);
  assert.match(htmlEdge, /Inserción en el medio/);
});

test('AC5 - Pista progresiva, Ver solución con confirmación y Reiniciar mantienen consistencia de reproducción', async () => {
  const {
    PracticeView,
    createInitialPracticeState,
    practiceReducer
  } = await loadModule();

  const challenge = getChallengeById('busqueda-dicotomica');
  const passEval = evaluateChallenge(challenge.id, challenge.solutionCode);

  let state = createInitialPracticeState(challenge.id, []);
  state = practiceReducer(state, {
    type: 'UPDATE_CODE',
    algoId: challenge.id,
    code: challenge.solutionCode
  });
  state = practiceReducer(state, {
    type: 'EVALUATE_CODE',
    algoId: challenge.id,
    result: passEval
  });
  state = practiceReducer(state, { type: 'NEXT_STEP', algoId: challenge.id });
  state = practiceReducer(state, { type: 'PLAY', algoId: challenge.id });

  // Click en "Pista" no interrumpe reproducción ni cambia el paso actual
  state = practiceReducer(state, { type: 'REVEAL_HINT', algoId: challenge.id });
  assert.equal(state.hintsRevealedByAlgo[challenge.id], 1);
  assert.equal(state.isPlaying, true);
  assert.equal(state.currentStepByAlgo[challenge.id], 1);

  state = practiceReducer(state, { type: 'REVEAL_HINT', algoId: challenge.id });
  state = practiceReducer(state, { type: 'REVEAL_HINT', algoId: challenge.id });
  state = practiceReducer(state, { type: 'REVEAL_HINT', algoId: challenge.id }); // tope en 3
  assert.equal(state.hintsRevealedByAlgo[challenge.id], 3);

  // Click en "Ver solución" abre confirmación sin sobrescribir ni romper reproducción
  state = practiceReducer(state, { type: 'REQUEST_SOLUTION' });
  assert.equal(state.confirmSolution, true);
  assert.equal(state.isPlaying, true);

  const htmlConfirm = renderPractice(PracticeView, {
    state,
    activeAlgoId: challenge.id,
    dispatch: () => {},
    onRunSimulate: () => {}
  });
  assert.match(htmlConfirm, /¿Seguro que querés cargar la solución\?/);
  assert.match(htmlConfirm, /Pista \(3\/3\)/);

  // Cancelar confirmación deja todo intacto
  state = practiceReducer(state, { type: 'CANCEL_SOLUTION' });
  assert.equal(state.confirmSolution, false);
  assert.equal(state.isPlaying, true);
  assert.equal(state.currentStepByAlgo[challenge.id], 1);

  // Confirmar solución reemplaza código y limpia simulación consistentemente
  state = practiceReducer(state, {
    type: 'UPDATE_CODE',
    algoId: challenge.id,
    code: 'procedure dummy; begin end;'
  });
  state = practiceReducer(state, { type: 'REQUEST_SOLUTION' });
  state = practiceReducer(state, { type: 'CONFIRM_SOLUTION', algoId: challenge.id });
  assert.equal(state.confirmSolution, false);
  assert.equal(state.draftsByAlgo[challenge.id], challenge.solutionCode);
  assert.equal(state.resultsByAlgo[challenge.id], null);
  assert.equal(state.currentStepByAlgo[challenge.id], 0);
  assert.equal(state.isPlaying, false);

  // Reiniciar restaura starterCode, limpia simulación y conserva completedIds
  state = practiceReducer(state, {
    type: 'EVALUATE_CODE',
    algoId: challenge.id,
    result: passEval
  });
  assert.ok(state.completedIds.includes(challenge.id));

  state = practiceReducer(state, { type: 'RESET_CHALLENGE', algoId: challenge.id });
  assert.equal(state.draftsByAlgo[challenge.id], challenge.starterCode);
  assert.equal(state.resultsByAlgo[challenge.id], null);
  assert.equal(state.currentStepByAlgo[challenge.id], 0);
  assert.equal(state.isPlaying, false);
  assert.equal(state.hintsRevealedByAlgo[challenge.id], 0);
  assert.ok(state.completedIds.includes(challenge.id));
});

test('AC1/AC2/AC3 - Estética IDE oscura (lab-panel, lab-elevated, lab-inset, hairline, font-display, tabular-nums) sin slate-* ni sombras pesadas', async () => {
  const mod = await loadModule();
  const {
    default: AlgorithmPractice,
    PracticeView,
    createInitialPracticeState,
    practiceReducer
  } = mod;

  // Invariantes de exportaciones
  for (const key of [
    'COMPLETED_STORAGE_KEY',
    'PracticeView',
    'createInitialPracticeState',
    'practiceReducer',
    'readCompletedAlgorithms',
    'saveCompletedAlgorithms',
    'default'
  ]) {
    assert.ok(key in mod, `Debe exportar ${key}`);
  }

  const htmlDefault = renderPractice(AlgorithmPractice);
  assert.match(htmlDefault, /Modo Práctica: Programá y Simulá en Pascal/);
  assert.match(htmlDefault, /font-display/);
  assert.match(htmlDefault, /lab-panel/);
  assert.match(htmlDefault, /bg-lab-elevated/);
  assert.match(htmlDefault, /bg-lab-inset/);
  assert.match(htmlDefault, /border-white\/\[0\.08\]/);
  assert.match(htmlDefault, /tabular-nums/);
  assert.match(htmlDefault, /insertarOrdenado\.pas/);
  assert.match(htmlDefault, /bg-blue-600 hover:bg-blue-500 text-white/);
  assert.doesNotMatch(htmlDefault, /\bslate-\d+/);
  assert.doesNotMatch(htmlDefault, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);

  // Verificar estado aprobado (¡Perfecto! ¡Pasado!) y selector completado seleccionado sin slate-* ni sombras pesadas
  const challenge = getChallengeById('corte-de-control');
  const passEval = evaluateChallenge(challenge.id, challenge.solutionCode);
  let state = createInitialPracticeState(challenge.id, [challenge.id]);
  state = practiceReducer(state, {
    type: 'EVALUATE_CODE',
    algoId: challenge.id,
    result: passEval
  });
  state = practiceReducer(state, { type: 'REVEAL_HINT', algoId: challenge.id });
  state = practiceReducer(state, { type: 'REQUEST_SOLUTION' });

  const htmlPassed = renderPractice(PracticeView, {
    state,
    activeAlgoId: challenge.id,
    dispatch: () => {},
    onRunSimulate: () => {}
  });
  assert.match(htmlPassed, /¡Perfecto! ¡Pasado!/);
  assert.match(htmlPassed, /data-completed="true"/);
  assert.match(htmlPassed, /text-emerald-400/);
  assert.doesNotMatch(htmlPassed, /\bslate-\d+/);
  assert.doesNotMatch(htmlPassed, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);

  // Verificar estado de error (sintaxis y caso fallido) sin slate-* ni sombras pesadas
  const syntaxEval = evaluateChallenge('insertar-ordenado', 'procedure broken(\nbegin\nend;');
  let errState = createInitialPracticeState('insertar-ordenado', []);
  errState = practiceReducer(errState, {
    type: 'EVALUATE_CODE',
    algoId: 'insertar-ordenado',
    result: syntaxEval
  });
  const htmlErr = renderPractice(PracticeView, {
    state: errState,
    activeAlgoId: 'insertar-ordenado',
    dispatch: () => {},
    onRunSimulate: () => {}
  });
  assert.match(htmlErr, /border-red-500/);
  assert.doesNotMatch(htmlErr, /\bslate-\d+/);
  assert.doesNotMatch(htmlErr, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);
});

test('AC2 - Filtro por categoría (Todos, Listas, Vectores, Patrones), 10 desafíos y contador Completados: X/10', async () => {
  const {
    default: AlgorithmPractice,
    PracticeView,
    CATEGORY_FILTERS,
    filterPracticeChallenges,
    createInitialPracticeState,
    practiceReducer
  } = await loadModule();

  assert.deepEqual(CATEGORY_FILTERS, ['Todos', 'Listas', 'Vectores', 'Patrones']);
  assert.equal(PRACTICE_CHALLENGES.length, 10);
  assert.equal(filterPracticeChallenges('Todos').length, 10);
  assert.equal(filterPracticeChallenges('Listas').length, 5);
  assert.equal(filterPracticeChallenges('Vectores').length, 4);
  assert.equal(filterPracticeChallenges('Patrones').length, 1);
  assert.equal(filterPracticeChallenges('Patrones')[0].id, 'corte-de-control');

  // Reducer: SET_CATEGORY actualiza categoryFilter sin perder selectedAlgoId ni borradores
  let state = createInitialPracticeState('agregar-atras', ['insertar-ordenado', 'agregar-atras']);
  assert.equal(state.categoryFilter, 'Todos');
  state = practiceReducer(state, {
    type: 'UPDATE_CODE',
    algoId: 'agregar-atras',
    code: 'procedure custom; begin end;'
  });
  state = practiceReducer(state, { type: 'SET_CATEGORY', category: 'Vectores' });
  assert.equal(state.categoryFilter, 'Vectores');
  assert.equal(state.selectedAlgoId, 'agregar-atras');
  assert.equal(state.draftsByAlgo['agregar-atras'], 'procedure custom; begin end;');
  state = practiceReducer(state, { type: 'SET_CATEGORY', category: 'Invalida' });
  assert.equal(state.categoryFilter, 'Todos');

  // Render por defecto ('Todos'): muestra los 4 filtros, los 10 desafíos, texto dinámico y contador X/10
  const htmlAll = renderPractice(AlgorithmPractice);
  assert.match(htmlAll, /role="group"[^>]*aria-label="Filtrar desafíos por categoría"/);
  assert.match(htmlAll, /Elegí uno de los 10 algoritmos canónicos/);
  assert.match(htmlAll, /Completados:\s*<strong[^>]*>0\/10<\/strong>/);
  for (const cat of CATEGORY_FILTERS) {
    assert.ok(htmlAll.includes(`>${cat}</button>`), `Debe mostrar botón de filtro ${cat}`);
  }
  for (const challenge of PRACTICE_CHALLENGES) {
    assert.ok(htmlAll.includes(challenge.title), `Bajo Todos debe mostrar ${challenge.title}`);
  }

  // Contador Completados: 2/10 cuando hay 2 completados
  const htmlCompletedCount = renderPractice(PracticeView, {
    state,
    activeAlgoId: state.selectedAlgoId,
    dispatch: () => {},
    onRunSimulate: () => {}
  });
  assert.match(htmlCompletedCount, /Completados:\s*<strong[^>]*>2\/10<\/strong>/);

  // Filtrar por Listas, Vectores y Patrones
  for (const cat of ['Listas', 'Vectores', 'Patrones']) {
    const htmlCat = renderPractice(AlgorithmPractice, { initialCategory: cat });
    const expectedIds = new Set(filterPracticeChallenges(cat).map((c) => c.id));
    for (const challenge of PRACTICE_CHALLENGES) {
      const hasButton = htmlCat.includes(`<span>${challenge.title}</span></button>`);
      if (expectedIds.has(challenge.id)) {
        assert.ok(hasButton, `Con filtro '${cat}' debe mostrar '${challenge.title}'`);
      } else {
        assert.ok(!hasButton, `Con filtro '${cat}' no debe mostrar píldora '${challenge.title}'`);
      }
    }
    assert.doesNotMatch(htmlCat, /\bslate-\d+/);
    assert.doesNotMatch(htmlCat, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);
  }
});

test('TASK-003 AC1: createInitialPracticeState inicializa historyByAlgo y selectionByAlgo independientes para los 10 desafíos', async () => {
  const { createInitialPracticeState } = await loadModule();
  const state = createInitialPracticeState('insertar-ordenado', []);

  assert.equal(PRACTICE_CHALLENGES.length, 10);
  assert.ok(state.historyByAlgo && typeof state.historyByAlgo === 'object');
  assert.ok(state.selectionByAlgo && typeof state.selectionByAlgo === 'object');
  assert.deepEqual(
    Object.keys(state.historyByAlgo).sort(),
    PRACTICE_CHALLENGES.map((c) => c.id).sort()
  );
  assert.deepEqual(
    Object.keys(state.selectionByAlgo).sort(),
    PRACTICE_CHALLENGES.map((c) => c.id).sort()
  );

  const historyRefs = new Set();
  const entriesRefs = new Set();
  const selectionRefs = new Set();

  for (const challenge of PRACTICE_CHALLENGES) {
    const history = state.historyByAlgo[challenge.id];
    const selection = state.selectionByAlgo[challenge.id];

    assert.ok(history);
    assert.equal(history.index, 0);
    assert.equal(history.entries.length, 1);
    assert.deepEqual(history.entries[0], {
      code: challenge.starterCode,
      selectionStart: 0,
      selectionEnd: 0
    });
    assert.deepEqual(selection, { selectionStart: 0, selectionEnd: 0 });

    assert.equal(historyRefs.has(history), false);
    assert.equal(entriesRefs.has(history.entries), false);
    assert.equal(selectionRefs.has(selection), false);
    historyRefs.add(history);
    entriesRefs.add(history.entries);
    selectionRefs.add(selection);
  }
});

test('TASK-003 AC2 & AC3: UPDATE_CODE, RESET_CHALLENGE y CONFIRM_SOLUTION registran snapshots y UNDO_CODE/REDO_CODE restauran code y selección exactos', async () => {
  const { createInitialPracticeState, practiceReducer } = await loadModule();
  const algoId = 'insertar-ordenado';
  const challenge = getChallengeById(algoId);

  let state = createInitialPracticeState(algoId, []);

  // No-op en extremos
  assert.equal(practiceReducer(state, { type: 'UNDO_CODE', algoId }), state);
  assert.equal(practiceReducer(state, { type: 'REDO_CODE', algoId }), state);

  // 1) UPDATE_CODE registra snapshot con selección y UNDO/REDO lo restauran
  const draft1 = `${challenge.starterCode}\n{ paso 1 }`;
  const draft2 = `${challenge.starterCode}\n{ paso 2 modificado }`;
  state = practiceReducer(state, {
    type: 'UPDATE_CODE',
    algoId,
    code: draft1,
    selectionStart: 10,
    selectionEnd: 18
  });
  assert.equal(state.draftsByAlgo[algoId], draft1);
  assert.deepEqual(state.selectionByAlgo[algoId], { selectionStart: 10, selectionEnd: 18 });
  assert.equal(state.historyByAlgo[algoId].entries.length, 2);
  assert.equal(state.historyByAlgo[algoId].index, 1);

  state = practiceReducer(state, {
    type: 'UPDATE_CODE',
    algoId,
    code: draft2,
    selectionStart: 25,
    selectionEnd: 25
  });
  assert.equal(state.historyByAlgo[algoId].entries.length, 3);
  assert.equal(state.historyByAlgo[algoId].index, 2);

  state = practiceReducer(state, { type: 'UNDO_CODE', algoId });
  assert.equal(state.draftsByAlgo[algoId], draft1);
  assert.deepEqual(state.selectionByAlgo[algoId], { selectionStart: 10, selectionEnd: 18 });
  assert.equal(state.historyByAlgo[algoId].index, 1);

  state = practiceReducer(state, { type: 'UNDO_CODE', algoId });
  assert.equal(state.draftsByAlgo[algoId], challenge.starterCode);
  assert.deepEqual(state.selectionByAlgo[algoId], { selectionStart: 0, selectionEnd: 0 });
  assert.equal(state.historyByAlgo[algoId].index, 0);

  state = practiceReducer(state, { type: 'REDO_CODE', algoId });
  assert.equal(state.draftsByAlgo[algoId], draft1);
  assert.deepEqual(state.selectionByAlgo[algoId], { selectionStart: 10, selectionEnd: 18 });

  // 2) RESET_CHALLENGE registra snapshot; UNDO_CODE restaura código y selección previos; REDO_CODE vuelve a resetear
  state = practiceReducer(state, { type: 'RESET_CHALLENGE', algoId });
  assert.equal(state.draftsByAlgo[algoId], challenge.starterCode);
  assert.deepEqual(state.selectionByAlgo[algoId], { selectionStart: 0, selectionEnd: 0 });
  assert.equal(state.historyByAlgo[algoId].entries.length, 3);
  assert.equal(state.historyByAlgo[algoId].index, 2);

  state = practiceReducer(state, { type: 'UNDO_CODE', algoId });
  assert.equal(state.draftsByAlgo[algoId], draft1);
  assert.deepEqual(state.selectionByAlgo[algoId], { selectionStart: 10, selectionEnd: 18 });

  state = practiceReducer(state, { type: 'REDO_CODE', algoId });
  assert.equal(state.draftsByAlgo[algoId], challenge.starterCode);
  assert.deepEqual(state.selectionByAlgo[algoId], { selectionStart: 0, selectionEnd: 0 });

  // 3) CONFIRM_SOLUTION registra snapshot; UNDO_CODE restaura código y selección previos; REDO_CODE reaplica solución
  const preSolutionCode = `${challenge.starterCode}\n{ antes de ver solucion }`;
  state = practiceReducer(state, {
    type: 'UPDATE_CODE',
    algoId,
    code: preSolutionCode,
    selectionStart: 5,
    selectionEnd: 14
  });
  state = practiceReducer(state, { type: 'REQUEST_SOLUTION' });
  state = practiceReducer(state, { type: 'CONFIRM_SOLUTION', algoId });
  assert.equal(state.draftsByAlgo[algoId], challenge.solutionCode);
  assert.deepEqual(state.selectionByAlgo[algoId], { selectionStart: 0, selectionEnd: 0 });
  assert.equal(state.confirmSolution, false);

  state = practiceReducer(state, { type: 'UNDO_CODE', algoId });
  assert.equal(state.draftsByAlgo[algoId], preSolutionCode);
  assert.deepEqual(state.selectionByAlgo[algoId], { selectionStart: 5, selectionEnd: 14 });

  state = practiceReducer(state, { type: 'REDO_CODE', algoId });
  assert.equal(state.draftsByAlgo[algoId], challenge.solutionCode);
  assert.deepEqual(state.selectionByAlgo[algoId], { selectionStart: 0, selectionEnd: 0 });
});

test('TASK-003 AC4: SELECT_ALGO preserva intactos borrador, selección e historial historyByAlgo de cada algoritmo sin mezclarlos', async () => {
  const { createInitialPracticeState, practiceReducer } = await loadModule();
  const algoA = 'insertar-ordenado';
  const algoB = 'busqueda-dicotomica';

  let state = createInitialPracticeState(algoA, []);

  // Editar algoA y dejar un estado intermedio con capacidad de redo
  const algoACode1 = 'procedure a1; begin end;';
  const algoACode2 = 'procedure a2; begin x := 1; end;';
  state = practiceReducer(state, {
    type: 'UPDATE_CODE',
    code: algoACode1,
    selectionStart: 10,
    selectionEnd: 12
  });
  state = practiceReducer(state, {
    type: 'UPDATE_CODE',
    code: algoACode2,
    selectionStart: 20,
    selectionEnd: 24
  });
  state = practiceReducer(state, { type: 'UNDO_CODE' });

  const algoAHistoryBeforeSwitch = structuredClone(state.historyByAlgo[algoA]);
  const algoADraftBeforeSwitch = state.draftsByAlgo[algoA];
  const algoASelectionBeforeSwitch = structuredClone(state.selectionByAlgo[algoA]);

  // Cambiar a algoB y realizar múltiples operaciones (editar, confirmar solución, reiniciar, undo)
  state = practiceReducer(state, { type: 'SELECT_ALGO', algoId: algoB });
  assert.equal(state.selectedAlgoId, algoB);
  assert.deepEqual(state.historyByAlgo[algoA], algoAHistoryBeforeSwitch);
  assert.equal(state.draftsByAlgo[algoA], algoADraftBeforeSwitch);
  assert.deepEqual(state.selectionByAlgo[algoA], algoASelectionBeforeSwitch);

  const algoBCode = 'procedure b1; begin y := 2; end;';
  state = practiceReducer(state, {
    type: 'UPDATE_CODE',
    code: algoBCode,
    selectionStart: 4,
    selectionEnd: 9
  });
  state = practiceReducer(state, { type: 'CONFIRM_SOLUTION' });
  state = practiceReducer(state, { type: 'RESET_CHALLENGE' });
  state = practiceReducer(state, { type: 'UNDO_CODE' });

  // algoA debe seguir exactamente intacto
  assert.deepEqual(state.historyByAlgo[algoA], algoAHistoryBeforeSwitch);
  assert.equal(state.draftsByAlgo[algoA], algoADraftBeforeSwitch);
  assert.deepEqual(state.selectionByAlgo[algoA], algoASelectionBeforeSwitch);

  const algoBHistorySnapshot = structuredClone(state.historyByAlgo[algoB]);
  const algoBDraftSnapshot = state.draftsByAlgo[algoB];

  // Volver a algoA y hacer REDO_CODE sobre su propio stack sin afectar a algoB
  state = practiceReducer(state, { type: 'SELECT_ALGO', algoId: algoA });
  assert.equal(state.selectedAlgoId, algoA);
  state = practiceReducer(state, { type: 'REDO_CODE' });
  assert.equal(state.draftsByAlgo[algoA], algoACode2);
  assert.deepEqual(state.selectionByAlgo[algoA], { selectionStart: 20, selectionEnd: 24 });
  assert.deepEqual(state.historyByAlgo[algoB], algoBHistorySnapshot);
  assert.equal(state.draftsByAlgo[algoB], algoBDraftSnapshot);
});

function findReactElements(node, predicate, acc = []) {
  if (!node || typeof node !== 'object') {
    return acc;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      findReactElements(item, predicate, acc);
    }
    return acc;
  }
  if (predicate(node)) {
    acc.push(node);
  }
  if (node.props && node.props.children) {
    findReactElements(node.props.children, predicate, acc);
  }
  return acc;
}

test('TASK-004 AC1: PascalCodeEditor delega Tab y Shift+Tab en applyTabIndent preservando selección y actualizando código', async () => {
  const {
    PascalCodeEditor,
    handlePascalEditorKeyDown,
    restoreTextareaSelection
  } = await loadModule();

  assert.equal(typeof PascalCodeEditor, 'function');
  assert.equal(typeof handlePascalEditorKeyDown, 'function');
  assert.equal(typeof restoreTextareaSelection, 'function');

  // 1) Tab con selección multilínea delega en applyTabIndent(..., false) y no borra el texto seleccionado
  const multiLineCode = 'begin\nx := 1;\ny := 2;\nend;';
  const selStart = 6; // inicio de 'x := 1;'
  const selEnd = 21; // final de 'y := 2;'
  const changes = [];
  let prevented = 0;

  const nextSelTab = handlePascalEditorKeyDown(
    {
      key: 'Tab',
      shiftKey: false,
      currentTarget: { selectionStart: selStart, selectionEnd: selEnd },
      preventDefault: () => {
        prevented += 1;
      }
    },
    {
      code: multiLineCode,
      onChange: (nextCode, nextStart, nextEnd) => {
        changes.push({ nextCode, nextStart, nextEnd });
      }
    }
  );

  assert.equal(prevented, 1);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].nextCode, 'begin\n  x := 1;\n  y := 2;\nend;');
  assert.equal(changes[0].nextStart, 6);
  assert.equal(changes[0].nextEnd, 25);
  assert.deepEqual(nextSelTab, { start: 6, end: 25 });

  // 2) Tab sin selección (cursor colapsado) inserta 2 espacios y avanza el cursor +2
  const collapsedChanges = [];
  let collapsedPrevented = 0;
  const nextSelCollapsed = handlePascalEditorKeyDown(
    {
      key: 'Tab',
      shiftKey: false,
      currentTarget: { selectionStart: 6, selectionEnd: 6 },
      preventDefault: () => {
        collapsedPrevented += 1;
      }
    },
    {
      code: multiLineCode,
      onChange: (nextCode, nextStart, nextEnd) => {
        collapsedChanges.push({ nextCode, nextStart, nextEnd });
      }
    }
  );

  assert.equal(collapsedPrevented, 1);
  assert.equal(collapsedChanges[0].nextCode, 'begin\n  x := 1;\ny := 2;\nend;');
  assert.equal(collapsedChanges[0].nextStart, 8);
  assert.equal(collapsedChanges[0].nextEnd, 8);
  assert.deepEqual(nextSelCollapsed, { start: 8, end: 8 });

  // 3) Shift+Tab delega en applyTabIndent(..., true) y desindenta preservando rango relativo
  const shiftChanges = [];
  let shiftPrevented = 0;
  const nextSelShift = handlePascalEditorKeyDown(
    {
      key: 'Tab',
      shiftKey: true,
      currentTarget: { selectionStart: 6, selectionEnd: 25 },
      preventDefault: () => {
        shiftPrevented += 1;
      }
    },
    {
      code: changes[0].nextCode,
      onChange: (nextCode, nextStart, nextEnd) => {
        shiftChanges.push({ nextCode, nextStart, nextEnd });
      }
    }
  );

  assert.equal(shiftPrevented, 1);
  assert.equal(shiftChanges[0].nextCode, multiLineCode);
  assert.equal(shiftChanges[0].nextStart, 6);
  assert.equal(shiftChanges[0].nextEnd, 21);
  assert.deepEqual(nextSelShift, { start: 6, end: 21 });

  // 4) restoreTextareaSelection aplica y clampa setSelectionRange en el DOM del textarea
  let appliedRange = null;
  const fakeTextarea = {
    value: changes[0].nextCode,
    selectionStart: changes[0].nextCode.length,
    selectionEnd: changes[0].nextCode.length,
    setSelectionRange(s, e) {
      appliedRange = [s, e];
      this.selectionStart = s;
      this.selectionEnd = e;
    }
  };
  restoreTextareaSelection(fakeTextarea, 6, 25);
  assert.deepEqual(appliedRange, [6, 25]);
  assert.equal(fakeTextarea.selectionStart, 6);
  assert.equal(fakeTextarea.selectionEnd, 25);

  // Rangos invertidos se normalizan a [min, max]
  restoreTextareaSelection(fakeTextarea, 25, 6);
  assert.equal(fakeTextarea.selectionStart, 6);
  assert.equal(fakeTextarea.selectionEnd, 25);
  restoreTextareaSelection(fakeTextarea, 22, 4);
  assert.deepEqual(appliedRange, [4, 22]);

  // 5) Shift+Tab sin indentación previene foco pero NO llama a onChange
  const noOpChanges = [];
  let noOpPrevented = 0;
  const noOpSel = handlePascalEditorKeyDown(
    {
      key: 'Tab',
      shiftKey: true,
      currentTarget: { selectionStart: 0, selectionEnd: 5 },
      preventDefault: () => {
        noOpPrevented += 1;
      }
    },
    {
      code: multiLineCode,
      onChange: (nextCode, nextStart, nextEnd) => {
        noOpChanges.push({ nextCode, nextStart, nextEnd });
      }
    }
  );
  assert.equal(noOpPrevented, 1);
  assert.equal(noOpChanges.length, 0);
  assert.equal(noOpSel, null);

  // 6) Ctrl+Tab, Meta+Tab y Alt+Tab NO ejecutan preventDefault ni modifican el código
  for (const mod of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { ctrlKey: true, shiftKey: true }]) {
    let modPrevented = 0;
    const modChanges = [];
    const modRes = handlePascalEditorKeyDown(
      {
        key: 'Tab',
        ...mod,
        currentTarget: { selectionStart: 0, selectionEnd: 5 },
        preventDefault: () => {
          modPrevented += 1;
        }
      },
      {
        code: multiLineCode,
        onChange: (nextCode, nextStart, nextEnd) => {
          modChanges.push({ nextCode, nextStart, nextEnd });
        }
      }
    );
    assert.equal(modPrevented, 0);
    assert.equal(modChanges.length, 0);
    assert.equal(modRes, null);
  }
});

test('TASK-004 AC2: Atajos Ctrl/Cmd+Z, Ctrl+Y, Ctrl/Cmd+Shift+Z ejecutan preventDefault y disparan UNDO_CODE/REDO_CODE restaurando código y selección', async () => {
  const {
    PracticeView,
    PascalCodeEditor,
    createInitialPracticeState,
    practiceReducer,
    handlePascalEditorKeyDown
  } = await loadModule();

  const algoId = 'insertar-ordenado';
  let state = createInitialPracticeState(algoId, []);
  const dispatched = [];
  const dispatch = (action) => {
    dispatched.push(action);
    state = practiceReducer(state, action);
  };

  // Montar árbol de PracticeView para obtener props reales de PascalCodeEditor
  let tree = PracticeView({
    state,
    activeAlgoId: algoId,
    dispatch,
    onRunSimulate: () => {}
  });
  let editorEl = findReactElements(tree, (el) => el.type === PascalCodeEditor)[0];
  assert.ok(editorEl, 'PracticeView debe renderizar PascalCodeEditor');
  assert.equal(editorEl.props.canUndo, false);
  assert.equal(editorEl.props.canRedo, false);

  // Simular Tab sobre la primera línea en PracticeView -> actualiza código y selección via UPDATE_CODE
  const initialCode = editorEl.props.code;
  handlePascalEditorKeyDown(
    {
      key: 'Tab',
      shiftKey: false,
      currentTarget: { selectionStart: 0, selectionEnd: 10 },
      preventDefault: () => {}
    },
    editorEl.props
  );

  assert.equal(dispatched.at(-1)?.type, 'UPDATE_CODE');
  assert.equal(state.draftsByAlgo[algoId].startsWith('  '), true);
  assert.equal(state.selectionByAlgo[algoId].selectionStart, 0);
  assert.ok(state.selectionByAlgo[algoId].selectionEnd > 10);
  const afterTabCode = state.draftsByAlgo[algoId];
  const afterTabSel = { ...state.selectionByAlgo[algoId] };

  // Re-render PracticeView y probar atajos Undo (Ctrl+Z y Cmd+Z) y Redo (Ctrl+Y, Ctrl+Shift+Z, Cmd+Shift+Z)
  const shortcutCases = [
    { label: 'Ctrl+Z', event: { key: 'z', ctrlKey: true }, expectedAction: 'UNDO_CODE' },
    { label: 'Ctrl+Y', event: { key: 'y', ctrlKey: true }, expectedAction: 'REDO_CODE' },
    { label: 'Cmd+Z', event: { key: 'Z', metaKey: true }, expectedAction: 'UNDO_CODE' },
    {
      label: 'Ctrl+Shift+Z',
      event: { key: 'Z', ctrlKey: true, shiftKey: true },
      expectedAction: 'REDO_CODE'
    },
    {
      label: 'Cmd+Shift+Z',
      event: { key: 'z', metaKey: true, shiftKey: true },
      expectedAction: 'REDO_CODE'
    }
  ];

  for (const { label, event, expectedAction } of shortcutCases) {
    tree = PracticeView({
      state,
      activeAlgoId: algoId,
      dispatch,
      onRunSimulate: () => {}
    });
    editorEl = findReactElements(tree, (el) => el.type === PascalCodeEditor)[0];

    let preventCount = 0;
    handlePascalEditorKeyDown(
      {
        ...event,
        preventDefault: () => {
          preventCount += 1;
        }
      },
      editorEl.props
    );

    assert.equal(preventCount, 1, `${label} debe ejecutar e.preventDefault()`);
    assert.equal(
      dispatched.at(-1)?.type,
      expectedAction,
      `${label} debe disparar ${expectedAction}`
    );

    if (expectedAction === 'UNDO_CODE') {
      assert.equal(state.draftsByAlgo[algoId], initialCode);
      assert.deepEqual(state.selectionByAlgo[algoId], { selectionStart: 0, selectionEnd: 0 });
    } else {
      assert.equal(state.draftsByAlgo[algoId], afterTabCode);
      assert.deepEqual(state.selectionByAlgo[algoId], afterTabSel);
    }
  }

  // Verificar que Alt+Ctrl+Z y Cmd+Y NO interceptan ni previenen el evento
  for (const ignoredEvent of [
    { key: 'z', ctrlKey: true, altKey: true },
    { key: 'y', metaKey: true },
    { key: 'y', ctrlKey: true, metaKey: true }
  ]) {
    let ignoredPrevented = 0;
    const prevLen = dispatched.length;
    handlePascalEditorKeyDown(
      {
        ...ignoredEvent,
        preventDefault: () => {
          ignoredPrevented += 1;
        }
      },
      editorEl.props
    );
    assert.equal(ignoredPrevented, 0);
    assert.equal(dispatched.length, prevLen);
  }

  // Verificar que Shift+Tab sin efecto no agrega snapshots duplicados ni destruye la rama de REDO_CODE
  // Dejar estado con 1 paso de Undo y 1 paso de Redo (canRedo === true)
  handlePascalEditorKeyDown(
    { key: 'z', ctrlKey: true, preventDefault: () => {} },
    editorEl.props
  );
  tree = PracticeView({
    state,
    activeAlgoId: algoId,
    dispatch,
    onRunSimulate: () => {}
  });
  editorEl = findReactElements(tree, (el) => el.type === PascalCodeEditor)[0];
  assert.equal(editorEl.props.canUndo, false);
  assert.equal(editorEl.props.canRedo, true);

  const historySnapshotBeforeNoOp = structuredClone(state.historyByAlgo[algoId]);
  const dispatchLenBeforeNoOp = dispatched.length;
  let noOpShiftPrevented = 0;
  handlePascalEditorKeyDown(
    {
      key: 'Tab',
      shiftKey: true,
      currentTarget: { selectionStart: 0, selectionEnd: 5 },
      preventDefault: () => {
        noOpShiftPrevented += 1;
      }
    },
    editorEl.props
  );
  assert.equal(noOpShiftPrevented, 1);
  assert.equal(dispatched.length, dispatchLenBeforeNoOp);
  assert.deepEqual(state.historyByAlgo[algoId], historySnapshotBeforeNoOp);

  tree = PracticeView({
    state,
    activeAlgoId: algoId,
    dispatch,
    onRunSimulate: () => {}
  });
  editorEl = findReactElements(tree, (el) => el.type === PascalCodeEditor)[0];
  assert.equal(editorEl.props.canUndo, false);
  assert.equal(editorEl.props.canRedo, true);
});

test('TASK-004 AC3: Barra de PascalCodeEditor muestra botones discretos Deshacer y Rehacer con aria-label, title, disabled y estética lab-*', async () => {
  const {
    PracticeView,
    PascalCodeEditor,
    createInitialPracticeState,
    practiceReducer
  } = await loadModule();

  const algoId = 'insertar-ordenado';
  let state = createInitialPracticeState(algoId, []);

  // Estado inicial: ambos Deshacer y Rehacer deshabilitados
  const htmlInitial = renderPractice(PracticeView, {
    state,
    activeAlgoId: algoId,
    dispatch: () => {},
    onRunSimulate: () => {}
  });

  const undoInitialMatch = htmlInitial.match(/<button[^>]*aria-label="Deshacer"[^>]*>/);
  const redoInitialMatch = htmlInitial.match(/<button[^>]*aria-label="Rehacer"[^>]*>/);
  assert.ok(undoInitialMatch, 'Debe renderizar botón Deshacer');
  assert.ok(redoInitialMatch, 'Debe renderizar botón Rehacer');
  assert.match(undoInitialMatch[0], /\btitle="[^"]+"/);
  assert.match(redoInitialMatch[0], /\btitle="[^"]+"/);
  assert.match(undoInitialMatch[0], /\sdisabled=""/);
  assert.match(redoInitialMatch[0], /\sdisabled=""/);
  assert.doesNotMatch(htmlInitial, /\bslate-\d+/);
  assert.doesNotMatch(htmlInitial, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);

  // Tras 2 ediciones: Deshacer habilitado y Rehacer deshabilitado
  state = practiceReducer(state, {
    type: 'UPDATE_CODE',
    algoId,
    code: 'procedure p1; begin end;',
    selectionStart: 5,
    selectionEnd: 5
  });
  state = practiceReducer(state, {
    type: 'UPDATE_CODE',
    algoId,
    code: 'procedure p2; begin end;',
    selectionStart: 12,
    selectionEnd: 12
  });

  const htmlAfterEdit = renderPractice(PracticeView, {
    state,
    activeAlgoId: algoId,
    dispatch: () => {},
    onRunSimulate: () => {}
  });
  const undoMatchEdit = htmlAfterEdit.match(/<button[^>]*aria-label="Deshacer"[^>]*>/);
  const redoMatchEdit = htmlAfterEdit.match(/<button[^>]*aria-label="Rehacer"[^>]*>/);
  assert.ok(undoMatchEdit, 'Debe renderizar botón Deshacer');
  assert.ok(redoMatchEdit, 'Debe renderizar botón Rehacer');
  assert.doesNotMatch(undoMatchEdit[0], /\sdisabled=""/);
  assert.match(redoMatchEdit[0], /\sdisabled=""/);

  // Tras 1 UNDO_CODE: ambos Deshacer y Rehacer habilitados
  state = practiceReducer(state, { type: 'UNDO_CODE', algoId });
  const htmlMiddle = renderPractice(PracticeView, {
    state,
    activeAlgoId: algoId,
    dispatch: () => {},
    onRunSimulate: () => {}
  });
  const undoMatchMid = htmlMiddle.match(/<button[^>]*aria-label="Deshacer"[^>]*>/);
  const redoMatchMid = htmlMiddle.match(/<button[^>]*aria-label="Rehacer"[^>]*>/);
  assert.doesNotMatch(undoMatchMid[0], /\sdisabled=""/);
  assert.doesNotMatch(redoMatchMid[0], /\sdisabled=""/);

  // Tras 2do UNDO_CODE (inicio del stack): Deshacer deshabilitado y Rehacer habilitado
  state = practiceReducer(state, { type: 'UNDO_CODE', algoId });
  const htmlAtStart = renderPractice(PracticeView, {
    state,
    activeAlgoId: algoId,
    dispatch: () => {},
    onRunSimulate: () => {}
  });
  const undoMatchStart = htmlAtStart.match(/<button[^>]*aria-label="Deshacer"[^>]*>/);
  const redoMatchStart = htmlAtStart.match(/<button[^>]*aria-label="Rehacer"[^>]*>/);
  assert.match(undoMatchStart[0], /\sdisabled=""/);
  assert.doesNotMatch(redoMatchStart[0], /\sdisabled=""/);

  // Verificar props onUndo/onRedo de PracticeView hacia PascalCodeEditor y clases lab-*
  const dispatched = [];
  const tree = PracticeView({
    state,
    activeAlgoId: algoId,
    dispatch: (action) => dispatched.push(action),
    onRunSimulate: () => {}
  });
  const editorEl = findReactElements(tree, (el) => el.type === PascalCodeEditor)[0];
  assert.ok(editorEl);
  editorEl.props.onUndo();
  editorEl.props.onRedo();
  assert.deepEqual(dispatched, [
    { type: 'UNDO_CODE', algoId },
    { type: 'REDO_CODE', algoId }
  ]);

  const editorMarkup = renderPractice(PascalCodeEditor, {
    code: 'begin end;',
    fileName: 'test.pas',
    canUndo: true,
    canRedo: true,
    onChange: () => {},
    onUndo: () => {},
    onRedo: () => {},
    onRunSimulate: () => {}
  });
  assert.match(editorMarkup, /bg-lab-surface/);
  assert.match(editorMarkup, /lab-focus/);
  assert.doesNotMatch(editorMarkup, /\bslate-\d+/);
  assert.doesNotMatch(editorMarkup, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);
});

test('TASK-005 AC1/AC2/AC3: prompts estilo examen sin spoilers, starterCode limpio y solutionCode/hints intactos', () => {
  const expectedById = {
    'insertar-ordenado': {
      signature: 'procedure insertarOrdenado(var l: lista; d: dato);',
      varsBlock: 'nue, act, ant: lista;',
      internalVars: ['nue', 'act', 'ant']
    },
    'eliminar-repetidos': {
      signature: 'procedure eliminarRepetidos(var l: lista; var cantElim: integer);',
      varsBlock: 'act, ant, aux: lista;',
      internalVars: ['act', 'ant', 'aux']
    },
    'corte-de-control': {
      signature: 'procedure corteDeControl(l: lista);',
      varsBlock: 'actualCategoria: integer;\n  totalCategoria, totalGeneral: real;',
      internalVars: ['actualCategoria', 'totalCategoria', 'totalGeneral']
    },
    'busqueda-dicotomica': {
      signature: 'function busquedaDicotomica(v: vector; dimL: integer; x: integer): integer;',
      varsBlock: 'pri, ult, medio: integer;\n  encontre: boolean;',
      internalVars: ['pri', 'ult', 'medio', 'encontre']
    },
    'vector-insertar-corrimiento': {
      signature:
        'procedure insertarEnVector(var v: vector; var dimL: integer; dimF: integer; pos: integer; elem: integer; var exito: boolean);',
      varsBlock: 'i: integer;',
      internalVars: ['i']
    },
    'agregar-adelante': {
      signature: 'procedure agregarAdelante(var l: lista; d: integer);',
      varsBlock: 'nue: lista;',
      internalVars: ['nue']
    },
    'agregar-atras': {
      signature: 'procedure agregarAtras(var l, ult: lista; d: integer);',
      varsBlock: 'nue: lista;',
      internalVars: ['nue']
    },
    'eliminar-uno-lista': {
      signature: 'procedure eliminarUno(var l: lista; valor: integer);',
      varsBlock: 'act, ant: lista;',
      internalVars: ['act', 'ant']
    },
    'vector-insertar-ordenado': {
      signature: 'procedure insertarOrdenadoVector(var v: vector; var dimL: integer; valor: integer; var ok: boolean);',
      varsBlock: 'pos, i: integer;',
      internalVars: ['pos', 'i']
    },
    'vector-eliminar-posicion': {
      signature: 'procedure eliminarEnVector(var v: vector; var dimL: integer; pos: integer; var ok: boolean);',
      varsBlock: 'i: integer;',
      internalVars: ['i']
    }
  };

  const spoilerPatterns = [
    /\bdownto\b/i,
    /\bdispose\b/i,
    /\bnew\s*\(/i,
    /nue\^\.sig/i,
    /\bRTE\b/i,
    /\bwhile\b/i,
    /\bfor\b/i,
    /act\s*=\s*l/i,
    /cortocircuito/i,
    /nodos?\s+huérfanos?/i,
    /dimL\s*<\s*dimF/i,
    /1\s*<=\s*pos\s*<=\s*dimL/i,
    /:=/,
    /RANGE_CHECK_ERROR/i
  ];

  assert.equal(PRACTICE_CHALLENGES.length, 10);
  for (const ch of PRACTICE_CHALLENGES) {
    const spec = expectedById[ch.id];
    assert.ok(spec, `Debe existir spec para ${ch.id}`);
    for (const pattern of spoilerPatterns) {
      assert.doesNotMatch(ch.prompt, pattern, `prompt de ${ch.id} contiene spoiler ${pattern}`);
      assert.doesNotMatch(ch.starterCode, pattern, `starterCode de ${ch.id} contiene spoiler ${pattern}`);
    }
    for (const internalVar of spec.internalVars) {
      assert.doesNotMatch(
        ch.prompt,
        new RegExp(`\\b${internalVar}\\b`),
        `prompt de ${ch.id} menciona variable interna '${internalVar}'`
      );
    }
    assert.equal(
      ch.starterCode,
      `${spec.signature}\nvar\n  ${spec.varsBlock}\nbegin\n  { Escribí tu solución aquí }\nend;`
    );
    assert.ok(ch.prompt.includes(spec.signature));
    assert.ok(Array.isArray(ch.hints) && ch.hints.length >= 3);
    assert.equal(ch.solutionCode, ALGORITHMS.find((a) => a.id === ch.id).pascalCode);
  }
});
