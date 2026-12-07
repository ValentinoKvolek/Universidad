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

test('AC1 - Reemplaza todos los slate-*, gradientes y sombras pesadas por jerarquía lab-panel/lab-elevated/lab-inset y bordes hairline', async () => {
  const source = fs.readFileSync(componentPath, 'utf8');
  assert.doesNotMatch(source, /\bslate-\d+/);
  assert.doesNotMatch(source, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);
  assert.doesNotMatch(source, /\bbg-gradient-/);

  const { default: MemorySimulator } = await loadModule();
  const guidedHtml = renderSimulator(MemorySimulator);
  const sandboxHtml = renderSimulator(MemorySimulator, { initialMode: 'sandbox' });

  for (const html of [guidedHtml, sandboxHtml]) {
    assert.doesNotMatch(html, /\bslate-\d+/);
    assert.doesNotMatch(html, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);
    assert.match(html, /lab-panel/);
    assert.match(html, /lab-elevated/);
    assert.match(html, /lab-inset/);
    assert.match(html, /lab-dot-grid/);
    assert.match(html, /border-white\/\[0\.08\]/);
    assert.match(html, /font-display[^>]*tracking-tight|tracking-tight[^>]*font-display/);
  }
});

test('AC2 - Regiones Stack y Heap muestran separación clara, métricas en font-mono tabular-nums y semántica esmeralda/rojo/ámbar', async () => {
  const { default: MemorySimulator } = await loadModule();

  // Paso 2 del escenario 1: tiene fuga (LEAK) y puntero válido (0x180, ACTIVO)
  const htmlStep2 = renderSimulator(MemorySimulator, {
    initialMode: 'guided',
    initialScenarioId: 'trampa-examen-2024',
    initialStepIndex: 2
  });

  assert.match(htmlStep2, /STACK/);
  assert.match(htmlStep2, /HEAP/);
  assert.match(htmlStep2, /font-mono[^"]*tabular-nums|tabular-nums[^"]*font-mono/);
  assert.match(htmlStep2, /0x100/);
  assert.match(htmlStep2, /0x180/);
  assert.match(htmlStep2, /emerald-/);
  assert.match(htmlStep2, /red-/);
  assert.match(htmlStep2, /amber-/);
  assert.match(htmlStep2, /FUGA/);
  assert.match(htmlStep2, /ACTIVO/);

  // Paso 3 del escenario 1: crash RTE 204 en dispose(v[5])
  const htmlStep3 = renderSimulator(MemorySimulator, {
    initialMode: 'guided',
    initialScenarioId: 'trampa-examen-2024',
    initialStepIndex: 3
  });
  assert.match(htmlStep3, /RTE 204/);

  // Escenario 2 paso 2: puntero colgante
  const htmlDangling = renderSimulator(MemorySimulator, {
    initialMode: 'guided',
    initialScenarioId: 'dangling-pointer',
    initialStepIndex: 2
  });
  assert.match(htmlDangling, /0x200/);
  assert.match(htmlDangling, /COLGANTE/);

  // Panel de código con líneas numeradas en tabular-nums dentro de bg-lab-inset
  assert.match(htmlStep2, /bg-lab-inset/);
  assert.match(htmlStep2, /Código de Examen/);
});

test('AC3 - Toolbar de Sandbox, consola de eventos y selector segmentado sin scroll horizontal no intencional', async () => {
  const { default: MemorySimulator } = await loadModule();
  const sandboxHtml = renderSimulator(MemorySimulator, { initialMode: 'sandbox' });

  // Selector segmentado limpio
  assert.match(sandboxHtml, /Casos de Examen Real/);
  assert.match(sandboxHtml, /Laboratorio Libre \(Sandbox\)/);
  assert.match(sandboxHtml, /aria-pressed="true"[^>]*>.*?Laboratorio Libre \(Sandbox\)/s);

  // Toolbar con clase exacta pedida y botones semánticos
  assert.match(sandboxHtml, /bg-lab-elevated border border-white\/\[0\.08\] rounded-xl/);
  for (const label of [
    'new(p1)',
    'dispose(p1)',
    'p1 := nil',
    'p1 := p2',
    'new(p2)',
    'dispose(p2)',
    'p2 := nil',
    'p2 := p1',
    'Reiniciar Sandbox'
  ]) {
    assert.ok(sandboxHtml.includes(label), `Debe renderizar el control '${label}'`);
  }

  // Consola de eventos en bg-lab-inset con numeración tabular-nums
  assert.match(sandboxHtml, /Registro de Eventos/);
  assert.match(sandboxHtml, /flex-wrap/);
});

test('AC3 - Mecánicas interactivas de escenarios guiados y Sandbox funcionan al 100% vía reducer', async () => {
  const {
    MEMORY_MODES,
    createInitialMemoryState,
    memoryReducer
  } = await loadModule();

  let state = createInitialMemoryState();
  assert.equal(state.mode, MEMORY_MODES.FUNDAMENTALS);
  assert.equal(state.selectedScenarioId, MEMORY_SCENARIOS[0].id);
  assert.equal(state.stepIndex, 0);

  // Navegación de pasos y cambio de escenario
  state = memoryReducer(state, { type: 'NEXT_STEP' });
  assert.equal(state.stepIndex, 1);
  state = memoryReducer(state, { type: 'PREV_STEP' });
  assert.equal(state.stepIndex, 0);
  state = memoryReducer(state, { type: 'SELECT_SCENARIO', scenarioId: 'dangling-pointer' });
  assert.equal(state.selectedScenarioId, 'dangling-pointer');
  assert.equal(state.stepIndex, 0);

  // Cambiar a Sandbox
  state = memoryReducer(state, { type: 'SET_MODE', mode: MEMORY_MODES.SANDBOX });
  assert.equal(state.mode, MEMORY_MODES.SANDBOX);
  assert.deepEqual(state.sandboxStack, { p1: 'nil', p2: 'nil' });
  assert.equal(state.sandboxHeap.length, 0);

  // 1. new(p1) -> aloca en Heap y apunta p1
  state = memoryReducer(state, { type: 'SANDBOX_NEW', varName: 'p1', address: '0x1A0' });
  assert.equal(state.sandboxStack.p1, '0x1A0');
  assert.equal(state.sandboxHeap.length, 1);
  assert.equal(state.sandboxHeap[0].status, 'ACTIVO');

  // 2. p2 := p1 -> aliasing, ambos apuntan a 0x1A0
  state = memoryReducer(state, { type: 'SANDBOX_ASSIGN', targetVar: 'p2', sourceVar: 'p1' });
  assert.equal(state.sandboxStack.p2, '0x1A0');

  // 3. p1 := nil -> NO genera fuga porque p2 todavía apunta a 0x1A0
  state = memoryReducer(state, { type: 'SANDBOX_NIL', varName: 'p1' });
  assert.equal(state.sandboxStack.p1, 'nil');
  assert.equal(state.sandboxHeap[0].status, 'ACTIVO');

  // 4. p2 := nil -> AHORA sí genera fuga porque nadie apunta a 0x1A0
  state = memoryReducer(state, { type: 'SANDBOX_NIL', varName: 'p2' });
  assert.equal(state.sandboxStack.p2, 'nil');
  assert.equal(state.sandboxHeap[0].status, 'LEAK');
  assert.match(state.sandboxLogs[0], /FUGA DE MEMORIA/);

  // 5. dispose(p1) sobre nil -> RTE 204
  state = memoryReducer(state, { type: 'SANDBOX_DISPOSE', varName: 'p1' });
  assert.match(state.sandboxLogs[0], /RTE 204/);

  // 6. new(p1) + dispose(p1) -> libera heap pero p1 queda colgante con dirección
  state = memoryReducer(state, { type: 'SANDBOX_NEW', varName: 'p1', address: '0x2B0' });
  state = memoryReducer(state, { type: 'SANDBOX_DISPOSE', varName: 'p1' });
  assert.equal(state.sandboxStack.p1, '0x2B0');
  assert.equal(state.sandboxHeap.some((b) => b.address === '0x2B0'), false);
  assert.match(state.sandboxLogs[0], /Puntero Colgante/);

  // 7. dispose(p1) otra vez sobre puntero colgante -> RTE 204
  state = memoryReducer(state, { type: 'SANDBOX_DISPOSE', varName: 'p1' });
  assert.match(state.sandboxLogs[0], /RTE 204/);

  // 8. Reset limpia todo
  state = memoryReducer(state, { type: 'SANDBOX_RESET' });
  assert.deepEqual(state.sandboxStack, { p1: 'nil', p2: 'nil' });
  assert.deepEqual(state.sandboxHeap, []);
});
