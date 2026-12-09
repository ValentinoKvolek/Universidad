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
const rootDir = path.resolve(__dirname, '..');

function render(Component, props = {}) {
  return renderToStaticMarkup(React.createElement(Component, props));
}

async function loadVisualEngine() {
  const simulatorUrl = pathToFileURL(
    path.resolve(rootDir, 'src/components/MemorySimulator.jsx')
  ).href;
  return import(simulatorUrl);
}

test('AC1 - MemoryTelemetryBar renderiza 4 métricas en font-mono tabular-nums y solo resalta amber- si leakedBytes > 0', async () => {
  const { MemoryTelemetryBar } = await loadVisualEngine();

  const htmlZeroLeak = render(MemoryTelemetryBar, {
    staticBytes: 8,
    dynamicActiveBytes: 264,
    leakedBytes: 0,
    totalBytes: 272
  });

  for (const label of [
    'Estática (Stack)',
    'Dinámica Activa (Heap)',
    'Fugada (Leak)',
    'Total Ocupada'
  ]) {
    assert.ok(htmlZeroLeak.includes(label), `Debe incluir métrica '${label}'`);
  }
  assert.match(htmlZeroLeak, /8 B/);
  assert.match(htmlZeroLeak, /264 B/);
  assert.match(htmlZeroLeak, /0 B/);
  assert.match(htmlZeroLeak, /272 B/);
  assert.match(htmlZeroLeak, /font-mono[^>]*tabular-nums|tabular-nums[^>]*font-mono/);
  assert.match(htmlZeroLeak, /lab-elevated border border-white\/\[0\.08\] rounded-lg/);
  assert.doesNotMatch(htmlZeroLeak, /amber-/);

  const htmlWithLeak = render(MemoryTelemetryBar, {
    telemetry: {
      staticBytes: 12,
      dynamicActiveBytes: 264,
      leakedBytes: 512,
      totalBytes: 788
    }
  });

  assert.match(htmlWithLeak, /512 B/);
  assert.match(htmlWithLeak, /788 B/);
  assert.match(htmlWithLeak, /amber-/);
});

test('AC2 - MemoryDiagram renderiza SVG determinista con flechas esmeralda sólidas, rojas punteadas y Sin puntero (Fuga)', async () => {
  const { MemoryDiagram } = await loadVisualEngine();

  // Escenario con LEAK (0x100) y puntero ACTIVO (v[6] -> 0x180)
  const trapScenario = MEMORY_SCENARIOS.find((s) => s.id === 'trampa-examen-2024');
  const stepLeakAndActive = trapScenario.steps[2];

  const htmlLeakActive = render(MemoryDiagram, {
    stack: stepLeakAndActive.stack,
    heap: stepLeakAndActive.heap
  });

  assert.match(htmlLeakActive, /lab-panel/);
  assert.match(htmlLeakActive, /bg-lab-inset/);
  assert.match(htmlLeakActive, /lab-dot-grid/);
  assert.match(htmlLeakActive, /overflow-x-auto/);
  assert.match(htmlLeakActive, /<svg\b/);
  assert.match(htmlLeakActive, /<defs>/);
  assert.match(htmlLeakActive, /<marker\b/);
  assert.match(htmlLeakActive, /<path\b[^>]*d="M\s+\d+(?:\.\d+)?\s+\d+(?:\.\d+)?\s+C\s+/);
  assert.match(htmlLeakActive, /stroke="#10b981"/);
  assert.match(htmlLeakActive, /border-amber-500\/45/);
  assert.ok(htmlLeakActive.includes('Sin puntero (Fuga)'));

  // Escenario con aliasing: 2 flechas activas con coordenadas Y distintas
  const lifeScenario = MEMORY_SCENARIOS.find((s) => s.id === 'ciclo-vida-puntero');
  const stepAliasing = lifeScenario.steps[3];
  const htmlAliasing = render(MemoryDiagram, {
    stack: stepAliasing.stack,
    heap: stepAliasing.heap
  });
  const activeArrowMatches = htmlAliasing.match(/stroke="#10b981"/g) || [];
  assert.equal(activeArrowMatches.length, 2, 'Aliasing debe dibujar 2 flechas activas');

  // Escenario con puntero colgante hacia bloque LIBERADO
  const danglingScenario = MEMORY_SCENARIOS.find((s) => s.id === 'dangling-pointer');
  const stepDangling = danglingScenario.steps[2];
  const htmlDangling = render(MemoryDiagram, {
    stack: stepDangling.stack,
    heap: stepDangling.heap
  });
  assert.match(htmlDangling, /stroke="#ef4444"/);
  assert.match(htmlDangling, /stroke-dasharray="5 4"/);

  // Modo Sandbox: stack como objeto { p1, p2 } con puntero colgante tras dispose(p1)
  const htmlSandboxDangling = render(MemoryDiagram, {
    stack: { p1: '0x2B0', p2: 'nil' },
    heap: []
  });
  assert.match(htmlSandboxDangling, /stroke="#ef4444"/);
  assert.match(htmlSandboxDangling, /stroke-dasharray="5 4"/);
});

test('AC3 - PascalCodeViewer resalta exactamente activeLine (azul o rojo) y expone controles de reproducción', async () => {
  const { PascalCodeViewer } = await loadVisualEngine();
  const scenario = MEMORY_SCENARIOS.find((s) => s.id === 'trampa-examen-2024');

  const htmlNormal = render(PascalCodeViewer, {
    scenario,
    activeLine: 6,
    hasError: false,
    stepIndex: 2,
    totalSteps: scenario.steps.length,
    isPlaying: false
  });

  assert.ok(htmlNormal.includes(scenario.fileName));
  assert.match(htmlNormal, /8 líneas/);
  assert.match(htmlNormal, /Paso 3 de 4/);
  assert.ok(htmlNormal.includes('Reproducir'));
  assert.ok(htmlNormal.includes('Anterior'));
  assert.ok(htmlNormal.includes('Siguiente'));
  assert.ok(htmlNormal.includes('Reiniciar'));
  assert.match(htmlNormal, /lab-focus/);

  const activeLinesNormal = htmlNormal.match(/data-active-line="true"/g) || [];
  assert.equal(activeLinesNormal.length, 1, 'Debe resaltar exactamente una línea');
  assert.match(
    htmlNormal,
    /data-line="6"[^>]*data-active-line="true"[^>]*class="[^"]*bg-blue-500\/15|data-active-line="true"[^>]*data-line="6"[^>]*class="[^"]*bg-blue-500\/15/
  );

  const htmlError = render(PascalCodeViewer, {
    scenario,
    activeLine: 8,
    hasError: true,
    stepIndex: 3,
    totalSteps: scenario.steps.length,
    isPlaying: true
  });

  assert.ok(htmlError.includes('Pausar'));
  assert.match(htmlError, /Paso 4 de 4/);
  const activeLinesError = htmlError.match(/data-active-line="true"/g) || [];
  assert.equal(activeLinesError.length, 1, 'Debe resaltar exactamente una línea en error');
  assert.match(
    htmlError,
    /data-line="8"[^>]*data-active-line="true"[^>]*class="[^"]*bg-red-500\/15|data-active-line="true"[^>]*data-line="8"[^>]*class="[^"]*bg-red-500\/15/
  );
});

test('AC4 - Todos los archivos del Motor Visual Unificado cumplen las reglas de visualAudit.test.js', () => {
  const targetFiles = [
    path.join(rootDir, 'src/components/MemorySimulator.jsx'),
    path.join(rootDir, 'src/components/memory/MemoryTelemetryBar.jsx'),
    path.join(rootDir, 'src/components/memory/MemoryDiagram.jsx'),
    path.join(rootDir, 'src/components/memory/PascalCodeViewer.jsx')
  ];

  const forbiddenPatterns = [
    /\bslate-\d+/,
    /\bfrom-blue-\d+/,
    /\bto-indigo-\d+/,
    /\b(?:bg|text|border|ring|from|to|via)-(?:indigo|purple|pink|violet|cyan|sky|teal|orange|fuchsia|lime|green|yellow|gray|neutral|stone)-\d+/,
    /\bshadow-(?:md|lg|xl|2xl|inner)\b/,
    /\bbg-gradient-/
  ];

  for (const filePath of targetFiles) {
    assert.ok(fs.existsSync(filePath), `Debe existir ${path.relative(rootDir, filePath)}`);
    const content = fs.readFileSync(filePath, 'utf8');
    const rel = path.relative(rootDir, filePath);

    for (const pattern of forbiddenPatterns) {
      assert.doesNotMatch(content, pattern, `${rel} contiene token prohibido ${pattern}`);
    }

    assert.match(
      content,
      /bg-lab-(?:canvas|surface|elevated|inset)|\blab-(?:panel|elevated|inset)\b/,
      `${rel} debe usar tokens de superficie lab-*`
    );
    assert.match(content, /border-white\/\[0\.08\]/, `${rel} debe usar bordes border-white/[0.08]`);
    assert.match(content, /\btabular-nums\b/, `${rel} debe aplicar tabular-nums`);

    if (/<(?:button|input|select|textarea|a)\b/.test(content)) {
      assert.match(content, /lab-focus/, `${rel} controles interactivos deben usar lab-focus`);
    }
  }
});

test('Integración - MemorySimulator integra MemoryTelemetryBar, MemoryDiagram y PascalCodeViewer en modo guiado y sandbox', async () => {
  const { default: MemorySimulator } = await loadVisualEngine();

  const guidedHtml = render(MemorySimulator, {
    initialMode: 'guided',
    initialScenarioId: 'trampa-examen-2024',
    initialStepIndex: 2
  });

  assert.match(guidedHtml, /Estática \(Stack\)/);
  assert.match(guidedHtml, /Dinámica Activa \(Heap\)/);
  assert.match(guidedHtml, /Fugada \(Leak\)/);
  assert.match(guidedHtml, /Total Ocupada/);
  assert.match(guidedHtml, /<svg\b/);
  assert.match(guidedHtml, /stroke="#10b981"/);
  assert.ok(guidedHtml.includes('Sin puntero (Fuga)'));
  assert.ok(guidedHtml.includes('trampa_final_2024.pas'));
  assert.ok(guidedHtml.includes('Reproducir'));

  const sandboxHtml = render(MemorySimulator, { initialMode: 'sandbox' });
  assert.match(sandboxHtml, /Estática \(Stack\)/);
  assert.match(sandboxHtml, /Total Ocupada/);
  assert.match(sandboxHtml, /<svg\b/);
});
