import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FINALS_BANK } from '../src/data/finalsData.js';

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
const componentPath = path.resolve(__dirname, '../src/components/FinalExamsBank.jsx');
const componentUrl = pathToFileURL(componentPath).href;

let cachedMod = null;
async function loadModule() {
  if (!cachedMod) {
    cachedMod = await import(componentUrl);
  }
  return cachedMod;
}

function renderFinals(Component, props = {}) {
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

test('AC2 - Tarjetas de archivo lab-panel con metadatos tabular-nums y separación inequívoca de enunciado, IDE .pas, teoría y criterio docente ámbar', async () => {
  const source = fs.readFileSync(componentPath, 'utf8');
  assert.doesNotMatch(source, /\bslate-\d+/);
  assert.doesNotMatch(source, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);
  assert.doesNotMatch(source, /\bbg-gradient-/);

  const { default: FinalExamsBank } = await loadModule();
  const html = renderFinals(FinalExamsBank);

  assert.doesNotMatch(html, /\bslate-\d+/);
  assert.doesNotMatch(html, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);

  // Cabecera y tarjetas lab-panel con metadatos en font-mono tabular-nums
  assert.match(html, /font-display[^>]*tracking-tight|tracking-tight[^>]*font-display/);
  assert.match(html, /lab-panel/);
  assert.match(html, /font-mono[^"]*tabular-nums|tabular-nums[^"]*font-mono/);

  // Separación visual inequívoca de las 4 secciones
  assert.match(html, /Enunciado/i);
  assert.match(html, /Teor[ií]a\s*\/\s*Fundamento|Fundamento/i);
  assert.match(html, /Criterio\s+(?:de\s+Evaluaci[oó]n\s+)?Docente/i);

  // Solución Pascal estilo IDE: bg-lab-inset border border-white/[0.08] + barra .pas + font-mono
  assert.match(html, /bg-lab-inset/);
  assert.match(html, /border-white\/\[0\.08\]/);
  assert.match(html, /\.pas\b/);
  assert.match(html, /Copiar Pascal/);

  // Criterio docente con acento ámbar sobrio: border-l-2 border-l-amber-500/80 bg-amber-500/[0.04]
  assert.match(html, /border-l-2[^>]*border-l-amber-500\/80[^>]*bg-amber-500\/\[0\.04\]/);

  // Botones de colapso/expansión de las 4 secciones cuentan con aria-label descriptivo
  assert.match(html, /aria-label="Mostrar u ocultar Enunciado de la Parte Práctica"/);
  assert.match(html, /aria-label="Mostrar u ocultar Solución Pascal Modelo"/);
  assert.match(html, /aria-label="Mostrar u ocultar Teoría \/ Fundamento"/);
  assert.match(html, /aria-label="Mostrar u ocultar Criterio Docente"/);
});

test('AC3 - Conserva 100% de los datos de finales, filtros por tema, búsqueda y estados de selección/expansión sin scroll horizontal', async () => {
  const {
    default: FinalExamsBank,
    createInitialFinalsState,
    finalsReducer,
    getFilteredExams
  } = await loadModule();

  let state = createInitialFinalsState();
  assert.equal(state.selectedExamId, FINALS_BANK[0].id);
  assert.equal(state.selectedTheme, 'Todos');
  assert.equal(state.searchQuery, '');
  assert.equal(getFilteredExams(state).length, FINALS_BANK.length);

  // Verificar que cada final del banco renderiza el 100% de sus datos
  for (const exam of FINALS_BANK) {
    const examHtml = renderFinals(FinalExamsBank, { initialExamId: exam.id });
    const examText = decodeHtmlEntities(examHtml);
    assert.ok(examText.includes(exam.date), `Debe mostrar fecha '${exam.date}'`);
    assert.ok(examText.includes(exam.theme), `Debe mostrar tema '${exam.theme}'`);
    assert.ok(examText.includes(exam.overview), `Debe mostrar overview/teoría de '${exam.id}'`);
    assert.ok(examText.includes(exam.practiceStatement.split('\n')[0]), `Debe mostrar enunciado de '${exam.id}'`);
    assert.ok(examText.includes(exam.practiceSolution.split('\n')[0]), `Debe mostrar solución de '${exam.id}'`);
    for (const criterion of exam.docenteCriteria) {
      assert.ok(examText.includes(criterion), `Debe mostrar criterio docente '${criterion}'`);
    }
  }

  // Filtrado por tema actualiza la lista y mantiene selectedExamId válido
  state = finalsReducer(state, { type: 'SET_THEME', theme: 'Tema 1' });
  const tema1Exams = getFilteredExams(state);
  assert.equal(tema1Exams.length, FINALS_BANK.filter((e) => e.theme === 'Tema 1').length);
  assert.equal(state.selectedExamId, tema1Exams[0].id);

  // Búsqueda por texto (ej. 'sucursal') y por metadatos visibles (tags / pilares teóricos)
  state = finalsReducer(state, { type: 'SET_THEME', theme: 'Todos' });
  state = finalsReducer(state, { type: 'SET_SEARCH', query: 'sucursal' });
  const searchResults = getFilteredExams(state);
  assert.equal(searchResults.length, 1);
  assert.equal(searchResults[0].id, 'final-2025-facturas');

  const invariantSearch = finalsReducer(state, { type: 'SET_SEARCH', query: 'Invariante' });
  assert.deepEqual(
    getFilteredExams(invariantSearch).map((e) => e.id),
    ['final-marzo-2026']
  );

  const circularSearch = finalsReducer(state, { type: 'SET_SEARCH', query: 'Recorrido Circular' });
  assert.deepEqual(
    getFilteredExams(circularSearch).map((e) => e.id),
    ['final-sept-2026']
  );

  // SELECT_EXAM válido e inválido, y RESET_FILTERS
  state = finalsReducer(state, { type: 'RESET_FILTERS' });
  assert.equal(state.selectedTheme, 'Todos');
  assert.equal(state.searchQuery, '');
  assert.equal(state.selectedExamId, FINALS_BANK[0].id);

  state = finalsReducer(state, { type: 'SELECT_EXAM', examId: 'final-mayo-2025' });
  assert.equal(state.selectedExamId, 'final-mayo-2025');

  const unchangedState = finalsReducer(state, { type: 'SELECT_EXAM', examId: 'inexistente' });
  assert.equal(unchangedState, state);

  // Toggle de sección colapsable (ej. ocultar/mostrar solución o criterio)
  state = finalsReducer(state, { type: 'TOGGLE_SECTION', section: 'solution' });
  assert.equal(state.collapsedSections.solution, true);
  state = finalsReducer(state, { type: 'TOGGLE_SECTION', section: 'solution' });
  assert.equal(state.collapsedSections.solution, false);

  // Render con filtro vacío muestra estado vacío amigable
  const emptyHtml = renderFinals(FinalExamsBank, { initialSearchQuery: 'examen-inexistente-999' });
  assert.match(emptyHtml, /No se encontraron finales/);
  assert.match(emptyHtml, /min-w-0/);
});
