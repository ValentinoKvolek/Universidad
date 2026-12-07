import test from 'node:test';
import assert from 'node:assert/strict';
import { simulatePascal, parsePascal, PascalSyntaxError } from '../pascalSimulator.js';
import { ALGORITHMS } from '../../data/algorithmsData.js';

function makeSortedListHeap() {
  return {
    l: 'n1',
    heap: {
      n1: { id: 'n1', elem: 10, sig: 'n2' },
      n2: { id: 'n2', elem: 25, sig: 'n3' },
      n3: { id: 'n3', elem: 40, sig: null }
    }
  };
}

test('AC1: src/engine/pascalSimulator.js exporta simulatePascal, parsePascal y PascalSyntaxError', () => {
  assert.equal(typeof simulatePascal, 'function');
  assert.equal(typeof parsePascal, 'function');
  assert.equal(typeof PascalSyntaxError, 'function');

  const syntaxRes = simulatePascal('procedure p();\nbegin\n  x := 1\n  x := 2;\nend;', {});
  assert.equal(syntaxRes.ok, false);
  assert.ok(syntaxRes.error);
  assert.equal(syntaxRes.error.type, 'syntax');
  assert.equal(syntaxRes.error.line, 3);
  assert.ok(Array.isArray(syntaxRes.steps));
});

test('AC2: (act^.elem < d) and (act <> nil) al llegar al final produce RTE 216 en la línea del while', () => {
  const buggyCode = `procedure insertarMal(var l: lista; d: integer);
var
  act: lista;
begin
  act := l;
  while (act^.elem < d) and (act <> nil) do
  begin
    act := act^.sig;
  end;
end;`;

  const res = simulatePascal(buggyCode, {
    args: { l: 'n1', d: 99 },
    heap: makeSortedListHeap().heap
  });

  assert.equal(res.ok, false);
  assert.ok(res.error);
  assert.equal(res.error.type, 'runtime');
  assert.equal(res.error.code, 'RTE 216');
  assert.equal(res.error.line, 6);

  const errorStep = res.steps.find((s) => s.error !== null);
  assert.ok(errorStep);
  assert.equal(errorStep.error.code, 'RTE 216');
  assert.equal(errorStep.line, 6);
  assert.match(errorStep.error.message, /nil|216/i);
});

test('AC2b: (act <> nil) and (act^.elem < d) hace cortocircuito sin error al llegar a nil', () => {
  const safeCode = `procedure recorrer(l: lista; d: integer);
var
  act: lista;
begin
  act := l;
  while (act <> nil) and (act^.elem < d) do
    act := act^.sig;
end;`;

  const res = simulatePascal(safeCode, {
    args: { l: 'n1', d: 99 },
    heap: makeSortedListHeap().heap
  });

  assert.equal(res.ok, true);
  assert.equal(res.error, null);
  assert.equal(res.finalState.variables.act, null);
  assert.deepEqual(res.finalState.listOrder, ['n1', 'n2', 'n3']);
});

test('AC3: dispose(nil), doble dispose(p) y acceso tras dispose(act) producen RTE 204', () => {
  const disposeNilCode = `procedure p(l: lista);
begin
  dispose(l);
end;`;
  const resNil = simulatePascal(disposeNilCode, { args: { l: null }, heap: {} });
  assert.equal(resNil.ok, false);
  assert.equal(resNil.error.type, 'runtime');
  assert.equal(resNil.error.code, 'RTE 204');
  assert.ok(resNil.steps.some((s) => s.error && s.error.code === 'RTE 204'));

  const doubleDisposeCode = `procedure p(var l: lista);
var
  aux: lista;
begin
  aux := l;
  dispose(aux);
  dispose(aux);
end;`;
  const resDouble = simulatePascal(doubleDisposeCode, {
    args: { l: 'n1' },
    heap: { n1: { id: 'n1', elem: 5, sig: null } }
  });
  assert.equal(resDouble.ok, false);
  assert.equal(resDouble.error.code, 'RTE 204');
  assert.equal(resDouble.error.line, 7);

  const danglingAccessCode = `procedure p(l: lista);
var
  act: lista;
begin
  act := l;
  dispose(act);
  act := act^.sig;
end;`;
  const resDangling = simulatePascal(danglingAccessCode, {
    args: { l: 'n1' },
    heap: { n1: { id: 'n1', elem: 5, sig: 'n2' }, n2: { id: 'n2', elem: 8, sig: null } }
  });
  assert.equal(resDangling.ok, false);
  assert.equal(resDangling.error.code, 'RTE 204');
  assert.equal(resDangling.error.line, 7);
  assert.ok(resDangling.steps.some((s) => s.error && s.error.code === 'RTE 204'));

  const disposeLiteralNilCode = `procedure p();
begin
  dispose(nil);
end;`;
  const resLiteralNil = simulatePascal(disposeLiteralNilCode, {});
  assert.equal(resLiteralNil.ok, false);
  assert.equal(resLiteralNil.error.type, 'runtime');
  assert.equal(resLiteralNil.error.code, 'RTE 204');
  assert.equal(resLiteralNil.error.line, 3);
  assert.ok(resLiteralNil.steps.some((s) => s.error && s.error.code === 'RTE 204' && s.line === 3));
});

test('Runtime: desreferenciar puntero local no inicializado reporta basura de memoria', () => {
  const uninitCode = `procedure p();
var
  act: lista;
begin
  act^.elem := 10;
end;`;
  const res = simulatePascal(uninitCode, {});
  assert.equal(res.ok, false);
  assert.equal(res.error.type, 'runtime');
  assert.equal(res.error.line, 5);
  assert.match(res.error.message, /no inicializado|basura/i);
});

test('AC4: while sin avance se detiene exactamente al alcanzar maxSteps con error infinite_loop', () => {
  const infiniteWhile = `procedure loopInf(l: lista);
var
  act: lista;
begin
  act := l;
  while (act <> nil) do
  begin
    act := act;
  end;
end;`;

  const maxSteps = 12;
  const res = simulatePascal(
    infiniteWhile,
    { args: { l: 'n1' }, heap: { n1: { id: 'n1', elem: 1, sig: null } } },
    { maxSteps }
  );

  assert.equal(res.ok, false);
  assert.ok(res.error);
  assert.equal(res.error.type, 'infinite_loop');
  assert.ok(res.error.line === 6 || res.error.line === 8);
  const errorStep = res.steps.at(-1);
  assert.equal(errorStep.error.type, 'infinite_loop');
  // 12 pasos ejecutados antes de detenerse al intentar el paso 13
  const executedNormalSteps = res.steps.filter((s) => s.stepIndex > 0 && !s.error).length;
  assert.equal(executedNormalSteps, maxSteps);

  // Caso de vector sin avance de índice
  const infiniteIndexWhile = `procedure loopVec(v: vector; dimL: integer);
var
  i: integer;
begin
  i := 1;
  while (i <= dimL) and (v[i] > 0) do
  begin
    v[i] := v[i] + 1;
  end;
end;`;
  const maxStepsVec = 10;
  const resVec = simulatePascal(
    infiniteIndexWhile,
    { args: { diml: 3 }, vector: { values: [5, 10, 15], dimF: 3 } },
    { maxSteps: maxStepsVec }
  );
  assert.equal(resVec.ok, false);
  assert.equal(resVec.error.type, 'infinite_loop');
  assert.equal(resVec.steps.at(-1).error.type, 'infinite_loop');
  const executedVecSteps = resVec.steps.filter((s) => s.stepIndex > 0 && !s.error).length;
  assert.equal(executedVecSteps, maxStepsVec);
});

test('AC5: acceso a v[0] o v[dimF + 1] detiene ejecución indicando índice y límites válidos 1..dimF', () => {
  const readZeroCode = `procedure leerCero(v: vector);
var
  x: integer;
begin
  x := v[0];
end;`;
  const resZero = simulatePascal(readZeroCode, {
    vector: { values: [10, 20, 30], dimF: 3 }
  });
  assert.equal(resZero.ok, false);
  assert.equal(resZero.error.type, 'runtime');
  assert.equal(resZero.error.line, 5);
  assert.match(resZero.error.message, /0/);
  assert.match(resZero.error.message, /1\.\.3/);

  const writeOverflowCode = `procedure escribirFuera(var v: vector; dimF: integer);
begin
  v[dimF + 1] := 99;
end;`;
  const resOver = simulatePascal(writeOverflowCode, {
    args: { dimf: 4 },
    vector: { values: [10, 20, 30, 40], dimF: 4 }
  });
  assert.equal(resOver.ok, false);
  assert.equal(resOver.error.type, 'runtime');
  assert.equal(resOver.error.line, 3);
  assert.match(resOver.error.message, /5/);
  assert.match(resOver.error.message, /1\.\.4/);
});

test('AC5b: vector pasado por valor no modifica el vector del invocador, pero var v sí', () => {
  const byValCode = `procedure modVal(v: vector);
begin
  v[1] := 999;
end;`;
  const initial = { vector: { values: [1, 2, 3], dimF: 3 } };
  const resVal = simulatePascal(byValCode, initial);
  assert.equal(resVal.ok, true);
  assert.deepEqual(initial.vector.values, [1, 2, 3]);
  assert.deepEqual(resVal.finalState.vector, [1, 2, 3]);

  const byRefCode = `procedure modRef(var v: vector);
begin
  v[1] := 999;
end;`;
  const resRef = simulatePascal(byRefCode, initial);
  assert.equal(resRef.ok, true);
  assert.deepEqual(initial.vector.values, [1, 2, 3]);
  assert.deepEqual(resRef.finalState.vector, [999, 2, 3]);
});

test('AC6: detecta ciclos en listas y nodos huérfanos no liberados (orphanNodes)', () => {
  const cycleCode = `procedure crearCiclo(var l: lista);
var
  act: lista;
begin
  act := l;
  while (act^.sig <> nil) do
    act := act^.sig;
  act^.sig := l;
end;`;
  const resCycle = simulatePascal(cycleCode, makeSortedListHeap());
  assert.equal(resCycle.ok, true);
  assert.equal(resCycle.finalState.hasCycle, true);
  assert.deepEqual(resCycle.finalState.listOrder, ['n1', 'n2', 'n3']);
  assert.equal(resCycle.finalState.heap.n1.isCycle, true);
  assert.equal(resCycle.finalState.heap.n3.isCycle, true);

  const leakCode = `procedure olvidarDispose(var l: lista);
var
  nue, aux: lista;
begin
  new(nue);
  nue^.elem := 99;
  aux := l;
  l := l^.sig;
end;`;
  const resLeak = simulatePascal(leakCode, makeSortedListHeap());
  assert.equal(resLeak.ok, true);
  assert.equal(resLeak.finalState.hasCycle, false);
  assert.deepEqual(resLeak.finalState.listOrder, ['n2', 'n3']);
  assert.ok(resLeak.finalState.orphanNodes.includes('n1'));
  assert.ok(resLeak.finalState.orphanNodes.includes('n4'));
  assert.equal(resLeak.finalState.orphanNodes.length, 2);

  // Fuga en variable local sin parámetros
  const localLeakCode = `procedure leak();
var
  p: lista;
begin
  new(p);
  p^.elem := 42;
end;`;
  const resLocalLeak = simulatePascal(localLeakCode, {});
  assert.equal(resLocalLeak.ok, true);
  assert.deepEqual(resLocalLeak.finalState.orphanNodes, ['n1']);

  // Múltiples listas por valor no generan falsos huérfanos
  const twoListsByValCode = `procedure p(l1, l2: lista);
begin
  l1 := nil;
  l2 := nil;
end;`;
  const resTwoLists = simulatePascal(twoListsByValCode, {
    args: { l1: 'n1', l2: 'n2' },
    heap: {
      n1: { id: 'n1', elem: 10, sig: null },
      n2: { id: 'n2', elem: 20, sig: null }
    }
  });
  assert.equal(resTwoLists.ok, true);
  assert.deepEqual(resTwoLists.finalState.orphanNodes, []);

  // Ciclo en segunda lista
  const secondListCycleCode = `procedure p(var l1, l2: lista);
begin
  l2^.sig := l2;
end;`;
  const resSecondCycle = simulatePascal(secondListCycleCode, {
    args: { l1: 'n1', l2: 'n2' },
    heap: {
      n1: { id: 'n1', elem: 10, sig: null },
      n2: { id: 'n2', elem: 20, sig: null }
    }
  });
  assert.equal(resSecondCycle.ok, true);
  assert.equal(resSecondCycle.finalState.hasCycle, true);
  assert.equal(resSecondCycle.finalState.heap.n2.isCycle, true);

  // Ciclo en subgrafo desconectado / huérfano
  const orphanCycleCode = `procedure p(var l: lista);
begin
  l^.sig := l;
  l := nil;
end;`;
  const resOrphanCycle = simulatePascal(orphanCycleCode, {
    args: { l: 'n1' },
    heap: { n1: { id: 'n1', elem: 10, sig: null } }
  });
  assert.equal(resOrphanCycle.ok, true);
  assert.equal(resOrphanCycle.finalState.hasCycle, true);
  assert.deepEqual(resOrphanCycle.finalState.orphanNodes, ['n1']);
  assert.equal(resOrphanCycle.finalState.heap.n1.isCycle, true);
});

test('AC7: cada paso en steps[] es un snapshot inmutable y aislado de mutaciones posteriores', () => {
  const code = ALGORITHMS[0].pascalCode; // insertarOrdenado
  const initialState = {
    args: { l: 'n1', d: 28 },
    heap: makeSortedListHeap().heap
  };
  const res = simulatePascal(code, initialState);
  assert.equal(res.ok, true);
  assert.ok(res.steps.length > 5);

  const step0 = res.steps[0];
  const lastStep = res.steps.at(-1);

  // Step 0 conserva el estado previo a la inserción
  assert.equal(step0.stepIndex, 0);
  assert.deepEqual(step0.listOrder, ['n1', 'n2', 'n3']);
  assert.equal(step0.heap.n2.sig, 'n3');
  assert.equal(step0.heap.n4, undefined);

  // El último paso tiene el nuevo nodo enlazado sin haber mutado el step 0
  assert.deepEqual(lastStep.listOrder, ['n1', 'n2', 'n4', 'n3']);
  assert.equal(lastStep.heap.n2.sig, 'n4');
  assert.equal(lastStep.heap.n4.elem, 28);
  assert.equal(lastStep.heap.n4.sig, 'n3');

  // Congelamiento profundo en steps[]
  assert.equal(Object.isFrozen(step0), true);
  assert.equal(Object.isFrozen(step0.heap), true);
  assert.equal(Object.isFrozen(step0.heap.n2), true);
  assert.equal(Object.isFrozen(step0.pointers), true);
  assert.equal(Object.isFrozen(step0.listOrder), true);

  assert.throws(() => {
    step0.heap.n2.sig = 'otro';
  }, TypeError);

  // Mutar initialState o finalState no afecta steps[]
  initialState.heap.n1.elem = 9999;
  res.finalState.heap.n1.elem = 8888;
  assert.equal(step0.heap.n1.elem, 10);
  assert.equal(lastStep.heap.n1.elem, 10);
});

test('Algoritmos canónicos CADP: insertarOrdenado en lista vacía, principio y final', () => {
  const code = ALGORITHMS[0].pascalCode;

  // Lista vacía
  const emptyRes = simulatePascal(code, { args: { l: null, d: 15 }, heap: {} });
  assert.equal(emptyRes.ok, true);
  assert.deepEqual(emptyRes.finalState.listOrder, ['n1']);
  assert.equal(emptyRes.finalState.heap.n1.elem, 15);
  assert.equal(emptyRes.finalState.heap.n1.sig, null);
  assert.deepEqual(emptyRes.finalState.orphanNodes, []);

  // Insertar al principio (d = 5 < 10)
  const headRes = simulatePascal(code, { args: { l: 'n1', d: 5 }, heap: makeSortedListHeap().heap });
  assert.equal(headRes.ok, true);
  assert.deepEqual(headRes.finalState.listOrder, ['n4', 'n1', 'n2', 'n3']);
  assert.deepEqual(headRes.finalState.orphanNodes, []);

  // Insertar al final (d = 50 > 40)
  const tailRes = simulatePascal(code, { args: { l: 'n1', d: 50 }, heap: makeSortedListHeap().heap });
  assert.equal(tailRes.ok, true);
  assert.deepEqual(tailRes.finalState.listOrder, ['n1', 'n2', 'n3', 'n4']);
  assert.equal(tailRes.finalState.heap.n3.sig, 'n4');
  assert.equal(tailRes.finalState.heap.n4.sig, null);
});

test('Algoritmos canónicos CADP: eliminarRepetidos libera duplicados sin fugas', () => {
  const code = ALGORITHMS[1].pascalCode;
  const res = simulatePascal(code, {
    args: { l: 'n1' },
    heap: {
      n1: { id: 'n1', elem: 1, sig: 'n2' },
      n2: { id: 'n2', elem: 2, sig: 'n3' },
      n3: { id: 'n3', elem: 2, sig: 'n4' },
      n4: { id: 'n4', elem: 3, sig: null }
    }
  });

  assert.equal(res.ok, true);
  assert.deepEqual(res.finalState.listOrder, ['n1', 'n2', 'n4']);
  assert.equal(res.finalState.heap.n3.freed, true);
  assert.deepEqual(res.finalState.orphanNodes, []);
  assert.equal(res.finalState.variables.cantelim, 1);
});

test('Algoritmos canónicos CADP: corteDeControl produce salida formateada y totales exactos', () => {
  const code = ALGORITHMS[2].pascalCode;
  const res = simulatePascal(code, {
    args: { l: 'n1' },
    heap: {
      n1: { id: 'n1', dato: { codigo: 1, precio: 50 }, sig: 'n2' },
      n2: { id: 'n2', dato: { codigo: 1, precio: 30 }, sig: 'n3' },
      n3: { id: 'n3', dato: { codigo: 2, precio: 120 }, sig: null }
    }
  });

  assert.equal(res.ok, true);
  assert.deepEqual(res.finalState.output, [
    'Categoria 1 Gasto: 80.00',
    'Categoria 2 Gasto: 120.00',
    'Costo Total General: 200.00'
  ]);
  assert.deepEqual(res.finalState.orphanNodes, []);
  assert.deepEqual(res.finalState.listOrder, ['n1', 'n2', 'n3']);
});

test('Algoritmos canónicos CADP: busquedaDicotomica y insertarEnVector', () => {
  // Búsqueda dicotómica: encontrado y no encontrado
  const busqCode = ALGORITHMS[3].pascalCode;
  const foundRes = simulatePascal(busqCode, {
    args: { diml: 7, x: 42 },
    vector: { values: [12, 24, 31, 42, 55, 68, 80], dimF: 7 }
  });
  assert.equal(foundRes.ok, true);
  assert.equal(foundRes.finalState.returnValue, 4);

  const notFoundRes = simulatePascal(busqCode, {
    args: { diml: 7, x: 99 },
    vector: { values: [12, 24, 31, 42, 55, 68, 80], dimF: 7 }
  });
  assert.equal(notFoundRes.ok, true);
  assert.equal(notFoundRes.finalState.returnValue, 0);

  // Inserción con corrimiento (paso de argumentos por posición y mapa normalizado)
  const insVecCode = ALGORITHMS[4].pascalCode;
  const insRes = simulatePascal(insVecCode, {
    args: { diml: 4, dimf: 6, pos: 3, elem: 30 },
    vector: { values: [10, 20, 40, 50, null, null], dimF: 6 }
  });
  assert.equal(insRes.ok, true);
  assert.deepEqual(insRes.finalState.vector, [10, 20, 30, 40, 50, null]);
  assert.equal(insRes.finalState.variables.diml, 5);
  assert.equal(insRes.finalState.variables.exito, true);

  const modStep = insRes.steps.find((s) => s.vector && s.vector.modifiedIndex === 3);
  assert.ok(modStep);
  assert.equal(modStep.vector.dimF, 6);
  assert.equal(Object.isFrozen(modStep.vector.values), true);
});

test('Soporta argumentos posicionales, repeat..until, for..to y operadores aritméticos', () => {
  const code = `function sumaRango(a, b: integer): integer;
var
  i, acum: integer;
begin
  acum := 0;
  for i := a to b do
    acum := acum + i;
  repeat
    acum := acum + 1;
  until (acum >= 12);
  sumaRango := acum - (10 mod 3) + (7 div 2);
end;`;

  const res = simulatePascal(code, { args: [1, 4] });
  assert.equal(res.ok, true);
  // acum = 1+2+3+4 = 10 -> repeat: 11 -> 12 -> 12 - 1 + 3 = 14
  assert.equal(res.finalState.returnValue, 14);
});

test('Condiciones booleanas no inicializadas fallan en tiempo de ejecución en if, while y until', () => {
  const ifCode = `procedure p();
var
  b: boolean;
  x: integer;
begin
  x := 0;
  if b then
    x := 1;
end;`;
  const resIf = simulatePascal(ifCode, {});
  assert.equal(resIf.ok, false);
  assert.equal(resIf.error.type, 'runtime');
  assert.equal(resIf.error.line, 7);

  const whileCode = `procedure p();
var
  b: boolean;
begin
  while b do
    b := false;
end;`;
  const resWhile = simulatePascal(whileCode, {});
  assert.equal(resWhile.ok, false);
  assert.equal(resWhile.error.type, 'runtime');
  assert.equal(resWhile.error.line, 5);

  const repeatCode = `procedure p();
var
  b: boolean;
begin
  repeat
  until b;
end;`;
  const resRepeat = simulatePascal(repeatCode, {});
  assert.equal(resRepeat.ok, false);
  assert.equal(resRepeat.error.type, 'runtime');
  assert.equal(resRepeat.error.line, 6);
});

test('Punteros corruptos con nombres de Object.prototype disparan RTE 204 en desreferencia y dispose', () => {
  const derefProto = `procedure p(l: lista);
var
  x: integer;
begin
  x := l^.elem;
end;`;
  const resDeref = simulatePascal(derefProto, { args: { l: 'toString' }, heap: {} });
  assert.equal(resDeref.ok, false);
  assert.equal(resDeref.error.code, 'RTE 204');

  const disposeProto = `procedure p(l: lista);
begin
  dispose(l);
end;`;
  const resDispose = simulatePascal(disposeProto, { args: { l: 'constructor' }, heap: {} });
  assert.equal(resDispose.ok, false);
  assert.equal(resDispose.error.code, 'RTE 204');
});

test('Registros locales se inicializan campo a campo y p^ := q^ preserva metadatos del nodo destino', () => {
  const localRecCode = `procedure p();
var
  r: dato;
begin
  r.codigo := 1;
  r.precio := 50;
end;`;
  const resRec = simulatePascal(localRecCode, {});
  assert.equal(resRec.ok, true);
  assert.deepEqual(resRec.finalState.variables.r, { codigo: 1, precio: 50 });

  const copyDerefCode = `procedure p(var l: lista);
var
  q: lista;
begin
  new(q);
  q^.elem := 99;
  q^.sig := nil;
  l^ := q^;
end;`;
  const resCopy = simulatePascal(copyDerefCode, {
    args: { l: 'n1' },
    heap: { n1: { id: 'n1', elem: 10, sig: 'n2' }, n2: { id: 'n2', elem: 20, sig: null } }
  });
  assert.equal(resCopy.ok, true);
  assert.equal(resCopy.finalState.heap.n1.id, 'n1');
  assert.equal(resCopy.finalState.heap.n1.isNew, false);
  assert.equal(resCopy.finalState.heap.n1.freed, false);
  assert.equal(resCopy.finalState.heap.n1.elem, 99);
  assert.equal(resCopy.finalState.heap.n1.sig, null);
});

test('Comparaciones (=, <>) y asignaciones con variables no inicializadas reportan basura de memoria', () => {
  const cmpScalarsCode = `procedure p();
var
  a, b: integer;
  iguales: boolean;
begin
  iguales := (a = b);
end;`;
  const resCmpScalars = simulatePascal(cmpScalarsCode, {});
  assert.equal(resCmpScalars.ok, false);
  assert.equal(resCmpScalars.error.type, 'runtime');
  assert.equal(resCmpScalars.error.line, 6);
  assert.match(resCmpScalars.error.message, /no fue inicializada|basura/i);

  const cmpPtrEqNilCode = `procedure p();
var
  act: lista;
begin
  if (act = nil) then
    writeln('nulo');
end;`;
  const resCmpEqNil = simulatePascal(cmpPtrEqNilCode, {});
  assert.equal(resCmpEqNil.ok, false);
  assert.equal(resCmpEqNil.error.type, 'runtime');
  assert.equal(resCmpEqNil.error.line, 5);
  assert.match(resCmpEqNil.error.message, /no fue inicializada|basura/i);

  const cmpPtrNeqNilCode = `procedure p();
var
  act: lista;
begin
  while (act <> nil) do
    act := nil;
end;`;
  const resCmpNeqNil = simulatePascal(cmpPtrNeqNilCode, {});
  assert.equal(resCmpNeqNil.ok, false);
  assert.equal(resCmpNeqNil.error.type, 'runtime');
  assert.equal(resCmpNeqNil.error.line, 5);
  assert.match(resCmpNeqNil.error.message, /no fue inicializada|basura/i);

  const assignUninitCode = `procedure p(l: lista);
var
  ant, act: lista;
begin
  ant := act;
  act := l;
end;`;
  const resAssignUninit = simulatePascal(assignUninitCode, {
    args: { l: 'n1' },
    heap: { n1: { id: 'n1', elem: 1, sig: null } }
  });
  assert.equal(resAssignUninit.ok, false);
  assert.equal(resAssignUninit.error.type, 'runtime');
  assert.equal(resAssignUninit.error.line, 5);
  assert.match(resAssignUninit.error.message, /no fue inicializada|basura/i);
});

test('Retorno string coincidente con ID de heap no se confunde con puntero vivo', () => {
  const fnCode = `function obtenerNombre(): string;
var
  p: lista;
begin
  new(p);
  p^.elem := 10;
  obtenerNombre := 'n1';
end;`;
  const res = simulatePascal(fnCode, {});
  assert.equal(res.ok, true);
  assert.equal(res.finalState.returnValue, 'n1');
  assert.deepEqual(res.finalState.orphanNodes, ['n1']);
});

test('TASK-001 AC1: constantes globales (dimF implícito desde vector e initialState.constants) y prioridad de parámetros', () => {
  const insertarOrdenadoVector = `procedure insertarOrdenadoVector(var v: vector; var dimL: integer; valor: integer; var ok: boolean);
var
  pos, i: integer;
begin
  ok := false;
  if (dimL < dimF) then
  begin
    pos := 1;
    while (pos <= dimL) and (v[pos] < valor) do
      pos := pos + 1;
    for i := dimL downto pos do
      v[i + 1] := v[i];
    v[pos] := valor;
    dimL := dimL + 1;
    ok := true;
  end;
end;`;

  // 1. dimF inferido desde activeVector.dimF
  const resFromVec = simulatePascal(insertarOrdenadoVector, {
    args: { diml: 4, valor: 30, ok: false },
    vector: { values: [10, 20, 40, 50, null, null], dimF: 6 }
  });
  assert.equal(resFromVec.ok, true);
  assert.equal(resFromVec.error, null);
  assert.deepEqual(resFromVec.finalState.vector, [10, 20, 30, 40, 50, null]);
  assert.equal(resFromVec.finalState.variables.diml, 5);
  assert.equal(resFromVec.finalState.variables.ok, true);
  assert.equal(resFromVec.finalState.variables.dimf, 6);

  // 2. dimF inyectado explícitamente desde initialState.constants (con vector lleno)
  const resFromConstants = simulatePascal(insertarOrdenadoVector, {
    constants: { dimF: 4 },
    args: { diml: 4, valor: 30, ok: true },
    vector: { values: [10, 20, 40, 50], dimF: 4 }
  });
  assert.equal(resFromConstants.ok, true);
  assert.equal(resFromConstants.finalState.variables.ok, false);
  assert.equal(resFromConstants.finalState.variables.diml, 4);

  // 3. Escritura sobre constante protegida dispara error en tiempo de ejecución
  const writeConstCode = `procedure p(var v: vector; dimL: integer);
begin
  dimF := 99;
end;`;
  const resWriteConst = simulatePascal(writeConstCode, {
    constants: { dimF: 6, tope: 10 },
    args: { diml: 2 },
    vector: { values: [1, 2, null, null, null, null], dimF: 6 }
  });
  assert.equal(resWriteConst.ok, false);
  assert.equal(resWriteConst.error.type, 'runtime');
  assert.match(resWriteConst.error.message, /constante/i);

  // 4. Parámetro o variable local explícita dimF conserva prioridad y es modificable
  const paramPriorityCode = `procedure p(var v: vector; var dimF: integer);
begin
  dimF := dimF + 1;
end;`;
  const resParamPriority = simulatePascal(paramPriorityCode, {
    constants: { dimF: 100 },
    args: { dimf: 4 },
    vector: { values: [1, 2, 3, 4], dimF: 4 }
  });
  assert.equal(resParamPriority.ok, true);
  assert.equal(resParamPriority.finalState.variables.dimf, 5);

  const localPriorityCode = `procedure p(v: vector);
var
  dimF: integer;
begin
  dimF := 2;
end;`;
  const resLocalPriority = simulatePascal(localPriorityCode, {
    constants: { dimF: 100 },
    vector: { values: [1, 2, 3], dimF: 3 }
  });
  assert.equal(resLocalPriority.ok, true);
  assert.equal(resLocalPriority.finalState.variables.dimf, 2);
});

test('TASK-001 AC2: rastreo de sigAssigned en nodos nuevos vs initialState.heap y reasignación de registros', () => {
  const withoutSigCode = `procedure crearSinSig(var l: lista; d: integer);
var
  nue: lista;
begin
  new(nue);
  nue^.elem := d;
  l := nue;
end;`;
  const resWithoutSig = simulatePascal(withoutSigCode, {
    args: { l: null, d: 15 },
    heap: {}
  });
  assert.equal(resWithoutSig.ok, true);
  assert.deepEqual(resWithoutSig.finalState.listOrder, ['n1']);
  assert.deepEqual(resWithoutSig.finalState.orphanNodes, []);
  assert.equal(resWithoutSig.finalState.heap.n1.sig, null);
  assert.equal(resWithoutSig.finalState.heap.n1.sigAssigned, false);
  const newStep = resWithoutSig.steps.find((s) => s.heap.n1);
  assert.equal(newStep.heap.n1.sigAssigned, false);

  const withSigCode = `procedure crearConSig(var l: lista; d: integer);
var
  nue: lista;
begin
  new(nue);
  nue^.elem := d;
  nue^.sig := nil;
  l := nue;
end;`;
  const resWithSig = simulatePascal(withSigCode, {
    args: { l: 'n1', d: 99 },
    heap: { n1: { id: 'n1', elem: 10, sig: null } }
  });
  assert.equal(resWithSig.ok, true);
  assert.equal(resWithSig.finalState.heap.n1.sigAssigned, true);
  const afterNewStep = resWithSig.steps.find((s) => s.heap.n2 && !s.heap.n2.sigAssigned);
  assert.ok(afterNewStep, 'Tras new(nue), sigAssigned debe iniciar en false');
  assert.equal(resWithSig.finalState.heap.n2.sigAssigned, true);
  assert.deepEqual(resWithSig.finalState.listOrder, ['n2']);
  assert.deepEqual(resWithSig.finalState.orphanNodes, ['n1']);

  // Copia completa de registro preserva/refleja sigAssigned
  const copyRecordCode = `procedure copiarNodo(var l: lista);
var
  q: lista;
begin
  new(q);
  q^.elem := 55;
  q^.sig := nil;
  l^ := q^;
  dispose(q);
end;`;
  const resCopyRec = simulatePascal(copyRecordCode, {
    args: { l: 'n1' },
    heap: { n1: { id: 'n1', elem: 10, sig: 'n2' }, n2: { id: 'n2', elem: 20, sig: null } }
  });
  assert.equal(resCopyRec.ok, true);
  assert.equal(resCopyRec.finalState.heap.n1.elem, 55);
  assert.equal(resCopyRec.finalState.heap.n1.sig, null);
  assert.equal(resCopyRec.finalState.heap.n1.sigAssigned, true);
});

test('TASK-001 AC3: soporta procedure agregarAtras(var l, ult: lista; d: integer) actualizando l y ult', () => {
  const agregarAtrasCode = `procedure agregarAtras(var l, ult: lista; d: integer);
var
  nue: lista;
begin
  new(nue);
  nue^.elem := d;
  nue^.sig := nil;
  if (l = nil) then
    l := nue
  else
    ult^.sig := nue;
  ult := nue;
end;`;

  // Caso lista vacía
  const resEmpty = simulatePascal(agregarAtrasCode, {
    args: { l: null, ult: null, d: 10 },
    heap: {}
  });
  assert.equal(resEmpty.ok, true);
  assert.equal(resEmpty.error, null);
  assert.equal(resEmpty.finalState.variables.l, 'n1');
  assert.equal(resEmpty.finalState.variables.ult, 'n1');
  assert.deepEqual(resEmpty.finalState.listOrder, ['n1']);
  assert.deepEqual(resEmpty.finalState.orphanNodes, []);
  assert.equal(resEmpty.finalState.hasCycle, false);
  assert.equal(resEmpty.finalState.heap.n1.sigAssigned, true);

  // Caso lista no vacía
  const resNonEmpty = simulatePascal(agregarAtrasCode, {
    args: { l: 'n1', ult: 'n2', d: 30 },
    heap: {
      n1: { id: 'n1', elem: 10, sig: 'n2' },
      n2: { id: 'n2', elem: 20, sig: null }
    }
  });
  assert.equal(resNonEmpty.ok, true);
  assert.equal(resNonEmpty.error, null);
  assert.equal(resNonEmpty.finalState.variables.l, 'n1');
  assert.equal(resNonEmpty.finalState.variables.ult, 'n3');
  assert.deepEqual(resNonEmpty.finalState.listOrder, ['n1', 'n2', 'n3']);
  assert.deepEqual(resNonEmpty.finalState.orphanNodes, []);
  assert.equal(resNonEmpty.finalState.hasCycle, false);
  assert.equal(resNonEmpty.finalState.heap.n3.elem, 30);
  assert.equal(resNonEmpty.finalState.heap.n3.sig, null);
  assert.equal(resNonEmpty.finalState.heap.n3.sigAssigned, true);
});

test('TASK-001: soporta for..to dimL - 1 y dispose(act) en eliminación de vector y lista', () => {
  const eliminarPosVector = `procedure eliminarPos(var v: vector; var dimL: integer; pos: integer; var ok: boolean);
var
  i: integer;
begin
  ok := false;
  if (pos >= 1) and (pos <= dimL) then
  begin
    for i := pos to dimL - 1 do
      v[i] := v[i + 1];
    dimL := dimL - 1;
    ok := true;
  end;
end;`;
  const resVecDel = simulatePascal(eliminarPosVector, {
    args: { diml: 4, pos: 2, ok: false },
    vector: { values: [10, 20, 30, 40, null], dimF: 5 }
  });
  assert.equal(resVecDel.ok, true);
  assert.equal(resVecDel.finalState.variables.ok, true);
  assert.equal(resVecDel.finalState.variables.diml, 3);
  assert.deepEqual(resVecDel.finalState.vector.slice(0, 3), [10, 30, 40]);

  const eliminarLista = `procedure eliminarElem(var l: lista; d: integer; var ok: boolean);
var
  act, ant: lista;
begin
  ok := false;
  act := l;
  ant := nil;
  while (act <> nil) and (act^.elem <> d) do
  begin
    ant := act;
    act := act^.sig;
  end;
  if (act <> nil) then
  begin
    if (act = l) then
      l := act^.sig
    else
      ant^.sig := act^.sig;
    dispose(act);
    ok := true;
  end;
end;`;
  const resListDel = simulatePascal(eliminarLista, {
    args: { l: 'n1', d: 25, ok: false },
    heap: makeSortedListHeap().heap
  });
  assert.equal(resListDel.ok, true);
  assert.equal(resListDel.finalState.variables.ok, true);
  assert.deepEqual(resListDel.finalState.listOrder, ['n1', 'n3']);
  assert.equal(resListDel.finalState.heap.n2.freed, true);
  assert.deepEqual(resListDel.finalState.orphanNodes, []);
});
