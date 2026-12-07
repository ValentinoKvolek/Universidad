import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { applyTabIndent } from '../src/utils/pascalEditorUtils.js';
import { PRACTICE_CHALLENGES, getChallengeById } from '../src/data/practiceChallenges.js';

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
async function loadPracticeModule() {
  if (!cachedMod) {
    cachedMod = await import(componentUrl);
  }
  return cachedMod;
}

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

function renderHtml(Component, props = {}) {
  return renderToStaticMarkup(React.createElement(Component, props));
}

// ---------------------------------------------------------------------------
// 1. applyTabIndent: Tab & Shift+Tab
// ---------------------------------------------------------------------------

test('applyTabIndent - Tab sin selección inserta 2 espacios y avanza el cursor en +2', () => {
  const code = 'begin\nx := 1;\nend;';
  assert.deepEqual(applyTabIndent(code, 6, 6, false), {
    nextCode: 'begin\n  x := 1;\nend;',
    nextStart: 8,
    nextEnd: 8
  });

  // Cursor en medio de una línea
  assert.deepEqual(applyTabIndent('x := 1;', 2, 2, false), {
    nextCode: 'x   := 1;',
    nextStart: 4,
    nextEnd: 4
  });

  // Código vacío al inicio
  assert.deepEqual(applyTabIndent('', 0, 0, false), {
    nextCode: '  ',
    nextStart: 2,
    nextEnd: 2
  });
});

test('applyTabIndent - Tab con selección multilínea y selección total (Ctrl+A, 0..code.length) indenta todas las líneas sin borrar nada y preserva selección del bloque', () => {
  const fullCode = 'procedure p;\nbegin\n  x := 1;\nend;';
  const expectedFull = '  procedure p;\n  begin\n    x := 1;\n  end;';

  assert.deepEqual(applyTabIndent(fullCode, 0, fullCode.length, false), {
    nextCode: expectedFull,
    nextStart: 0,
    nextEnd: expectedFull.length
  });

  // Selección parcial dentro de varias líneas cubre exactamente las líneas del bloque
  const blockCode = 'begin\nx := 1;\ny := 2;\nend;';
  // Desde mitad de 'x := 1;' (8) hasta mitad de 'y := 2;' (17)
  assert.deepEqual(applyTabIndent(blockCode, 8, 17, false), {
    nextCode: 'begin\n  x := 1;\n  y := 2;\nend;',
    nextStart: 6,
    nextEnd: 25
  });
});

test('applyTabIndent - Tab cuando selectionEnd cae al inicio de una línea siguiente no indenta esa línea adicional', () => {
  const code = 'linea1\nlinea2\nlinea3';
  // Índice 14 cae justo después de 'linea2\n', es decir al inicio de 'linea3'
  const res = applyTabIndent(code, 0, 14, false);
  assert.deepEqual(res, {
    nextCode: '  linea1\n  linea2\nlinea3',
    nextStart: 0,
    nextEnd: 17
  });

  // Selección total terminada en '\n' tampoco agrega espacios a la línea vacía final
  assert.deepEqual(applyTabIndent('a\nb\n', 0, 4, false), {
    nextCode: '  a\n  b\n',
    nextStart: 0,
    nextEnd: 7
  });
});

test('applyTabIndent - Shift+Tab desindenta hasta 2 espacios o 1 \\t con cursor colapsado y con selección multilínea', () => {
  // Cursor colapsado: 2 espacios -> quita 2
  assert.deepEqual(applyTabIndent('begin\n  x := 1;', 8, 8, true), {
    nextCode: 'begin\nx := 1;',
    nextStart: 6,
    nextEnd: 6
  });

  // Cursor colapsado dentro de los 2 espacios iniciales -> clampa al inicio de la línea sin cruzar '\n'
  assert.deepEqual(applyTabIndent('begin\n  x := 1;', 7, 7, true), {
    nextCode: 'begin\nx := 1;',
    nextStart: 6,
    nextEnd: 6
  });

  // Cursor colapsado: 1 espacio -> quita 1
  assert.deepEqual(applyTabIndent('begin\n x := 1;', 8, 8, true), {
    nextCode: 'begin\nx := 1;',
    nextStart: 7,
    nextEnd: 7
  });

  // Cursor colapsado: 1 tab (\t) -> quita 1 \t; 2 tabs -> quita solo 1 \t
  assert.deepEqual(applyTabIndent('begin\n\tx := 1;', 8, 8, true), {
    nextCode: 'begin\nx := 1;',
    nextStart: 7,
    nextEnd: 7
  });
  assert.deepEqual(applyTabIndent('\t\tx := 1;', 4, 4, true), {
    nextCode: '\tx := 1;',
    nextStart: 3,
    nextEnd: 3
  });

  // 4 espacios iniciales -> quita exactamente 2 espacios
  assert.deepEqual(applyTabIndent('    x := 1;', 6, 6, true), {
    nextCode: '  x := 1;',
    nextStart: 4,
    nextEnd: 4
  });

  // Selección multilínea mixta (2 espacios, \t, 1 espacio) y línea final no cubierta
  const indented = '  uno\n\tdos\n tres\n  cuatro';
  // start=3 (en 'uno'), end=14 (en 'tres'), cubre líneas 1..3
  assert.deepEqual(applyTabIndent(indented, 3, 14, true), {
    nextCode: 'uno\ndos\ntres\n  cuatro',
    nextStart: 1,
    nextEnd: 10
  });

  // Shift+Tab cuando selectionEnd cae al inicio de línea siguiente no desindenta esa línea
  assert.deepEqual(applyTabIndent('  a\n  b\n  c', 0, 8, true), {
    nextCode: 'a\nb\n  c',
    nextStart: 0,
    nextEnd: 4
  });
});

// ---------------------------------------------------------------------------
// 2. Historial Undo/Redo en practiceReducer, atajos de teclado y UI
// ---------------------------------------------------------------------------

test('Undo/Redo - Ctrl+Z, Ctrl+Y y Ctrl+Shift+Z restauran código y selección tras UPDATE_CODE, Tab/Shift+Tab, RESET_CHALLENGE y CONFIRM_SOLUTION', async () => {
  const {
    PracticeView,
    PascalCodeEditor,
    createInitialPracticeState,
    practiceReducer,
    handlePascalEditorKeyDown
  } = await loadPracticeModule();

  const algoId = 'insertar-ordenado';
  const challenge = getChallengeById(algoId);
  let state = createInitialPracticeState(algoId, []);
  const dispatch = (action) => {
    state = practiceReducer(state, action);
  };

  const getEditorProps = () => {
    const tree = PracticeView({
      state,
      activeAlgoId: algoId,
      dispatch,
      onRunSimulate: () => {}
    });
    return findReactElements(tree, (el) => el.type === PascalCodeEditor)[0].props;
  };

  const triggerShortcut = (event) => {
    let prevented = 0;
    handlePascalEditorKeyDown(
      {
        ...event,
        preventDefault: () => {
          prevented += 1;
        }
      },
      getEditorProps()
    );
    assert.equal(prevented, 1, 'El atajo debe ejecutar preventDefault');
  };

  // A) Escritura normal (UPDATE_CODE)
  const typedCode = `${challenge.starterCode}\n{ linea agregada }`;
  dispatch({
    type: 'UPDATE_CODE',
    algoId,
    code: typedCode,
    selectionStart: 12,
    selectionEnd: 20
  });
  assert.equal(state.draftsByAlgo[algoId], typedCode);
  assert.deepEqual(state.selectionByAlgo[algoId], { selectionStart: 12, selectionEnd: 20 });

  // B) Tab sobre bloque de código (delega en applyTabIndent -> UPDATE_CODE)
  triggerShortcut({
    key: 'Tab',
    shiftKey: false,
    currentTarget: { selectionStart: 0, selectionEnd: 15 }
  });
  const afterTabCode = state.draftsByAlgo[algoId];
  const afterTabSelection = { ...state.selectionByAlgo[algoId] };
  assert.ok(afterTabCode.startsWith('  procedure '));
  assert.equal(afterTabSelection.selectionStart, 0);
  assert.ok(afterTabSelection.selectionEnd > 15);

  // C) Shift+Tab sobre el bloque indentado
  triggerShortcut({
    key: 'Tab',
    shiftKey: true,
    currentTarget: {
      selectionStart: afterTabSelection.selectionStart,
      selectionEnd: afterTabSelection.selectionEnd
    }
  });
  const afterShiftTabCode = state.draftsByAlgo[algoId];
  const afterShiftTabSelection = { ...state.selectionByAlgo[algoId] };
  assert.equal(afterShiftTabCode, typedCode);

  // D) Reiniciar (RESET_CHALLENGE)
  dispatch({ type: 'RESET_CHALLENGE', algoId });
  assert.equal(state.draftsByAlgo[algoId], challenge.starterCode);
  assert.deepEqual(state.selectionByAlgo[algoId], { selectionStart: 0, selectionEnd: 0 });

  // E) Ver solución (REQUEST_SOLUTION -> CONFIRM_SOLUTION)
  dispatch({ type: 'REQUEST_SOLUTION' });
  dispatch({ type: 'CONFIRM_SOLUTION', algoId });
  assert.equal(state.draftsByAlgo[algoId], challenge.solutionCode);
  assert.equal(state.confirmSolution, false);

  // Deshacer paso a paso con Ctrl+Z desde CONFIRM_SOLUTION hasta estado inicial
  triggerShortcut({ key: 'z', ctrlKey: true }); // vuelve a RESET_CHALLENGE
  assert.equal(state.draftsByAlgo[algoId], challenge.starterCode);

  triggerShortcut({ key: 'z', ctrlKey: true }); // vuelve a afterShiftTab
  assert.equal(state.draftsByAlgo[algoId], afterShiftTabCode);
  assert.deepEqual(state.selectionByAlgo[algoId], afterShiftTabSelection);

  triggerShortcut({ key: 'z', ctrlKey: true }); // vuelve a afterTab
  assert.equal(state.draftsByAlgo[algoId], afterTabCode);
  assert.deepEqual(state.selectionByAlgo[algoId], afterTabSelection);

  triggerShortcut({ key: 'z', ctrlKey: true }); // vuelve a typedCode
  assert.equal(state.draftsByAlgo[algoId], typedCode);
  assert.deepEqual(state.selectionByAlgo[algoId], { selectionStart: 12, selectionEnd: 20 });

  triggerShortcut({ key: 'z', ctrlKey: true }); // vuelve a starterCode inicial
  assert.equal(state.draftsByAlgo[algoId], challenge.starterCode);
  assert.deepEqual(state.selectionByAlgo[algoId], { selectionStart: 0, selectionEnd: 0 });

  // Rehacer paso a paso alternando Ctrl+Y y Ctrl+Shift+Z
  triggerShortcut({ key: 'y', ctrlKey: true }); // typedCode
  assert.equal(state.draftsByAlgo[algoId], typedCode);
  assert.deepEqual(state.selectionByAlgo[algoId], { selectionStart: 12, selectionEnd: 20 });

  triggerShortcut({ key: 'Z', ctrlKey: true, shiftKey: true }); // afterTab
  assert.equal(state.draftsByAlgo[algoId], afterTabCode);
  assert.deepEqual(state.selectionByAlgo[algoId], afterTabSelection);

  triggerShortcut({ key: 'y', ctrlKey: true }); // afterShiftTab
  assert.equal(state.draftsByAlgo[algoId], afterShiftTabCode);
  assert.deepEqual(state.selectionByAlgo[algoId], afterShiftTabSelection);

  triggerShortcut({ key: 'z', ctrlKey: true, shiftKey: true }); // RESET_CHALLENGE
  assert.equal(state.draftsByAlgo[algoId], challenge.starterCode);

  triggerShortcut({ key: 'y', ctrlKey: true }); // CONFIRM_SOLUTION
  assert.equal(state.draftsByAlgo[algoId], challenge.solutionCode);
});

test('Historial Undo/Redo - SELECT_ALGO mantiene historiales, borradores y selecciones completamente aislados por algoritmo', async () => {
  const { createInitialPracticeState, practiceReducer } = await loadPracticeModule();

  const algoA = 'agregar-adelante';
  const algoB = 'vector-eliminar-posicion';
  let state = createInitialPracticeState(algoA, []);

  // Trabajar en algoA
  state = practiceReducer(state, {
    type: 'UPDATE_CODE',
    code: 'procedure a1; begin end;',
    selectionStart: 4,
    selectionEnd: 9
  });
  state = practiceReducer(state, {
    type: 'UPDATE_CODE',
    code: 'procedure a2; begin end;',
    selectionStart: 10,
    selectionEnd: 14
  });
  state = practiceReducer(state, { type: 'UNDO_CODE' });
  assert.equal(state.draftsByAlgo[algoA], 'procedure a1; begin end;');

  const snapshotHistoryA = structuredClone(state.historyByAlgo[algoA]);
  const snapshotSelectionA = structuredClone(state.selectionByAlgo[algoA]);

  // Cambiar a algoB y operar en él
  state = practiceReducer(state, { type: 'SELECT_ALGO', algoId: algoB });
  assert.equal(state.selectedAlgoId, algoB);
  // algoB parte sin undo/redo pendiente
  assert.equal(practiceReducer(state, { type: 'UNDO_CODE' }), state);

  state = practiceReducer(state, {
    type: 'UPDATE_CODE',
    code: 'procedure b1; begin end;',
    selectionStart: 2,
    selectionEnd: 6
  });
  state = practiceReducer(state, { type: 'CONFIRM_SOLUTION' });
  state = practiceReducer(state, { type: 'RESET_CHALLENGE' });

  // algoA permanece idéntico sin contaminación
  assert.deepEqual(state.historyByAlgo[algoA], snapshotHistoryA);
  assert.deepEqual(state.selectionByAlgo[algoA], snapshotSelectionA);
  assert.equal(state.draftsByAlgo[algoA], 'procedure a1; begin end;');

  const snapshotHistoryB = structuredClone(state.historyByAlgo[algoB]);

  // Volver a algoA y rehacer sobre su propio historial sin alterar algoB
  state = practiceReducer(state, { type: 'SELECT_ALGO', algoId: algoA });
  state = practiceReducer(state, { type: 'REDO_CODE' });
  assert.equal(state.draftsByAlgo[algoA], 'procedure a2; begin end;');
  assert.deepEqual(state.selectionByAlgo[algoA], { selectionStart: 10, selectionEnd: 14 });
  assert.deepEqual(state.historyByAlgo[algoB], snapshotHistoryB);
});

test('UI y Auditoría Visual - AlgorithmPractice y PracticeView renderizan botones Deshacer/Rehacer con estética lab-* sin slate-* ni sombras prohibidas', async () => {
  const {
    default: AlgorithmPractice,
    PracticeView,
    createInitialPracticeState,
    practiceReducer
  } = await loadPracticeModule();

  // Render completo de AlgorithmPractice
  const fullHtml = renderHtml(AlgorithmPractice);
  assert.match(fullHtml, /aria-label="Deshacer"/);
  assert.match(fullHtml, /aria-label="Rehacer"/);
  assert.match(fullHtml, /\blab-panel\b/);
  assert.match(fullHtml, /\bbg-lab-surface\b/);
  assert.match(fullHtml, /\bbg-lab-elevated\b/);
  assert.match(fullHtml, /\blab-focus\b/);
  assert.doesNotMatch(fullHtml, /\bslate-\d+/);
  assert.doesNotMatch(fullHtml, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);

  // Estados disabled/enabled en PracticeView
  const algoId = 'insertar-ordenado';
  let state = createInitialPracticeState(algoId, []);
  const htmlInitial = renderHtml(PracticeView, {
    state,
    activeAlgoId: algoId,
    dispatch: () => {},
    onRunSimulate: () => {}
  });
  const undoDisabled = htmlInitial.match(/<button[^>]*aria-label="Deshacer"[^>]*>/);
  const redoDisabled = htmlInitial.match(/<button[^>]*aria-label="Rehacer"[^>]*>/);
  assert.ok(undoDisabled && /\sdisabled=""/.test(undoDisabled[0]));
  assert.ok(redoDisabled && /\sdisabled=""/.test(redoDisabled[0]));

  state = practiceReducer(state, {
    type: 'UPDATE_CODE',
    algoId,
    code: 'procedure edited; begin end;',
    selectionStart: 5,
    selectionEnd: 5
  });
  const htmlEdited = renderHtml(PracticeView, {
    state,
    activeAlgoId: algoId,
    dispatch: () => {},
    onRunSimulate: () => {}
  });
  const undoEnabled = htmlEdited.match(/<button[^>]*aria-label="Deshacer"[^>]*>/);
  const redoStillDisabled = htmlEdited.match(/<button[^>]*aria-label="Rehacer"[^>]*>/);
  assert.ok(undoEnabled && !/\sdisabled=""/.test(undoEnabled[0]));
  assert.ok(redoStillDisabled && /\sdisabled=""/.test(redoStillDisabled[0]));
  assert.doesNotMatch(htmlEdited, /\bslate-\d+/);
  assert.doesNotMatch(htmlEdited, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);

  state = practiceReducer(state, { type: 'UNDO_CODE', algoId });
  const htmlUndone = renderHtml(PracticeView, {
    state,
    activeAlgoId: algoId,
    dispatch: () => {},
    onRunSimulate: () => {}
  });
  const redoEnabled = htmlUndone.match(/<button[^>]*aria-label="Rehacer"[^>]*>/);
  assert.ok(redoEnabled && !/\sdisabled=""/.test(redoEnabled[0]));
});

// ---------------------------------------------------------------------------
// 3. Consignas sin spoilers en PRACTICE_CHALLENGES
// ---------------------------------------------------------------------------

test('Consignas sin spoilers - los 10 desafíos carecen de términos prohibidos en prompt/starterCode, incluyen placeholder y mantienen hints pedagógicos', () => {
  assert.equal(PRACTICE_CHALLENGES.length, 10);

  const forbiddenTerms = [
    { label: 'downto', regex: /\bdownto\b/i },
    { label: 'dispose', regex: /\bdispose\b/i },
    { label: 'new(', regex: /\bnew\s*\(/i },
    { label: 'nue^.sig', regex: /nue\^\.sig/i },
    { label: 'RTE', regex: /\bRTE\b/i },
    { label: 'while', regex: /\bwhile\b/i },
    { label: 'act = l', regex: /act\s*=\s*l/i },
    { label: 'cortocircuito', regex: /cortocircuito/i },
    { label: 'nodos huérfanos', regex: /nodos?\s+huérfanos?/i }
  ];

  for (const challenge of PRACTICE_CHALLENGES) {
    for (const { label, regex } of forbiddenTerms) {
      assert.doesNotMatch(
        challenge.prompt,
        regex,
        `El prompt de '${challenge.id}' no debe contener spoiler '${label}'`
      );
      assert.doesNotMatch(
        challenge.starterCode,
        regex,
        `El starterCode de '${challenge.id}' no debe contener spoiler '${label}'`
      );
    }

    assert.ok(
      challenge.starterCode.includes('{ Escribí tu solución aquí }'),
      `El starterCode de '${challenge.id}' debe incluir '{ Escribí tu solución aquí }'`
    );

    assert.ok(
      Array.isArray(challenge.hints) && challenge.hints.length >= 3,
      `El desafío '${challenge.id}' debe conservar sus pistas pedagógicas en hints`
    );
    for (const hint of challenge.hints) {
      assert.equal(typeof hint, 'string');
      assert.ok(hint.trim().length > 0, `Cada pista de '${challenge.id}' debe tener texto no vacío`);
    }
  }
});
