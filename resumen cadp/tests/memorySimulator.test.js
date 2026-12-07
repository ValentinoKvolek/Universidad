import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MEMORY_SCENARIOS } from '../src/data/memoryData.js';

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
const componentPath = path.resolve(__dirname, '../src/components/MemorySimulator.jsx');
const componentUrl = pathToFileURL(componentPath).href;

let cachedMod = null;
async function loadModule() {
  if (!cachedMod) {
    cachedMod = await import(componentUrl);
  }
  return cachedMod;
}

function renderSimulator(Component, props = {}) {
  return renderToStaticMarkup(React.createElement(Component, props));
}

test('AC1 - Sin props muestra Nivel 1 (1. Fundamentos), selector segmentado de 4 modos con aria-pressed y diseño lab-* sin scroll horizontal', async () => {
  const source = fs.readFileSync(componentPath, 'utf8');
  assert.doesNotMatch(source, /\bslate-\d+/);
  assert.doesNotMatch(source, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);
  assert.doesNotMatch(source, /\bbg-gradient-/);

  const { default: MemorySimulator } = await loadModule();
  const defaultHtml = renderSimulator(MemorySimulator);
  const opsHtml = renderSimulator(MemorySimulator, { initialMode: 'operaciones' });
  const trapsHtml = renderSimulator(MemorySimulator, { initialMode: 'trampas' });
  const sandboxHtml = renderSimulator(MemorySimulator, { initialMode: 'sandbox' });

  for (const html of [defaultHtml, opsHtml, trapsHtml, sandboxHtml]) {
    assert.doesNotMatch(html, /\bslate-\d+/);
    assert.doesNotMatch(html, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);
    assert.match(html, /lab-panel/);
    assert.match(html, /lab-elevated/);
    assert.match(html, /lab-inset/);
    assert.match(html, /lab-dot-grid/);
    assert.match(html, /border-white\/\[0\.08\]/);
    assert.match(html, /font-display[^>]*tracking-tight|tracking-tight[^>]*font-display/);
  }

  // Selector segmentado responsive (grid-cols-2 lg:inline-flex) con role="group" y 4 modos
  assert.match(defaultHtml, /role="group"[^>]*aria-label="Modo del simulador de memoria"/);
  assert.match(defaultHtml, /grid-cols-2[^"]*lg:inline-flex/);

  const modeLabels = [
    '1. Fundamentos',
    '2. Operaciones Paso a Paso',
    '3. Trampas de Final',
    '4. Sandbox Libre'
  ];
  for (const label of modeLabels) {
    assert.ok(defaultHtml.includes(label), `Debe renderizar el modo '${label}'`);
  }

  // Por defecto Nivel 1 (1. Fundamentos) está activo con aria-pressed="true" y muestra FundamentosView
  assert.match(defaultHtml, /aria-pressed="true"[^>]*>.*?1\. Fundamentos/s);
  assert.match(defaultHtml, /aria-pressed="false"[^>]*>.*?2\. Operaciones Paso a Paso/s);
  assert.match(defaultHtml, /aria-pressed="false"[^>]*>.*?3\. Trampas de Final/s);
  assert.match(defaultHtml, /aria-pressed="false"[^>]*>.*?4\. Sandbox Libre/s);
  assert.match(defaultHtml, /Mini-inspector: p vs p\^/);
  assert.match(defaultHtml, /Las 3 Reglas de Oro de Cátedra/);
});

test('AC2 - Niveles 2 (operaciones) y 3 (trampas) filtran escenarios por nivel y renderizan Telemetría, Diagrama SVG, callout whatChanged y PascalCodeViewer', async () => {
  const { default: MemorySimulator } = await loadModule();

  const opsScenarios = MEMORY_SCENARIOS.filter((s) => s.level === 'operaciones');
  const trapScenarios = MEMORY_SCENARIOS.filter((s) => s.level === 'trampas');

  // Nivel 2: Operaciones Paso a Paso
  const opsScenario = opsScenarios[0];
  const opsStep = opsScenario.steps[2];
  const htmlOps = renderSimulator(MemorySimulator, {
    initialMode: 'operaciones',
    initialScenarioId: opsScenario.id,
    initialStepIndex: 2
  });

  assert.match(htmlOps, /aria-pressed="true"[^>]*>.*?2\. Operaciones Paso a Paso/s);
  for (const s of opsScenarios) {
    assert.ok(htmlOps.includes(s.title), `Nivel 2 debe listar escenario '${s.title}'`);
  }
  for (const s of trapScenarios) {
    assert.ok(!htmlOps.includes(s.title), `Nivel 2 NO debe listar escenario de trampas '${s.title}'`);
  }

  // Renderiza juntos: MemoryTelemetryBar, MemoryDiagram (<svg>), whatChanged + explanation, PascalCodeViewer con línea activa
  assert.match(htmlOps, /Estática \(Stack\)/);
  assert.match(htmlOps, /Dinámica Activa \(Heap\)/);
  assert.match(htmlOps, /Fugada \(Leak\)/);
  assert.match(htmlOps, /Total Ocupada/);
  assert.match(htmlOps, /<svg\b/);
  assert.ok(htmlOps.includes(opsStep.whatChanged), 'Nivel 2 debe mostrar badge whatChanged');
  assert.ok(htmlOps.includes(opsStep.explanation), 'Nivel 2 debe mostrar explicación del paso');
  assert.ok(htmlOps.includes(opsScenario.fileName));
  assert.match(
    htmlOps,
    new RegExp(`data-line="${opsStep.activeLine}"[^>]*data-active-line="true"|data-active-line="true"[^>]*data-line="${opsStep.activeLine}"`)
  );
  assert.ok(htmlOps.includes('Reproducir'));

  // Nivel 3: Trampas de Final
  const trapScenario = MEMORY_SCENARIOS.find((s) => s.id === 'trampa-examen-2024');
  const trapStep = trapScenario.steps[2];
  const htmlTraps = renderSimulator(MemorySimulator, {
    initialMode: 'trampas',
    initialScenarioId: trapScenario.id,
    initialStepIndex: 2
  });

  assert.match(htmlTraps, /aria-pressed="true"[^>]*>.*?3\. Trampas de Final/s);
  for (const s of trapScenarios) {
    assert.ok(htmlTraps.includes(s.title), `Nivel 3 debe listar escenario '${s.title}'`);
  }
  for (const s of opsScenarios) {
    assert.ok(!htmlTraps.includes(s.title), `Nivel 3 NO debe listar escenario de operaciones '${s.title}'`);
  }

  assert.match(htmlTraps, /Estática \(Stack\)/);
  assert.match(htmlTraps, /<svg\b/);
  assert.match(htmlTraps, /0x100/);
  assert.match(htmlTraps, /0x180/);
  assert.match(htmlTraps, /FUGA/);
  assert.match(htmlTraps, /ACTIVO/);
  assert.ok(htmlTraps.includes(trapStep.whatChanged), 'Nivel 3 debe mostrar badge whatChanged');
  assert.ok(htmlTraps.includes(trapStep.explanation), 'Nivel 3 debe mostrar explicación del paso');
  assert.match(
    htmlTraps,
    new RegExp(`data-line="${trapStep.activeLine}"[^>]*data-active-line="true"|data-active-line="true"[^>]*data-line="${trapStep.activeLine}"`)
  );

  // Paso 3 de trampa-examen-2024: crash RTE 204
  const htmlStep3 = renderSimulator(MemorySimulator, {
    initialMode: 'trampas',
    initialScenarioId: 'trampa-examen-2024',
    initialStepIndex: 3
  });
  assert.match(htmlStep3, /RTE 204/);

  // Escenario dangling-pointer paso 2: puntero colgante
  const htmlDangling = renderSimulator(MemorySimulator, {
    initialMode: 'trampas',
    initialScenarioId: 'dangling-pointer',
    initialStepIndex: 2
  });
  assert.match(htmlDangling, /0x200/);
  assert.match(htmlDangling, /COLGANTE/);
});

test('AC3 - Nivel 4 (sandbox) expone todas las acciones, Banner de Diagnóstico Instantáneo, MemoryTelemetryBar, MemoryDiagram SVG y consola de eventos', async () => {
  const { default: MemorySimulator } = await loadModule();
  const sandboxHtml = renderSimulator(MemorySimulator, { initialMode: 'sandbox' });

  // Selector segmentado con 4. Sandbox Libre activo
  assert.match(sandboxHtml, /aria-pressed="true"[^>]*>.*?4\. Sandbox Libre/s);

  // Toolbar con clase exacta pedida y todas las acciones requeridas para p1 y p2
  assert.match(sandboxHtml, /bg-lab-elevated border border-white\/\[0\.08\] rounded-xl/);
  for (const label of [
    'new(p1)',
    'new(p2)',
    'p1^ := valor',
    'p2^ := valor',
    'p1 := p2',
    'p2 := p1',
    'p1 := nil',
    'p2 := nil',
    'dispose(p1)',
    'dispose(p2)',
    'Reiniciar'
  ]) {
    assert.ok(sandboxHtml.includes(label), `Debe renderizar el control '${label}'`);
  }

  // Inputs controlados para p1^ := valor y p2^ := valor
  assert.match(sandboxHtml, /<input\b[^>]*aria-label="Valor para p1\^"/);
  assert.match(sandboxHtml, /<input\b[^>]*aria-label="Valor para p2\^"/);

  // Banner de Diagnóstico Instantáneo inmediatamente debajo de la toolbar
  const toolbarIdx = sandboxHtml.indexOf('Toolbar de Instrucciones Pascal');
  const diagnosticIdx = sandboxHtml.indexOf('Diagnóstico Instantáneo');
  const diagramIdx = sandboxHtml.indexOf('Mapa Stack → Heap');
  assert.ok(toolbarIdx !== -1 && diagnosticIdx !== -1 && diagramIdx !== -1);
  assert.ok(
    toolbarIdx < diagnosticIdx && diagnosticIdx < diagramIdx,
    'El Banner de Diagnóstico Instantáneo debe ubicarse inmediatamente debajo de la toolbar y antes del diagrama'
  );
  assert.match(sandboxHtml, /Sandbox listo para experimentar/);
  assert.match(sandboxHtml, /blue-/);

  // MemoryTelemetryBar y MemoryDiagram con SVG real
  assert.match(sandboxHtml, /Estática \(Stack\)/);
  assert.match(sandboxHtml, /Dinámica Activa \(Heap\)/);
  assert.match(sandboxHtml, /Fugada \(Leak\)/);
  assert.match(sandboxHtml, /Total Ocupada/);
  assert.match(sandboxHtml, /<svg\b/);

  // Consola Registro de Eventos en bg-lab-inset con numeración tabular-nums
  assert.match(sandboxHtml, /Registro de Eventos/);
  assert.match(sandboxHtml, /bg-lab-inset/);
  assert.match(sandboxHtml, /tabular-nums/);
});

test('AC3 - Mecánicas interactivas de los 4 niveles y Sandbox funcionan al 100% vía reducer', async () => {
  const {
    MEMORY_MODES,
    createInitialMemoryState,
    memoryReducer
  } = await loadModule();

  let state = createInitialMemoryState();
  assert.equal(state.mode, MEMORY_MODES.FUNDAMENTALS);
  assert.equal(state.selectedScenarioId, MEMORY_SCENARIOS[0].id);
  assert.equal(state.stepIndex, 0);

  // Nivel 2 y Nivel 3
  state = memoryReducer(state, { type: 'SET_MODE', mode: MEMORY_MODES.OPERATIONS });
  assert.equal(state.mode, MEMORY_MODES.OPERATIONS);
  state = memoryReducer(state, { type: 'NEXT_STEP' });
  assert.equal(state.stepIndex, 1);
  state = memoryReducer(state, { type: 'PREV_STEP' });
  assert.equal(state.stepIndex, 0);
  state = memoryReducer(state, { type: 'SELECT_SCENARIO', scenarioId: 'dangling-pointer' });
  assert.equal(state.mode, MEMORY_MODES.TRAPS);
  assert.equal(state.selectedScenarioId, 'dangling-pointer');
  assert.equal(state.stepIndex, 0);

  // Cambiar a Sandbox
  state = memoryReducer(state, { type: 'SET_MODE', mode: MEMORY_MODES.SANDBOX });
  assert.equal(state.mode, MEMORY_MODES.SANDBOX);
  assert.deepEqual(state.sandboxStack, { p1: 'nil', p2: 'nil' });
  assert.equal(state.sandboxHeap.length, 0);
  assert.equal(state.sandboxDiagnostic.tone, 'neutral');

  // 1. new(p1) -> aloca en Heap y apunta p1
  state = memoryReducer(state, { type: 'SANDBOX_NEW', varName: 'p1', address: '0x1A0' });
  assert.equal(state.sandboxStack.p1, '0x1A0');
  assert.equal(state.sandboxHeap.length, 1);
  assert.equal(state.sandboxHeap[0].status, 'ACTIVO');
  assert.equal(state.sandboxDiagnostic.tone, 'success');

  // 2. p1^ := 42 -> escribe en Heap
  state = memoryReducer(state, { type: 'SANDBOX_SET_VALUE', varName: 'p1', value: 42 });
  assert.equal(state.sandboxHeap[0].value, 42);
  assert.equal(state.sandboxDiagnostic.tone, 'success');

  // 3. p2 := p1 -> aliasing, ambos apuntan a 0x1A0
  state = memoryReducer(state, { type: 'SANDBOX_ASSIGN', targetVar: 'p2', sourceVar: 'p1' });
  assert.equal(state.sandboxStack.p2, '0x1A0');
  assert.equal(state.sandboxDiagnostic.tone, 'success');

  // 4. p1 := nil -> NO genera fuga porque p2 todavía apunta a 0x1A0
  state = memoryReducer(state, { type: 'SANDBOX_NIL', varName: 'p1' });
  assert.equal(state.sandboxStack.p1, 'nil');
  assert.equal(state.sandboxHeap[0].status, 'ACTIVO');

  // 5. p2 := nil -> AHORA sí genera fuga porque nadie apunta a 0x1A0
  state = memoryReducer(state, { type: 'SANDBOX_NIL', varName: 'p2' });
  assert.equal(state.sandboxStack.p2, 'nil');
  assert.equal(state.sandboxHeap[0].status, 'LEAK');
  assert.equal(state.sandboxDiagnostic.tone, 'warning');
  assert.match(state.sandboxLogs[0], /FUGA DE MEMORIA/);

  // 6. dispose(p1) sobre nil -> RTE 204
  state = memoryReducer(state, { type: 'SANDBOX_DISPOSE', varName: 'p1' });
  assert.equal(state.sandboxDiagnostic.tone, 'error');
  assert.match(state.sandboxLogs[0], /RTE 204/);

  // 7. new(p1) + dispose(p1) -> libera heap pero p1 queda colgante con dirección
  state = memoryReducer(state, { type: 'SANDBOX_NEW', varName: 'p1', address: '0x2B0' });
  state = memoryReducer(state, { type: 'SANDBOX_DISPOSE', varName: 'p1' });
  assert.equal(state.sandboxStack.p1, '0x2B0');
  assert.equal(state.sandboxHeap.some((b) => b.address === '0x2B0'), false);
  assert.equal(state.sandboxDiagnostic.tone, 'warning');
  assert.match(state.sandboxLogs[0], /Puntero Colgante/);

  // 8. dispose(p1) otra vez sobre puntero colgante -> RTE 204
  state = memoryReducer(state, { type: 'SANDBOX_DISPOSE', varName: 'p1' });
  assert.equal(state.sandboxDiagnostic.tone, 'error');
  assert.match(state.sandboxLogs[0], /RTE 204/);

  // 9. Reset limpia todo
  state = memoryReducer(state, { type: 'SANDBOX_RESET' });
  assert.deepEqual(state.sandboxStack, { p1: 'nil', p2: 'nil' });
  assert.deepEqual(state.sandboxHeap, []);
  assert.equal(state.sandboxDiagnostic.tone, 'neutral');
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
  if (node.props && node.props.children !== undefined) {
    findReactElements(node.props.children, predicate, acc);
  }
  return acc;
}

function extractText(node) {
  if (node == null || typeof node === 'boolean') {
    return '';
  }
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractText).join('');
  }
  if (node.props && node.props.children !== undefined) {
    return extractText(node.props.children);
  }
  return '';
}

function createHookRunner(Component, props = {}) {
  const hookStates = [];
  const internals =
    React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  let hookIndex = 0;

  const dispatcher = {
    useId() {
      const idx = hookIndex++;
      if (hookStates[idx] === undefined) {
        hookStates[idx] = `:r${idx}:`;
      }
      return hookStates[idx];
    },
    useState(initial) {
      const idx = hookIndex++;
      if (hookStates[idx] === undefined) {
        hookStates[idx] = typeof initial === 'function' ? initial() : initial;
      }
      const setState = (next) => {
        hookStates[idx] =
          typeof next === 'function' ? next(hookStates[idx]) : next;
      };
      return [hookStates[idx], setState];
    },
    useReducer(reducer, initialArg, init) {
      const idx = hookIndex++;
      if (hookStates[idx] === undefined) {
        hookStates[idx] = init ? init(initialArg) : initialArg;
      }
      const dispatch = (action) => {
        hookStates[idx] = reducer(hookStates[idx], action);
      };
      return [hookStates[idx], dispatch];
    },
    useEffect() {},
    useLayoutEffect() {},
    useMemo(fn) {
      return fn();
    },
    useCallback(fn) {
      return fn;
    },
    useRef(initial) {
      const idx = hookIndex++;
      if (hookStates[idx] === undefined) {
        hookStates[idx] = { current: initial };
      }
      return hookStates[idx];
    }
  };

  return {
    renderTree(nextProps = props) {
      hookIndex = 0;
      const prevDispatcher = internals.H;
      internals.H = dispatcher;
      try {
        return Component(nextProps);
      } finally {
        internals.H = prevDispatcher;
      }
    }
  };
}

test('AC1 & AC2 (Interactividad UI) - Selector segmentado cambia entre los 4 niveles, filtra escenarios y no fuga inspectorFocus de Nivel 1 a Niveles 2-3', async () => {
  const { default: MemorySimulator, FundamentosView, MemoryDiagram } =
    await loadModule();

  const simRunner = createHookRunner(MemorySimulator);
  let simTree = simRunner.renderTree({});

  // Nivel 1 por defecto: seleccionar foco 'p' en el mini-inspector de FundamentosView
  const fundamentosEl = findReactElements(
    simTree,
    (el) => el.type === FundamentosView
  )[0];
  assert.ok(fundamentosEl, 'Debe iniciar mostrando FundamentosView');
  assert.equal(fundamentosEl.props.inspectorFocus, 'ambos');

  const viewRunner = createHookRunner(FundamentosView);
  const viewTree = viewRunner.renderTree(fundamentosEl.props);
  const btnFocusP = findReactElements(viewTree, (el) => el.type === 'button').find(
    (el) => extractText(el).includes('p (el puntero en Stack)')
  );
  assert.ok(btnFocusP, 'Debe existir el botón de foco p en FundamentosView');
  btnFocusP.props.onClick();

  simTree = simRunner.renderTree({});
  const updatedFundamentos = findReactElements(
    simTree,
    (el) => el.type === FundamentosView
  )[0];
  assert.equal(updatedFundamentos.props.inspectorFocus, 'p');

  // Clic en tab '2. Operaciones Paso a Paso'
  const clickModeTab = (label) => {
    const tabBtn = findReactElements(simTree, (el) => el.type === 'button').find(
      (el) => extractText(el).includes(label)
    );
    assert.ok(tabBtn, `Debe existir el botón de modo '${label}'`);
    tabBtn.props.onClick();
    simTree = simRunner.renderTree({});
  };

  clickModeTab('2. Operaciones Paso a Paso');
  const opsHtml = renderToStaticMarkup(simTree);
  assert.match(opsHtml, /aria-pressed="true"[^>]*>.*?2\. Operaciones Paso a Paso/s);
  const opsDiagramEl = findReactElements(
    simTree,
    (el) => el.type === MemoryDiagram
  )[0];
  assert.ok(opsDiagramEl, 'Nivel 2 debe renderizar MemoryDiagram');
  assert.equal(
    opsDiagramEl.props.inspectorFocus,
    undefined,
    'MemoryDiagram en Nivel 2 no debe heredar inspectorFocus de Nivel 1'
  );
  assert.doesNotMatch(
    opsHtml,
    /\bopacity-75\b/,
    'Nivel 2 no debe atenuar Stack ni Heap aunque inspectorFocus fuese "p" en Nivel 1'
  );

  // Clic en segundo escenario de operaciones
  const opsScenarios = MEMORY_SCENARIOS.filter((s) => s.level === 'operaciones');
  assert.ok(opsScenarios.length >= 2);
  const secondOpsBtn = findReactElements(
    simTree,
    (el) => el.type === 'button'
  ).find((el) => extractText(el).includes(opsScenarios[1].title));
  assert.ok(secondOpsBtn, 'Debe existir el botón del segundo escenario de Nivel 2');
  secondOpsBtn.props.onClick();
  simTree = simRunner.renderTree({});
  const secondOpsHtml = renderToStaticMarkup(simTree);
  assert.ok(secondOpsHtml.includes(opsScenarios[1].fileName));

  // Clic en tab '3. Trampas de Final'
  clickModeTab('3. Trampas de Final');
  const trapsHtml = renderToStaticMarkup(simTree);
  assert.match(trapsHtml, /aria-pressed="true"[^>]*>.*?3\. Trampas de Final/s);
  assert.doesNotMatch(
    trapsHtml,
    /\bopacity-75\b/,
    'Nivel 3 tampoco debe heredar atenuación de Nivel 1'
  );

  // Clic en escenario 'dangling-pointer'
  const danglingScenario = MEMORY_SCENARIOS.find(
    (s) => s.id === 'dangling-pointer'
  );
  const danglingBtn = findReactElements(
    simTree,
    (el) => el.type === 'button'
  ).find((el) => extractText(el).includes(danglingScenario.title));
  assert.ok(danglingBtn, 'Debe existir el botón del escenario dangling-pointer');
  danglingBtn.props.onClick();
  simTree = simRunner.renderTree({});
  assert.ok(renderToStaticMarkup(simTree).includes(danglingScenario.fileName));

  // Clic en tab '4. Sandbox Libre'
  clickModeTab('4. Sandbox Libre');
  const sandboxHtml = renderToStaticMarkup(simTree);
  assert.match(sandboxHtml, /aria-pressed="true"[^>]*>.*?4\. Sandbox Libre/s);
  assert.match(sandboxHtml, /Toolbar de Instrucciones Pascal/);
});

test('AC3 (Interactividad UI) - Controles reales de Sandbox actualizan flechas SVG, tonos de Diagnóstico Instantáneo y MemoryTelemetryBar', async () => {
  const { default: MemorySimulator } = await loadModule();

  const simRunner = createHookRunner(MemorySimulator);
  let simTree = simRunner.renderTree({ initialMode: 'sandbox' });

  const findToolbars = () => {
    const toolbars = findReactElements(
      simTree,
      (el) =>
        typeof el.type === 'function' &&
        el.type.name === 'SandboxPointerToolbar'
    );
    return {
      p1: toolbars.find((el) => el.props.pointerName === 'p1'),
      p2: toolbars.find((el) => el.props.pointerName === 'p2')
    };
  };

  const initialToolbars = findToolbars();
  assert.ok(initialToolbars.p1 && initialToolbars.p2);
  const p1Runner = createHookRunner(initialToolbars.p1.type);
  const p2Runner = createHookRunner(initialToolbars.p2.type);

  const clickToolbarButton = (which, label) => {
    const tb = findToolbars()[which];
    const runner = which === 'p1' ? p1Runner : p2Runner;
    const tbTree = runner.renderTree(tb.props);
    const btn = findReactElements(tbTree, (el) => el.type === 'button').find(
      (el) => extractText(el).trim() === label
    );
    assert.ok(btn, `Debe existir botón '${label}' en toolbar ${which}`);
    btn.props.onClick();
    simTree = simRunner.renderTree({ initialMode: 'sandbox' });
    return renderToStaticMarkup(simTree);
  };

  // Estado inicial: neutral / blue-, sin flechas SVG
  const htmlInitial = renderToStaticMarkup(simTree);
  assert.match(htmlInitial, /data-diagnostic-tone="neutral"/);
  assert.match(htmlInitial, /border-blue-500\/40/);
  assert.doesNotMatch(htmlInitial, /<path[^>]*stroke="#10b981"/);
  assert.doesNotMatch(htmlInitial, /<path[^>]*stroke="#ef4444"/);

  // 1. new(p1) -> éxito (emerald-), flecha SVG activa (#10b981) y 256 B en Heap activo
  const htmlAfterNewP1 = clickToolbarButton('p1', 'new(p1)');
  assert.match(htmlAfterNewP1, /data-diagnostic-tone="success"/);
  assert.match(htmlAfterNewP1, /border-emerald-500\/40/);
  assert.match(htmlAfterNewP1, /<path[^>]*stroke="#10b981"/);
  assert.match(
    htmlAfterNewP1,
    /Dinámica Activa \(Heap\)<\/span><\/div><div[^>]*>256 B<\/div>/
  );
  assert.match(
    htmlAfterNewP1,
    /Total Ocupada<\/span><\/div><div[^>]*>264 B<\/div>/
  );

  // 2. Cambiar input de p1 y aplicar con botón 'p1^ := valor'
  {
    const tb = findToolbars().p1;
    let tbTree = p1Runner.renderTree(tb.props);
    const inputEl = findReactElements(
      tbTree,
      (el) => el.type === 'input'
    )[0];
    assert.ok(inputEl);
    inputEl.props.onChange({ target: { value: '777' } });
    tbTree = p1Runner.renderTree(tb.props);
    const writeBtn = findReactElements(
      tbTree,
      (el) => el.type === 'button'
    ).find((el) => extractText(el).trim() === 'p1^ := valor');
    writeBtn.props.onClick();
    simTree = simRunner.renderTree({ initialMode: 'sandbox' });
    const htmlAfterWrite = renderToStaticMarkup(simTree);
    assert.match(htmlAfterWrite, /777/);
    assert.match(htmlAfterWrite, /data-diagnostic-tone="success"/);
  }

  // 3. Cambiar input de p1 y confirmar con tecla Enter
  {
    const tb = findToolbars().p1;
    let tbTree = p1Runner.renderTree(tb.props);
    const inputEl = findReactElements(
      tbTree,
      (el) => el.type === 'input'
    )[0];
    inputEl.props.onChange({ target: { value: '888' } });
    tbTree = p1Runner.renderTree(tb.props);
    const updatedInput = findReactElements(
      tbTree,
      (el) => el.type === 'input'
    )[0];
    updatedInput.props.onKeyDown({ key: 'Enter', preventDefault() {} });
    simTree = simRunner.renderTree({ initialMode: 'sandbox' });
    const htmlAfterEnter = renderToStaticMarkup(simTree);
    assert.match(htmlAfterEnter, /888/);
  }

  // 4. p2 := p1 (aliasing) y luego p1 := nil (sin fuga aún) -> luego p2 := nil (FUGA -> warning / amber-)
  clickToolbarButton('p2', 'p2 := p1');
  const htmlAfterNilP1 = clickToolbarButton('p1', 'p1 := nil');
  assert.match(htmlAfterNilP1, /data-diagnostic-tone="success"/);
  assert.match(htmlAfterNilP1, /<path[^>]*stroke="#10b981"/);

  const htmlAfterNilP2 = clickToolbarButton('p2', 'p2 := nil');
  assert.match(htmlAfterNilP2, /data-diagnostic-tone="warning"/);
  assert.match(htmlAfterNilP2, /border-amber-500\/45/);
  assert.match(
    htmlAfterNilP2,
    /Fugada \(Leak\)<\/span><\/div><div[^>]*>256 B<\/div>/
  );
  assert.match(
    htmlAfterNilP2,
    /Dinámica Activa \(Heap\)<\/span><\/div><div[^>]*>0 B<\/div>/
  );

  // 5. dispose(p1) cuando p1 es nil -> error (red-) con RTE 204
  const htmlAfterRte = clickToolbarButton('p1', 'dispose(p1)');
  assert.match(htmlAfterRte, /data-diagnostic-tone="error"/);
  assert.match(htmlAfterRte, /border-red-500\/50/);
  assert.match(htmlAfterRte, /RTE 204/);

  // 6. new(p1) + dispose(p1) -> puntero colgante con flecha SVG roja punteada (#ef4444 y stroke-dasharray)
  clickToolbarButton('p1', 'new(p1)');
  const htmlAfterDangling = clickToolbarButton('p1', 'dispose(p1)');
  assert.match(htmlAfterDangling, /data-diagnostic-tone="warning"/);
  assert.match(htmlAfterDangling, /<path[^>]*stroke="#ef4444"/);
  assert.match(htmlAfterDangling, /stroke-dasharray="5 4"/);
  assert.match(htmlAfterDangling, /COLGANTE/);

  // 7. Clic en botón 'Reiniciar' -> vuelve a estado inicial neutral/blue- y 0 B en Heap
  const resetBtn = findReactElements(
    simTree,
    (el) => el.type === 'button' && el.props['aria-label'] === 'Reiniciar Sandbox'
  )[0];
  assert.ok(resetBtn, 'Debe existir el botón Reiniciar Sandbox');
  resetBtn.props.onClick();
  simTree = simRunner.renderTree({ initialMode: 'sandbox' });
  const htmlAfterReset = renderToStaticMarkup(simTree);
  assert.match(htmlAfterReset, /data-diagnostic-tone="neutral"/);
  assert.match(htmlAfterReset, /border-blue-500\/40/);
  assert.match(
    htmlAfterReset,
    /Fugada \(Leak\)<\/span><\/div><div[^>]*>0 B<\/div>/
  );
  assert.match(
    htmlAfterReset,
    /Total Ocupada<\/span><\/div><div[^>]*>8 B<\/div>/
  );
  assert.doesNotMatch(htmlAfterReset, /<path[^>]*stroke="#10b981"/);
  assert.doesNotMatch(htmlAfterReset, /<path[^>]*stroke="#ef4444"/);
});
