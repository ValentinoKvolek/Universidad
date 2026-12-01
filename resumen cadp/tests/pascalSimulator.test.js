import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRACTICE_CHALLENGES,
  getChallengeById,
  evaluateChallenge
} from '../src/data/practiceChallenges.js';

const EXPECTED_CHALLENGE_IDS = [
  'insertar-ordenado',
  'eliminar-repetidos',
  'corte-de-control',
  'busqueda-dicotomica',
  'vector-insertar-corrimiento'
];

test('Soluciones canónicas: los 5 desafíos pasan todos sus casos de prueba con trace.length > 1 y sin errores', () => {
  assert.deepEqual(
    PRACTICE_CHALLENGES.map((challenge) => challenge.id),
    EXPECTED_CHALLENGE_IDS
  );

  for (const id of EXPECTED_CHALLENGE_IDS) {
    const challenge = getChallengeById(id);
    assert.ok(challenge, `Debe existir el desafío '${id}'`);

    const result = evaluateChallenge(challenge.id, challenge.solutionCode);
    assert.equal(result.passed, true, `La solución canónica de '${id}' debe aprobar: ${result.summary}`);
    assert.equal(result.error, null, `La solución canónica de '${id}' no debe tener error`);
    assert.ok(Array.isArray(result.trace) && result.trace.length > 1, `La traza de '${id}' debe tener más de 1 paso`);
    assert.ok(result.testResults.length >= 4, `'${id}' debe ejecutar el caso principal y los casos borde`);

    for (const tr of result.testResults) {
      assert.equal(tr.passed, true, `El caso '${tr.id}' de '${id}' debe aprobar: ${tr.actualSummary}`);
      assert.equal(tr.error, null);
      assert.ok(Array.isArray(tr.trace) && tr.trace.length > 1);
    }
  }
});

test('Error clásico (insertar-ordenado): condición invertida (act^.elem < d) and (act <> nil) produce RTE 216 / acceso a nil', () => {
  const code = `procedure insertarOrdenado(var l: lista; d: dato);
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

  const result = evaluateChallenge('insertar-ordenado', code);
  assert.equal(result.passed, false);
  assert.ok(result.error);
  assert.equal(result.error.type, 'runtime');
  assert.equal(result.error.code, 'RTE 216');
  assert.match(result.error.message, /nil|216/i);

  const tailCase = result.testResults.find((tr) => tr.id === 'edge-tail');
  assert.ok(tailCase, 'Debe existir el caso borde de inserción al final');
  assert.equal(tailCase.passed, false);
  assert.equal(tailCase.error?.code, 'RTE 216');

  const errorStep = tailCase.trace.find((step) => step.error !== null);
  assert.ok(errorStep, 'La traza del caso fallido debe contener un paso marcado con error');
  assert.equal(errorStep.error.code, 'RTE 216');
});

test('Error clásico (insertar-ordenado): olvidar act := act^.sig dispara bucle infinito (infinite_loop)', () => {
  const code = `procedure insertarOrdenado(var l: lista; d: dato);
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
  end;
  if (act = l) then
    l := nue
  else
    ant^.sig := nue;
  nue^.sig := act;
end;`;

  const result = evaluateChallenge('insertar-ordenado', code);
  assert.equal(result.passed, false);
  assert.ok(result.error);
  assert.equal(result.error.type, 'infinite_loop');
  assert.match(result.error.message, /bucle infinito|límite/i);

  const errorStep = result.trace.find((step) => step.error !== null);
  assert.ok(errorStep, 'La traza debe tener un paso marcado con error de bucle infinito');
  assert.equal(errorStep.error.type, 'infinite_loop');
});

test('Error clásico (insertar-ordenado): olvidar if (act = l) then l := nue falla en lista vacía e inserción al principio', () => {
  const code = `procedure insertarOrdenado(var l: lista; d: dato);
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

  const result = evaluateChallenge('insertar-ordenado', code);
  assert.equal(result.passed, false);
  assert.ok(result.error);

  const emptyCase = result.testResults.find((tr) => tr.id === 'edge-empty');
  const headCase = result.testResults.find((tr) => tr.id === 'edge-head');
  assert.ok(emptyCase && headCase);
  assert.equal(emptyCase.passed, false, 'Debe fallar en lista vacía al desreferenciar ant = nil');
  assert.ok(emptyCase.error);
  assert.equal(emptyCase.error.code, 'RTE 216');
  assert.equal(headCase.passed, false, 'Debe fallar al insertar al principio sin actualizar l');
  assert.ok(headCase.error);
});

test('Error clásico (eliminar-repetidos): olvidar dispose(aux) falla por fuga de memoria / nodos huérfanos', () => {
  const code = `procedure eliminarRepetidos(var l: lista; var cantElim: integer);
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

  const result = evaluateChallenge('eliminar-repetidos', code);
  assert.equal(result.passed, false);
  assert.ok(result.error);
  assert.equal(result.error.type, 'memory_leak');
  assert.equal(result.error.code, 'MEMORY_LEAK');
  assert.ok(Array.isArray(result.error.orphanNodes) && result.error.orphanNodes.length > 0);
  assert.match(result.error.message, /fuga|huérfano|dispose/i);

  const errorStep = result.trace.find((step) => step.error !== null);
  assert.ok(errorStep);
  assert.equal(errorStep.error.type, 'memory_leak');
});

test('Error clásico (eliminar-repetidos): hacer dispose(act) antes de act := act^.sig produce RTE 204 (puntero colgante)', () => {
  const code = `procedure eliminarRepetidos(var l: lista; var cantElim: integer);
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
      dispose(act);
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

  const result = evaluateChallenge('eliminar-repetidos', code);
  assert.equal(result.passed, false);
  assert.ok(result.error);
  assert.equal(result.error.type, 'runtime');
  assert.equal(result.error.code, 'RTE 204');
  assert.match(result.error.message, /liberada|colgante|dispose|204/i);

  const errorStep = result.trace.find((step) => step.error !== null);
  assert.ok(errorStep);
  assert.equal(errorStep.error.code, 'RTE 204');
});

test('Error clásico (vector-insertar-corrimiento): usar for i := pos to dimL en vez de downto falla por sobrescritura', () => {
  const code = `procedure insertarEnVector(var v: vector; var dimL: integer; dimF: integer; pos: integer; elem: integer; var exito: boolean);
var
  i: integer;
begin
  exito := false;
  if (dimL < dimF) and (pos >= 1) and (pos <= dimL + 1) then
  begin
    for i := pos to dimL do
      v[i + 1] := v[i];
    v[pos] := elem;
    dimL := dimL + 1;
    exito := true;
  end;
end;`;

  const result = evaluateChallenge('vector-insertar-corrimiento', code);
  assert.equal(result.passed, false);
  assert.ok(result.error);
  assert.equal(result.error.type, 'assertion');
  assert.match(result.error.message, /se esperaba vector/i);

  const mainCase = result.testResults.find((tr) => tr.isMain);
  assert.ok(mainCase);
  assert.equal(mainCase.passed, false);
  assert.equal(mainCase.error?.type, 'assertion');
});

test('Error clásico (vector-insertar-corrimiento): omitir verificación dimL < dimF falla en vector lleno', () => {
  const code = `procedure insertarEnVector(var v: vector; var dimL: integer; dimF: integer; pos: integer; elem: integer; var exito: boolean);
var
  i: integer;
begin
  exito := false;
  if (pos >= 1) and (pos <= dimL + 1) then
  begin
    for i := dimL downto pos do
      v[i + 1] := v[i];
    v[pos] := elem;
    dimL := dimL + 1;
    exito := true;
  end;
end;`;

  const result = evaluateChallenge('vector-insertar-corrimiento', code);
  assert.equal(result.passed, false);
  assert.ok(result.error);

  const fullCase = result.testResults.find((tr) => tr.id === 'edge-full');
  assert.ok(fullCase, 'Debe existir el caso borde de vector lleno');
  assert.equal(fullCase.passed, false);
  assert.ok(fullCase.error);
  assert.equal(fullCase.error.type, 'runtime');
  assert.match(fullCase.error.message, /fuera de rango|1\.\.4/i);
});

test('Error de sintaxis: punto y coma faltante y begin sin end retornan error.type === "syntax" con línea válida y mensaje en español', () => {
  const missingSemicolon = `procedure insertarOrdenado(var l: lista; d: dato);
var
  act: lista;
begin
  act := l
  act := act^.sig;
end;`;

  const resSemicolon = evaluateChallenge('insertar-ordenado', missingSemicolon);
  assert.equal(resSemicolon.passed, false);
  assert.ok(resSemicolon.error);
  assert.equal(resSemicolon.error.type, 'syntax');
  assert.ok(Number.isInteger(resSemicolon.error.line) && resSemicolon.error.line >= 1);
  assert.equal(typeof resSemicolon.error.message, 'string');
  assert.match(resSemicolon.error.message, /se esperaba|faltante|;|sintaxis/i);

  const unclosedBegin = `procedure insertarOrdenado(var l: lista; d: dato);
begin
  l := nil;`;

  const resUnclosed = evaluateChallenge('insertar-ordenado', unclosedBegin);
  assert.equal(resUnclosed.passed, false);
  assert.ok(resUnclosed.error);
  assert.equal(resUnclosed.error.type, 'syntax');
  assert.ok(Number.isInteger(resUnclosed.error.line) && resUnclosed.error.line >= 1);
  assert.equal(typeof resUnclosed.error.message, 'string');
  assert.match(resUnclosed.error.message, /end|inesperado|cerrar|falta/i);
});
