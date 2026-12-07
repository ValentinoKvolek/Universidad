import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

test('AC1: index.html loads Space Grotesk, IBM Plex Sans, JetBrains Mono, keeps KaTeX, and uses bg-lab-canvas on body', () => {
  const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

  assert.match(html, /fonts\.googleapis\.com\/css2\?[^"]*Space\+Grotesk:wght@500;600;700/);
  assert.match(html, /fonts\.googleapis\.com\/css2\?[^"]*IBM\+Plex\+Sans:wght@400;500;600;700/);
  assert.match(html, /fonts\.googleapis\.com\/css2\?[^"]*JetBrains\+Mono:wght@400;500;600/);

  assert.doesNotMatch(html, /Fira\+Code/);
  assert.doesNotMatch(html, /family=Inter/);

  assert.match(html, /katex@0\.16\.21\/dist\/katex\.min\.css/);
  assert.match(html, /<link rel="icon"/);

  const bodyMatch = html.match(/<body\s+class="([^"]+)"/);
  assert.ok(bodyMatch, 'body element should have a class attribute');
  const bodyClasses = bodyMatch[1].split(/\s+/);
  for (const requiredClass of [
    'bg-lab-canvas',
    'text-zinc-100',
    'antialiased',
    'selection:bg-blue-500/30',
    'selection:text-zinc-100',
    'min-h-screen',
  ]) {
    assert.ok(
      bodyClasses.includes(requiredClass),
      `body class should include ${requiredClass}`
    );
  }
});

test('AC2: tailwind.config.js defines lab color tokens, font families, and lab-highlight shadow', async () => {
  const configModule = await import(path.join(rootDir, 'tailwind.config.js'));
  const config = configModule.default;

  const labColors = config?.theme?.extend?.colors?.lab;
  assert.deepEqual(labColors, {
    canvas: '#09090b',
    surface: '#111114',
    elevated: '#17171b',
    inset: '#0c0c0f',
    border: 'rgba(255, 255, 255, 0.08)',
    'border-hover': 'rgba(255, 255, 255, 0.15)',
  });

  const fontFamily = config?.theme?.extend?.fontFamily;
  assert.deepEqual(fontFamily?.display, ['"Space Grotesk"', 'system-ui', 'sans-serif']);
  assert.deepEqual(fontFamily?.sans, ['"IBM Plex Sans"', 'system-ui', '-apple-system', 'sans-serif']);
  assert.deepEqual(fontFamily?.mono, ['"JetBrains Mono"', 'Menlo', 'Monaco', 'Consolas', 'monospace']);

  assert.equal(
    config?.theme?.extend?.boxShadow?.['lab-highlight'],
    'inset 0 1px 0 0 rgba(255, 255, 255, 0.04)'
  );
});

test('AC3 & AC4: src/index.css implements lab utilities, dark scrollbar, animations with reduced-motion, and compiles cleanly via PostCSS/Tailwind', async () => {
  const cssPath = path.join(rootDir, 'src', 'index.css');
  const cssSource = fs.readFileSync(cssPath, 'utf8');

  assert.doesNotMatch(cssSource, /Fira Code/);

  for (const selector of [
    '.lab-panel',
    '.lab-elevated',
    '.lab-inset',
    '.lab-dot-grid',
    '.lab-kbd',
    '.lab-focus',
    '.animate-lab-enter',
  ]) {
    assert.ok(cssSource.includes(selector), `src/index.css should define ${selector}`);
  }

  assert.match(cssSource, /prefers-reduced-motion:\s*reduce/);
  assert.match(cssSource, /cubic-bezier\(0\.16,\s*1,\s*0\.3,\s*1\)/);
  assert.match(cssSource, /#09090b/);
  assert.match(cssSource, /#27272a/);
  assert.match(cssSource, /\.katex/);

  const configModule = await import(path.join(rootDir, 'tailwind.config.js'));
  const testConfig = {
    ...configModule.default,
    content: [
      ...configModule.default.content,
      {
        raw: '<div class="bg-lab-canvas bg-lab-surface bg-lab-elevated bg-lab-inset border-lab-border hover:border-lab-border-hover lab-panel lab-elevated lab-inset lab-dot-grid lab-kbd lab-focus lab-transition animate-lab-enter font-display font-sans font-mono shadow-lab-highlight"></div>',
        extension: 'html',
      },
    ],
  };
  const result = await postcss([
    tailwindcss(testConfig),
    autoprefixer(),
  ]).process(cssSource, { from: cssPath });

  assert.equal(
    result.warnings().length,
    0,
    `Expected zero PostCSS/Tailwind warnings, got: ${result.warnings().map((w) => w.toString()).join('; ')}`
  );

  const compiled = result.css;
  assert.match(compiled, /\.bg-lab-canvas\s*\{[^}]*rgb\(9 9 11/);
  assert.match(compiled, /\.font-display\s*\{[^}]*"Space Grotesk"/);
  assert.match(compiled, /\.font-sans\s*\{[^}]*"IBM Plex Sans"/);
  assert.match(compiled, /\.font-mono\s*\{[^}]*"JetBrains Mono"/);
  assert.match(compiled, /\.lab-panel\s*\{/);
  assert.match(compiled, /\.lab-elevated\s*\{/);
  assert.match(compiled, /\.lab-inset\s*\{/);
  assert.match(compiled, /\.lab-dot-grid\s*\{/);
  assert.match(compiled, /\.lab-kbd\s*\{/);
  assert.match(compiled, /\.lab-focus:focus-visible\s*\{/);
  assert.match(compiled, /\.animate-lab-enter\s*\{/);
  assert.match(compiled, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
});
