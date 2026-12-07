import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  applyTabIndent,
  MAX_EDITOR_HISTORY,
  createEditorHistory,
  pushHistorySnapshot,
  canUndoHistory,
  canRedoHistory,
  undoHistory,
  redoHistory
} from '../src/utils/pascalEditorUtils.js';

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

test('TASK-002 AC1: exporta MAX_EDITOR_HISTORY = 100 y todas las funciones del historial Undo/Redo', () => {
  assert.equal(MAX_EDITOR_HISTORY, 100);
  assert.equal(typeof createEditorHistory, 'function');
  assert.equal(typeof pushHistorySnapshot, 'function');
  assert.equal(typeof canUndoHistory, 'function');
  assert.equal(typeof canRedoHistory, 'function');
  assert.equal(typeof undoHistory, 'function');
  assert.equal(typeof redoHistory, 'function');
});

test('TASK-002 AC2: pushHistorySnapshot descarta redo pendiente tras undo y respeta el tope de 100 entradas eliminando las más antiguas', () => {
  // Caso 1: descartar historial de redo pendiente tras un undo
  let history = createEditorHistory({ code: 'v0', selectionStart: 0, selectionEnd: 0 });
  history = pushHistorySnapshot(history, { code: 'v1', selectionStart: 1, selectionEnd: 1 });
  history = pushHistorySnapshot(history, { code: 'v2', selectionStart: 2, selectionEnd: 2 });

  const afterUndo = undoHistory(history);
  assert.ok(afterUndo);
  assert.equal(canRedoHistory(afterUndo.history), true);
  const afterUndoSnapshot = structuredClone(afterUndo.history);

  const branched = pushHistorySnapshot(afterUndo.history, {
    code: 'v3-branch',
    selectionStart: 3,
    selectionEnd: 9
  });
  assert.equal(canRedoHistory(branched), false);
  assert.equal(redoHistory(branched), null);

  // Inmutabilidad del historial previo al bifurcar: afterUndo.history sigue permitiendo redo hacia 'v2'
  assert.deepEqual(afterUndo.history, afterUndoSnapshot);
  assert.equal(canRedoHistory(afterUndo.history), true);
  assert.deepEqual(redoHistory(afterUndo.history).snapshot, {
    code: 'v2',
    selectionStart: 2,
    selectionEnd: 2
  });

  const undoFromBranch = undoHistory(branched);
  assert.deepEqual(undoFromBranch.snapshot, {
    code: 'v1',
    selectionStart: 1,
    selectionEnd: 1
  });

  // Caso 2: tope de MAX_EDITOR_HISTORY (100) eliminando las entradas más antiguas
  let capped = createEditorHistory();
  for (let i = 1; i <= 105; i += 1) {
    const code = `step-${i}`;
    capped = pushHistorySnapshot(capped, {
      code,
      selectionStart: i % (code.length + 1),
      selectionEnd: i % (code.length + 1)
    });
  }

  assert.equal(capped.entries.length, MAX_EDITOR_HISTORY);
  assert.deepEqual(capped.entries[0], {
    code: 'step-6',
    selectionStart: 6,
    selectionEnd: 6
  });
  assert.deepEqual(capped.entries[99], {
    code: 'step-105',
    selectionStart: 105 % ('step-105'.length + 1),
    selectionEnd: 105 % ('step-105'.length + 1)
  });

  // Límite configurable explícito (4º argumento, objeto de opciones con string inicial y con snapshot inicial)
  let customCapped = createEditorHistory('s0', 0, 0, 3);
  customCapped = pushHistorySnapshot(customCapped, { code: 's1', selectionStart: 1, selectionEnd: 1 });
  customCapped = pushHistorySnapshot(customCapped, { code: 's2', selectionStart: 2, selectionEnd: 2 });
  customCapped = pushHistorySnapshot(customCapped, { code: 's3', selectionStart: 2, selectionEnd: 2 });
  assert.equal(customCapped.entries.length, 3);
  assert.deepEqual(
    customCapped.entries.map((entry) => entry.code),
    ['s1', 's2', 's3']
  );

  let stringWithOptions = createEditorHistory('begin end.', { maxEntries: 3 });
  assert.equal(stringWithOptions.maxEntries, 3);
  stringWithOptions = pushHistorySnapshot(stringWithOptions, { code: 'v1', selectionStart: 1, selectionEnd: 1 });
  stringWithOptions = pushHistorySnapshot(stringWithOptions, { code: 'v2', selectionStart: 2, selectionEnd: 2 });
  stringWithOptions = pushHistorySnapshot(stringWithOptions, { code: 'v3', selectionStart: 2, selectionEnd: 2 });
  assert.equal(stringWithOptions.entries.length, 3);
  assert.deepEqual(
    stringWithOptions.entries.map((entry) => entry.code),
    ['v1', 'v2', 'v3']
  );

  let objectWithOptions = createEditorHistory({ code: 'v0' }, { maxEntries: 3 });
  assert.equal(objectWithOptions.maxEntries, 3);
  objectWithOptions = pushHistorySnapshot(objectWithOptions, 'v1');
  objectWithOptions = pushHistorySnapshot(objectWithOptions, 'v2');
  objectWithOptions = pushHistorySnapshot(objectWithOptions, 'v3');
  assert.equal(objectWithOptions.entries.length, 3);
  assert.deepEqual(
    objectWithOptions.entries.map((entry) => entry.code),
    ['v1', 'v2', 'v3']
  );

  const objectWithFourthLimit = createEditorHistory({ code: 'a' }, undefined, undefined, 5);
  assert.equal(objectWithFourthLimit.maxEntries, 5);

  // Override inválido de maxEntries en pushHistorySnapshot conserva history.maxEntries
  for (const invalidLimit of [0, -1, Number.NaN]) {
    const keptLimit = pushHistorySnapshot(objectWithOptions, 'v4', invalidLimit);
    assert.equal(keptLimit.maxEntries, 3);
    assert.equal(keptLimit.entries.length, 3);
    assert.deepEqual(
      keptLimit.entries.map((entry) => entry.code),
      ['v2', 'v3', 'v4']
    );
  }
});

test('TASK-002 AC3: undoHistory y redoHistory son puras, inmutables y devuelven exactamente el snapshot o null en los extremos', () => {
  const empty = createEditorHistory();
  assert.equal(canUndoHistory(empty), false);
  assert.equal(canRedoHistory(empty), false);
  assert.equal(undoHistory(empty), null);
  assert.equal(redoHistory(empty), null);

  const initialSnap = { code: 'begin\nend.', selectionStart: 0, selectionEnd: 0 };
  const h0 = createEditorHistory(initialSnap);
  assert.equal(canUndoHistory(h0), false);
  assert.equal(canRedoHistory(h0), false);
  assert.equal(undoHistory(h0), null);
  assert.equal(redoHistory(h0), null);

  const snap1 = { code: 'begin\n  x := 1;\nend.', selectionStart: 8, selectionEnd: 15 };
  const snap2 = { code: 'begin\n  x := 2;\nend.', selectionStart: 13, selectionEnd: 13 };
  const h1 = pushHistorySnapshot(h0, snap1);
  const h2 = pushHistorySnapshot(h1, snap2);

  // Inmutabilidad: h0 y h1 no fueron modificados
  assert.equal(h0.entries.length, 1);
  assert.equal(h1.entries.length, 2);
  assert.equal(h2.entries.length, 3);

  const h2FrozenSnapshot = structuredClone(h2);

  // Primer undo -> snap1 exacto
  const u1 = undoHistory(h2);
  assert.deepEqual(h2, h2FrozenSnapshot);
  assert.deepEqual(Object.keys(u1.snapshot).sort(), ['code', 'selectionEnd', 'selectionStart']);
  assert.deepEqual(u1.snapshot, snap1);
  assert.equal(canUndoHistory(u1.history), true);
  assert.equal(canRedoHistory(u1.history), true);

  // Mutar snapshot retornado no afecta al historial
  u1.snapshot.code = 'MUTATED';

  // Segundo undo -> initialSnap exacto
  const u2 = undoHistory(u1.history);
  assert.deepEqual(u2.snapshot, initialSnap);
  assert.equal(canUndoHistory(u2.history), false);
  assert.equal(canRedoHistory(u2.history), true);

  // Extremo inferior -> null
  assert.equal(undoHistory(u2.history), null);

  // Primer redo -> snap1 intacto (no afectado por mutación externa previa) y u2.history sin mutaciones
  const u2FrozenSnapshot = structuredClone(u2.history);
  const r1 = redoHistory(u2.history);
  assert.deepEqual(u2.history, u2FrozenSnapshot);
  assert.deepEqual(Object.keys(r1.snapshot).sort(), ['code', 'selectionEnd', 'selectionStart']);
  assert.deepEqual(r1.snapshot, snap1);
  assert.equal(canRedoHistory(r1.history), true);

  // Segundo redo -> snap2 exacto
  const r2 = redoHistory(r1.history);
  assert.deepEqual(r2.snapshot, snap2);
  assert.equal(canRedoHistory(r2.history), false);

  // Extremo superior -> null
  assert.equal(redoHistory(r2.history), null);
});

test('TASK-002 AC3: entradas nulas o indefinidas se manejan de forma segura', () => {
  for (const invalidHistory of [null, undefined]) {
    assert.equal(canUndoHistory(invalidHistory), false);
    assert.equal(canRedoHistory(invalidHistory), false);
    assert.equal(undoHistory(invalidHistory), null);
    assert.equal(redoHistory(invalidHistory), null);
  }

  const fromNull = pushHistorySnapshot(null, {
    code: 'recovered',
    selectionStart: 2,
    selectionEnd: 5
  });
  assert.equal(fromNull.index, 0);
  assert.equal(fromNull.maxEntries, MAX_EDITOR_HISTORY);
  assert.deepEqual(fromNull.entries, [
    {
      code: 'recovered',
      selectionStart: 2,
      selectionEnd: 5
    }
  ]);
});
