import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TRAZA_EXERCISES } from '../src/data/trazaData.js';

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
const componentPath = path.resolve(__dirname, '../src/components/TraceDebugger.jsx');
const componentUrl = pathToFileURL(componentPath).href;

let cachedMod = null;
async function loadModule() {
  if (!cachedMod) {
    cachedMod = await import(componentUrl);
  }
  return cachedMod;
}

function renderDebugger(Component, props = {}) {
  return renderToStaticMarkup(React.createElement(Component, props));
}

test('AC1 - Estética IDE oscura en cabecera, selector de trazas y panel Pascal con traza.pas, gutter tabular-nums y línea activa azul', async () => {
  const source = fs.readFileSync(componentPath, 'utf8');
  assert.doesNotMatch(source, /\bslate-\d+/);
  assert.doesNotMatch(source, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);
  assert.doesNotMatch(source, /\bbg-gradient-/);

  const { default: TraceDebugger } = await loadModule();
  const html = renderDebugger(TraceDebugger);

  assert.doesNotMatch(html, /\bslate-\d+/);
  assert.doesNotMatch(html, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);
  assert.match(html, /font-display[^>]*tracking-tight|tracking-tight[^>]*font-display/);
  assert.match(html, /lab-panel/);
  assert.match(html, /border-white\/\[0\.08\]/);

  // Selector de trazas con estado activo azul cobalto
  assert.match(html, /border-blue-500/);
  for (const trace of TRAZA_EXERCISES) {
    assert.ok(html.includes(trace.title), `Debe renderizar selector para ${trace.id}`);
  }

  // Barra de archivo .pas, gutter tabular-nums, línea activa azul y transporte compacto
  assert.match(html, /traza\.pas/);
  assert.match(html, /font-mono[^"]*tabular-nums|tabular-nums[^"]*font-mono/);
  assert.match(html, /bg-blue-500\/15[^>]*border-blue-500|border-blue-500[^>]*bg-blue-500\/15/);
  assert.match(html, /Anterior/);
  assert.match(html, /Siguiente/);
  assert.match(html, /Reiniciar/);
  assert.match(html, /1\s*\/\s*8/);
});

test('AC2 - Tabla de variables y parámetros muestra estados de aliasing, shadowing y pasaje valor vs var con font-mono tabular-nums', async () => {
  const { default: TraceDebugger } = await loadModule();

  // Trace 1, Step 2: Doble aliasing entre param.b (ref global.c) y global.c
  const htmlAliasing = renderDebugger(TraceDebugger, {
    initialTraceId: 'traza-agosto-2025',
    initialStepIndex: 2
  });

  assert.match(htmlAliasing, /<table\b/);
  assert.match(htmlAliasing, /text-zinc-500[^>]*uppercase[^>]*tracking-wider[^>]*text-\[11px\]/);
  assert.match(htmlAliasing, /font-mono[^"]*tabular-nums|tabular-nums[^"]*font-mono/);
  assert.match(htmlAliasing, /var\s*\(ref\)/i);
  assert.match(htmlAliasing, /Aliasing/i);
  assert.match(htmlAliasing, /global\.c/);
  assert.match(htmlAliasing, />14</);

  // Trace 2, Step 2: Parámetro por valor (ant) vs referencia (nuevo, max) y Shadowing de global.max
  const htmlShadowing = renderDebugger(TraceDebugger, {
    initialTraceId: 'traza-marzo-2026',
    initialStepIndex: 2
  });

  assert.match(htmlShadowing, /<table\b/);
  assert.match(htmlShadowing, /valor/i);
  assert.match(htmlShadowing, /var\s*\(ref\)/i);
  assert.match(htmlShadowing, /Shadowing/i);
  assert.match(htmlShadowing, /amber-/);
  assert.match(htmlShadowing, /blue-/);
  assert.match(htmlShadowing, /global\.max/);
  assert.match(htmlShadowing, />160</);
  assert.match(htmlShadowing, />23</);
});

test('AC3 - Consola writeln técnica sobre bg-lab-inset y preservación completa de trazas y salida', async () => {
  const { default: TraceDebugger } = await loadModule();

  // Estado inicial sin output
  const htmlEmptyOut = renderDebugger(TraceDebugger, {
    initialTraceId: 'traza-agosto-2025',
    initialStepIndex: 0
  });
  assert.match(htmlEmptyOut, /bg-lab-inset[^>]*border[^>]*border-white\/\[0\.08\]|lab-inset/);
  assert.match(htmlEmptyOut, /stdout\s*\/\s*writeln/i);
  assert.match(htmlEmptyOut, /Esperando instrucción writeln/);

  // Salida final completa de Trace 1
  const htmlFinal1 = renderDebugger(TraceDebugger, {
    initialTraceId: 'traza-agosto-2025',
    initialStepIndex: 7
  });
  assert.match(htmlFinal1, /text-emerald-400/);
  assert.match(htmlFinal1, /Valor a: 18 Valor b: -28 Valor c: -28/);
  assert.match(htmlFinal1, /Valor a: \? Valor b: 18 Valor c: -28/);

  // Salida final completa de Trace 2
  const htmlFinal2 = renderDebugger(TraceDebugger, {
    initialTraceId: 'traza-marzo-2026',
    initialStepIndex: 6
  });
  assert.match(htmlFinal2, /Ant: 80 Nuevo: 183 Max: 23/);
  assert.match(htmlFinal2, /Inf: 183 Sup: 23 Max: 23/);

  // Renderizado íntegro de cada paso de cada traza sin errores
  for (const trace of TRAZA_EXERCISES) {
    for (let idx = 0; idx < trace.steps.length; idx++) {
      const step = trace.steps[idx];
      const html = renderDebugger(TraceDebugger, {
        initialTraceId: trace.id,
        initialStepIndex: idx
      });
      assert.ok(html.includes(step.scope), `Falta scope ${step.scope} en ${trace.id} paso ${idx}`);
      assert.ok(
        html.includes(`${idx + 1} / ${trace.steps.length}`),
        `Falta contador ${idx + 1} / ${trace.steps.length} en ${trace.id}`
      );
      for (const val of Object.values(step.vars)) {
        assert.ok(
          html.includes(String(val)),
          `Falta valor ${val} en ${trace.id} paso ${idx}`
        );
      }
    }
  }
});

test('AC3 - Reducer navega paso a paso por todas las trazas preservando límites e invariantes', async () => {
  const { createInitialTraceState, traceReducer } = await loadModule();

  let state = createInitialTraceState();
  assert.equal(state.selectedTraceId, TRAZA_EXERCISES[0].id);
  assert.equal(state.stepIndex, 0);

  // Retroceder desde 0 se mantiene en 0
  state = traceReducer(state, { type: 'PREV_STEP' });
  assert.equal(state.stepIndex, 0);

  // Avanzar paso a paso hasta el final de Trace 1
  const trace1Max = TRAZA_EXERCISES[0].steps.length - 1;
  for (let i = 1; i <= trace1Max + 2; i++) {
    state = traceReducer(state, { type: 'NEXT_STEP' });
  }
  assert.equal(state.stepIndex, trace1Max);

  // Retroceder 1 paso
  state = traceReducer(state, { type: 'PREV_STEP' });
  assert.equal(state.stepIndex, trace1Max - 1);

  // Reiniciar vuelve a 0
  state = traceReducer(state, { type: 'RESET_STEP' });
  assert.equal(state.stepIndex, 0);

  // Cambiar a Trace 2 desde un paso intermedio reinicia stepIndex a 0
  state = traceReducer(state, { type: 'SET_STEP', stepIndex: 4 });
  assert.equal(state.stepIndex, 4);
  state = traceReducer(state, { type: 'SELECT_TRACE', traceId: TRAZA_EXERCISES[1].id });
  assert.equal(state.selectedTraceId, TRAZA_EXERCISES[1].id);
  assert.equal(state.stepIndex, 0);

  // Avanzar hasta el final de Trace 2
  const trace2Max = TRAZA_EXERCISES[1].steps.length - 1;
  for (let i = 1; i <= trace2Max + 1; i++) {
    state = traceReducer(state, { type: 'NEXT_STEP' });
  }
  assert.equal(state.stepIndex, trace2Max);
});
