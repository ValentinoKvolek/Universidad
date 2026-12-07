import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { applyTabIndent } from '../src/utils/pascalEditorUtils.js';

test('AC1: applyTabIndent es una función pura exportada sin dependencias del DOM ni de React', () => {
  assert.equal(typeof applyTabIndent, 'function');

  const sourcePath = path.resolve('src/utils/pascalEditorUtils.js');
  const sourceCode = fs.readFileSync(sourcePath, 'utf8');

  assert.doesNotMatch(sourceCode, /\bfrom\s+['"]react['"]/);
  assert.doesNotMatch(sourceCode, /\bdocument\b|\bwindow\b|\bnavigator\b/);
});

test('AC2: con selección colapsada e isShift=false inserta 2 espacios y avanza cursor en +2', () => {
  const code = 'begin\nx := 1;\nend.';
  const result = applyTabIndent(code, 6, 6, false);

  assert.deepEqual(result, {
    nextCode: 'begin\n  x := 1;\nend.',
    nextStart: 8,
    nextEnd: 8
  });

  // También verifica valor por defecto de isShift = false y cursor al inicio / fin / en código vacío
  assert.deepEqual(applyTabIndent('', 0, 0), {
    nextCode: '  ',
    nextStart: 2,
    nextEnd: 2
  });

  assert.deepEqual(applyTabIndent('x := 1;', 2, 2), {
    nextCode: 'x   := 1;',
    nextStart: 4,
    nextEnd: 4
  });
});

test('AC3: selección total (start=0, end=code.length) e isShift=false indenta todas las líneas sin borrar texto', () => {
  const code = 'program Demo;\nbegin\n  writeln(1);\nend.';
  const result = applyTabIndent(code, 0, code.length, false);

  assert.deepEqual(result, {
    nextCode: '  program Demo;\n  begin\n    writeln(1);\n  end.',
    nextStart: 0,
    nextEnd: '  program Demo;\n  begin\n    writeln(1);\n  end.'.length
  });

  // Selección total de una sola línea tampoco borra el texto
  assert.deepEqual(applyTabIndent('writeln(x);', 0, 11, false), {
    nextCode: '  writeln(x);',
    nextStart: 0,
    nextEnd: 13
  });
});

test('AC3: selección multilínea parcial cubre el bloque indentado y excluye línea final si end cae tras \\n', () => {
  const code = 'line1\nline2\nline3';

  // end = 12 cae justo después del '\n' de line2 -> excluye line3
  const afterNewline = applyTabIndent(code, 0, 12, false);
  assert.deepEqual(afterNewline, {
    nextCode: '  line1\n  line2\nline3',
    nextStart: 0,
    nextEnd: 15
  });

  // Selección parcial dentro de line1 y line2 -> cubre bloque completo [0, 15]
  const partialBlock = applyTabIndent(code, 2, 9, false);
  assert.deepEqual(partialBlock, {
    nextCode: '  line1\n  line2\nline3',
    nextStart: 0,
    nextEnd: 15
  });

  // Selección total cuando el texto termina en '\n' excluye la línea vacía final
  const trailingNewline = applyTabIndent('a\nb\n', 0, 4, false);
  assert.deepEqual(trailingNewline, {
    nextCode: '  a\n  b\n',
    nextStart: 0,
    nextEnd: 7
  });

  // Textos que comienzan con '\n' y start = 0 no deben omitir ni duplicar la primera línea
  assert.deepEqual(applyTabIndent('\n  a', 0, 4, false), {
    nextCode: '  \n    a',
    nextStart: 0,
    nextEnd: 8
  });

  assert.deepEqual(applyTabIndent('\n', 0, 1, false), {
    nextCode: '  \n',
    nextStart: 0,
    nextEnd: 2
  });

  assert.deepEqual(applyTabIndent('\nfoo\nbar', 0, 1, false), {
    nextCode: '  \nfoo\nbar',
    nextStart: 0,
    nextEnd: 2
  });
});

test('AC4: con isShift=true y cursor colapsado elimina hasta 2 espacios o 1 \\t sin cruzar límites de línea', () => {
  // 2 espacios al inicio de la línea actual, cursor después de ellos
  assert.deepEqual(applyTabIndent('abc\n  def', 6, 6, true), {
    nextCode: 'abc\ndef',
    nextStart: 4,
    nextEnd: 4
  });

  // Cursor en medio de los 2 espacios (pos 5): no debe retroceder a pos 3 (cruzando '\n')
  assert.deepEqual(applyTabIndent('abc\n  def', 5, 5, true), {
    nextCode: 'abc\ndef',
    nextStart: 4,
    nextEnd: 4
  });

  // Solo 1 espacio inicial
  assert.deepEqual(applyTabIndent('abc\n def', 6, 6, true), {
    nextCode: 'abc\ndef',
    nextStart: 5,
    nextEnd: 5
  });

  // 1 tab inicial (\t)
  assert.deepEqual(applyTabIndent('abc\n\tdef', 5, 5, true), {
    nextCode: 'abc\ndef',
    nextStart: 4,
    nextEnd: 4
  });

  // 2 tabs iniciales: elimina solo 1 \t
  assert.deepEqual(applyTabIndent('\t\tdef', 3, 3, true), {
    nextCode: '\tdef',
    nextStart: 2,
    nextEnd: 2
  });

  // 4 espacios iniciales: elimina solo 2 espacios
  assert.deepEqual(applyTabIndent('    def', 6, 6, true), {
    nextCode: '  def',
    nextStart: 4,
    nextEnd: 4
  });

  // Indentación mixta: ' \tfoo' elimina solo 1 espacio; '\t foo' elimina solo 1 \t
  assert.deepEqual(applyTabIndent(' \tfoo', 3, 3, true), {
    nextCode: '\tfoo',
    nextStart: 2,
    nextEnd: 2
  });

  assert.deepEqual(applyTabIndent('\t foo', 3, 3, true), {
    nextCode: ' foo',
    nextStart: 2,
    nextEnd: 2
  });

  // Texto que inicia con '\n' y cursor colapsado en 0 no debe insertar saltos extra
  assert.deepEqual(applyTabIndent('\nfoo', 0, 0, true), {
    nextCode: '\nfoo',
    nextStart: 0,
    nextEnd: 0
  });

  // String vacío con isShift = true
  assert.deepEqual(applyTabIndent('', 0, 0, true), {
    nextCode: '',
    nextStart: 0,
    nextEnd: 0
  });

  // Sin indentación: no cambia nada
  assert.deepEqual(applyTabIndent('abc\ndef', 5, 5, true), {
    nextCode: 'abc\ndef',
    nextStart: 5,
    nextEnd: 5
  });
});

test('AC4: con isShift=true y selección multilínea desindenta líneas seleccionadas y ajusta nextStart/nextEnd sin cruzar límites', () => {
  const code = '  line1\n\tline2\n line3\n  line4';

  // Selección desde medio de indentación de line1 hasta medio de line3
  const result = applyTabIndent(code, 1, 17, true);
  assert.deepEqual(result, {
    nextCode: 'line1\nline2\nline3\n  line4',
    nextStart: 0,
    nextEnd: 13
  });

  // end justo después de '\n' de line2 excluye line3 y mantiene nextEnd en inicio de line3
  const afterNewline = applyTabIndent('  a\n  b\n  c', 0, 8, true);
  assert.deepEqual(afterNewline, {
    nextCode: 'a\nb\n  c',
    nextStart: 0,
    nextEnd: 4
  });

  // end dentro de los 2 espacios iniciales de line3 se clampa al inicio de line3 (no cruza '\n')
  const insideIndent = applyTabIndent('  a\n  b\n  c', 1, 9, true);
  assert.deepEqual(insideIndent, {
    nextCode: 'a\nb\nc',
    nextStart: 0,
    nextEnd: 4
  });

  // Selección invertida (selectionStart > selectionEnd) también se normaliza
  const reversed = applyTabIndent('  a\n  b', 7, 0, true);
  assert.deepEqual(reversed, {
    nextCode: 'a\nb',
    nextStart: 0,
    nextEnd: 3
  });
});
