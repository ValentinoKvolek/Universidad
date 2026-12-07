import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function getComponentFiles() {
  const componentsDir = path.join(rootDir, 'src', 'components');
  return fs
    .readdirSync(componentsDir)
    .filter((f) => f.endsWith('.jsx'))
    .sort()
    .map((f) => path.join(componentsDir, f));
}

function getAllSourceTargets() {
  return [
    path.join(rootDir, 'index.html'),
    path.join(rootDir, 'src', 'index.css'),
    path.join(rootDir, 'src', 'App.jsx'),
    ...getComponentFiles(),
  ];
}

test('AC1 - Ningún archivo fuente conserva residuos del tema anterior ni colores fuera de paleta', () => {
  const forbiddenPatterns = [
    /\bslate-\d+/,
    /\bfrom-blue-\d+/,
    /\bto-indigo-\d+/,
    /\b(?:bg|text|border|ring|from|to|via)-(?:indigo|purple|pink|violet|cyan|sky|teal|orange|fuchsia|lime|green|yellow|gray|neutral|stone)-\d+/,
    /\bshadow-(?:md|lg|xl|2xl)\b/,
    /Fira\s*\+?\s*Code/i,
    /family=Inter\b|"Inter"|'Inter'/,
  ];

  for (const filePath of getAllSourceTargets()) {
    const content = fs.readFileSync(filePath, 'utf8');
    const rel = path.relative(rootDir, filePath);
    for (const pattern of forbiddenPatterns) {
      assert.doesNotMatch(
        content,
        pattern,
        `${rel} contains forbidden legacy/off-palette token matching ${pattern}`
      );
    }
  }
});

test('AC2 - Todos los componentes usan jerarquía lab-*, bordes hairline, font-display tracking-tight y tabular-nums', () => {
  const componentFiles = getComponentFiles();

  for (const filePath of [path.join(rootDir, 'src', 'App.jsx'), ...componentFiles]) {
    const content = fs.readFileSync(filePath, 'utf8');
    const rel = path.relative(rootDir, filePath);

    const usesLabSurface =
      /bg-lab-(?:canvas|surface|elevated|inset)/.test(content) ||
      /\blab-(?:panel|elevated|inset)\b/.test(content);
    assert.ok(usesLabSurface, `${rel} should use lab-* surface tokens`);

    assert.match(
      content,
      /border-white\/\[0\.(?:06|08|1|12|14|15)\]|\blab-(?:panel|elevated|inset)\b/,
      `${rel} should use hairline white borders`
    );

    if (componentFiles.includes(filePath)) {
      assert.match(
        content,
        /\btabular-nums\b/,
        `${rel} should apply tabular-nums to numeric metrics or counters`
      );
    }

    const displayHeadings = content.match(/<h[123][^>]*font-display[^>]*>/g) || [];
    for (const heading of displayHeadings) {
      assert.match(
        heading,
        /\btracking-tight\b/,
        `${rel} display heading should include tracking-tight: ${heading}`
      );
    }
  }
});

test('AC2/AC3 - Accesibilidad, foco visible, KaTeX contraste AA/AAA y prefers-reduced-motion completo', () => {
  const css = fs.readFileSync(path.join(rootDir, 'src', 'index.css'), 'utf8');
  assert.match(css, /\.katex\s*\{[^}]*color:\s*#f4f4f5/i);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(css, /\.transition-colors/);
  assert.match(css, /\.transition-all/);

  for (const filePath of [path.join(rootDir, 'src', 'App.jsx'), ...getComponentFiles()]) {
    const content = fs.readFileSync(filePath, 'utf8');
    const rel = path.relative(rootDir, filePath);
    if (/<(?:button|input|select|textarea|a)\b/.test(content)) {
      assert.match(
        content,
        /focus-visible:|lab-focus/,
        `${rel} interactive controls should provide focus-visible or lab-focus styling`
      );
    }
  }
});

test('AC4 - vite.config.js configura manualChunks para generar build sin warnings de tamaño >500kB', async () => {
  const viteConfigModule = await import(path.join(rootDir, 'vite.config.js'));
  const manualChunks = viteConfigModule.default?.build?.rollupOptions?.output?.manualChunks;
  assert.equal(typeof manualChunks, 'function', 'vite.config.js should define rollup manualChunks');
  assert.equal(manualChunks('node_modules/katex/dist/katex.mjs'), 'vendor-katex');
  assert.equal(manualChunks('node_modules/react-dom/client.js'), 'vendor-react');
  assert.equal(manualChunks('node_modules/lucide-react/dist/esm/icons/cpu.js'), 'vendor-icons');
});
