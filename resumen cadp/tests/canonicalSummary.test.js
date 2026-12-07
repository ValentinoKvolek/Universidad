import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { THEORY_MODULES } from '../src/data/theoryData.js';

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
const componentPath = path.resolve(__dirname, '../src/components/CanonicalSummary.jsx');
const componentUrl = pathToFileURL(componentPath).href;

let cachedMod = null;
async function loadModule() {
  if (!cachedMod) {
    cachedMod = await import(componentUrl);
  }
  return cachedMod;
}

function renderSummary(Component, props = {}) {
  return renderToStaticMarkup(React.createElement(Component, props));
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&');
}

test('AC1 - Buscador prominente hairline, navegación de 8 módulos, lectura IBM Plex Sans, callouts sobrios y código Pascal en JetBrains Mono', async () => {
  const source = fs.readFileSync(componentPath, 'utf8');
  assert.doesNotMatch(source, /\bslate-\d+/);
  assert.doesNotMatch(source, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);
  assert.doesNotMatch(source, /\bbg-gradient-/);

  const { default: CanonicalSummary } = await loadModule();
  const html = renderSummary(CanonicalSummary);

  assert.doesNotMatch(html, /\bslate-\d+/);
  assert.doesNotMatch(html, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);

  // Títulos con font-display tracking-tight y lectura en font-sans (IBM Plex Sans)
  assert.match(html, /font-display[^>]*tracking-tight|tracking-tight[^>]*font-display/);
  assert.match(html, /font-sans/);
  assert.match(html, /lab-panel/);

  // Buscador prominente con bg-lab-inset border border-white/[0.1] focus-within:border-blue-500/60 y contador tabular-nums
  assert.match(html, /bg-lab-inset/);
  assert.match(html, /border-white\/\[0\.1\]/);
  assert.match(html, /focus-within:border-blue-500\/60/);
  assert.match(html, /tabular-nums/);
  assert.match(html, /8\s*\/\s*8/);

  // Navegación clara de los 8 módulos con numeración font-mono tabular-nums e indicador activo sobrio
  assert.match(html, /bg-lab-elevated[^>]*border-l-2[^>]*border-blue-500[^>]*text-zinc-100|border-l-2[^>]*border-blue-500/);
  for (let i = 1; i <= 8; i++) {
    const padded = String(i).padStart(2, '0');
    assert.ok(html.includes(padded), `Debe incluir numeración de módulo ${padded}`);
  }
  for (const mod of THEORY_MODULES) {
    assert.ok(html.includes(mod.id), `Debe incluir ancla/referencia al módulo ${mod.id}`);
  }

  // Bloques de código Pascal en <pre> con font-mono dentro de contenedor bg-lab-inset border border-white/[0.08]
  assert.match(html, /bg-lab-inset border border-white\/\[0\.08\][^>]*>[\s\S]*?<pre[^>]*font-mono/);
  assert.ok(html.includes('procedure ejemplo(val: integer; var ref: integer);'));
  assert.ok(html.includes('new(p);'));

  // Callouts sobrios con borde izquierdo semántico (azul/ámbar/rojo) sobre bg-lab-surface
  assert.match(html, /bg-lab-surface/);
  assert.match(html, /border-l-2/);
  assert.match(html, /border-l-(?:blue|amber|red)-500/);
});

test('AC3 - Conserva el 100% de los datos de los 8 módulos, filtros de búsqueda, expansión/colapso y selección sin scroll horizontal', async () => {
  const {
    default: CanonicalSummary,
    createInitialSummaryState,
    summaryReducer,
    getFilteredTheoryModules
  } = await loadModule();

  // Estado inicial expande m2-modularizacion y m5-punteros-y-memoria
  const initialState = createInitialSummaryState();
  assert.equal(initialState.searchQuery, '');
  assert.equal(initialState.expandedModules['m2-modularizacion'], true);
  assert.equal(initialState.expandedModules['m5-punteros-y-memoria'], true);
  assert.equal(getFilteredTheoryModules(initialState).length, 8);

  // Render con todos expandidos verifica el 100% de módulos, títulos, resúmenes, conceptos y definiciones
  const allExpandedMap = Object.fromEntries(THEORY_MODULES.map((m) => [m.id, true]));
  const allHtml = renderSummary(CanonicalSummary, { initialExpandedModules: allExpandedMap });
  const allText = decodeHtmlEntities(allHtml);

  for (const mod of THEORY_MODULES) {
    assert.ok(allText.includes(mod.title), `Falta título del módulo ${mod.id}`);
    assert.ok(allText.includes(mod.badge), `Falta badge del módulo ${mod.id}`);
    assert.ok(allText.includes(mod.summary), `Falta resumen del módulo ${mod.id}`);
    for (const kp of mod.keyPoints) {
      assert.ok(allText.includes(kp.concept), `Falta concepto '${kp.concept}'`);
      assert.ok(allText.includes(kp.definition), `Falta definición de '${kp.concept}'`);
    }
  }

  // Búsqueda por término técnico filtra correctamente y renderiza resultados
  let state = summaryReducer(initialState, { type: 'SET_SEARCH', query: 'aliasing' });
  let filtered = getFilteredTheoryModules(state);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'm2-modularizacion');

  const searchHtml = renderSummary(CanonicalSummary, { initialSearchQuery: 'aliasing' });
  assert.match(searchHtml, /1\s*\/\s*8/);
  assert.ok(searchHtml.includes('Aliasing (Colisión de Identificadores)'));

  // Búsqueda sin coincidencias muestra estado vacío limpio
  const emptyHtml = renderSummary(CanonicalSummary, { initialSearchQuery: 'termino-inexistente-xyz' });
  assert.match(emptyHtml, /0\s*\/\s*8/);
  assert.match(emptyHtml, /No se encontraron conceptos/);

  // Selección de módulo desde navegación lateral durante búsqueda activa:
  // si el módulo coincide con el filtro, mantiene la búsqueda; si está excluido, limpia searchQuery
  let searchState = summaryReducer(initialState, { type: 'SET_SEARCH', query: 'aliasing' });
  searchState = summaryReducer(searchState, { type: 'SELECT_MODULE', moduleId: 'm2-modularizacion' });
  assert.equal(searchState.searchQuery, 'aliasing');
  assert.equal(searchState.activeModuleId, 'm2-modularizacion');

  searchState = summaryReducer(searchState, { type: 'SELECT_MODULE', moduleId: 'm6-listas' });
  assert.equal(searchState.searchQuery, '');
  assert.equal(searchState.activeModuleId, 'm6-listas');
  assert.equal(searchState.expandedModules['m6-listas'], true);
  assert.equal(getFilteredTheoryModules(searchState).length, 8);

  // Selección de módulo desde navegación lateral actualiza activeModuleId y lo expande
  state = summaryReducer(initialState, { type: 'SELECT_MODULE', moduleId: 'm6-listas' });
  assert.equal(state.activeModuleId, 'm6-listas');
  assert.equal(state.expandedModules['m6-listas'], true);

  // Toggle, Expand All y Collapse All
  state = summaryReducer(state, { type: 'TOGGLE_MODULE', moduleId: 'm6-listas' });
  assert.equal(state.expandedModules['m6-listas'], false);

  state = summaryReducer(state, { type: 'EXPAND_ALL' });
  for (const mod of THEORY_MODULES) {
    assert.equal(state.expandedModules[mod.id], true);
  }

  state = summaryReducer(state, { type: 'COLLAPSE_ALL' });
  for (const mod of THEORY_MODULES) {
    assert.equal(Boolean(state.expandedModules[mod.id]), false);
  }

  // Sin scroll horizontal no intencional en layout principal
  assert.match(allHtml, /min-w-0/);
});
