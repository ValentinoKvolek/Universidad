import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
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
const simulatorUrl = pathToFileURL(
  path.resolve(__dirname, '../src/components/MemorySimulator.jsx')
).href;

let cachedMod = null;
async function loadMemoryExports() {
  if (!cachedMod) {
    cachedMod = await import(simulatorUrl);
  }
  return cachedMod;
}

test('AC1 - MEMORY_MODES define los 4 niveles y createInitialMemoryState inicia en fundamentos con inspectorFocus y primer escenario', async () => {
  const {
    MEMORY_MODES,
    createInitialMemoryState,
    memoryReducer
  } = await loadMemoryExports();

  assert.deepEqual(MEMORY_MODES, {
    FUNDAMENTALS: 'fundamentos',
    OPERATIONS: 'operaciones',
    TRAPS: 'trampas',
    SANDBOX: 'sandbox'
  });

  const initial = createInitialMemoryState();
  assert.equal(initial.mode, 'fundamentos');
  assert.equal(initial.inspectorFocus, 'ambos');
  assert.equal(initial.selectedScenarioId, MEMORY_SCENARIOS[0].id);
  assert.equal(initial.stepIndex, 0);
  assert.deepEqual(initial.sandboxStack, { p1: 'nil', p2: 'nil' });
  assert.deepEqual(initial.sandboxHeap, []);
  assert.ok(Array.isArray(initial.sandboxLogs) && initial.sandboxLogs.length > 0);
  assert.equal(initial.sandboxDiagnostic?.tone, 'neutral');
  assert.ok(typeof initial.sandboxDiagnostic?.title === 'string' && initial.sandboxDiagnostic.title.length > 0);
  assert.ok(typeof initial.sandboxDiagnostic?.message === 'string' && initial.sandboxDiagnostic.message.length > 0);

  let state = memoryReducer(initial, { type: 'SET_INSPECTOR_FOCUS', focus: 'p' });
  assert.equal(state.inspectorFocus, 'p');
  state = memoryReducer(state, { type: 'SET_INSPECTOR_FOCUS', focus: 'p^' });
  assert.equal(state.inspectorFocus, 'p^');
  state = memoryReducer(state, { type: 'SET_INSPECTOR_FOCUS', focus: 'ambos' });
  assert.equal(state.inspectorFocus, 'ambos');
  state = memoryReducer(state, { type: 'SET_INSPECTOR_FOCUS', focus: 'invalido' });
  assert.equal(state.inspectorFocus, 'ambos');
});

test('AC2 - SET_MODE entre operaciones y trampas sincroniza escenario del nivel y reinicia stepIndex a 0; SELECT_SCENARIO y pasos respetan límites', async () => {
  const {
    MEMORY_MODES,
    createInitialMemoryState,
    memoryReducer
  } = await loadMemoryExports();

  const firstOp = MEMORY_SCENARIOS.find((s) => s.level === 'operaciones');
  const firstTrap = MEMORY_SCENARIOS.find((s) => s.level === 'trampas');

  let state = createInitialMemoryState();

  // Entrar a operaciones y avanzar pasos
  state = memoryReducer(state, { type: 'SET_MODE', mode: MEMORY_MODES.OPERATIONS });
  assert.equal(state.mode, 'operaciones');
  assert.equal(state.selectedScenarioId, firstOp.id);
  assert.equal(state.stepIndex, 0);

  state = memoryReducer(state, { type: 'SET_STEP', step: 3 });
  assert.equal(state.stepIndex, 3);

  // Cambiar a trampas: selecciona primer escenario de trampas y reinicia stepIndex a 0
  state = memoryReducer(state, { type: 'SET_MODE', mode: MEMORY_MODES.TRAPS });
  assert.equal(state.mode, 'trampas');
  assert.equal(state.selectedScenarioId, firstTrap.id);
  assert.equal(state.stepIndex, 0);

  // Avanzar en trampas y cambiar de vuelta a operaciones: selecciona escenario de operaciones y reinicia stepIndex a 0
  state = memoryReducer(state, { type: 'NEXT_STEP' });
  assert.equal(state.stepIndex, 1);

  state = memoryReducer(state, { type: 'SET_MODE', mode: MEMORY_MODES.OPERATIONS });
  assert.equal(state.mode, 'operaciones');
  assert.equal(state.selectedScenarioId, firstOp.id);
  assert.equal(state.stepIndex, 0);

  // SELECT_SCENARIO sincroniza mode con scenario.level y reinicia stepIndex
  state = memoryReducer(state, { type: 'SELECT_SCENARIO', scenarioId: 'dangling-pointer' });
  assert.equal(state.selectedScenarioId, 'dangling-pointer');
  assert.equal(state.mode, 'trampas');
  assert.equal(state.stepIndex, 0);

  // Límites seguros de navegación
  state = memoryReducer(state, { type: 'PREV_STEP' });
  assert.equal(state.stepIndex, 0);
  state = memoryReducer(state, { type: 'SET_STEP', step: 999 });
  const danglingScenario = MEMORY_SCENARIOS.find((s) => s.id === 'dangling-pointer');
  assert.equal(state.stepIndex, danglingScenario.steps.length - 1);
  state = memoryReducer(state, { type: 'NEXT_STEP' });
  assert.equal(state.stepIndex, danglingScenario.steps.length - 1);
  state = memoryReducer(state, { type: 'RESET_STEP' });
  assert.equal(state.stepIndex, 0);
});

test('AC3 - SANDBOX_SET_VALUE actualiza bloque válido y emite error RTE 204 cuando el puntero vale nil o es colgante', async () => {
  const {
    MEMORY_MODES,
    createInitialMemoryState,
    memoryReducer
  } = await loadMemoryExports();

  let state = createInitialMemoryState({ initialMode: MEMORY_MODES.SANDBOX });

  // 1. p1^ := 42 sobre nil -> RTE 204 sin modificar Heap
  state = memoryReducer(state, { type: 'SANDBOX_SET_VALUE', varName: 'p1', value: 42 });
  assert.equal(state.sandboxHeap.length, 0);
  assert.equal(state.sandboxDiagnostic.tone, 'error');
  assert.match(state.sandboxDiagnostic.title + ' ' + state.sandboxDiagnostic.message, /RTE 204/);
  assert.match(state.sandboxLogs[0], /RTE 204/);

  // 2. new(p1) + p1^ := 42 -> actualiza bloque apuntado y emite diagnóstico success
  state = memoryReducer(state, { type: 'SANDBOX_NEW', varName: 'p1', address: '0x1A0' });
  state = memoryReducer(state, { type: 'SANDBOX_SET_VALUE', varName: 'p1', value: 42 });
  assert.equal(state.sandboxHeap.length, 1);
  assert.equal(state.sandboxHeap[0].value, 42);
  assert.match(state.sandboxHeap[0].content, /42/);
  assert.equal(state.sandboxDiagnostic.tone, 'success');
  assert.match(state.sandboxLogs[0], /p1\^ := 42/);

  // 3. Aliasing p2 := p1 y p2^ := 99 -> actualiza el mismo bloque compartido
  state = memoryReducer(state, { type: 'SANDBOX_ASSIGN', targetVar: 'p2', sourceVar: 'p1' });
  state = memoryReducer(state, { type: 'SANDBOX_SET_VALUE', varName: 'p2', value: 99 });
  assert.equal(state.sandboxHeap[0].value, 99);
  assert.match(state.sandboxHeap[0].content, /99/);
  assert.equal(state.sandboxDiagnostic.tone, 'success');

  // 4. dispose(p1) deja a p1 y p2 colgantes; p2^ := 77 -> RTE 204 sin modificar Heap
  state = memoryReducer(state, { type: 'SANDBOX_DISPOSE', varName: 'p1' });
  const heapSnapshot = JSON.stringify(state.sandboxHeap);
  state = memoryReducer(state, { type: 'SANDBOX_SET_VALUE', varName: 'p2', value: 77 });
  assert.equal(JSON.stringify(state.sandboxHeap), heapSnapshot);
  assert.equal(state.sandboxDiagnostic.tone, 'error');
  assert.match(state.sandboxDiagnostic.title + ' ' + state.sandboxDiagnostic.message, /RTE 204/);
  assert.match(state.sandboxLogs[0], /RTE 204/);
});

test('AC4 - Fugas por := nil y doble new(), RTE 204 en dispose(nil) y doble dispose(), diagnósticos y computeMemoryTelemetry exacto', async () => {
  const {
    MEMORY_MODES,
    createInitialMemoryState,
    memoryReducer,
    computeMemoryTelemetry
  } = await loadMemoryExports();

  // Telemetría exacta para todos los pasos guiados de MEMORY_SCENARIOS
  for (const scenario of MEMORY_SCENARIOS) {
    for (const step of scenario.steps) {
      const t = computeMemoryTelemetry(step);
      assert.equal(t.staticBytes, step.staticBytes);
      assert.equal(t.dynamicActiveBytes, step.dynamicActiveBytes);
      assert.equal(t.leakedBytes, step.leakedBytes);
      assert.equal(t.totalBytes, step.staticBytes + step.dynamicActiveBytes + step.leakedBytes);
    }
  }

  let state = createInitialMemoryState({ initialMode: MEMORY_MODES.SANDBOX });
  assert.deepEqual(computeMemoryTelemetry(state), {
    staticBytes: 8,
    dynamicActiveBytes: 0,
    leakedBytes: 0,
    totalBytes: 8
  });

  // Fuga 1: doble new(p1) sin dispose previo
  state = memoryReducer(state, { type: 'SANDBOX_NEW', varName: 'p1', address: '0x100', size: '256B' });
  assert.equal(state.sandboxDiagnostic.tone, 'success');
  assert.deepEqual(computeMemoryTelemetry(state), {
    staticBytes: 8,
    dynamicActiveBytes: 256,
    leakedBytes: 0,
    totalBytes: 264
  });

  state = memoryReducer(state, { type: 'SANDBOX_NEW', varName: 'p1', address: '0x110', size: '256B' });
  assert.equal(state.sandboxDiagnostic.tone, 'warning');
  assert.match(state.sandboxDiagnostic.title + ' ' + state.sandboxDiagnostic.message, /fuga|huérfano/i);
  assert.equal(state.sandboxHeap.find((b) => b.address === '0x100')?.status, 'LEAK');
  assert.equal(state.sandboxHeap.find((b) => b.address === '0x110')?.status, 'ACTIVO');
  assert.deepEqual(computeMemoryTelemetry(state), {
    staticBytes: 8,
    dynamicActiveBytes: 256,
    leakedBytes: 256,
    totalBytes: 520
  });

  // Fuga 2: p1 := nil siendo única referencia a 0x110
  state = memoryReducer(state, { type: 'SANDBOX_NIL', varName: 'p1' });
  assert.equal(state.sandboxDiagnostic.tone, 'warning');
  assert.match(state.sandboxDiagnostic.title + ' ' + state.sandboxDiagnostic.message, /fuga|huérfano/i);
  assert.equal(state.sandboxHeap.find((b) => b.address === '0x110')?.status, 'LEAK');
  assert.deepEqual(computeMemoryTelemetry(state), {
    staticBytes: 8,
    dynamicActiveBytes: 0,
    leakedBytes: 512,
    totalBytes: 520
  });

  // Fuga 3: SANDBOX_ASSIGN sobrescribiendo la única referencia de p2
  state = memoryReducer(state, { type: 'SANDBOX_NEW', varName: 'p2', address: '0x120', size: '256B' });
  state = memoryReducer(state, { type: 'SANDBOX_ASSIGN', targetVar: 'p2', sourceVar: 'p1' });
  assert.equal(state.sandboxDiagnostic.tone, 'warning');
  assert.equal(state.sandboxHeap.find((b) => b.address === '0x120')?.status, 'LEAK');
  assert.deepEqual(computeMemoryTelemetry(state), {
    staticBytes: 8,
    dynamicActiveBytes: 0,
    leakedBytes: 768,
    totalBytes: 776
  });

  // dispose(nil) -> RTE 204
  state = memoryReducer(state, { type: 'SANDBOX_DISPOSE', varName: 'p1' });
  assert.equal(state.sandboxDiagnostic.tone, 'error');
  assert.match(state.sandboxDiagnostic.title + ' ' + state.sandboxDiagnostic.message, /RTE 204/);

  // new(p1) + dispose(p1) + doble dispose(p1) -> primero libera, segundo RTE 204
  state = memoryReducer(state, { type: 'SANDBOX_NEW', varName: 'p1', address: '0x130', size: '256B' });
  state = memoryReducer(state, { type: 'SANDBOX_DISPOSE', varName: 'p1' });
  assert.equal(state.sandboxStack.p1, '0x130');
  assert.equal(state.sandboxDiagnostic.tone, 'warning');
  assert.deepEqual(computeMemoryTelemetry(state), {
    staticBytes: 8,
    dynamicActiveBytes: 0,
    leakedBytes: 768,
    totalBytes: 776
  });

  state = memoryReducer(state, { type: 'SANDBOX_DISPOSE', varName: 'p1' });
  assert.equal(state.sandboxDiagnostic.tone, 'error');
  assert.match(state.sandboxDiagnostic.title + ' ' + state.sandboxDiagnostic.message, /RTE 204/);

  // Reset limpia todo
  state = memoryReducer(state, { type: 'SANDBOX_RESET' });
  assert.equal(state.sandboxDiagnostic.tone, 'neutral');
  assert.deepEqual(computeMemoryTelemetry(state), {
    staticBytes: 8,
    dynamicActiveBytes: 0,
    leakedBytes: 0,
    totalBytes: 8
  });
});
