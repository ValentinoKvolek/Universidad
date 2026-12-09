import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QUIZ_QUESTIONS } from '../src/data/quizData.js';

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
const componentPath = path.resolve(__dirname, '../src/components/QuizTrainer.jsx');
const componentUrl = pathToFileURL(componentPath).href;

let cachedMod = null;
async function loadModule() {
  if (!cachedMod) {
    cachedMod = await import(componentUrl);
  }
  return cachedMod;
}

function renderQuiz(Component, props = {}) {
  return renderToStaticMarkup(React.createElement(Component, props));
}

test('AC1 - Estética de laboratorio oscuro, barra de progreso delgada, filtros sobrios y métricas tabular-nums', async () => {
  const source = fs.readFileSync(componentPath, 'utf8');
  assert.doesNotMatch(source, /\bslate-\d+/);
  assert.doesNotMatch(source, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);
  assert.doesNotMatch(source, /\bbg-gradient-/);

  const { default: QuizTrainer } = await loadModule();
  const html = renderQuiz(QuizTrainer);

  assert.doesNotMatch(html, /\bslate-\d+/);
  assert.doesNotMatch(html, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);

  // Cabecera con font-display tracking-tight
  assert.match(html, /font-display[^>]*tracking-tight|tracking-tight[^>]*font-display/);
  assert.match(html, /lab-panel/);

  // Filtros de categoría sobrios (activo e inactivo)
  assert.match(html, /bg-lab-elevated[^>]*border-blue-500\/40[^>]*text-zinc-100|border-blue-500\/40[^>]*bg-lab-elevated/);
  assert.match(html, /bg-lab-surface[^>]*border-white\/\[0\.08\]|border-white\/\[0\.08\][^>]*bg-lab-surface/);
  const categories = ['Todas', ...new Set(QUIZ_QUESTIONS.map((q) => q.category))];
  for (const cat of categories) {
    assert.ok(html.includes(cat), `Debe incluir filtro de categoría '${cat}'`);
  }

  // Barra de progreso delgada h-1.5 sobre bg-white/[0.06] con bg-blue-500
  assert.match(html, /role="progressbar"/);
  assert.match(html, /h-1\.5[^>]*bg-white\/\[0\.06\]|bg-white\/\[0\.06\][^>]*h-1\.5/);
  assert.match(html, /bg-blue-500/);

  // Contadores de puntaje, racha y progreso en font-mono tabular-nums
  assert.match(html, /font-mono[^"]*tabular-nums|tabular-nums[^"]*font-mono/);
  assert.match(html, /Aciertos/i);
  assert.match(html, /Racha/i);
  assert.match(html, new RegExp(`Pregunta\\s+1\\s+de\\s+${QUIZ_QUESTIONS.length}`));
  assert.match(html, /0\s*\/\s*0/);
});

test('AC2 - Botones Verdadero/Falso con affordance táctil, foco accesible y feedback semántico esmeralda/rojo AA/AAA', async () => {
  const { default: QuizTrainer } = await loadModule();

  // Estado inicial sin responder
  const unansweredHtml = renderQuiz(QuizTrainer, { initialIndex: 0 });
  assert.match(unansweredHtml, /border[^>]*bg-lab-elevated[^>]*border-white\/\[0\.1\]|bg-lab-elevated[^>]*border[^>]*border-white\/\[0\.1\]/);
  assert.match(unansweredHtml, /focus-visible:ring-2/);
  assert.match(unansweredHtml, /VERDADERO/);
  assert.match(unansweredHtml, /FALSO/);
  assert.match(unansweredHtml, /text-zinc-100/);

  // Respuesta correcta (Pregunta 1 es Falso -> usuario responde false)
  const q1 = QUIZ_QUESTIONS[0];
  const correctHtml = renderQuiz(QuizTrainer, {
    initialIndex: 0,
    initialUserAnswers: { [q1.id]: false },
    initialStreak: 1
  });
  assert.match(correctHtml, /border-emerald-500/);
  assert.match(correctHtml, /bg-emerald-500\/10/);
  assert.match(correctHtml, /text-emerald-200/);
  assert.match(correctHtml, /Respuesta Correcta/i);

  // Respuesta incorrecta (Pregunta 1 es Falso -> usuario responde true)
  const wrongHtml = renderQuiz(QuizTrainer, {
    initialIndex: 0,
    initialUserAnswers: { [q1.id]: true },
    initialStreak: 0
  });
  assert.match(wrongHtml, /border-red-500/);
  assert.match(wrongHtml, /bg-red-500\/10/);
  assert.match(wrongHtml, /text-red-200/);
  assert.match(wrongHtml, /Respuesta Incorrecta/i);
  assert.match(wrongHtml, /FALSO/);
});

test('AC3 - Panel de justificación canónica destaca palabras clave con precisión tipográfica y preserva filtrado, puntuación y navegación', async () => {
  const {
    default: QuizTrainer,
    createInitialQuizState,
    quizReducer,
    getQuizMetrics
  } = await loadModule();

  // Renderizado de justificación canónica con bg-lab-inset border-l-2 y palabras clave
  const q1 = QUIZ_QUESTIONS[0];
  const answeredCorrectHtml = renderQuiz(QuizTrainer, {
    initialIndex: 0,
    initialUserAnswers: { [q1.id]: q1.isTrue },
    initialStreak: 1
  });
  assert.match(answeredCorrectHtml, /bg-lab-inset[^>]*border-l-2|border-l-2[^>]*bg-lab-inset/);
  assert.match(answeredCorrectHtml, /border-l-emerald-500/);
  assert.ok(answeredCorrectHtml.includes(q1.justification), 'Debe mostrar la justificación canónica íntegra');
  for (const kw of q1.docenteKeywords) {
    assert.ok(answeredCorrectHtml.includes(kw), `Debe mostrar palabra clave '${kw}'`);
  }

  const answeredWrongHtml = renderQuiz(QuizTrainer, {
    initialIndex: 0,
    initialUserAnswers: { [q1.id]: !q1.isTrue },
    initialStreak: 0
  });
  assert.match(answeredWrongHtml, /border-l-amber-500/);

  // Pruebas de lógica pura del reducer: filtrado, puntuación, racha, navegación y reinicio
  let state = createInitialQuizState();
  assert.equal(state.selectedCategory, 'Todas');
  assert.equal(state.currentIndex, 0);
  assert.equal(state.streak, 0);

  let metrics = getQuizMetrics(state);
  assert.equal(metrics.filteredQuestions.length, QUIZ_QUESTIONS.length);
  assert.equal(metrics.totalAnswered, 0);
  assert.equal(metrics.correctCount, 0);

  // Retroceder desde 0 se mantiene en 0
  state = quizReducer(state, { type: 'PREV_QUESTION' });
  assert.equal(state.currentIndex, 0);

  // Responder correctamente la pregunta 1 (id: 1, isTrue: false)
  state = quizReducer(state, { type: 'ANSWER_QUESTION', questionId: q1.id, answer: false });
  metrics = getQuizMetrics(state);
  assert.equal(metrics.totalAnswered, 1);
  assert.equal(metrics.correctCount, 1);
  assert.equal(metrics.streak, 1);

  // Re-responder la misma pregunta no cambia puntaje ni racha
  state = quizReducer(state, { type: 'ANSWER_QUESTION', questionId: q1.id, answer: true });
  metrics = getQuizMetrics(state);
  assert.equal(metrics.totalAnswered, 1);
  assert.equal(metrics.correctCount, 1);
  assert.equal(metrics.streak, 1);

  // Avanzar a pregunta 2 y responder incorrectamente corta la racha pero suma totalAnswered
  state = quizReducer(state, { type: 'NEXT_QUESTION' });
  assert.equal(state.currentIndex, 1);
  const q2 = QUIZ_QUESTIONS[1];
  state = quizReducer(state, { type: 'ANSWER_QUESTION', questionId: q2.id, answer: !q2.isTrue });
  metrics = getQuizMetrics(state);
  assert.equal(metrics.totalAnswered, 2);
  assert.equal(metrics.correctCount, 1);
  assert.equal(metrics.streak, 0);

  // Filtrar por categoría 'Memoria y Punteros' reinicia currentIndex a 0 pero conserva puntaje
  state = quizReducer(state, { type: 'SELECT_CATEGORY', category: 'Memoria y Punteros' });
  metrics = getQuizMetrics(state);
  const expectedMemoryQuestions = QUIZ_QUESTIONS.filter((q) => q.category === 'Memoria y Punteros');
  assert.equal(state.currentIndex, 0);
  assert.equal(metrics.filteredQuestions.length, expectedMemoryQuestions.length);
  assert.equal(metrics.totalAnswered, 2);
  assert.equal(metrics.correctCount, 1);

  // Navegar hasta el final de la categoría filtrada sin pasarse del límite
  for (let i = 0; i < expectedMemoryQuestions.length + 2; i++) {
    state = quizReducer(state, { type: 'NEXT_QUESTION' });
  }
  assert.equal(state.currentIndex, expectedMemoryQuestions.length - 1);

  // Reiniciar limpia respuestas, índice y racha
  state = quizReducer(state, { type: 'RESET_QUIZ' });
  metrics = getQuizMetrics(state);
  assert.equal(state.currentIndex, 0);
  assert.equal(metrics.totalAnswered, 0);
  assert.equal(metrics.correctCount, 0);
  assert.equal(metrics.streak, 0);
});
