import test from 'node:test';
import assert from 'node:assert/strict';
import { ALGORITHMS } from '../algorithmsData.js';
import { parsePascal } from '../../engine/pascalParser.js';
import { simulatePascal } from '../../engine/pascalSimulator.js';
import {
  PRACTICE_CHALLENGES,
  getChallengeById,
  evaluateChallenge
} from '../practiceChallenges.js';

test('AC1: exporta PRACTICE_CHALLENGES con los 10 IDs exactos de ALGORITHMS, getChallengeById y evaluateChallenge', () => {
  assert.ok(Array.isArray(PRACTICE_CHALLENGES));
  assert.equal(PRACTICE_CHALLENGES.length, 10);
  assert.equal(typeof getChallengeById, 'function');
  assert.equal(typeof evaluateChallenge, 'function');

  const expectedIds = ALGORITHMS.map((alg) => alg.id);
  const challengeIds = PRACTICE_CHALLENGES.map((ch) => ch.id);
  assert.deepEqual(challengeIds, expectedIds);

  for (const id of expectedIds) {
    const ch = getChallengeById(id);
    assert.ok(ch, `Debe existir el desafío ${id}`);
    assert.equal(ch.id, id);
  }

  assert.equal(getChallengeById('inexistente'), null);
});

test('AC2: cada desafío tiene consigna, starterCode compilable, solutionCode, >=3 hints, mainTest y >=4 edgeTests', () => {
  for (const ch of PRACTICE_CHALLENGES) {
    assert.equal(typeof ch.title, 'string');
    assert.ok(ch.title.length > 0);
    assert.equal(typeof ch.category, 'string');
    assert.ok(ch.category.length > 0);
    assert.ok(['list', 'corte-control', 'vector'].includes(ch.kind));
    assert.equal(typeof ch.prompt, 'string');
    assert.ok(ch.prompt.length >= 30);

    assert.equal(typeof ch.starterCode, 'string');
    assert.doesNotThrow(() => parsePascal(ch.starterCode), `starterCode de ${ch.id} debe parsear`);

    assert.equal(typeof ch.solutionCode, 'string');
    assert.doesNotThrow(() => parsePascal(ch.solutionCode), `solutionCode de ${ch.id} debe parsear`);

    assert.ok(Array.isArray(ch.hints));
    assert.ok(ch.hints.length >= 3, `${ch.id} debe tener al menos 3 pistas`);
    for (const hint of ch.hints) {
      assert.equal(typeof hint, 'string');
      assert.ok(hint.length > 10);
    }

    assert.ok(ch.mainTest && typeof ch.mainTest === 'object');
    assert.equal(typeof ch.mainTest.id, 'string');
    assert.equal(typeof ch.mainTest.name, 'string');

    assert.ok(Array.isArray(ch.edgeTests));
    assert.ok(ch.edgeTests.length >= 4, `${ch.id} debe tener al menos 4 casos borde`);
  }
});

test('AC4: las 10 soluciones canónicas pasan todos sus tests y devuelven resumen celebratorio', () => {
  for (const ch of PRACTICE_CHALLENGES) {
    const result = evaluateChallenge(ch.id, ch.solutionCode);

    assert.equal(result.passed, true, `La solución de ${ch.id} debe pasar: ${result.summary}`);
    assert.equal(result.error, null);
    assert.equal(result.selectedTestId, ch.mainTest.id);
    assert.ok(Array.isArray(result.trace) && result.trace.length > 1);
    assert.ok(Array.isArray(result.primaryTrace) && result.primaryTrace.length === result.trace.length);
    assert.equal(result.testResults.length, 1 + ch.edgeTests.length);

    assert.equal(result.testResults[0].isMain, true);
    for (let i = 0; i < result.testResults.length; i += 1) {
      const tr = result.testResults[i];
      assert.equal(tr.passed, true, `Test ${tr.id} de ${ch.id} debe pasar: ${tr.actualSummary}`);
      assert.equal(tr.error, null);
      assert.equal(tr.isMain, i === 0);
      assert.ok(Array.isArray(tr.trace) && tr.trace.length > 0);
      assert.equal(typeof tr.expectedSummary, 'string');
      assert.equal(typeof tr.actualSummary, 'string');
    }

    assert.equal(typeof result.summary, 'string');
    assert.match(result.summary, /excelente|felicitaciones|superó|aprobado/i);
  }
});

test('AC3: error de sintaxis y desafío inexistente fallan de forma inmediata y estructurada', () => {
  const unknown = evaluateChallenge('no-existe', 'procedure p(); begin end;');
  assert.equal(unknown.passed, false);
  assert.ok(unknown.error);
  assert.deepEqual(unknown.trace, []);
  assert.deepEqual(unknown.testResults, []);

  const syntaxErr = evaluateChallenge(
    'insertar-ordenado',
    `procedure insertarOrdenado(var l: lista; d: dato);
begin
  new(l)
  l^.elem := d;
end;`
  );
  assert.equal(syntaxErr.passed, false);
  assert.deepEqual(syntaxErr.trace, []);
  assert.deepEqual(syntaxErr.primaryTrace, []);
  assert.deepEqual(syntaxErr.testResults, []);
  assert.ok(syntaxErr.error);
  assert.equal(syntaxErr.error.type, 'syntax');
  assert.equal(syntaxErr.error.line, 3);
  assert.match(syntaxErr.summary, /sintaxis/i);
});

test('AC3: detecta error de ejecución (RTE 216) al invertir condición del while en insertar-ordenado', () => {
  const buggyOrderCode = `procedure insertarOrdenado(var l: lista; d: dato);
var
  nue, act, ant: lista;
begin
  new(nue);
  nue^.elem := d;
  act := l;
  ant := l;
  while (act^.elem < d) and (act <> nil) do
  begin
    ant := act;
    act := act^.sig;
  end;
  if (act = l) then
    l := nue
  else
    ant^.sig := nue;
  nue^.sig := act;
end;`;

  const result = evaluateChallenge('insertar-ordenado', buggyOrderCode);
  assert.equal(result.passed, false);
  assert.ok(result.error);
  assert.equal(result.error.type, 'runtime');
  assert.equal(result.error.code, 'RTE 216');

  // En mainTest pasa (porque 28 < 40 corta antes de nil), pero en lista vacía / final falla con RTE 216
  assert.equal(result.testResults[0].passed, true);
  assert.notEqual(result.selectedTestId, 'main');
  assert.ok(result.trace.at(-1).error);
  assert.equal(result.trace.at(-1).error.code, 'RTE 216');
});

test('AC3: detecta fuga de memoria (olvidar dispose) en eliminar-repetidos y adjunta paso de error en traza', () => {
  const leakCode = `procedure eliminarRepetidos(var l: lista; var cantElim: integer);
var
  act, ant: lista;
begin
  cantElim := 0;
  act := l;
  ant := nil;
  while (act <> nil) do
  begin
    if (ant <> nil) and (act^.elem = ant^.elem) then
    begin
      ant^.sig := act^.sig;
      act := act^.sig;
      cantElim := cantElim + 1;
    end
    else
    begin
      ant := act;
      act := act^.sig;
    end;
  end;
end;`;

  const result = evaluateChallenge('eliminar-repetidos', leakCode);
  assert.equal(result.passed, false);
  assert.ok(result.error);
  assert.equal(result.error.type, 'memory_leak');
  assert.match(result.error.message, /fuga|dispose|huérfano/i);
  assert.equal(result.testResults[0].passed, false);
  assert.equal(result.testResults[0].error.type, 'memory_leak');
  assert.ok(result.trace.at(-1).error);
  assert.equal(result.trace.at(-1).error.type, 'memory_leak');
});

test('AC3: detecta ciclos en listas enlazadas', () => {
  const cycleCode = `procedure insertarOrdenado(var l: lista; d: dato);
var
  nue, act, ant: lista;
begin
  new(nue);
  nue^.elem := d;
  act := l;
  ant := l;
  while (act <> nil) and (act^.elem < d) do
  begin
    ant := act;
    act := act^.sig;
  end;
  if (act = l) then
    l := nue
  else
    ant^.sig := nue;
  nue^.sig := l;
end;`;

  const result = evaluateChallenge('insertar-ordenado', cycleCode);
  assert.equal(result.passed, false);
  assert.ok(result.error);
  assert.equal(result.error.type, 'memory_cycle');
  assert.ok(result.trace.at(-1).error);
  assert.equal(result.trace.at(-1).error.type, 'memory_cycle');
});

test('AC3: cuando mainTest pasa pero un caso borde falla, selecciona la traza del primer caso borde fallido', () => {
  // No contempla inserción al principio ni lista vacía (asume ant <> nil)
  const missingHeadCaseCode = `procedure insertarOrdenado(var l: lista; d: dato);
var
  nue, act, ant: lista;
begin
  new(nue);
  nue^.elem := d;
  act := l;
  ant := l;
  while (act <> nil) and (act^.elem < d) do
  begin
    ant := act;
    act := act^.sig;
  end;
  ant^.sig := nue;
  nue^.sig := act;
end;`;

  const result = evaluateChallenge('insertar-ordenado', missingHeadCaseCode);
  assert.equal(result.passed, false);
  assert.equal(result.testResults[0].passed, true);
  assert.notEqual(result.selectedTestId, result.testResults[0].id);
  assert.ok(result.primaryTrace.length > 0);
  assert.equal(result.primaryTrace.at(-1).error, null);
  assert.ok(result.trace.at(-1).error);
  assert.notDeepEqual(result.trace, result.primaryTrace);

  // En insertarEnVector: olvida validar dimL < dimF y pos >= 1
  const missingBoundsCode = `procedure insertarEnVector(var v: vector; var dimL: integer; dimF: integer; pos: integer; elem: integer; var exito: boolean);
var
  i: integer;
begin
  for i := dimL downto pos do
    v[i + 1] := v[i];
  v[pos] := elem;
  dimL := dimL + 1;
  exito := true;
end;`;
  const vecRes = evaluateChallenge('vector-insertar-corrimiento', missingBoundsCode);
  assert.equal(vecRes.passed, false);
  assert.equal(vecRes.testResults[0].passed, true);
  assert.notEqual(vecRes.selectedTestId, vecRes.testResults[0].id);
  assert.ok(vecRes.trace.at(-1).error);
});

test('AC3: corte-de-control tolera variaciones menores en writeln pero detecta lógica incorrecta', () => {
  const customFormatCorte = `procedure corteDeControl(l: lista);
var
  cat: integer;
  sub, tot: real;
begin
  tot := 0;
  while (l <> nil) do
  begin
    cat := l^.dato.codigo;
    sub := 0;
    while (l <> nil) and (l^.dato.codigo = cat) do
    begin
      sub := sub + l^.dato.precio;
      l := l^.sig;
    end;
    writeln('Cat ', cat, ' -> $', sub);
    tot := tot + sub;
  end;
  writeln('Total: $', tot);
end;`;

  const okRes = evaluateChallenge('corte-de-control', customFormatCorte);
  assert.equal(okRes.passed, true, okRes.summary);

  const missingTotalCode = `procedure corteDeControl(l: lista);
var
  cat: integer;
  sub: real;
begin
  while (l <> nil) do
  begin
    cat := l^.dato.codigo;
    sub := 0;
    while (l <> nil) and (l^.dato.codigo = cat) do
    begin
      sub := sub + l^.dato.precio;
      l := l^.sig;
    end;
    writeln('Cat ', cat, ': ', sub);
  end;
end;`;

  const failRes = evaluateChallenge('corte-de-control', missingTotalCode);
  assert.equal(failRes.passed, false);
  assert.equal(failRes.error.type, 'assertion');
});

test('AC3: corte-de-control rechaza writeln dentro del while interno, totales duplicados y recorrido de un solo bucle', () => {
  const innerWritelnCorte = `procedure corteDeControl(l: lista);
var
  actualCategoria: integer;
  totalCategoria, totalGeneral: real;
begin
  totalGeneral := 0;
  while (l <> nil) do
  begin
    actualCategoria := l^.dato.codigo;
    totalCategoria := 0;
    while (l <> nil) and (l^.dato.codigo = actualCategoria) do
    begin
      totalCategoria := totalCategoria + l^.dato.precio;
      writeln('Cat ', actualCategoria, ' Gasto: ', totalCategoria:2:2);
      l := l^.sig;
    end;
    totalGeneral := totalGeneral + totalCategoria;
  end;
  writeln('Costo Total General: ', totalGeneral:2:2);
end;`;

  const innerRes = evaluateChallenge('corte-de-control', innerWritelnCorte);
  assert.equal(innerRes.passed, false);
  assert.equal(innerRes.error.type, 'assertion');

  const singleLoopCode = `procedure corteDeControl(l: lista);
var
  total: real;
begin
  total := 0;
  while (l <> nil) do
  begin
    total := total + l^.dato.precio;
    writeln(l^.dato.precio, ' ', total);
    l := l^.sig;
  end;
  writeln('Total: ', total);
end;`;

  const singleRes = evaluateChallenge('corte-de-control', singleLoopCode);
  assert.equal(singleRes.passed, false);
  assert.equal(singleRes.error.type, 'assertion');

  const extraTotalInOuterCode = `procedure corteDeControl(l: lista);
var
  actualCategoria: integer;
  totalCategoria, totalGeneral: real;
begin
  totalGeneral := 0;
  while (l <> nil) do
  begin
    actualCategoria := l^.dato.codigo;
    totalCategoria := 0;
    while (l <> nil) and (l^.dato.codigo = actualCategoria) do
    begin
      totalCategoria := totalCategoria + l^.dato.precio;
      l := l^.sig;
    end;
    totalGeneral := totalGeneral + totalCategoria;
    writeln('Cat ', actualCategoria, ': ', totalCategoria);
    writeln('Total parcial: ', totalGeneral);
  end;
  writeln('Total: ', totalGeneral);
end;`;

  const extraRes = evaluateChallenge('corte-de-control', extraTotalInOuterCode);
  assert.equal(extraRes.passed, false);
  assert.equal(extraRes.error.type, 'assertion');
});

test('AC3: rechaza parámetros de salida sin var o declarados como variables locales', () => {
  const noVarCantElim = `procedure eliminarRepetidos(var l: lista; cantElim: integer);
var
  act, ant, aux: lista;
begin
  cantElim := 0;
  act := l;
  ant := nil;
  while (act <> nil) do
  begin
    if (ant <> nil) and (act^.elem = ant^.elem) then
    begin
      aux := act;
      ant^.sig := act^.sig;
      act := act^.sig;
      dispose(aux);
      cantElim := cantElim + 1;
    end
    else
    begin
      ant := act;
      act := act^.sig;
    end;
  end;
end;`;

  const resNoVarCant = evaluateChallenge('eliminar-repetidos', noVarCantElim);
  assert.equal(resNoVarCant.passed, false);
  assert.equal(resNoVarCant.error.type, 'assertion');
  assert.match(resNoVarCant.error.message, /var/i);

  const localCantElim = `procedure eliminarRepetidos(var l: lista);
var
  act, ant, aux: lista;
  cantElim: integer;
begin
  cantElim := 0;
  act := l;
  ant := nil;
  while (act <> nil) do
  begin
    if (ant <> nil) and (act^.elem = ant^.elem) then
    begin
      aux := act;
      ant^.sig := act^.sig;
      act := act^.sig;
      dispose(aux);
      cantElim := cantElim + 1;
    end
    else
    begin
      ant := act;
      act := act^.sig;
    end;
  end;
end;`;

  const resLocalCant = evaluateChallenge('eliminar-repetidos', localCantElim);
  assert.equal(resLocalCant.passed, false);
  assert.equal(resLocalCant.error.type, 'assertion');
  assert.match(resLocalCant.error.message, /cantElim/i);

  const noVarVectorOut = `procedure insertarEnVector(var v: vector; dimL: integer; dimF: integer; pos: integer; elem: integer; exito: boolean);
var
  i: integer;
begin
  exito := false;
  if (dimL < dimF) and (pos >= 1) and (pos <= dimL + 1) then
  begin
    for i := dimL downto pos do
      v[i + 1] := v[i];
    v[pos] := elem;
    dimL := dimL + 1;
    exito := true;
  end;
end;`;

  const resNoVarVec = evaluateChallenge('vector-insertar-corrimiento', noVarVectorOut);
  assert.equal(resNoVarVec.passed, false);
  assert.equal(resNoVarVec.error.type, 'assertion');
  assert.match(resNoVarVec.error.message, /var/i);

  const noVarExitoOnly = `procedure insertarEnVector(var v: vector; var dimL: integer; dimF: integer; pos: integer; elem: integer; exito: boolean);
var
  i: integer;
begin
  exito := false;
  if (dimL < dimF) and (pos >= 1) and (pos <= dimL + 1) then
  begin
    for i := dimL downto pos do
      v[i + 1] := v[i];
    v[pos] := elem;
    dimL := dimL + 1;
    exito := true;
  end;
end;`;

  const resNoVarExito = evaluateChallenge('vector-insertar-corrimiento', noVarExitoOnly);
  assert.equal(resNoVarExito.passed, false);
  assert.equal(resNoVarExito.error.type, 'assertion');
  assert.match(resNoVarExito.error.message, /exito/i);
});

test('AC3: el snapshot final de error refleja el finalState real (isOrphan, listOrder y vector revertido)', () => {
  const leakWithAuxCode = `procedure eliminarRepetidos(var l: lista; var cantElim: integer);
var
  act, ant, aux: lista;
begin
  cantElim := 0;
  act := l;
  ant := nil;
  while (act <> nil) do
  begin
    if (ant <> nil) and (act^.elem = ant^.elem) then
    begin
      aux := act;
      ant^.sig := act^.sig;
      act := act^.sig;
      cantElim := cantElim + 1;
    end
    else
    begin
      ant := act;
      act := act^.sig;
    end;
  end;
end;`;

  const leakRes = evaluateChallenge('eliminar-repetidos', leakWithAuxCode);
  assert.equal(leakRes.passed, false);
  assert.equal(leakRes.error.type, 'memory_leak');
  assert.ok(leakRes.error.orphanNodes.length > 0);
  const lastLeakStep = leakRes.trace.at(-1);
  assert.equal(lastLeakStep.error.type, 'memory_leak');
  for (const orphanId of leakRes.error.orphanNodes) {
    assert.equal(lastLeakStep.heap[orphanId].isOrphan, true);
  }

  const noVarListCode = `procedure insertarOrdenado(l: lista; d: dato);
var
  nue, act, ant: lista;
begin
  new(nue);
  nue^.elem := d;
  act := l;
  ant := l;
  while (act <> nil) and (act^.elem < d) do
  begin
    ant := act;
    act := act^.sig;
  end;
  if (act = l) then
    l := nue
  else
    ant^.sig := nue;
  nue^.sig := act;
end;`;

  const noVarListRes = evaluateChallenge('insertar-ordenado', noVarListCode);
  assert.equal(noVarListRes.passed, false);
  assert.equal(noVarListRes.error.type, 'memory_leak');
  assert.deepEqual(noVarListRes.trace.at(-1).listOrder, []);
  assert.equal(noVarListRes.trace.at(-1).heap.n1.isOrphan, true);

  const noVarVecRefCode = `procedure insertarEnVector(v: vector; var dimL: integer; dimF: integer; pos: integer; elem: integer; var exito: boolean);
var
  i: integer;
begin
  exito := false;
  if (dimL < dimF) and (pos >= 1) and (pos <= dimL + 1) then
  begin
    for i := dimL downto pos do
      v[i + 1] := v[i];
    v[pos] := elem;
    dimL := dimL + 1;
    exito := true;
  end;
end;`;

  const noVarVecRes = evaluateChallenge('vector-insertar-corrimiento', noVarVecRefCode);
  assert.equal(noVarVecRes.passed, false);
  assert.equal(noVarVecRes.error.type, 'assertion');
  assert.deepEqual(noVarVecRes.trace.at(-1).vector.values, [10, 20, 40, 50, null, null]);
});

test('AC3 (TASK-004): detecta trampas clásicas en agregar-adelante y agregar-atras', () => {
  // 1. Ciclo en agregarAdelante (l := nue; nue^.sig := l)
  const cycleAdelanteCode = `procedure agregarAdelante(var l: lista; d: integer);
var
  nue: lista;
begin
  new(nue);
  nue^.elem := d;
  l := nue;
  nue^.sig := l;
end;`;
  const cycleAdelanteRes = evaluateChallenge('agregar-adelante', cycleAdelanteCode);
  assert.equal(cycleAdelanteRes.passed, false);
  assert.equal(cycleAdelanteRes.error.type, 'memory_cycle');

  // 2. agregarAdelante sin var l
  const noVarAdelanteCode = `procedure agregarAdelante(l: lista; d: integer);
var
  nue: lista;
begin
  new(nue);
  nue^.elem := d;
  nue^.sig := l;
  l := nue;
end;`;
  const noVarAdelanteRes = evaluateChallenge('agregar-adelante', noVarAdelanteCode);
  assert.equal(noVarAdelanteRes.passed, false);

  // 3. agregarAtras sin if (l = nil) -> RTE 216 en lista vacía
  const missingEmptyAtrasCode = `procedure agregarAtras(var l, ult: lista; d: integer);
var
  nue: lista;
begin
  new(nue);
  nue^.elem := d;
  nue^.sig := nil;
  ult^.sig := nue;
  ult := nue;
end;`;
  const missingEmptyAtrasRes = evaluateChallenge('agregar-atras', missingEmptyAtrasCode);
  assert.equal(missingEmptyAtrasRes.passed, false);
  assert.equal(missingEmptyAtrasRes.error.type, 'runtime');
  assert.equal(missingEmptyAtrasRes.error.code, 'RTE 216');

  // 4. agregarAtras olvidando nue^.sig := nil
  const missingSigNilAtrasCode = `procedure agregarAtras(var l, ult: lista; d: integer);
var
  nue: lista;
begin
  new(nue);
  nue^.elem := d;
  if (l = nil) then
    l := nue
  else
    ult^.sig := nue;
  ult := nue;
end;`;
  const missingSigNilAtrasRes = evaluateChallenge('agregar-atras', missingSigNilAtrasCode);
  assert.equal(missingSigNilAtrasRes.passed, false);
  assert.equal(missingSigNilAtrasRes.error.type, 'assertion');
  assert.match(missingSigNilAtrasRes.error.message, /nue\^\.sig\s*:=\s*nil/i);

  // 5. agregarAtras olvidando ult := nue
  const missingUltUpdateCode = `procedure agregarAtras(var l, ult: lista; d: integer);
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
end;`;
  const missingUltUpdateRes = evaluateChallenge('agregar-atras', missingUltUpdateCode);
  assert.equal(missingUltUpdateRes.passed, false);
  assert.equal(missingUltUpdateRes.error.type, 'assertion');
  assert.match(missingUltUpdateRes.error.message, /ult/i);

  // 6. agregarAtras sin var ult
  const noVarUltCode = `procedure agregarAtras(var l: lista; ult: lista; d: integer);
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
  const noVarUltRes = evaluateChallenge('agregar-atras', noVarUltCode);
  assert.equal(noVarUltRes.passed, false);
  assert.equal(noVarUltRes.error.type, 'assertion');
  assert.match(noVarUltRes.error.message, /var/i);
});

test('AC3 (TASK-004): detecta trampas clásicas en eliminar-uno-lista, vector-insertar-ordenado y vector-eliminar-posicion', () => {
  // 1. eliminarUno: condición invertida -> RTE 216
  const invertedWhileDeleteCode = `procedure eliminarUno(var l: lista; valor: integer);
var
  act, ant: lista;
begin
  act := l;
  ant := nil;
  while (act^.elem <> valor) and (act <> nil) do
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
  end;
end;`;
  const invertedWhileDeleteRes = evaluateChallenge('eliminar-uno-lista', invertedWhileDeleteCode);
  assert.equal(invertedWhileDeleteRes.passed, false);
  assert.equal(invertedWhileDeleteRes.error.type, 'runtime');
  assert.equal(invertedWhileDeleteRes.error.code, 'RTE 216');

  // 2. eliminarUno: olvidar if (act = l) -> falla al eliminar el primero (edge-head y edge-single)
  const missingHeadDeleteCode = `procedure eliminarUno(var l: lista; valor: integer);
var
  act, ant: lista;
begin
  act := l;
  ant := nil;
  while (act <> nil) and (act^.elem <> valor) do
  begin
    ant := act;
    act := act^.sig;
  end;
  if (act <> nil) then
  begin
    ant^.sig := act^.sig;
    dispose(act);
  end;
end;`;
  const missingHeadDeleteRes = evaluateChallenge('eliminar-uno-lista', missingHeadDeleteCode);
  assert.equal(missingHeadDeleteRes.passed, false);
  assert.equal(missingHeadDeleteRes.error.type, 'runtime');
  assert.equal(missingHeadDeleteRes.error.code, 'RTE 216');
  assert.equal(missingHeadDeleteRes.testResults.find((t) => t.id === 'edge-head')?.passed, false);
  assert.equal(missingHeadDeleteRes.testResults.find((t) => t.id === 'edge-single')?.passed, false);

  // 3. eliminarUno: olvidar dispose(act) -> memory_leak
  const leakDeleteCode = `procedure eliminarUno(var l: lista; valor: integer);
var
  act, ant: lista;
begin
  act := l;
  ant := nil;
  while (act <> nil) and (act^.elem <> valor) do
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
  end;
end;`;
  const leakDeleteRes = evaluateChallenge('eliminar-uno-lista', leakDeleteCode);
  assert.equal(leakDeleteRes.passed, false);
  assert.equal(leakDeleteRes.error.type, 'memory_leak');

  // 4. insertarOrdenadoVector: omitir dimL < dimF -> RANGE_CHECK_ERROR en vector lleno
  const missingDimFCheckCode = `procedure insertarOrdenadoVector(var v: vector; var dimL: integer; valor: integer; var ok: boolean);
var
  pos, i: integer;
begin
  ok := false;
  pos := 1;
  while (pos <= dimL) and (v[pos] < valor) do
    pos := pos + 1;
  for i := dimL downto pos do
    v[i + 1] := v[i];
  v[pos] := valor;
  dimL := dimL + 1;
  ok := true;
end;`;
  const missingDimFRes = evaluateChallenge('vector-insertar-ordenado', missingDimFCheckCode);
  assert.equal(missingDimFRes.passed, false);
  assert.equal(missingDimFRes.error.type, 'runtime');
  assert.equal(missingDimFRes.error.code, 'RANGE_CHECK_ERROR');

  // 5. insertarOrdenadoVector: invertir condición del while (v[pos] < valor) and (pos <= dimL) cuando valor es mayor a todos
  const invertedWhileVectorCode = `procedure insertarOrdenadoVector(var v: vector; var dimL: integer; valor: integer; var ok: boolean);
var
  pos, i: integer;
begin
  ok := false;
  pos := 1;
  while (v[pos] < valor) and (pos <= dimL) do
    pos := pos + 1;
  for i := dimL downto pos do
    v[i + 1] := v[i];
  v[pos] := valor;
  dimL := dimL + 1;
  ok := true;
end;`;
  const invertedWhileVectorSim = simulatePascal(invertedWhileVectorCode, {
    vector: { values: [10, 20, 30, 40], dimF: 4, dimL: 4 },
    dimL: 4,
    args: { valor: 60 },
    ok: false
  });
  assert.equal(invertedWhileVectorSim.ok, false);
  assert.equal(invertedWhileVectorSim.error?.type, 'runtime');
  assert.equal(invertedWhileVectorSim.error?.code, 'RANGE_CHECK_ERROR');
  assert.equal(invertedWhileVectorSim.error?.line, 7);

  // 6. insertarOrdenadoVector: usar for to en lugar de downto
  const forToInsertOrdCode = `procedure insertarOrdenadoVector(var v: vector; var dimL: integer; valor: integer; var ok: boolean);
var
  pos, i: integer;
begin
  ok := false;
  if (dimL < dimF) then
  begin
    pos := 1;
    while (pos <= dimL) and (v[pos] < valor) do
      pos := pos + 1;
    for i := pos to dimL do
      v[i + 1] := v[i];
    v[pos] := valor;
    dimL := dimL + 1;
    ok := true;
  end;
end;`;
  const forToInsertOrdRes = evaluateChallenge('vector-insertar-ordenado', forToInsertOrdCode);
  assert.equal(forToInsertOrdRes.passed, false);
  assert.equal(forToInsertOrdRes.error.type, 'assertion');

  // 7. eliminarEnVector: for i := pos to dimL -> RANGE_CHECK_ERROR en vector lleno
  const offByOneDeleteVecCode = `procedure eliminarEnVector(var v: vector; var dimL: integer; pos: integer; var ok: boolean);
var
  i: integer;
begin
  ok := false;
  if (pos >= 1) and (pos <= dimL) then
  begin
    for i := pos to dimL do
      v[i] := v[i + 1];
    dimL := dimL - 1;
    ok := true;
  end;
end;`;
  const offByOneDeleteRes = evaluateChallenge('vector-eliminar-posicion', offByOneDeleteVecCode);
  assert.equal(offByOneDeleteRes.passed, false);
  assert.equal(offByOneDeleteRes.error.type, 'runtime');
  assert.equal(offByOneDeleteRes.error.code, 'RANGE_CHECK_ERROR');

  // 8. eliminarEnVector: falta validación de pos (falla en pos = 0 y pos > dimL)
  const noPosCheckDeleteVecCode = `procedure eliminarEnVector(var v: vector; var dimL: integer; pos: integer; var ok: boolean);
var
  i: integer;
begin
  for i := pos to dimL - 1 do
    v[i] := v[i + 1];
  dimL := dimL - 1;
  ok := true;
end;`;
  const noPosCheckDeleteRes = evaluateChallenge('vector-eliminar-posicion', noPosCheckDeleteVecCode);
  assert.equal(noPosCheckDeleteRes.passed, false);
  const posZeroCase = noPosCheckDeleteRes.testResults.find((t) => t.id === 'edge-pos-zero');
  const posOutCase = noPosCheckDeleteRes.testResults.find((t) => t.id === 'edge-pos-out');
  assert.equal(posZeroCase?.passed, false);
  assert.equal(posZeroCase?.error?.code, 'RANGE_CHECK_ERROR');
  assert.equal(posOutCase?.passed, false);
});

test('TASK-005 AC1/AC2/AC3: prompts estilo examen sin spoilers, starterCode limpio y solutionCode/hints intactos', () => {
  const expectedSignaturesAndContracts = {
    'insertar-ordenado': {
      signature: 'procedure insertarOrdenado(var l: lista; d: dato);',
      varsBlock: 'nue, act, ant: lista;',
      internalVars: ['nue', 'act', 'ant'],
      requiredPatterns: [/\.elem/, /\.sig/]
    },
    'eliminar-repetidos': {
      signature: 'procedure eliminarRepetidos(var l: lista; var cantElim: integer);',
      varsBlock: 'act, ant, aux: lista;',
      internalVars: ['act', 'ant', 'aux'],
      requiredPatterns: [/\.elem/, /\.sig/, /\bcantElim\b/]
    },
    'corte-de-control': {
      signature: 'procedure corteDeControl(l: lista);',
      varsBlock: 'actualCategoria: integer;\n  totalCategoria, totalGeneral: real;',
      internalVars: ['actualCategoria', 'totalCategoria', 'totalGeneral'],
      requiredPatterns: [/\.dato\.codigo/, /\.dato\.precio/, /\.sig/, /\bwriteln\b/]
    },
    'busqueda-dicotomica': {
      signature: 'function busquedaDicotomica(v: vector; dimL: integer; x: integer): integer;',
      varsBlock: 'pri, ult, medio: integer;\n  encontre: boolean;',
      internalVars: ['pri', 'ult', 'medio', 'encontre'],
      requiredPatterns: [/1\.\.dimL/, /\bdimL\b/]
    },
    'vector-insertar-corrimiento': {
      signature:
        'procedure insertarEnVector(var v: vector; var dimL: integer; dimF: integer; pos: integer; elem: integer; var exito: boolean);',
      varsBlock: 'i: integer;',
      internalVars: ['i'],
      requiredPatterns: [/\bdimL\b/, /\bdimF\b/, /\bpos\b/, /\belem\b/, /\bexito\b/, /\btrue\b/, /\bfalse\b/]
    },
    'agregar-adelante': {
      signature: 'procedure agregarAdelante(var l: lista; d: integer);',
      varsBlock: 'nue: lista;',
      internalVars: ['nue'],
      requiredPatterns: [/\.elem/, /\.sig/]
    },
    'agregar-atras': {
      signature: 'procedure agregarAtras(var l, ult: lista; d: integer);',
      varsBlock: 'nue: lista;',
      internalVars: ['nue'],
      requiredPatterns: [/\.elem/, /\.sig/, /\bult\b/]
    },
    'eliminar-uno-lista': {
      signature: 'procedure eliminarUno(var l: lista; valor: integer);',
      varsBlock: 'act, ant: lista;',
      internalVars: ['act', 'ant'],
      requiredPatterns: [/\.elem/, /\.sig/, /\bvalor\b/]
    },
    'vector-insertar-ordenado': {
      signature: 'procedure insertarOrdenadoVector(var v: vector; var dimL: integer; valor: integer; var ok: boolean);',
      varsBlock: 'pos, i: integer;',
      internalVars: ['pos', 'i'],
      requiredPatterns: [/\bdimF\b/, /\bdimL\b/, /1\.\.dimL/, /\bok\b/, /\btrue\b/, /\bfalse\b/]
    },
    'vector-eliminar-posicion': {
      signature: 'procedure eliminarEnVector(var v: vector; var dimL: integer; pos: integer; var ok: boolean);',
      varsBlock: 'i: integer;',
      internalVars: ['i'],
      requiredPatterns: [/\bdimL\b/, /\bpos\b/, /\bok\b/, /\btrue\b/, /\bfalse\b/]
    }
  };

  const spoilerPatterns = [
    /\bdownto\b/i,
    /\bdispose\b/i,
    /\bnew\s*\(/i,
    /nue\^\.sig/i,
    /\bRTE\b/i,
    /\bwhile\b/i,
    /\bfor\b/i,
    /act\s*=\s*l/i,
    /cortocircuito/i,
    /nodos?\s+huérfanos?/i,
    /dimL\s*<\s*dimF/i,
    /1\s*<=\s*pos\s*<=\s*dimL/i,
    /:=/,
    /RANGE_CHECK_ERROR/i
  ];

  assert.equal(PRACTICE_CHALLENGES.length, 10);

  for (const ch of PRACTICE_CHALLENGES) {
    const spec = expectedSignaturesAndContracts[ch.id];
    assert.ok(spec, `Falta especificación para ${ch.id}`);

    // AC1: sin spoilers en prompt ni en starterCode
    for (const pattern of spoilerPatterns) {
      assert.doesNotMatch(ch.prompt, pattern, `prompt de ${ch.id} no debe contener spoiler ${pattern}`);
      assert.doesNotMatch(ch.starterCode, pattern, `starterCode de ${ch.id} no debe contener spoiler ${pattern}`);
    }
    for (const internalVar of spec.internalVars) {
      const varRegex = new RegExp(`\\b${internalVar}\\b`);
      assert.doesNotMatch(
        ch.prompt,
        varRegex,
        `prompt de ${ch.id} no debe mencionar la variable interna '${internalVar}'`
      );
    }

    // AC2: starterCode mantiene firma y var intactos, con exactamente { Escribí tu solución aquí }
    const expectedStarter = `${spec.signature}\nvar\n  ${spec.varsBlock}\nbegin\n  { Escribí tu solución aquí }\nend;`;
    assert.equal(ch.starterCode, expectedStarter, `starterCode de ${ch.id} debe estar limpio y mantener firma/var`);

    // AC3: prompt conserva firma exacta y contrato de datos; hints y solutionCode intactos
    assert.ok(ch.prompt.includes(spec.signature), `prompt de ${ch.id} debe incluir firma exacta`);
    for (const reqPattern of spec.requiredPatterns) {
      assert.match(ch.prompt, reqPattern, `prompt de ${ch.id} debe especificar ${reqPattern}`);
    }
    assert.ok(Array.isArray(ch.hints) && ch.hints.length >= 3);
    const canonical = ALGORITHMS.find((alg) => alg.id === ch.id);
    assert.equal(ch.solutionCode, canonical.pascalCode);
  }
});
