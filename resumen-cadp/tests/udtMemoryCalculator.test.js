import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { UDT_RULES, REAL_EXAM_MEMORY_PROBLEMS } from '../src/data/udtData.js';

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
const componentPath = path.resolve(__dirname, '../src/components/UdtMemoryCalculator.jsx');
const componentUrl = pathToFileURL(componentPath).href;

let cachedMod = null;
async function loadModule() {
  if (!cachedMod) {
    cachedMod = await import(componentUrl);
  }
  return cachedMod;
}

function renderCalculator(Component, props = {}) {
  return renderToStaticMarkup(React.createElement(Component, props));
}

test('AC1 - Tarjetas de fórmulas KaTeX (FOR, WHILE, REPEAT) usan lab-panel/lab-inset con alto contraste y sin slate ni sombras pesadas', async () => {
  const source = fs.readFileSync(componentPath, 'utf8');
  assert.doesNotMatch(source, /\bslate-\d+/);
  assert.doesNotMatch(source, /\bpurple-\d+/);
  assert.doesNotMatch(source, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);
  assert.doesNotMatch(source, /\bbg-gradient-/);

  const { default: UdtMemoryCalculator } = await loadModule();
  const udtHtml = renderCalculator(UdtMemoryCalculator, { initialTab: 'udt' });
  const memoryHtml = renderCalculator(UdtMemoryCalculator, { initialTab: 'memory' });

  for (const html of [udtHtml, memoryHtml]) {
    assert.doesNotMatch(html, /\bslate-\d+/);
    assert.doesNotMatch(html, /\bpurple-\d+/);
    assert.doesNotMatch(html, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);
    assert.match(html, /lab-panel/);
    assert.match(html, /lab-elevated/);
    assert.match(html, /bg-lab-inset/);
    assert.match(html, /border-white\/\[0\.08\]/);
    assert.match(html, /font-display[^>]*tracking-tight|tracking-tight[^>]*font-display/);
  }

  // Renderizado real con KaTeX para todas las reglas (incluidas FOR, WHILE, REPEAT)
  const katexMatches = udtHtml.match(/class="katex"/g) || [];
  assert.ok(
    katexMatches.length >= UDT_RULES.length,
    `Debe renderizar con KaTeX al menos ${UDT_RULES.length} fórmulas, encontrados: ${katexMatches.length}`
  );
  for (const rule of UDT_RULES) {
    assert.ok(udtHtml.includes(rule.name), `Debe incluir la tarjeta '${rule.name}'`);
  }
  assert.match(udtHtml, /Bucle FOR/);
  assert.match(udtHtml, /Bucle WHILE/);
  assert.match(udtHtml, /Bucle REPEAT/);
  assert.match(udtHtml, /overflow-x-auto/);
});

test('AC2 - Inputs numéricos, resultados de UDT y columnas de bytes aplican font-mono tabular-nums y estados de foco accesibles', async () => {
  const { default: UdtMemoryCalculator } = await loadModule();

  // Render con while para incluir el input de Costo Condición (C) además de N y B
  const udtWhileHtml = renderCalculator(UdtMemoryCalculator, {
    initialTab: 'udt',
    initialLoopType: 'while',
    initialN: 10,
    initialCondCost: 2,
    initialBodyCost: 5
  });
  const memoryHtml = renderCalculator(UdtMemoryCalculator, { initialTab: 'memory' });

  const allInputs = [
    ...(udtWhileHtml.match(/<input\b[^>]*>/g) || []),
    ...(memoryHtml.match(/<input\b[^>]*>/g) || [])
  ];
  assert.ok(allInputs.length >= 3, 'Debe renderizar inputs numéricos en el simulador UDT y memoria');

  for (const inputTag of allInputs) {
    assert.match(inputTag, /type="number"/);
    assert.match(inputTag, /bg-lab-inset/);
    assert.match(inputTag, /border-white\/\[0\.1\]/);
    assert.match(inputTag, /focus:border-blue-500\/60/);
    assert.match(inputTag, /focus:ring-2/);
    assert.match(inputTag, /focus:ring-blue-500\/30/);
    assert.match(inputTag, /font-mono/);
    assert.match(inputTag, /tabular-nums/);
    assert.match(inputTag, /text-zinc-100/);
    assert.match(inputTag, /id="[^"]+"/);
  }

  // Botones accesibles con foco visible
  const buttons = udtWhileHtml.match(/<button\b[^>]*>/g) || [];
  assert.ok(buttons.length >= 5);
  for (const btn of buttons) {
    assert.match(btn, /focus-visible:ring-2/);
  }

  // Resultados de UDT con font-mono tabular-nums
  assert.match(udtWhileHtml, /font-mono[^"]*tabular-nums|tabular-nums[^"]*font-mono/);
  // while: C*(N+1) + N*B = 2*11 + 10*5 = 72
  assert.match(udtWhileHtml, />72\s*</);
});

test('AC3 - Tablas de desglose estática vs dinámica son claras, responsivas y preservan 100% las fórmulas y cálculos originales', async () => {
  const { default: UdtMemoryCalculator, calculateUDT, calculateMemoryFromTypes } = await loadModule();

  // Verificación exacta de las fórmulas de UDT originales
  const forRes = calculateUDT('for', 10, 1, 5);
  assert.equal(forRes.overhead, 32);
  assert.equal(forRes.bodyTotal, 50);
  assert.equal(forRes.total, 82);
  assert.equal(forRes.formulaText, '(3 \\times 10 + 2) + 10 \\times (5)');

  const whileRes = calculateUDT('while', 10, 2, 5);
  assert.equal(whileRes.overhead, 22);
  assert.equal(whileRes.bodyTotal, 50);
  assert.equal(whileRes.total, 72);
  assert.equal(whileRes.formulaText, '2 \\times (10 + 1) + 10 \\times (5)');

  const repeatRes = calculateUDT('repeat', 10, 2, 5);
  assert.equal(repeatRes.overhead, 20);
  assert.equal(repeatRes.bodyTotal, 50);
  assert.equal(repeatRes.total, 70);
  assert.equal(repeatRes.formulaText, '10 \\times (5) + 2 \\times 10');

  // Edge cases preservados (condCost falsy -> default 1, N=0 -> 0)
  assert.equal(calculateUDT('while', 0, '', 5).total, 1);
  assert.equal(calculateUDT('for', '', 1, '').total, 2);

  // Verificación exacta del cálculo de memoria del examen (Feb 2024)
  const memDefaults = calculateMemoryFromTypes({
    char: 1,
    integer: 6,
    real: 10,
    boolean: 1,
    puntero: 4,
    string: 256
  });
  assert.equal(memDefaults.recordInfoBytes, 266);
  assert.equal(memDefaults.vectorBytes, 64);
  assert.equal(memDefaults.scalarsBytes, 12);
  assert.equal(memDefaults.totalStaticBytes, 342);
  assert.equal(memDefaults.dynamicAllocatedBytes, 2926);
  assert.equal(memDefaults.dynamicFreedBestCaseBytes, 1596);
  assert.equal(memDefaults.dynamicRemainingBytes, 1330);

  // Renderizado de tablas Estática vs Dinámica en la pestaña memory
  const memoryHtml = renderCalculator(UdtMemoryCalculator, { initialTab: 'memory' });
  const examProblem = REAL_EXAM_MEMORY_PROBLEMS[0];

  assert.match(memoryHtml, /<table\b/);
  assert.match(memoryHtml, /divide-white\/\[0\.06\]/);
  assert.match(memoryHtml, /text-right[^"]*font-mono[^"]*tabular-nums|font-mono[^"]*tabular-nums[^"]*text-right/);
  assert.match(memoryHtml, /overflow-x-auto/);

  // Diferenciación visual clara: estática (azul) vs dinámica (esmeralda/ámbar)
  assert.match(memoryHtml, /blue-/);
  assert.match(memoryHtml, /emerald-/);
  assert.match(memoryHtml, /amber-/);

  // Preserva todos los ítems y resultados del examen oficial
  assert.ok(memoryHtml.includes(examProblem.title));
  assert.match(memoryHtml, /342/);
  assert.match(memoryHtml, /2\.926/);
  assert.match(memoryHtml, /1\.330/);
  for (const item of examProblem.estaticaExplanation) {
    assert.ok(memoryHtml.includes(item.item), `Debe incluir ítem estático '${item.item}'`);
  }
  for (const item of examProblem.dinamicaExplanation) {
    assert.ok(memoryHtml.includes(item.item), `Debe incluir ítem dinámico '${item.item}'`);
  }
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
  if (node.props && node.props.children) {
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

function createHookRunner(Component, defaultProps = {}) {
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
    useMemo(factory) {
      const idx = hookIndex++;
      hookStates[idx] = factory();
      return hookStates[idx];
    }
  };

  return {
    renderTree(overrideProps = {}) {
      hookIndex = 0;
      const prevDispatcher = internals.H;
      internals.H = dispatcher;
      try {
        return Component({ ...defaultProps, ...overrideProps });
      } finally {
        internals.H = prevDispatcher;
      }
    }
  };
}

test('TASK-004 AC1/AC2 - Selector de modo segmentado inicia en calculadora y cambia a Practicar Memoria y UT', async () => {
  const { default: UdtMemoryCalculator, UDT_MODES } = await loadModule();

  assert.deepEqual(UDT_MODES, {
    CALCULATOR: 'calculadora',
    PRACTICE: 'practicar'
  });

  // Por defecto (y ante un initialMode desconocido) inicia en 'calculadora'
  const defaultHtml = renderCalculator(UdtMemoryCalculator);
  const fallbackHtml = renderCalculator(UdtMemoryCalculator, {
    initialMode: 'desconocido'
  });

  for (const html of [defaultHtml, fallbackHtml]) {
    assert.match(html, /role="group"[^>]*aria-label="Modo de la calculadora UDT"/);
    assert.match(html, /aria-pressed="true"[^>]*>.*?Calculadora &amp; Fórmulas/s);
    assert.match(html, /aria-pressed="false"[^>]*>.*?Practicar Memoria y UT/s);
    assert.match(html, /role="group"[^>]*aria-label="Selector de calculadora"/);
    assert.match(html, /Fórmulas UDT \(Tiempo\)/);
    assert.match(html, /Memoria Estática y Dinámica/);
    assert.match(html, /Simulador de Cálculo de UDT para Bucles/);
    assert.doesNotMatch(html, /Trampas Clásicas de Examen/);
  }

  // Con initialMode='practicar', oculta vista de calculadora y renderiza <UdtMemoryPractice />
  const practiceHtml = renderCalculator(UdtMemoryCalculator, {
    initialMode: 'practicar'
  });
  assert.match(practiceHtml, /role="group"[^>]*aria-label="Modo de la calculadora UDT"/);
  assert.match(practiceHtml, /aria-pressed="false"[^>]*>.*?Calculadora &amp; Fórmulas/s);
  assert.match(practiceHtml, /aria-pressed="true"[^>]*>.*?Practicar Memoria y UT/s);
  assert.doesNotMatch(practiceHtml, /role="group"[^>]*aria-label="Selector de calculadora"/);
  assert.doesNotMatch(practiceHtml, /Fórmulas UDT \(Tiempo\)/);
  assert.doesNotMatch(practiceHtml, /Simulador de Cálculo de UDT para Bucles/);
  assert.match(practiceHtml, /Trampas Clásicas de Examen/);
  assert.match(practiceHtml, /Etapa 1 de 3/);
  assert.match(practiceHtml, /Verificar/);

  // Interacción por clic en el selector segmentado
  const runner = createHookRunner(UdtMemoryCalculator);
  let tree = runner.renderTree();
  let buttons = findReactElements(tree, (el) => el.type === 'button');
  const practiceBtn = buttons.find((el) =>
    extractText(el).includes('Practicar Memoria y UT')
  );
  assert.ok(practiceBtn && typeof practiceBtn.props.onClick === 'function');
  assert.equal(practiceBtn.props['aria-pressed'], false);

  practiceBtn.props.onClick();
  tree = runner.renderTree();
  buttons = findReactElements(tree, (el) => el.type === 'button');
  const practiceBtnActive = buttons.find((el) =>
    extractText(el).includes('Practicar Memoria y UT')
  );
  const calcBtnInactive = buttons.find((el) =>
    extractText(el).includes('Calculadora & Fórmulas')
  );
  assert.equal(practiceBtnActive.props['aria-pressed'], true);
  assert.equal(calcBtnInactive.props['aria-pressed'], false);
  assert.equal(
    findReactElements(tree, (el) => el.props?.['aria-label'] === 'Selector de calculadora').length,
    0,
    'El sub-selector debe ocultarse en modo practicar'
  );
  assert.equal(
    findReactElements(tree, (el) => typeof el.type === 'function' && el.type.name === 'UdtMemoryPractice').length,
    1,
    'Debe renderizar <UdtMemoryPractice /> en modo practicar'
  );

  // Volver a calculadora al hacer clic en 'Calculadora & Fórmulas'
  calcBtnInactive.props.onClick();
  tree = runner.renderTree();
  assert.equal(
    findReactElements(tree, (el) => el.props?.['aria-label'] === 'Selector de calculadora').length,
    1,
    'El sub-selector debe volver a mostrarse al regresar a calculadora'
  );
  assert.equal(
    findReactElements(tree, (el) => typeof el.type === 'function' && el.type.name === 'UdtMemoryPractice').length,
    0
  );
});
