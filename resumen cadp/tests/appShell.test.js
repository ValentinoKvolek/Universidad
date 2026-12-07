import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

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
const appPath = path.resolve(__dirname, '../src/App.jsx');
const appUrl = pathToFileURL(appPath).href;

let cachedApp = null;
async function loadApp() {
  if (!cachedApp) {
    cachedApp = await import(appUrl);
  }
  return cachedApp;
}

async function renderApp(props = {}) {
  const { default: App } = await loadApp();
  return renderToStaticMarkup(React.createElement(App, props));
}

test('AC1: src/App.jsx replaces slate-*, heavy shadows, and blue-indigo gradient with lab-*, zinc-*, hairline borders, and cobalt accent', () => {
  const source = fs.readFileSync(appPath, 'utf8');

  assert.doesNotMatch(source, /\bslate-\d+/);
  assert.doesNotMatch(source, /from-blue-600/);
  assert.doesNotMatch(source, /to-indigo-600/);
  assert.doesNotMatch(source, /\bshadow-(?:sm|md|lg|xl|2xl)\b/);
  assert.doesNotMatch(source, /shadow-blue-/);

  assert.match(source, /bg-lab-canvas/);
  assert.match(source, /lab-dot-grid/);
  assert.match(source, /bg-lab-surface/);
  assert.match(source, /bg-lab-elevated/);
  assert.match(source, /text-zinc-100/);
  assert.match(source, /border-white\/\[0\.08\]/);
  assert.match(source, /text-blue-400/);
  assert.match(source, /font-display/);
});

test('AC2: sticky header is translucent with backdrop-blur-xl, responsive 7-module nav avoids horizontal scroll, and buttons have focus-visible rings', async () => {
  const { default: App } = await loadApp();
  const html = renderToStaticMarkup(React.createElement(App));

  // Header sticky translúcido con hairline border
  assert.match(
    html,
    /<header[^>]*class="[^"]*sticky[^"]*top-0[^"]*bg-lab-canvas\/85[^"]*backdrop-blur-xl[^"]*border-b[^"]*border-white\/\[0\.08\][^"]*"/
  );

  // Marca y emblema sobrio sin gradiente ni deformación flex
  assert.match(html, /<div[^>]*aria-hidden="true"[^>]*class="[^"]*shrink-0[^"]*"[^>]*>Ψ<\/div>/);
  assert.match(html, /CADP Final Master/);
  assert.match(html, /Conceptos de Algoritmos, Datos y Programación • UNLP/);

  // Header evita colisión en lg (1024px-1279px) pasando a fila recién en xl
  assert.match(html, /class="flex flex-col xl:flex-row xl:items-center justify-between gap-3"/);

  // Contenedor raíz sin scroll horizontal
  assert.match(html, /overflow-x-clip/);

  // Nav responsive sin scroll horizontal (grid-cols-2 sm:grid-cols-4 lg:flex) con los 7 módulos y min-w-0
  assert.match(
    html,
    /<nav[^>]*class="[^"]*grid-cols-2[^"]*sm:grid-cols-4[^"]*lg:flex[^"]*bg-lab-surface[^"]*border-white\/\[0\.08\][^"]*min-w-0[^"]*"/
  );
  assert.doesNotMatch(html, /<nav[^>]*overflow-x-auto/);

  const expectedTabs = [
    'Algoritmos',
    'Stack vs Heap',
    'Trazas',
    'Calculadora UDT',
    'Trainer V/F',
    'Resumen Teórico',
    'Banco de Finales',
  ];
  for (const label of expectedTabs) {
    assert.ok(html.includes(label), `Navigation should include module "${label}"`);
  }

  // Estados focus-visible accesibles y min-w-0 en navegación
  const navMatch = html.match(/<nav[\s\S]*?<\/nav>/);
  assert.ok(navMatch, 'Should render nav element');
  const buttonMatches = navMatch[0].match(/<button\b[^>]*>/g) || [];
  assert.equal(buttonMatches.length, 7, 'Should render exactly 7 navigation buttons');
  for (const btnTag of buttonMatches) {
    assert.match(btnTag, /min-w-0/);
    assert.match(btnTag, /focus-visible:ring-2/);
    assert.match(btnTag, /focus-visible:ring-blue-500\/60/);
  }

  // Footer minimalista con enlace a ValentinoKvolek
  assert.match(
    html,
    /<footer[^>]*class="[^"]*border-t[^"]*border-white\/\[0\.08\][^"]*bg-lab-canvas\/90[^"]*"/
  );
  assert.match(html, /href="https:\/\/github\.com\/ValentinoKvolek"/);
  assert.match(html, /ValentinoKvolek/);
});

function extractMainContent(html) {
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/);
  assert.ok(mainMatch, 'Should render <main> element');
  const enterMatch = mainMatch[1].trim().match(/^<div class="animate-lab-enter">([\s\S]*)<\/div>$/);
  assert.ok(enterMatch, 'Main content should be wrapped in <div class="animate-lab-enter">');
  return enterMatch[1];
}

function getActiveNavButtonLabels(html) {
  const navMatch = html.match(/<nav\b[\s\S]*?<\/nav>/);
  assert.ok(navMatch, 'Should render <nav> element');
  const buttons = navMatch[0].match(/<button\b[\s\S]*?<\/button>/g) || [];
  assert.equal(buttons.length, 7, 'Should render 7 navigation buttons');
  return buttons.filter((btn) => btn.includes('aria-current="page"'));
}

test('AC3: default tab is algo, main content uses .animate-lab-enter, and all 7 module components render exclusively when active', async () => {
  const { default: App, TABS } = await loadApp();

  // Verify key={activeTab} is applied on the .animate-lab-enter container in source
  const source = fs.readFileSync(appPath, 'utf8');
  assert.match(source, /key=\{activeTab\}[^>]*className="animate-lab-enter"/);
  assert.match(source, /useState\(/);

  // Default state renders AlgorithmLab inside <main> > .animate-lab-enter and marks Algoritmos as current
  const defaultHtml = renderToStaticMarkup(React.createElement(App));
  const defaultMain = extractMainContent(defaultHtml);
  assert.match(defaultMain, /Laboratorio Interactivo de Algoritmos Canónicos/);
  const defaultActiveBtns = getActiveNavButtonLabels(defaultHtml);
  assert.equal(defaultActiveBtns.length, 1, 'Default render should have exactly 1 aria-current="page" button');
  assert.match(defaultActiveBtns[0], /Algoritmos/);

  // Verify each of the 7 tabs renders its distinct component exclusively inside <main> > .animate-lab-enter
  const expectedTabMarkers = [
    { id: 'algo', label: 'Algoritmos', marker: 'Laboratorio Interactivo de Algoritmos Canónicos' },
    { id: 'memory', label: 'Stack vs Heap', marker: 'Simulador Visual Stack (Estática) vs Heap (Dinámica)' },
    { id: 'trace', label: 'Trazas', marker: 'Trazador de Ejecución: Desarmando el Aliasing y Shadowing' },
    { id: 'calc', label: 'Calculadora UDT', marker: 'Calculadora &amp; Desglosador de UDT y Memoria (Bytes)' },
    { id: 'quiz', label: 'Trainer V/F', marker: 'Entrenador de Verdadero o Falso con Criterio de Cátedra' },
    { id: 'summary', label: 'Resumen Teórico', marker: 'Súper Resumen Teórico Canónico (Los 8 Módulos de CADP)' },
    { id: 'finals', label: 'Banco de Finales', marker: 'Banco de Finales Resueltos con Criterio de Corrección' },
  ];

  assert.equal(TABS.length, 7, 'App should export 7 TABS');
  assert.deepEqual(
    TABS.map((t) => t.id),
    ['algo', 'memory', 'trace', 'calc', 'quiz', 'summary', 'finals']
  );

  for (const current of expectedTabMarkers) {
    const html = await renderApp({ initialTab: current.id });
    const mainContent = extractMainContent(html);

    assert.ok(
      mainContent.includes(current.marker),
      `Tab "${current.id}" should render "${current.marker}" inside <main>`
    );

    for (const other of expectedTabMarkers) {
      if (other.id !== current.id) {
        assert.ok(
          !mainContent.includes(other.marker),
          `Tab "${current.id}" should not render "${other.id}" content ("${other.marker}")`
        );
      }
    }

    const activeBtns = getActiveNavButtonLabels(html);
    assert.equal(
      activeBtns.length,
      1,
      `Tab "${current.id}" should have exactly 1 nav button with aria-current="page"`
    );
    assert.ok(
      activeBtns[0].includes(current.label),
      `Active button for tab "${current.id}" should be "${current.label}"`
    );
  }

  // Invalid initialTab falls back to 'algo'
  const fallbackHtml = await renderApp({ initialTab: 'invalid' });
  const fallbackMain = extractMainContent(fallbackHtml);
  assert.ok(
    fallbackMain.includes('Laboratorio Interactivo de Algoritmos Canónicos'),
    'Invalid initialTab should fall back to rendering AlgorithmLab'
  );
  const fallbackActiveBtns = getActiveNavButtonLabels(fallbackHtml);
  assert.equal(fallbackActiveBtns.length, 1);
  assert.ok(fallbackActiveBtns[0].includes('Algoritmos'));
});
