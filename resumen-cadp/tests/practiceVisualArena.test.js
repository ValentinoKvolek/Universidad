import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { simulatePascal } from '../src/engine/pascalSimulator.js';
import { getChallengeById, evaluateChallenge } from '../src/data/practiceChallenges.js';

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
  path.resolve(__dirname, '../src/components/PracticeVisualArena.jsx')
).href;

let cachedComponent = null;
async function loadPracticeVisualArena() {
  if (!cachedComponent) {
    const mod = await import(componentUrl);
    cachedComponent = mod.default;
  }
  return cachedComponent;
}

function renderArena(Component, props) {
  return renderToStaticMarkup(React.createElement(Component, props));
}

test('Estado vacío (step = null): muestra invitación a ejecutar y simular sin desbordar', async () => {
  const PracticeVisualArena = await loadPracticeVisualArena();
  const html = renderArena(PracticeVisualArena, {
    step: null,
    kind: 'list',
    hasError: false
  });

  assert.match(html, /Ejecutar y Simular/);
  assert.match(html, /overflow-x-auto/);
});

test('AC1 - Lista enlazada vacía: renderiza L apuntando a nil', async () => {
  const PracticeVisualArena = await loadPracticeVisualArena();
  const emptyStep = {
    stepIndex: 0,
    line: 4,
    explanation: 'Lista vacía inicial.',
    error: null,
    heap: {},
    listOrder: [],
    pointers: { l: null, act: null, ant: null },
    vector: null,
    variables: { d: 15 },
    output: []
  };

  const html = renderArena(PracticeVisualArena, {
    step: emptyStep,
    kind: 'list'
  });

  assert.match(html, />L</);
  assert.match(html, />nil</);
  assert.match(html, /d/);
  assert.match(html, /15/);
});

test('AC1 - Lista enlazada con nodos, punteros activos (act, ant, aux) y nodo en Heap sin enlazar (nue)', async () => {
  const PracticeVisualArena = await loadPracticeVisualArena();
  const challenge = getChallengeById('insertar-ordenado');
  const sim = simulatePascal(challenge.solutionCode, challenge.mainTest.initialState);
  assert.equal(sim.ok, true);

  // Buscar un paso donde `nue` exista en el heap sin estar todavía en listOrder
  const unlinkedStep = sim.steps.find((s) => {
    const nueId = s.pointers?.nue;
    return typeof nueId === 'string' && !s.listOrder.includes(nueId) && s.heap[nueId];
  });
  assert.ok(unlinkedStep, 'Debe existir un paso con nue en Heap sin enlazar');

  const html = renderArena(PracticeVisualArena, {
    step: unlinkedStep,
    kind: 'list'
  });

  assert.match(html, />10</);
  assert.match(html, />25</);
  assert.match(html, />40</);
  assert.match(html, />28</);
  assert.match(html, /\^sig/);
  assert.match(html, />nue</);
  assert.match(html, /Heap/i);
  assert.match(html, />nil</);
});

test('AC1 & AC3 - Nodos huérfanos (fuga de memoria) son visibles explícitamente', async () => {
  const PracticeVisualArena = await loadPracticeVisualArena();
  const buggyCode = `procedure eliminarRepetidos(var l: lista; var cantElim: integer);
var
  act, ant: lista;
begin
  cantElim := 0;
  act := l;
  ant := nil;
  while (act <> nil) do
  begin
    if (ant <> nil) and (act^.elem = ant^.elem) then
    begin
      ant^.sig := act^.sig;
      cantElim := cantElim + 1;
      act := ant^.sig;
    end
    else
    begin
      ant := act;
      act := act^.sig;
    end;
  end;
end;`;

  const evaluation = evaluateChallenge('eliminar-repetidos', buggyCode);
  assert.equal(evaluation.passed, false);
  const errorStep = evaluation.trace.find((s) => s.error !== null);
  assert.ok(errorStep, 'Debe existir el paso final con error de fuga de memoria');

  const html = renderArena(PracticeVisualArena, {
    step: errorStep,
    kind: 'list',
    hasError: true
  });

  assert.match(html, /huérfano|fuga de memoria/i);
  assert.match(html, /border-red-500/);
  assert.match(html, /MEMORY_LEAK|Fuga de memoria/i);
});

test('AC1 & AC3 - Puntero colgante sobre memoria liberada (freed: true) es visible en rojo tachado', async () => {
  const PracticeVisualArena = await loadPracticeVisualArena();
  const danglingCode = `procedure eliminarRepetidos(var l: lista; var cantElim: integer);
var
  act, ant: lista;
begin
  cantElim := 0;
  act := l;
  ant := nil;
  while (act <> nil) do
  begin
    if (ant <> nil) and (act^.elem = ant^.elem) then
    begin
      ant^.sig := act^.sig;
      cantElim := cantElim + 1;
      dispose(act);
      act := act^.sig;
    end
    else
    begin
      ant := act;
      act := act^.sig;
    end;
  end;
end;`;

  const evaluation = evaluateChallenge('eliminar-repetidos', danglingCode);
  assert.equal(evaluation.passed, false);
  const rte204Step = evaluation.trace.find((s) => s.error?.code === 'RTE 204');
  assert.ok(rte204Step, 'Debe producirse RTE 204');

  const html = renderArena(PracticeVisualArena, {
    step: rte204Step,
    kind: 'list',
    hasError: true
  });

  assert.match(html, /RTE 204/);
  assert.match(html, /Memoria liberada|puntero colgante/i);
  assert.match(html, /line-through/);
  assert.match(html, />act</);
});

test('AC1 - Ciclo en lista enlazada muestra indicador visual de Ciclo detectado', async () => {
  const PracticeVisualArena = await loadPracticeVisualArena();
  const cycleStep = {
    stepIndex: 5,
    line: 12,
    explanation: 'Se formó un ciclo en la lista.',
    error: {
      type: 'memory_cycle',
      line: 12,
      message: 'Se detectó un ciclo infinito en los punteros `.sig` de la lista enlazada.'
    },
    heap: {
      n1: { id: 'n1', elem: 10, sig: 'n2', freed: false, isNew: false, isOrphan: false, isCycle: true },
      n2: { id: 'n2', elem: 25, sig: 'n1', freed: false, isNew: false, isOrphan: false, isCycle: true }
    },
    listOrder: ['n1', 'n2'],
    pointers: { l: 'n1', act: 'n2' },
    hasCycle: true,
    vector: null,
    variables: {},
    output: []
  };

  const html = renderArena(PracticeVisualArena, {
    step: cycleStep,
    kind: 'list',
    hasError: true
  });

  assert.match(html, /Ciclo detectado/i);
  assert.match(html, /border-red-500/);
});

test('AC1 - Corte de control: renderiza nodos Cat X: $Y, variables y consola writeln', async () => {
  const PracticeVisualArena = await loadPracticeVisualArena();
  const challenge = getChallengeById('corte-de-control');
  const sim = simulatePascal(challenge.solutionCode, challenge.mainTest.initialState);
  assert.equal(sim.ok, true);

  const stepWithOutput = sim.steps.find((s) => Array.isArray(s.output) && s.output.length > 0);
  assert.ok(stepWithOutput, 'Debe existir un paso con salida en consola');

  const initialStep = sim.steps[0];
  const initialHtml = renderArena(PracticeVisualArena, {
    step: initialStep,
    kind: 'corte-control'
  });
  assert.match(initialHtml, /Cat 1: \$50/);
  assert.match(initialHtml, /Cat 2: \$120/);

  const outputHtml = renderArena(PracticeVisualArena, {
    step: stepWithOutput,
    kind: 'corte-control'
  });
  assert.match(outputHtml, /writeln|Consola/i);
  assert.match(outputHtml, new RegExp(stepWithOutput.output[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(outputHtml, /actualcategoria|totalcategoria|totalgeneral/i);
});

test('AC1 & AC2 - Vectores 1-indexed: renderiza celdas, vacíos ∅, badges pri/ult/medio/pos/i, dimL/dimF y error fuera de rango', async () => {
  const PracticeVisualArena = await loadPracticeVisualArena();
  const binaryChallenge = getChallengeById('busqueda-dicotomica');
  const binarySim = simulatePascal(binaryChallenge.solutionCode, binaryChallenge.mainTest.initialState);
  assert.equal(binarySim.ok, true);

  const midStep = binarySim.steps.find((s) => Number.isInteger(s.variables?.medio));
  assert.ok(midStep, 'Debe existir un paso con medio definido');

  const binaryHtml = renderArena(PracticeVisualArena, {
    step: midStep,
    kind: 'vector'
  });

  assert.match(binaryHtml, /\[1\]/);
  assert.match(binaryHtml, /\[7\]/);
  assert.match(binaryHtml, />pri</);
  assert.match(binaryHtml, />ult</);
  assert.match(binaryHtml, />medio</);
  assert.match(binaryHtml, /dimL/);
  assert.match(binaryHtml, /dimF/);

  const insertChallenge = getChallengeById('vector-insertar-corrimiento');
  const insertSim = simulatePascal(insertChallenge.solutionCode, insertChallenge.mainTest.initialState);
  assert.equal(insertSim.ok, true);

  const insertHtml = renderArena(PracticeVisualArena, {
    step: insertSim.steps[0],
    kind: 'vector'
  });
  assert.match(insertHtml, /∅/);
  assert.match(insertHtml, />pos</);

  const rangeErrorStep = {
    stepIndex: 3,
    line: 8,
    explanation: 'Range Check Error en la línea 8: índice 8 fuera de rango (los límites válidos son 1..6).',
    error: {
      type: 'runtime',
      code: 'RANGE_CHECK_ERROR',
      line: 8,
      message: 'Range Check Error en la línea 8: índice 8 fuera de rango (los límites válidos son 1..6).'
    },
    heap: {},
    listOrder: [],
    pointers: {},
    vector: {
      values: [10, 20, 40, 50, null, null],
      dimF: 6,
      dimL: 4,
      activeIndex: null,
      modifiedIndex: null
    },
    variables: { pos: 8, diml: 4, dimf: 6 },
    output: []
  };

  const errorHtml = renderArena(PracticeVisualArena, {
    step: rangeErrorStep,
    kind: 'vector',
    hasError: true
  });

  assert.match(errorHtml, /RANGE_CHECK_ERROR/);
  assert.match(errorHtml, /fuera de rango/i);
  assert.match(errorHtml, /border-red-500/);
});

test('AC2 - Error RTE 216 muestra estado visual rojo/ámbar, código y causa', async () => {
  const PracticeVisualArena = await loadPracticeVisualArena();
  const rte216Code = `procedure insertarOrdenado(var l: lista; d: dato);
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
  if (act = l) then
    l := nue
  else
    ant^.sig := nue;
  nue^.sig := act;
end;`;

  const evaluation = evaluateChallenge('insertar-ordenado', rte216Code);
  assert.equal(evaluation.passed, false);
  const errorStep = evaluation.trace.find((s) => s.error?.code === 'RTE 216');
  assert.ok(errorStep);

  const html = renderArena(PracticeVisualArena, {
    step: errorStep,
    kind: 'list',
    hasError: true
  });

  assert.match(html, /RTE 216/);
  assert.match(html, /NIL|nil/);
  assert.match(html, /border-red-500/);
  assert.match(html, /overflow-x-auto/);
});

test('AC2 - step.error definido activa estado visual rojo/ámbar, tipo/código y causa sin prop hasError', async () => {
  const PracticeVisualArena = await loadPracticeVisualArena();
  const errorOnlyStep = {
    stepIndex: 2,
    line: 9,
    explanation: 'Error RTE 216 al desreferenciar puntero nil.',
    error: {
      type: 'runtime',
      code: 'RTE 216',
      line: 9,
      message: 'General Protection Fault: intento de desreferenciar un puntero nil.'
    },
    heap: {},
    listOrder: [],
    pointers: { l: null, act: null },
    vector: null,
    variables: {},
    output: []
  };

  const html = renderArena(PracticeVisualArena, {
    step: errorOnlyStep,
    kind: 'list'
  });

  assert.match(html, /border-red-500\/70/);
  assert.match(html, /bg-red-950\/10/);
  assert.match(html, /Error de Ejecución/);
  assert.match(html, /RTE 216/);
  assert.match(html, /text-amber-400|text-amber-200/);
  assert.match(html, /General Protection Fault/);
});

test('AC3 - Puntero colgante vía .sig hacia nodo liberado sin punteros de stack es visible y no muestra nil', async () => {
  const PracticeVisualArena = await loadPracticeVisualArena();
  const danglingSigStep = {
    stepIndex: 4,
    line: 14,
    explanation: 'Se liberó n2 sin actualizar n1^.sig y aux quedó en nil.',
    error: null,
    heap: {
      n1: { id: 'n1', elem: 10, sig: 'n2', freed: false, isNew: false, isOrphan: false, isCycle: false },
      n2: { id: 'n2', elem: 20, sig: null, freed: true, isNew: false, isOrphan: false, isCycle: false }
    },
    listOrder: ['n1'],
    pointers: { l: 'n1', aux: null },
    hasCycle: false,
    vector: null,
    variables: {},
    output: []
  };

  const html = renderArena(PracticeVisualArena, {
    step: danglingSigStep,
    kind: 'list'
  });

  assert.doesNotMatch(html, /w-3 h-px bg-zinc-600/);
  assert.doesNotMatch(html, /bg-lab-elevated[^>]*>nil</);
  assert.match(html, /Puntero colgante \(n1\^\.sig → n2, liberado\)/);
  assert.match(html, /Memoria liberada \/ puntero colgante/);
  assert.match(html, /n1\^\.sig/);
  assert.match(html, /line-through/);
});

test('AC3 - Punteros hacia IDs inexistentes en heap (incluido L) se muestran explícitamente como punteros colgantes', async () => {
  const PracticeVisualArena = await loadPracticeVisualArena();
  const missingTargetStep = {
    stepIndex: 1,
    line: 5,
    explanation: 'Punteros apuntando a direcciones inexistentes.',
    error: null,
    heap: {},
    listOrder: [],
    pointers: { l: 'n99', act: 'n42' },
    hasCycle: false,
    vector: null,
    variables: {},
    output: []
  };

  const html = renderArena(PracticeVisualArena, {
    step: missingTargetStep,
    kind: 'list'
  });

  assert.doesNotMatch(html, />nil<\/span>/);
  assert.match(html, /Puntero colgante \(n99 inexistente\)/);
  assert.match(html, /Puntero colgante \(n42 inexistente\)/);
});

test('AC1 - Vector válido con ult = 0 o pos = 0 (step.error = null) NO muestra alerta roja Fuera de rango', async () => {
  const PracticeVisualArena = await loadPracticeVisualArena();
  const binaryChallenge = getChallengeById('busqueda-dicotomica');
  const belowMinTest = binaryChallenge.edgeTests.find((t) => t.id === 'edge-below-min');
  assert.ok(belowMinTest);

  const binarySim = simulatePascal(binaryChallenge.solutionCode, belowMinTest.initialState);
  assert.equal(binarySim.ok, true);

  const ultZeroStep = binarySim.steps.find(
    (s) => s.error === null && s.variables?.ult === 0
  );
  assert.ok(ultZeroStep, 'Debe existir un paso válido con ult = 0');

  const html = renderArena(PracticeVisualArena, {
    step: ultZeroStep,
    kind: 'vector'
  });

  assert.doesNotMatch(html, /Fuera de rango/i);
  assert.doesNotMatch(html, /border-red-500/);
  assert.match(html, /ult=0/);
});

test('AC1 - Ciclo en subgrafo fuera de listOrder mantiene nil en lista principal y muestra ciclo sin duplicar', async () => {
  const PracticeVisualArena = await loadPracticeVisualArena();
  const externalCycleStep = {
    stepIndex: 6,
    line: 18,
    explanation: 'La lista principal termina en nil pero dos nodos en heap forman un ciclo.',
    error: null,
    heap: {
      n1: { id: 'n1', elem: 10, sig: null, freed: false, isNew: false, isOrphan: false, isCycle: false },
      n2: { id: 'n2', elem: 20, sig: 'n3', freed: false, isNew: false, isOrphan: true, isCycle: true },
      n3: { id: 'n3', elem: 30, sig: 'n2', freed: false, isNew: false, isOrphan: true, isCycle: true },
      n4: { id: 'n4', elem: 40, sig: 'n4', freed: false, isNew: true, isOrphan: false, isCycle: true }
    },
    listOrder: ['n1'],
    pointers: { l: 'n1', nue: 'n4' },
    hasCycle: true,
    vector: null,
    variables: {},
    output: []
  };

  const html = renderArena(PracticeVisualArena, {
    step: externalCycleStep,
    kind: 'list'
  });

  assert.match(html, />nil<\/span>/);
  const cycleBannerMatches = html.match(/Ciclo detectado/g) || [];
  assert.equal(cycleBannerMatches.length, 1);
  assert.match(html, /Ciclo detectado en punteros \.sig/);
  assert.match(html, /Nodo en Heap \(ciclo\)/);
  assert.match(html, /Nodo huérfano \/ fuga de memoria \(en ciclo\)/);
});

test('AC4 - Usa exclusivamente colores Tailwind de la paleta lab/zinc/slate/blue/emerald/amber/red/white y scroll overflow-x-auto', async () => {
  const fs = await import('node:fs');
  const componentPath = path.resolve(__dirname, '../src/components/PracticeVisualArena.jsx');
  const source = fs.readFileSync(componentPath, 'utf8');

  const colorMatches = source.match(
    /(?:bg|text|border|ring|from|to|via)-(?:(?!lab-|zinc-|slate-|blue-|emerald-|amber-|red-|white-)[a-z]+-\d+|(?:violet|rose|purple|pink|indigo|cyan|green|yellow|gray|neutral|stone|orange|teal|sky|fuchsia|lime|black|unlp)\b)/g
  );
  assert.equal(
    colorMatches,
    null,
    `Se encontraron colores fuera de la paleta permitida: ${JSON.stringify(colorMatches)}`
  );
  assert.match(source, /overflow-x-auto/);
  assert.match(source, /bg-lab-inset/);
  assert.match(source, /bg-lab-surface/);
  assert.match(source, /bg-lab-elevated/);
  assert.match(source, /lab-dot-grid/);
  assert.match(source, /tabular-nums/);
});

test('AC1 - LinkedListArena renderiza puntero ult diferenciado en nodo, compartiendo nodo con l/nue, y como ult = nil o sin inicializar', async () => {
  const PracticeVisualArena = await loadPracticeVisualArena();
  const challenge = getChallengeById('agregar-atras');

  // 1) Caso principal: ult apunta a nodo de la lista mientras nue está en Heap, y luego ult = nue
  const mainSim = simulatePascal(challenge.solutionCode, challenge.mainTest.initialState);
  assert.equal(mainSim.ok, true);

  const heapStep = mainSim.steps.find(
    (s) => typeof s.pointers?.ult === 'string' && typeof s.pointers?.nue === 'string' && !s.listOrder.includes(s.pointers.nue)
  );
  assert.ok(heapStep, 'Debe existir un paso con ult en lista y nue en Heap');
  const htmlHeap = renderArena(PracticeVisualArena, { step: heapStep, kind: 'list' });
  assert.match(htmlHeap, />ult</);
  assert.match(htmlHeap, />nue</);
  assert.match(htmlHeap, /border-red-500\/60/);
  assert.match(htmlHeap, /overflow-x-auto/);

  const finalStep = mainSim.steps[mainSim.steps.length - 1];
  const htmlFinal = renderArena(PracticeVisualArena, { step: finalStep, kind: 'list' });
  assert.match(htmlFinal, />ult</);
  assert.match(htmlFinal, />nue</);

  // 2) Caso lista vacía: ult = nil al inicio, y luego l/ult/nue compartiendo el mismo nodo
  const emptyTest = challenge.edgeTests.find((t) => t.id === 'edge-empty');
  assert.ok(emptyTest);
  const emptySim = simulatePascal(challenge.solutionCode, emptyTest.initialState);
  assert.equal(emptySim.ok, true);

  const htmlEmptyStart = renderArena(PracticeVisualArena, { step: emptySim.steps[0], kind: 'list' });
  assert.match(htmlEmptyStart, />L</);
  assert.match(htmlEmptyStart, />ult</);
  assert.match(htmlEmptyStart, />nil</);

  const emptyFinal = emptySim.steps[emptySim.steps.length - 1];
  assert.equal(emptyFinal.pointers.l, emptyFinal.pointers.ult);
  const htmlSharedNode = renderArena(PracticeVisualArena, { step: emptyFinal, kind: 'list' });
  assert.match(htmlSharedNode, />L</);
  assert.match(htmlSharedNode, />ult</);
  assert.match(htmlSharedNode, />nue</);

  // 3) Puntero ult sin inicializar
  const uninitHtml = renderArena(PracticeVisualArena, {
    step: {
      stepIndex: 0,
      line: 4,
      explanation: 'Puntero ult sin inicializar.',
      error: null,
      heap: {},
      listOrder: [],
      pointers: { l: null, ult: undefined },
      vector: null,
      variables: {},
      output: []
    },
    kind: 'list'
  });
  assert.match(uninitHtml, />ult</);
  assert.match(uninitHtml, /sin inicializar/);
});

test('AC1 - VectorArena y VariablesStrip renderizan i y pos diferenciados junto con ok, valor, dimL y dimF', async () => {
  const PracticeVisualArena = await loadPracticeVisualArena();

  for (const id of ['vector-insertar-ordenado', 'vector-eliminar-posicion']) {
    const challenge = getChallengeById(id);
    const sim = simulatePascal(challenge.solutionCode, challenge.mainTest.initialState);
    assert.equal(sim.ok, true);

    const loopStep = sim.steps.find(
      (s) => Number.isInteger(s.variables?.i) && Number.isInteger(s.variables?.pos)
    );
    assert.ok(loopStep, `${id} debe tener un paso con i y pos definidos`);

    const html = renderArena(PracticeVisualArena, { step: loopStep, kind: 'vector' });
    assert.match(html, />pos</);
    assert.match(html, />i</);
    assert.match(html, /dimL/);
    assert.match(html, /dimF/);
    assert.match(html, /ok:/);
    assert.match(html, /dimL:/);
    assert.match(html, /dimF:/);
    assert.match(html, /overflow-x-auto/);
    // i y pos deben usar clases de borde diferenciadas sobre las celdas
    assert.match(html, /border-blue-500\/70/);
    assert.match(html, /border-amber-500\/70/);
  }

  // RANGE_CHECK_ERROR real en vector-eliminar-posicion con pos, i, dimL, dimF y ok visibles
  const delEval = evaluateChallenge(
    'vector-eliminar-posicion',
    `procedure eliminarEnVector(var v: vector; var dimL: integer; pos: integer; var ok: boolean);
var
  i: integer;
begin
  ok := false;
  if (pos >= 1) and (pos <= dimL) then
  begin
    for i := pos to dimL do
      v[i] := v[i + 1];
    dimL := dimL - 1;
    ok := true;
  end;
end;`
  );
  assert.equal(delEval.passed, false);
  const rangeStep = delEval.trace.find((s) => s.error?.code === 'RANGE_CHECK_ERROR');
  assert.ok(rangeStep, 'Debe existir un paso con RANGE_CHECK_ERROR en vector-eliminar-posicion');

  const rangeHtml = renderArena(PracticeVisualArena, {
    step: rangeStep,
    kind: 'vector',
    hasError: true
  });
  assert.match(rangeHtml, /RANGE_CHECK_ERROR/);
  assert.match(rangeHtml, />pos</);
  assert.match(rangeHtml, />i</);
  assert.match(rangeHtml, /dimL/);
  assert.match(rangeHtml, /dimF/);
  assert.match(rangeHtml, /ok:/);
  assert.match(rangeHtml, /border-red-500/);
});
