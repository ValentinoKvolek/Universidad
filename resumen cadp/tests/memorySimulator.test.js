import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GOLD_RULES, MEMORY_SCENARIOS } from '../src/data/memoryData.js';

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
const memorySubcomponentsDir = path.resolve(__dirname, '../src/components/memory');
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

function getMemorySourceFiles() {
  const subFiles = fs
    .readdirSync(memorySubcomponentsDir)
    .filter((f) => f.endsWith('.jsx'))
    .sort()
    .map((f) => path.join(memorySubcomponentsDir, f));
  return [componentPath, ...subFiles];
}

test('Sistema de diseño Laboratorio Técnico Oscuro: código fuente y HTML SSR de los 4 modos', async () => {
  for (const filePath of getMemorySourceFiles()) {
    const source = fs.readFileSync(filePath, 'utf8');
    const rel = path.basename(filePath);
    assert.doesNotMatch(source, /\bslate-\d+/, `${rel} no debe usar slate-*`);
    assert.doesNotMatch(
      source,
      /\bshadow-(?:md|lg|xl|2xl|inner)\b/,
      `${rel} no debe usar sombras pesadas`
    );
    assert.doesNotMatch(source, /\bbg-gradient-/, `${rel} no debe usar bg-gradient-*`);
  }

  const { default: MemorySimulator } = await loadModule();
  const modeHtmls = [
    renderSimulator(MemorySimulator),
    renderSimulator(MemorySimulator, { initialMode: 'operaciones' }),
    renderSimulator(MemorySimulator, { initialMode: 'trampas' }),
    renderSimulator(MemorySimulator, { initialMode: 'sandbox' })
  ];

  for (const html of modeHtmls) {
    assert.doesNotMatch(html, /\bslate-\d+/);
    assert.doesNotMatch(html, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);
    assert.doesNotMatch(html, /\bbg-gradient-/);
    assert.match(html, /lab-panel/);
    assert.match(html, /lab-elevated/);
    assert.match(html, /lab-inset/);
    assert.match(html, /lab-dot-grid/);
    assert.match(html, /border-white\/\[0\.08\]/);
    assert.match(
      html,
      /font-display[^>]*tracking-tight|tracking-tight[^>]*font-display/
    );
    assert.match(
      html,
      /font-mono[^>]*tabular-nums|tabular-nums[^>]*font-mono/
    );
  }

  const defaultHtml = modeHtmls[0];
  assert.match(
    defaultHtml,
    /role="group"[^>]*aria-label="Modo del simulador de memoria"/
  );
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

  assert.match(defaultHtml, /aria-pressed="true"[^>]*>.*?1\. Fundamentos/s);
  assert.match(
    defaultHtml,
    /aria-pressed="false"[^>]*>.*?2\. Operaciones Paso a Paso/s
  );
  assert.match(
    defaultHtml,
    /aria-pressed="false"[^>]*>.*?3\. Trampas de Final/s
  );
  assert.match(
    defaultHtml,
    /aria-pressed="false"[^>]*>.*?4\. Sandbox Libre/s
  );
});

test('Nivel 1 (fundamentos): Stack vs Heap, mini-inspector p vs p^, 3 reglas de oro, CTA y transiciones de memoryReducer', async () => {
  const {
    default: MemorySimulator,
    MEMORY_MODES,
    createInitialMemoryState,
    memoryReducer
  } = await loadModule();

  const defaultHtml = renderSimulator(MemorySimulator);
  assert.match(defaultHtml, /Stack · Memoria Estática/);
  assert.match(defaultHtml, /Heap · Memoria Dinámica/);
  assert.match(defaultHtml, /4 B por puntero/);
  assert.match(defaultHtml, /Mini-inspector: p vs p\^/);
  assert.match(defaultHtml, /p \(el puntero en Stack\)/);
  assert.match(defaultHtml, /p\^ \(el dato en Heap\)/);
  assert.match(defaultHtml, /0x100/);
  assert.match(defaultHtml, /dato: 42/);
  assert.match(defaultHtml, /<svg\b/);
  assert.match(defaultHtml, /<path\b/);
  assert.match(defaultHtml, /Las 3 Reglas de Oro de Cátedra/);
  for (const rule of GOLD_RULES) {
    assert.ok(
      defaultHtml.includes(`data-gold-rule="${rule.id}"`),
      `Debe renderizar la regla de oro '${rule.id}'`
    );
    assert.ok(defaultHtml.includes(rule.title));
  }
  assert.match(defaultHtml, /Continuar a Operaciones Paso a Paso →/);

  // Transiciones entre los 4 modos y SET_INSPECTOR_FOCUS en memoryReducer
  let state = createInitialMemoryState();
  assert.equal(state.mode, MEMORY_MODES.FUNDAMENTALS);
  assert.equal(state.inspectorFocus, 'ambos');

  state = memoryReducer(state, { type: 'SET_INSPECTOR_FOCUS', focus: 'p' });
  assert.equal(state.inspectorFocus, 'p');
  state = memoryReducer(state, { type: 'SET_INSPECTOR_FOCUS', focus: 'p^' });
  assert.equal(state.inspectorFocus, 'p^');
  state = memoryReducer(state, { type: 'SET_INSPECTOR_FOCUS', focus: 'invalido' });
  assert.equal(state.inspectorFocus, 'p^');
  state = memoryReducer(state, { type: 'SET_INSPECTOR_FOCUS' });
  assert.equal(state.inspectorFocus, 'ambos');

  state = memoryReducer(state, { type: 'SET_MODE', mode: MEMORY_MODES.OPERATIONS });
  assert.equal(state.mode, MEMORY_MODES.OPERATIONS);
  assert.equal(
    MEMORY_SCENARIOS.find((s) => s.id === state.selectedScenarioId)?.level,
    MEMORY_MODES.OPERATIONS
  );

  state = memoryReducer(state, { type: 'SET_MODE', mode: MEMORY_MODES.TRAPS });
  assert.equal(state.mode, MEMORY_MODES.TRAPS);
  assert.equal(
    MEMORY_SCENARIOS.find((s) => s.id === state.selectedScenarioId)?.level,
    MEMORY_MODES.TRAPS
  );

  state = memoryReducer(state, { type: 'SET_MODE', mode: MEMORY_MODES.SANDBOX });
  assert.equal(state.mode, MEMORY_MODES.SANDBOX);

  state = memoryReducer(state, { type: 'SET_MODE', mode: MEMORY_MODES.FUNDAMENTALS });
  assert.equal(state.mode, MEMORY_MODES.FUNDAMENTALS);

  const unchanged = memoryReducer(state, { type: 'SET_MODE', mode: 'desconocido' });
  assert.equal(unchanged, state);
});

test('Datos de Niveles 2 y 3: todos los escenarios en MEMORY_SCENARIOS tienen level, fileName, activeLine válido, whatChanged y métricas coherentes', async () => {
  const { computeMemoryTelemetry } = await loadModule();

  const opsScenarios = MEMORY_SCENARIOS.filter((s) => s.level === 'operaciones');
  const trapScenarios = MEMORY_SCENARIOS.filter((s) => s.level === 'trampas');
  assert.ok(opsScenarios.length >= 2, 'Debe haber escenarios en nivel operaciones');
  assert.ok(trapScenarios.length >= 2, 'Debe haber escenarios en nivel trampas');

  for (const scenario of MEMORY_SCENARIOS) {
    assert.ok(
      scenario.level === 'operaciones' || scenario.level === 'trampas',
      `Escenario '${scenario.id}' debe tener level válido`
    );
    assert.match(
      scenario.fileName,
      /\.pas$/,
      `Escenario '${scenario.id}' debe tener fileName .pas`
    );
    assert.ok(
      typeof scenario.code === 'string' && scenario.code.trim().length > 0,
      `Escenario '${scenario.id}' debe tener código Pascal`
    );
    const totalLines = scenario.code.split('\n').length;
    assert.ok(scenario.steps.length > 0, `Escenario '${scenario.id}' debe tener pasos`);

    for (const step of scenario.steps) {
      assert.ok(
        Number.isInteger(step.activeLine) &&
          step.activeLine >= 1 &&
          step.activeLine <= totalLines,
        `Escenario '${scenario.id}' paso ${step.step}: activeLine (${step.activeLine}) fuera de rango 1..${totalLines}`
      );
      assert.ok(
        typeof step.whatChanged === 'string' && step.whatChanged.trim().length > 0,
        `Escenario '${scenario.id}' paso ${step.step} debe incluir whatChanged`
      );
      assert.ok(
        typeof step.explanation === 'string' && step.explanation.trim().length > 0,
        `Escenario '${scenario.id}' paso ${step.step} debe incluir explanation`
      );

      const telemetry = computeMemoryTelemetry(step);
      assert.equal(
        step.staticBytes,
        telemetry.staticBytes,
        `Escenario '${scenario.id}' paso ${step.step}: staticBytes coherente`
      );
      assert.equal(
        step.dynamicActiveBytes,
        telemetry.dynamicActiveBytes,
        `Escenario '${scenario.id}' paso ${step.step}: dynamicActiveBytes coherente`
      );
      assert.equal(
        step.leakedBytes,
        telemetry.leakedBytes,
        `Escenario '${scenario.id}' paso ${step.step}: leakedBytes coherente`
      );
      assert.ok(step.staticBytes >= 0);
      assert.ok(step.dynamicActiveBytes >= 0);
      assert.ok(step.leakedBytes >= 0);
    }
  }
});

test('Renderizado SSR de Niveles 2 (operaciones) y 3 (trampas): SVG (<svg, <path), línea activa IDE, 4 métricas de telemetría y reproducción', async () => {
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
    assert.ok(!htmlOps.includes(s.title), `Nivel 2 NO debe listar escenario '${s.title}'`);
  }

  for (const metric of [
    'Estática (Stack)',
    'Dinámica Activa (Heap)',
    'Fugada (Leak)',
    'Total Ocupada'
  ]) {
    assert.ok(htmlOps.includes(metric), `Nivel 2 debe mostrar métrica '${metric}'`);
  }
  assert.match(htmlOps, /<svg\b/);
  assert.match(htmlOps, /<path\b[^>]*stroke="#10b981"/);
  assert.ok(htmlOps.includes(opsStep.whatChanged));
  assert.ok(htmlOps.includes(opsStep.explanation));
  assert.ok(htmlOps.includes(opsScenario.fileName));
  assert.match(
    htmlOps,
    new RegExp(
      `data-line="${opsStep.activeLine}"[^>]*data-active-line="true"|data-active-line="true"[^>]*data-line="${opsStep.activeLine}"`
    )
  );
  for (const btnLabel of ['Reproducir', 'Anterior', 'Siguiente', 'Reiniciar']) {
    assert.ok(htmlOps.includes(btnLabel), `Nivel 2 debe renderizar botón '${btnLabel}'`);
  }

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
    assert.ok(!htmlTraps.includes(s.title), `Nivel 3 NO debe listar escenario '${s.title}'`);
  }

  for (const metric of [
    'Estática (Stack)',
    'Dinámica Activa (Heap)',
    'Fugada (Leak)',
    'Total Ocupada'
  ]) {
    assert.ok(htmlTraps.includes(metric), `Nivel 3 debe mostrar métrica '${metric}'`);
  }
  assert.match(htmlTraps, /<svg\b/);
  assert.match(htmlTraps, /<path\b[^>]*stroke="#10b981"/);
  assert.match(htmlTraps, /0x100/);
  assert.match(htmlTraps, /0x180/);
  assert.match(htmlTraps, /FUGA/);
  assert.match(htmlTraps, /ACTIVO/);
  assert.ok(htmlTraps.includes(trapStep.whatChanged));
  assert.ok(htmlTraps.includes(trapStep.explanation));
  assert.ok(htmlTraps.includes(trapScenario.fileName));
  assert.match(
    htmlTraps,
    new RegExp(
      `data-line="${trapStep.activeLine}"[^>]*data-active-line="true"|data-active-line="true"[^>]*data-line="${trapStep.activeLine}"`
    )
  );
  for (const btnLabel of ['Reproducir', 'Anterior', 'Siguiente', 'Reiniciar']) {
    assert.ok(htmlTraps.includes(btnLabel), `Nivel 3 debe renderizar botón '${btnLabel}'`);
  }

  // Paso 3 de trampa-examen-2024: crash RTE 204
  const htmlStep3 = renderSimulator(MemorySimulator, {
    initialMode: 'trampas',
    initialScenarioId: 'trampa-examen-2024',
    initialStepIndex: 3
  });
  assert.match(htmlStep3, /RTE 204/);

  // Escenario dangling-pointer paso 2: puntero colgante con flecha SVG roja
  const htmlDangling = renderSimulator(MemorySimulator, {
    initialMode: 'trampas',
    initialScenarioId: 'dangling-pointer',
    initialStepIndex: 2
  });
  assert.match(htmlDangling, /0x200/);
  assert.match(htmlDangling, /COLGANTE/);
  assert.match(htmlDangling, /<path\b[^>]*stroke="#ef4444"/);
});

test('Nivel 4 (sandbox) SSR: toolbar completa, Banner de Diagnóstico Instantáneo, métricas 8 B, SVG y consola', async () => {
  const { default: MemorySimulator } = await loadModule();
  const sandboxHtml = renderSimulator(MemorySimulator, { initialMode: 'sandbox' });

  assert.match(sandboxHtml, /aria-pressed="true"[^>]*>.*?4\. Sandbox Libre/s);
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

  assert.match(sandboxHtml, /<input\b[^>]*aria-label="Valor para p1\^"/);
  assert.match(sandboxHtml, /<input\b[^>]*aria-label="Valor para p2\^"/);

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

  // Telemetría inicial del Sandbox: 8 B estáticos, 0 B activos, 0 B fugados, 8 B total
  assert.match(sandboxHtml, /Estática \(Stack\)<\/span><\/div><div[^>]*>8 B<\/div>/);
  assert.match(sandboxHtml, /Dinámica Activa \(Heap\)<\/span><\/div><div[^>]*>0 B<\/div>/);
  assert.match(sandboxHtml, /Fugada \(Leak\)<\/span><\/div><div[^>]*>0 B<\/div>/);
  assert.match(sandboxHtml, /Total Ocupada<\/span><\/div><div[^>]*>8 B<\/div>/);
  assert.match(sandboxHtml, /<svg\b/);

  assert.match(sandboxHtml, /Registro de Eventos/);
  assert.match(sandboxHtml, /bg-lab-inset/);
  assert.match(sandboxHtml, /tabular-nums/);
});

test('Nivel 4 (sandbox) vía memoryReducer y SSR: métricas en vivo, mutación p1^/p2^, fugas (:= nil y doble new), dispose(nil), doble dispose (RTE 204) y diagnóstico en español', async () => {
  const {
    MEMORY_MODES,
    createInitialMemoryState,
    memoryReducer,
    computeMemoryTelemetry,
    MemoryTelemetryBar,
    MemoryDiagram
  } = await loadModule();

  let state = createInitialMemoryState({ initialMode: MEMORY_MODES.SANDBOX });
  assert.equal(state.mode, MEMORY_MODES.SANDBOX);
  assert.deepEqual(state.sandboxStack, { p1: 'nil', p2: 'nil' });
  assert.equal(state.sandboxHeap.length, 0);
  assert.equal(state.sandboxDiagnostic.tone, 'neutral');
  assert.deepEqual(computeMemoryTelemetry(state), {
    staticBytes: 8,
    dynamicActiveBytes: 0,
    leakedBytes: 0,
    totalBytes: 8
  });

  // Error al mutar p1^ o p2^ cuando valen nil -> RTE 204
  state = memoryReducer(state, { type: 'SANDBOX_SET_VALUE', varName: 'p1', value: 15 });
  assert.equal(state.sandboxDiagnostic.tone, 'error');
  assert.match(state.sandboxDiagnostic.title, /RTE 204/);
  assert.match(state.sandboxDiagnostic.message, /vale nil/);

  state = memoryReducer(state, { type: 'SANDBOX_SET_VALUE', varName: 'p2', value: 30 });
  assert.equal(state.sandboxDiagnostic.tone, 'error');
  assert.match(state.sandboxDiagnostic.title, /RTE 204/);
  assert.match(state.sandboxDiagnostic.message, /p2 vale nil/);

  // dispose(nil) sobre p1 y p2 -> RTE 204
  state = memoryReducer(state, { type: 'SANDBOX_DISPOSE', varName: 'p1' });
  assert.equal(state.sandboxDiagnostic.tone, 'error');
  assert.match(state.sandboxDiagnostic.title, /RTE 204 · dispose\(p1\) sobre nil/);
  assert.match(state.sandboxLogs[0], /RTE 204/);

  state = memoryReducer(state, { type: 'SANDBOX_DISPOSE', varName: 'p2' });
  assert.equal(state.sandboxDiagnostic.tone, 'error');
  assert.match(state.sandboxDiagnostic.title, /RTE 204 · dispose\(p2\) sobre nil/);

  // new(p1) y new(p2) -> 512 B dinámicos activos + 8 B estáticos = 520 B
  state = memoryReducer(state, { type: 'SANDBOX_NEW', varName: 'p1', address: '0x1A0' });
  state = memoryReducer(state, { type: 'SANDBOX_NEW', varName: 'p2', address: '0x1B0' });
  assert.deepEqual(computeMemoryTelemetry(state), {
    staticBytes: 8,
    dynamicActiveBytes: 512,
    leakedBytes: 0,
    totalBytes: 520
  });

  // Mutación válida de p1^ := valor y p2^ := valor + verificación SSR
  state = memoryReducer(state, { type: 'SANDBOX_SET_VALUE', varName: 'p1', value: 42 });
  assert.equal(state.sandboxHeap.find((b) => b.address === '0x1A0')?.value, 42);
  assert.equal(state.sandboxDiagnostic.tone, 'success');
  assert.match(state.sandboxDiagnostic.title, /p1\^ := 42/);

  state = memoryReducer(state, { type: 'SANDBOX_SET_VALUE', varName: 'p2', value: 99 });
  assert.equal(state.sandboxHeap.find((b) => b.address === '0x1B0')?.value, 99);
  assert.equal(state.sandboxDiagnostic.tone, 'success');
  assert.match(state.sandboxDiagnostic.title, /p2\^ := 99/);

  const telemetryHtml = renderToStaticMarkup(
    React.createElement(MemoryTelemetryBar, {
      telemetry: computeMemoryTelemetry(state)
    })
  );
  assert.match(telemetryHtml, /Estática \(Stack\)<\/span><\/div><div[^>]*>8 B<\/div>/);
  assert.match(telemetryHtml, /Dinámica Activa \(Heap\)<\/span><\/div><div[^>]*>512 B<\/div>/);
  assert.match(telemetryHtml, /Total Ocupada<\/span><\/div><div[^>]*>520 B<\/div>/);

  const diagramHtml = renderToStaticMarkup(
    React.createElement(MemoryDiagram, {
      stack: state.sandboxStack,
      heap: state.sandboxHeap
    })
  );
  assert.match(diagramHtml, /dato: 42/);
  assert.match(diagramHtml, /dato: 99/);
  assert.match(diagramHtml, /<path\b[^>]*stroke="#10b981"/);

  // Doble new(p1) -> fuga de 0x1A0 (256 B fugados + 512 B activos = 776 B total)
  state = memoryReducer(state, { type: 'SANDBOX_NEW', varName: 'p1', address: '0x1C0' });
  assert.equal(state.sandboxStack.p1, '0x1C0');
  assert.equal(state.sandboxHeap.find((b) => b.address === '0x1A0')?.status, 'LEAK');
  assert.equal(state.sandboxDiagnostic.tone, 'warning');
  assert.match(state.sandboxDiagnostic.title, /Fuga de memoria por doble new\(p1\)/);
  assert.match(state.sandboxLogs[1], /FUGA DE MEMORIA/);
  assert.deepEqual(computeMemoryTelemetry(state), {
    staticBytes: 8,
    dynamicActiveBytes: 512,
    leakedBytes: 256,
    totalBytes: 776
  });

  // p1 := p2 (aliasing hacia 0x1B0) pisa 0x1C0 sin dispose() -> nueva fuga
  state = memoryReducer(state, { type: 'SANDBOX_ASSIGN', targetVar: 'p1', sourceVar: 'p2' });
  assert.equal(state.sandboxStack.p1, '0x1B0');
  assert.equal(state.sandboxHeap.find((b) => b.address === '0x1C0')?.status, 'LEAK');
  assert.equal(state.sandboxDiagnostic.tone, 'warning');
  assert.match(state.sandboxDiagnostic.title, /Fuga de memoria por sobrescritura/);
  assert.deepEqual(computeMemoryTelemetry(state), {
    staticBytes: 8,
    dynamicActiveBytes: 256,
    leakedBytes: 512,
    totalBytes: 776
  });

  // p1 := nil -> NO genera fuga porque p2 todavía apunta a 0x1B0
  state = memoryReducer(state, { type: 'SANDBOX_NIL', varName: 'p1' });
  assert.equal(state.sandboxStack.p1, 'nil');
  assert.equal(state.sandboxHeap.find((b) => b.address === '0x1B0')?.status, 'ACTIVO');
  assert.equal(state.sandboxDiagnostic.tone, 'success');
  assert.match(state.sandboxDiagnostic.title, /Desacople seguro/);

  // p2 := nil -> AHORA sí genera fuga de 0x1B0
  state = memoryReducer(state, { type: 'SANDBOX_NIL', varName: 'p2' });
  assert.equal(state.sandboxStack.p2, 'nil');
  assert.equal(state.sandboxHeap.find((b) => b.address === '0x1B0')?.status, 'LEAK');
  assert.equal(state.sandboxDiagnostic.tone, 'warning');
  assert.match(state.sandboxDiagnostic.title, /Fuga de memoria detectada \(p2 := nil\)/);
  assert.deepEqual(computeMemoryTelemetry(state), {
    staticBytes: 8,
    dynamicActiveBytes: 0,
    leakedBytes: 768,
    totalBytes: 776
  });

  // new(p1) + dispose(p1) -> libera heap, p1 queda colgante, mutar o doble dispose -> RTE 204
  state = memoryReducer(state, { type: 'SANDBOX_NEW', varName: 'p1', address: '0x2B0' });
  state = memoryReducer(state, { type: 'SANDBOX_DISPOSE', varName: 'p1' });
  assert.equal(state.sandboxStack.p1, '0x2B0');
  assert.equal(state.sandboxHeap.some((b) => b.address === '0x2B0'), false);
  assert.equal(state.sandboxDiagnostic.tone, 'warning');
  assert.match(state.sandboxDiagnostic.title, /p1 quedó colgante/);

  // Desreferencia sobre puntero colgante -> RTE 204
  state = memoryReducer(state, { type: 'SANDBOX_SET_VALUE', varName: 'p1', value: 55 });
  assert.equal(state.sandboxDiagnostic.tone, 'error');
  assert.match(state.sandboxDiagnostic.title, /RTE 204 · Desreferencia de puntero colgante/);

  // Doble dispose(p1) sobre puntero colgante -> RTE 204
  state = memoryReducer(state, { type: 'SANDBOX_DISPOSE', varName: 'p1' });
  assert.equal(state.sandboxDiagnostic.tone, 'error');
  assert.match(state.sandboxDiagnostic.title, /RTE 204 · Doble dispose\(p1\) sobre puntero colgante/);

  // Reset limpia todo
  state = memoryReducer(state, { type: 'SANDBOX_RESET' });
  assert.deepEqual(state.sandboxStack, { p1: 'nil', p2: 'nil' });
  assert.deepEqual(state.sandboxHeap, []);
  assert.equal(state.sandboxDiagnostic.tone, 'neutral');
  assert.match(state.sandboxDiagnostic.title, /Sandbox reiniciado/);
  assert.deepEqual(computeMemoryTelemetry(state), {
    staticBytes: 8,
    dynamicActiveBytes: 0,
    leakedBytes: 0,
    totalBytes: 8
  });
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

test('Interactividad UI (Niveles 1-4): mini-inspector, CTA hacia Operaciones, cambio entre 4 niveles y aislamiento de inspectorFocus', async () => {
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
  let viewTree = viewRunner.renderTree(fundamentosEl.props);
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

  // CTA 'Continuar a Operaciones Paso a Paso →' navega a Nivel 2
  viewTree = viewRunner.renderTree(updatedFundamentos.props);
  const ctaBtn = findReactElements(viewTree, (el) => el.type === 'button').find(
    (el) => extractText(el).includes('Continuar a Operaciones Paso a Paso')
  );
  assert.ok(ctaBtn, 'Debe existir el botón CTA hacia Operaciones');
  ctaBtn.props.onClick();
  simTree = simRunner.renderTree({});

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

  const clickModeTab = (label) => {
    const tabBtn = findReactElements(simTree, (el) => el.type === 'button').find(
      (el) => extractText(el).includes(label)
    );
    assert.ok(tabBtn, `Debe existir el botón de modo '${label}'`);
    tabBtn.props.onClick();
    simTree = simRunner.renderTree({});
  };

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

test('Interactividad UI (Sandbox): controles reales p1/p2 actualizan flechas SVG, Banner de Diagnóstico Instantáneo y MemoryTelemetryBar', async () => {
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

  const writePointerValue = (which, value, submitByEnter = false) => {
    const runner = which === 'p1' ? p1Runner : p2Runner;
    const tb = findToolbars()[which];
    let tbTree = runner.renderTree(tb.props);
    const inputEl = findReactElements(
      tbTree,
      (el) => el.type === 'input'
    )[0];
    assert.ok(inputEl);
    inputEl.props.onChange({ target: { value } });
    tbTree = runner.renderTree(tb.props);
    if (submitByEnter) {
      const updatedInput = findReactElements(
        tbTree,
        (el) => el.type === 'input'
      )[0];
      updatedInput.props.onKeyDown({ key: 'Enter', preventDefault() {} });
    } else {
      const writeBtn = findReactElements(
        tbTree,
        (el) => el.type === 'button'
      ).find((el) => extractText(el).trim() === `${which}^ := valor`);
      assert.ok(writeBtn);
      writeBtn.props.onClick();
    }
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
  const htmlAfterWriteP1 = writePointerValue('p1', '777', false);
  assert.match(htmlAfterWriteP1, /777/);
  assert.match(htmlAfterWriteP1, /data-diagnostic-tone="success"/);

  // 3. Cambiar input de p1 y confirmar con tecla Enter
  const htmlAfterEnterP1 = writePointerValue('p1', '888', true);
  assert.match(htmlAfterEnterP1, /888/);

  // 4. new(p2) + p2^ := valor -> 512 B activos en Heap
  clickToolbarButton('p2', 'new(p2)');
  const htmlAfterWriteP2 = writePointerValue('p2', '333', false);
  assert.match(htmlAfterWriteP2, /333/);
  assert.match(
    htmlAfterWriteP2,
    /Dinámica Activa \(Heap\)<\/span><\/div><div[^>]*>512 B<\/div>/
  );

  // 5. Doble new(p2) -> fuga por sobrescritura (256 B fugados + 512 B activos)
  const htmlAfterDoubleNewP2 = clickToolbarButton('p2', 'new(p2)');
  assert.match(htmlAfterDoubleNewP2, /data-diagnostic-tone="warning"/);
  assert.match(htmlAfterDoubleNewP2, /Fuga de memoria por doble new\(p2\)/);
  assert.match(
    htmlAfterDoubleNewP2,
    /Fugada \(Leak\)<\/span><\/div><div[^>]*>256 B<\/div>/
  );

  // 6. Reiniciar -> vuelve a estado limpio y continúa con pruebas de aliasing y RTE 204
  const clickReset = () => {
    const resetBtn = findReactElements(
      simTree,
      (el) =>
        el.type === 'button' && el.props['aria-label'] === 'Reiniciar Sandbox'
    )[0];
    assert.ok(resetBtn, 'Debe existir el botón Reiniciar Sandbox');
    resetBtn.props.onClick();
    simTree = simRunner.renderTree({ initialMode: 'sandbox' });
    return renderToStaticMarkup(simTree);
  };
  clickReset();

  // 7. new(p1) -> p2 := p1 (aliasing) -> p1 := nil (sin fuga aún) -> p2 := nil (FUGA -> warning / amber-)
  clickToolbarButton('p1', 'new(p1)');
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

  // 8. dispose(p1) cuando p1 es nil -> error (red-) con RTE 204
  const htmlAfterRte = clickToolbarButton('p1', 'dispose(p1)');
  assert.match(htmlAfterRte, /data-diagnostic-tone="error"/);
  assert.match(htmlAfterRte, /border-red-500\/50/);
  assert.match(htmlAfterRte, /RTE 204/);

  // 9. new(p1) + dispose(p1) -> puntero colgante con flecha SVG roja punteada (#ef4444 y stroke-dasharray)
  clickToolbarButton('p1', 'new(p1)');
  const htmlAfterDangling = clickToolbarButton('p1', 'dispose(p1)');
  assert.match(htmlAfterDangling, /data-diagnostic-tone="warning"/);
  assert.match(htmlAfterDangling, /<path[^>]*stroke="#ef4444"/);
  assert.match(htmlAfterDangling, /stroke-dasharray="5 4"/);
  assert.match(htmlAfterDangling, /COLGANTE/);

  // 10. Doble dispose(p1) sobre puntero colgante -> RTE 204
  const htmlAfterDoubleDispose = clickToolbarButton('p1', 'dispose(p1)');
  assert.match(htmlAfterDoubleDispose, /data-diagnostic-tone="error"/);
  assert.match(htmlAfterDoubleDispose, /Doble dispose\(p1\)/);

  // 11. Clic en botón 'Reiniciar' -> vuelve a estado inicial neutral/blue- y 0 B en Heap
  const htmlAfterReset = clickReset();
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
