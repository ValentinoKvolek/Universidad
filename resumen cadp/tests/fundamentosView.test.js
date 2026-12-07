import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GOLD_RULES } from '../src/data/memoryData.js';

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
const rootDir = path.resolve(__dirname, '..');
const fundamentosPath = path.resolve(rootDir, 'src/components/memory/FundamentosView.jsx');
const simulatorPath = path.resolve(rootDir, 'src/components/MemorySimulator.jsx');

function render(Component, props = {}) {
  return renderToStaticMarkup(React.createElement(Component, props));
}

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

async function loadModules() {
  const [{ default: FundamentosView }, simulatorMod] = await Promise.all([
    import(pathToFileURL(fundamentosPath).href),
    import(pathToFileURL(simulatorPath).href)
  ]);
  return { FundamentosView, ...simulatorMod };
}

test('AC1 - FundamentosView muestra las 2 columnas comparativas Stack y Heap en lab-panel con font-display tracking-tight y bytes en font-mono tabular-nums', async () => {
  const { FundamentosView } = await loadModules();
  const html = render(FundamentosView);

  // Paneles lab-panel y tipografía display con tracking-tight
  const labPanelMatches = html.match(/class="[^"]*\blab-panel\b[^"]*"/g) || [];
  assert.ok(labPanelMatches.length >= 2, 'Debe contener al menos 2 paneles lab-panel para la comparativa');
  assert.match(html, /font-display[^>]*tracking-tight|tracking-tight[^>]*font-display/);

  // Valores de bytes en font-mono tabular-nums
  assert.match(html, /font-mono[^"]*tabular-nums|tabular-nums[^"]*font-mono/);
  assert.match(html, /4 B/);

  // Contenido comparativo Stack (Estática)
  assert.match(html, /Stack/i);
  assert.match(html, /Memoria Estática/i);
  assert.match(html, /\bvar\b/);
  assert.match(html, /compilación|entrar al módulo/i);
  assert.match(html, /liberación automática|libera automáticamente/i);

  // Contenido comparativo Heap (Dinámica)
  assert.match(html, /Heap/i);
  assert.match(html, /Memoria Dinámica/i);
  assert.match(html, /new\(p\)/);
  assert.match(html, /dispose\(p\)/);
  assert.match(html, /nunca se liberan solos|no se libera solo/i);
  assert.ok(
    html.includes('sin nombre propio del programa'),
    'Debe redactar con concordancia correcta "sin nombre propio del programa"'
  );

  // El snippet no debe truncar silenciosamente el código con ellipsis (truncate)
  assert.ok(
    !html.includes('truncate">new(p)'),
    'El snippet de Heap no debe usar truncate que recorte dispose(p)'
  );
  assert.match(
    html,
    /overflow-x-auto[^>]*>new\(p\); \{ reserva bloque en Heap \} · dispose\(p\); \{ lo libera \}/
  );
});

test('AC2 - Mini-inspector renderiza botones interactivos p, p^ y ambos con aria-pressed, SVG conectando 0x100 (4 B) con dato: 42 (4 B) y explicación p := vs p^ :=', async () => {
  const { FundamentosView } = await loadModules();

  const htmlAmbos = render(FundamentosView, { inspectorFocus: 'ambos' });
  assert.match(htmlAmbos, /aria-pressed="true"[^>]*>.*?ambos/s);
  assert.match(htmlAmbos, /aria-pressed="false"[^>]*>.*?p \(el puntero en Stack\)/s);
  assert.match(htmlAmbos, /aria-pressed="false"[^>]*>.*?p\^ \(el dato en Heap\)/s);

  // SVG con flecha conectando 0x100 (4 B) con dato: 42 (4 B)
  assert.match(htmlAmbos, /<svg\b/);
  assert.match(htmlAmbos, /<marker\b/);
  assert.match(htmlAmbos, /<path\b/);
  assert.ok(htmlAmbos.includes('0x100'), 'Debe mostrar dirección 0x100');
  assert.ok(htmlAmbos.includes('4 B'), 'Debe mostrar tamaño 4 B');
  assert.ok(htmlAmbos.includes('dato: 42'), 'Debe mostrar contenido dato: 42');

  // Explicación diferenciada entre p := ... y p^ := ...
  assert.match(htmlAmbos, /p\s*:=\s*\.\.\./);
  assert.match(htmlAmbos, /p\^\s*:=\s*\.\.\./);

  // Estados de foco diferenciados: 'p' vs 'p^'
  const htmlFocusP = render(FundamentosView, { inspectorFocus: 'p' });
  assert.match(htmlFocusP, /aria-pressed="true"[^>]*>.*?p \(el puntero en Stack\)/s);
  assert.match(htmlFocusP, /aria-pressed="false"[^>]*>.*?p\^ \(el dato en Heap\)/s);
  assert.match(htmlFocusP, /data-inspector-focus="p"/);

  const htmlFocusDereference = render(FundamentosView, { inspectorFocus: 'p^' });
  assert.match(htmlFocusDereference, /aria-pressed="true"[^>]*>.*?p\^ \(el dato en Heap\)/s);
  assert.match(htmlFocusDereference, /aria-pressed="false"[^>]*>.*?p \(el puntero en Stack\)/s);
  assert.match(htmlFocusDereference, /data-inspector-focus="p\^"/);
});

test('AC2 (Interactividad) - Hacer clic en los botones p, p^ y ambos dispara onSelectFocus y actualiza el estado del mini-inspector', async () => {
  const { FundamentosView } = await loadModules();
  const focusCalls = [];

  // 1) Modo controlado: onClick invoca onSelectFocus con 'p', 'p^' y 'ambos'
  const controlledRunner = createHookRunner(FundamentosView);
  const tree = controlledRunner.renderTree({
    inspectorFocus: 'ambos',
    onSelectFocus: (next) => focusCalls.push(next)
  });

  const buttons = findReactElements(tree, (el) => el.type === 'button');
  const btnP = buttons.find((el) => extractText(el).includes('p (el puntero en Stack)'));
  const btnDeref = buttons.find((el) => extractText(el).includes('p^ (el dato en Heap)'));
  const btnAmbos = buttons.find((el) => extractText(el).trim() === 'ambos');

  assert.ok(btnP && typeof btnP.props.onClick === 'function', 'Botón p debe tener onClick');
  assert.ok(btnDeref && typeof btnDeref.props.onClick === 'function', 'Botón p^ debe tener onClick');
  assert.ok(btnAmbos && typeof btnAmbos.props.onClick === 'function', 'Botón ambos debe tener onClick');

  btnP.props.onClick();
  btnDeref.props.onClick();
  btnAmbos.props.onClick();
  assert.deepEqual(focusCalls, ['p', 'p^', 'ambos']);

  // 2) Modo no controlado: onClick actualiza el foco interno en el siguiente render
  const uncontrolledRunner = createHookRunner(FundamentosView);
  let uncontrolledTree = uncontrolledRunner.renderTree({});
  assert.equal(
    findReactElements(uncontrolledTree, (el) => el.props?.['data-inspector-focus'])[0].props['data-inspector-focus'],
    'ambos'
  );

  findReactElements(uncontrolledTree, (el) => el.type === 'button')
    .find((el) => extractText(el).includes('p (el puntero en Stack)'))
    .props.onClick();

  uncontrolledTree = uncontrolledRunner.renderTree({});
  assert.equal(
    findReactElements(uncontrolledTree, (el) => el.props?.['data-inspector-focus'])[0].props['data-inspector-focus'],
    'p'
  );

  findReactElements(uncontrolledTree, (el) => el.type === 'button')
    .find((el) => extractText(el).includes('p^ (el dato en Heap)'))
    .props.onClick();

  uncontrolledTree = uncontrolledRunner.renderTree({});
  assert.equal(
    findReactElements(uncontrolledTree, (el) => el.props?.['data-inspector-focus'])[0].props['data-inspector-focus'],
    'p^'
  );
});

test('AC3 - Renderiza exactamente las 3 reglas de oro breves y el botón CTA que cambia el estado al nivel operaciones', async () => {
  const {
    FundamentosView,
    MEMORY_MODES,
    createInitialMemoryState,
    memoryReducer
  } = await loadModules();

  const html = render(FundamentosView);

  // Exactamente 3 reglas de oro basadas en GOLD_RULES
  const ruleItems = html.match(/data-gold-rule=/g) || [];
  assert.equal(ruleItems.length, 3, 'Debe renderizar exactamente 3 reglas de oro');
  assert.equal(GOLD_RULES.length, 3);
  for (const rule of GOLD_RULES) {
    assert.ok(html.includes(rule.title), `Debe mostrar la regla: ${rule.title}`);
  }
  assert.match(html, /new\(p\)/);
  assert.match(html, /p\s*:=\s*nil/);
  assert.match(html, /dispose\(p\)/);

  // Botón CTA exacto
  assert.ok(
    html.includes('Continuar a Operaciones Paso a Paso →'),
    'Debe renderizar el botón CTA exacto'
  );

  // Verificación de transición de estado con reducer (SET_INSPECTOR_FOCUS y SET_MODE)
  let state = createInitialMemoryState();
  assert.equal(state.mode, MEMORY_MODES.FUNDAMENTALS);
  assert.equal(state.inspectorFocus, 'ambos');

  state = memoryReducer(state, { type: 'SET_INSPECTOR_FOCUS', focus: 'p' });
  assert.equal(state.inspectorFocus, 'p');

  state = memoryReducer(state, { type: 'SET_INSPECTOR_FOCUS', focus: 'p^' });
  assert.equal(state.inspectorFocus, 'p^');

  state = memoryReducer(state, { type: 'SET_MODE', mode: MEMORY_MODES.OPERATIONS });
  assert.equal(state.mode, 'operaciones');
});

test('AC3 (Interactividad) - Hacer clic en el CTA invoca onContinue y MemorySimulator conecta onSelectFocus y onContinue con el reducer', async () => {
  const { default: MemorySimulator, FundamentosView } = await loadModules();

  // 1) Clic directo en CTA de FundamentosView invoca onContinue
  let continueCount = 0;
  const viewRunner = createHookRunner(FundamentosView);
  const viewTree = viewRunner.renderTree({
    inspectorFocus: 'ambos',
    onContinue: () => {
      continueCount += 1;
    }
  });
  const ctaButton = findReactElements(viewTree, (el) => el.type === 'button').find((el) =>
    extractText(el).includes('Continuar a Operaciones Paso a Paso →')
  );
  assert.ok(ctaButton && typeof ctaButton.props.onClick === 'function', 'El botón CTA debe tener onClick');
  ctaButton.props.onClick();
  assert.equal(continueCount, 1, 'Hacer clic en el CTA debe invocar onContinue');

  // 2) Integración real en MemorySimulator: onSelectFocus y onContinue actualizan el estado del simulador
  const simRunner = createHookRunner(MemorySimulator);
  let simTree = simRunner.renderTree({});
  let fundamentosEl = findReactElements(simTree, (el) => el.type === FundamentosView)[0];
  assert.ok(fundamentosEl, 'MemorySimulator debe renderizar FundamentosView en modo fundamentos');
  assert.equal(fundamentosEl.props.inspectorFocus, 'ambos');

  // Disparar onClick del botón 'p' en el FundamentosView montado por MemorySimulator
  const mountedViewRunner = createHookRunner(FundamentosView);
  const mountedTree = mountedViewRunner.renderTree(fundamentosEl.props);
  const btnP = findReactElements(mountedTree, (el) => el.type === 'button').find((el) =>
    extractText(el).includes('p (el puntero en Stack)')
  );
  btnP.props.onClick();

  simTree = simRunner.renderTree({});
  fundamentosEl = findReactElements(simTree, (el) => el.type === FundamentosView)[0];
  assert.equal(
    fundamentosEl.props.inspectorFocus,
    'p',
    'El clic en p dentro de MemorySimulator debe despachar SET_INSPECTOR_FOCUS y actualizar inspectorFocus a "p"'
  );

  // Disparar onClick del botón CTA en el FundamentosView montado por MemorySimulator
  const updatedMountedTree = mountedViewRunner.renderTree(fundamentosEl.props);
  const mountedCta = findReactElements(updatedMountedTree, (el) => el.type === 'button').find((el) =>
    extractText(el).includes('Continuar a Operaciones Paso a Paso →')
  );
  mountedCta.props.onClick();

  simTree = simRunner.renderTree({});
  assert.equal(
    findReactElements(simTree, (el) => el.type === FundamentosView).length,
    0,
    'Tras hacer clic en el CTA, MemorySimulator debe salir de FundamentosView'
  );
  const renderedAfterContinue = renderToStaticMarkup(simTree);
  assert.ok(
    renderedAfterContinue.includes('ciclo_puntero.pas'),
    'Tras hacer clic en el CTA, MemorySimulator debe mostrar el nivel operaciones'
  );
});

test('Integración y Auditoría Visual - MemorySimulator renderiza FundamentosView en modo fundamentos y cumple design system lab-*', async () => {
  const { default: MemorySimulator, MEMORY_MODES } = await loadModules();

  const source = fs.readFileSync(fundamentosPath, 'utf8');
  const forbiddenPatterns = [
    /\bslate-\d+/,
    /\bfrom-blue-\d+/,
    /\bto-indigo-\d+/,
    /\b(?:bg|text|border|ring|from|to|via)-(?:indigo|purple|pink|violet|cyan|sky|teal|orange|fuchsia|lime|green|yellow|gray|neutral|stone)-\d+/,
    /\bshadow-(?:md|lg|xl|2xl|inner)\b/,
    /\bbg-gradient-/
  ];

  for (const pattern of forbiddenPatterns) {
    assert.doesNotMatch(source, pattern, `FundamentosView.jsx contiene token prohibido ${pattern}`);
  }
  assert.match(source, /\blab-panel\b/);
  assert.match(source, /\blab-inset\b/);
  assert.match(source, /border-white\/\[0\.08\]/);
  assert.match(source, /\btabular-nums\b/);
  assert.match(source, /\blab-focus\b/);

  const htmlDefault = render(MemorySimulator);
  assert.ok(htmlDefault.includes('Continuar a Operaciones Paso a Paso →'));
  assert.ok(htmlDefault.includes('p (el puntero en Stack)'));
  assert.ok(htmlDefault.includes('p^ (el dato en Heap)'));
  assert.ok(htmlDefault.includes('dato: 42'));

  const htmlOperaciones = render(MemorySimulator, { initialMode: MEMORY_MODES.OPERATIONS });
  assert.ok(htmlOperaciones.includes('ciclo_puntero.pas'));
  assert.ok(!htmlOperaciones.includes('Continuar a Operaciones Paso a Paso →'));
});
