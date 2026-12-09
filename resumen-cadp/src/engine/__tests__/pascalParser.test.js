import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenize, parsePascal, PascalSyntaxError } from '../pascalParser.js';
import { ALGORITHMS } from '../../data/algorithmsData.js';

test('AC1: exporta tokenize, parsePascal y PascalSyntaxError', () => {
  assert.equal(typeof tokenize, 'function');
  assert.equal(typeof parsePascal, 'function');
  assert.equal(typeof PascalSyntaxError, 'function');

  const err = new PascalSyntaxError('Mensaje de prueba', 3, 7);
  assert.ok(err instanceof Error);
  assert.equal(err.name, 'PascalSyntaxError');
  assert.equal(err.type, 'syntax');
  assert.equal(err.line, 3);
  assert.equal(err.col, 7);
  assert.equal(err.message, 'Mensaje de prueba');
});

test('Tokenizer: reconoce palabras clave, identificadores, literales y operadores con line/col 1-based', () => {
  const code = `procedure Test(var x: integer);
var
  r: real;
  s: string;
begin
  x := 10;
  r := 12.5;
  s := 'Hola ''CADP''';
  if (x <> 0) and (x <= 20) or (x >= 1) then
    x := x + 1 - 2 * 3 / 4;
end;`;

  const tokens = tokenize(code);
  const nonEof = tokens.filter((t) => t.type !== 'EOF');

  assert.equal(nonEof[0].type, 'KEYWORD');
  assert.equal(nonEof[0].normalized, 'procedure');
  assert.equal(nonEof[0].value, 'procedure');
  assert.equal(nonEof[0].line, 1);
  assert.equal(nonEof[0].col, 1);

  assert.equal(nonEof[1].type, 'IDENTIFIER');
  assert.equal(nonEof[1].value, 'Test');
  assert.equal(nonEof[1].normalized, 'test');
  assert.equal(nonEof[1].line, 1);
  assert.equal(nonEof[1].col, 11);

  const realTok = nonEof.find((t) => t.type === 'REAL');
  assert.ok(realTok);
  assert.equal(realTok.value, '12.5');
  assert.equal(realTok.numericValue, 12.5);

  const strTok = nonEof.find((t) => t.type === 'STRING');
  assert.ok(strTok);
  assert.equal(strTok.value, "Hola 'CADP'");

  const operators = nonEof.filter((t) => t.type === 'OPERATOR').map((t) => t.value);
  assert.ok(operators.includes(':='));
  assert.ok(operators.includes('<>'));
  assert.ok(operators.includes('<='));
  assert.ok(operators.includes('>='));
  assert.ok(operators.includes('+'));
  assert.ok(operators.includes('-'));
  assert.ok(operators.includes('*'));
  assert.ok(operators.includes('/'));
});

test('Tokenizer: ignora comentarios {}, (* *) y // manteniendo líneas y columnas exactas', () => {
  const code = `{ comentario de una línea }
(* comentario
   multilínea *)
// comentario de barra
procedure Demo();
begin
  { otro } x := 1; // fin
end;`;

  const tokens = tokenize(code);
  const procTok = tokens[0];
  assert.equal(procTok.normalized, 'procedure');
  assert.equal(procTok.line, 5);
  assert.equal(procTok.col, 1);

  const xTok = tokens.find((t) => t.type === 'IDENTIFIER' && t.normalized === 'x');
  assert.ok(xTok);
  assert.equal(xTok.line, 7);
  assert.equal(xTok.col, 12);
});

test('Tokenizer: errores léxicos lanzan PascalSyntaxError con línea y explicación en español', () => {
  assert.throws(
    () => tokenize("procedure p();\nbegin\n  s := 'sin cerrar\nend;"),
    (err) => err instanceof PascalSyntaxError && err.type === 'syntax' && err.line === 3 && /cadena/i.test(err.message)
  );

  assert.throws(
    () => tokenize('procedure p();\n{ comentario abierto\nbegin end;'),
    (err) => err instanceof PascalSyntaxError && err.type === 'syntax' && err.line === 2 && /comentario/i.test(err.message)
  );

  assert.throws(
    () => tokenize('procedure p();\n(* otro abierto\nbegin end;'),
    (err) => err instanceof PascalSyntaxError && err.type === 'syntax' && err.line === 2 && /comentario/i.test(err.message)
  );

  assert.throws(
    () => tokenize('procedure p();\nbegin\n  x := @1;\nend;'),
    (err) => err instanceof PascalSyntaxError && err.type === 'syntax' && err.line === 3 && err.col === 8 && /inválido/i.test(err.message)
  );
});

test('AC2: parsePascal parsea sin errores las 10 implementaciones canónicas de algorithmsData.js', () => {
  assert.equal(ALGORITHMS.length, 10);
  assert.deepEqual(
    ALGORITHMS.map((a) => a.id),
    [
      'insertar-ordenado',
      'eliminar-repetidos',
      'corte-de-control',
      'busqueda-dicotomica',
      'vector-insertar-corrimiento',
      'agregar-adelante',
      'agregar-atras',
      'eliminar-uno-lista',
      'vector-insertar-ordenado',
      'vector-eliminar-posicion'
    ]
  );

  for (const algo of ALGORITHMS) {
    const ast = parsePascal(algo.pascalCode);
    assert.ok(ast, `AST vacío para ${algo.id}`);
    assert.ok(ast.body && ast.body.type === 'Block', `Falta bloque principal para ${algo.id}`);
    assert.ok(ast.body.statements.length > 0, `Bloque sin sentencias para ${algo.id}`);

    assert.ok(algo.complexity && algo.complexity.time && algo.complexity.space && algo.complexity.docenteNote);
    const maxLine = algo.pascalCode.split('\n').length;
    algo.steps.forEach((step, index) => {
      assert.equal(step.stepIndex, index, `stepIndex no secuencial en ${algo.id}`);
      assert.ok(
        step.activeLine >= 1 && step.activeLine <= maxLine,
        `activeLine ${step.activeLine} fuera de rango 1..${maxLine} en ${algo.id}`
      );
    });
  }

  for (const id of [
    'agregar-adelante',
    'agregar-atras',
    'eliminar-uno-lista',
    'vector-insertar-ordenado',
    'vector-eliminar-posicion'
  ]) {
    const algo = ALGORITHMS.find((a) => a.id === id);
    assert.ok(algo, `Falta algoritmo ${id}`);
    assert.ok(algo.steps.length >= 4, `Se esperaban >= 4 pasos en ${id}`);
  }

  const insertarOrd = parsePascal(ALGORITHMS[0].pascalCode);
  assert.equal(insertarOrd.type, 'ProcedureDeclaration');
  assert.equal(insertarOrd.name, 'insertarOrdenado');
  assert.equal(insertarOrd.params.length, 2);
  assert.equal(insertarOrd.params[0].byRef, true);
  assert.equal(insertarOrd.params[1].byRef, false);
  assert.equal(insertarOrd.variables.length, 3);

  const eliminarRep = parsePascal(ALGORITHMS[1].pascalCode);
  assert.equal(eliminarRep.type, 'ProcedureDeclaration');
  assert.equal(eliminarRep.name, 'eliminarRepetidos');

  const corteControl = parsePascal(ALGORITHMS[2].pascalCode);
  assert.equal(corteControl.type, 'ProcedureDeclaration');
  assert.equal(corteControl.name, 'corteDeControl');
  const lastStmt = corteControl.body.statements.at(-1);
  assert.equal(lastStmt.type, 'CallStatement');
  assert.equal(lastStmt.normalizedCallee, 'writeln');
  assert.equal(lastStmt.args[1].type, 'FormattedExpression');
  assert.equal(lastStmt.args[1].width.value, 2);
  assert.equal(lastStmt.args[1].decimals.value, 2);

  const busqDic = parsePascal(ALGORITHMS[3].pascalCode);
  assert.equal(busqDic.type, 'FunctionDeclaration');
  assert.equal(busqDic.name, 'busquedaDicotomica');
  assert.equal(busqDic.normalizedReturnType, 'integer');

  const insVec = parsePascal(ALGORITHMS[4].pascalCode);
  assert.equal(insVec.type, 'ProcedureDeclaration');
  assert.equal(insVec.name, 'insertarEnVector');

  const agrAdelante = parsePascal(ALGORITHMS[5].pascalCode);
  assert.equal(agrAdelante.type, 'ProcedureDeclaration');
  assert.equal(agrAdelante.name, 'agregarAdelante');
  assert.equal(agrAdelante.params.length, 2);

  const agrAtras = parsePascal(ALGORITHMS[6].pascalCode);
  assert.equal(agrAtras.type, 'ProcedureDeclaration');
  assert.equal(agrAtras.name, 'agregarAtras');
  assert.equal(agrAtras.params.length, 3);

  const elimUno = parsePascal(ALGORITHMS[7].pascalCode);
  assert.equal(elimUno.type, 'ProcedureDeclaration');
  assert.equal(elimUno.name, 'eliminarUno');
  assert.equal(elimUno.params.length, 2);

  const insOrdVec = parsePascal(ALGORITHMS[8].pascalCode);
  assert.equal(insOrdVec.type, 'ProcedureDeclaration');
  assert.equal(insOrdVec.name, 'insertarOrdenadoVector');
  assert.equal(insOrdVec.params.length, 4);

  const elimPosVec = parsePascal(ALGORITHMS[9].pascalCode);
  assert.equal(elimPosVec.type, 'ProcedureDeclaration');
  assert.equal(elimPosVec.name, 'eliminarEnVector');
  assert.equal(elimPosVec.params.length, 4);
});

test('AC3: errores de sintaxis comunes lanzan PascalSyntaxError con line preciso y mensaje en español', () => {
  // 1. Falta ';' entre sentencias
  assert.throws(
    () => parsePascal(`procedure p();
var x: integer;
begin
  x := 1
  x := 2;
end;`),
    (err) => err instanceof PascalSyntaxError && err.type === 'syntax' && err.line === 4 && /';'/.test(err.message)
  );

  // 2. Falta ';' en cabecera
  assert.throws(
    () => parsePascal(`procedure p()
begin
end;`),
    (err) => err instanceof PascalSyntaxError && err.type === 'syntax' && err.line === 1 && /';'/.test(err.message)
  );

  // 3. 'begin' sin 'end'
  assert.throws(
    () => parsePascal(`procedure p();
var x: integer;
begin
  x := 1;
`),
    (err) => err instanceof PascalSyntaxError && err.type === 'syntax' && err.line >= 3 && /end/i.test(err.message)
  );

  // 4. ';' justo antes de 'else'
  assert.throws(
    () => parsePascal(`procedure p();
var x: integer;
begin
  if x > 0 then
    x := 1;
  else
    x := 2;
end;`),
    (err) => err instanceof PascalSyntaxError && err.type === 'syntax' && err.line === 5 && /else/i.test(err.message)
  );

  // 5. ';' justo antes de 'else' tras bloque begin..end;
  assert.throws(
    () => parsePascal(`procedure p();
var x: integer;
begin
  if x > 0 then
  begin
    x := 1;
  end;
  else
    x := 2;
end;`),
    (err) => err instanceof PascalSyntaxError && err.type === 'syntax' && err.line === 7 && /else/i.test(err.message)
  );

  // 6. Paréntesis sin cerrar
  assert.throws(
    () => parsePascal(`procedure p();
var x: integer;
begin
  while (x > 0 do
    x := x - 1;
end;`),
    (err) => err instanceof PascalSyntaxError && err.type === 'syntax' && err.line === 4 && /\)/.test(err.message)
  );

  // 7. Carácter inválido
  assert.throws(
    () => parsePascal(`procedure p();
begin
  x := 5 # 2;
end;`),
    (err) => err instanceof PascalSyntaxError && err.type === 'syntax' && err.line === 3 && /inválido/i.test(err.message)
  );
});

test('AC4: reconocimiento insensible a mayúsculas/minúsculas (WHILE, Nil, Act^.Elem)', () => {
  const mixed = `PROCEDURE Recorrer(VAR L: Lista);
VAR
  Act: Lista;
BEGIN
  Act := L;
  WHILE (Act <> Nil) DO
  BEGIN
    Act^.Elem := Act^.Elem + 1;
    Act := Act^.Sig;
  END;
END.`;

  const ast = parsePascal(mixed);
  assert.equal(ast.type, 'ProcedureDeclaration');
  assert.equal(ast.name, 'Recorrer');
  assert.equal(ast.normalizedName, 'recorrer');
  assert.equal(ast.params[0].byRef, true);
  assert.equal(ast.params[0].name, 'L');
  assert.equal(ast.params[0].normalizedName, 'l');

  const whileStmt = ast.body.statements[1];
  assert.equal(whileStmt.type, 'WhileStatement');
  assert.equal(whileStmt.condition.type, 'BinaryExpression');
  assert.equal(whileStmt.condition.operator, '<>');
  assert.equal(whileStmt.condition.right.type, 'NilLiteral');

  const assignElem = whileStmt.body.statements[0];
  assert.equal(assignElem.type, 'AssignmentStatement');
  assert.equal(assignElem.target.type, 'FieldAccess');
  assert.equal(assignElem.target.field, 'Elem');
  assert.equal(assignElem.target.normalizedField, 'elem');
  assert.equal(assignElem.target.object.type, 'Dereference');
  assert.equal(assignElem.target.object.expression.name, 'Act');
  assert.equal(assignElem.target.object.expression.normalizedName, 'act');
});

test('Parser: soporta parámetros agrupados, repeat..until, for..to/downto, precedencia y write/writeln', () => {
  const code = `procedure completo(var v: vector; var dimL: integer; dimF, pos, elem: integer; var exito: boolean);
var
  i, j: integer;
  ok: boolean;
begin
  for i := 1 to dimL do
    v[i] := -i * 2 + 1;
  repeat
    i := i - 1;
    writeln('Valor: ', v[i]:5, ' fin')
  until (i <= 0) or not ok;
  write(elem:4);
  writeln;
end`;

  const ast = parsePascal(code);
  assert.equal(ast.params.length, 6);
  assert.deepEqual(
    ast.params.map((p) => [p.normalizedName, p.byRef, p.normalizedType]),
    [
      ['v', true, 'vector'],
      ['diml', true, 'integer'],
      ['dimf', false, 'integer'],
      ['pos', false, 'integer'],
      ['elem', false, 'integer'],
      ['exito', true, 'boolean']
    ]
  );

  assert.equal(ast.variables.length, 3);
  const forStmt = ast.body.statements[0];
  assert.equal(forStmt.type, 'ForStatement');
  assert.equal(forStmt.direction, 'to');

  // Precedencia: (-i * 2) + 1
  const rhs = forStmt.body.statements ? null : forStmt.body.value;
  assert.equal(rhs.type, 'BinaryExpression');
  assert.equal(rhs.operator, '+');
  assert.equal(rhs.left.type, 'BinaryExpression');
  assert.equal(rhs.left.operator, '*');
  assert.equal(rhs.left.left.type, 'UnaryExpression');
  assert.equal(rhs.left.left.operator, '-');

  const repeatStmt = ast.body.statements[1];
  assert.equal(repeatStmt.type, 'RepeatStatement');
  assert.equal(repeatStmt.statements.length, 2);
  assert.equal(repeatStmt.condition.type, 'BinaryExpression');
  assert.equal(repeatStmt.condition.operator, 'or');
  assert.equal(repeatStmt.condition.right.type, 'UnaryExpression');
  assert.equal(repeatStmt.condition.right.operator, 'not');

  const writeStmt = ast.body.statements[2];
  assert.equal(writeStmt.type, 'CallStatement');
  assert.equal(writeStmt.args[0].type, 'FormattedExpression');
  assert.equal(writeStmt.args[0].width.value, 4);
  assert.equal(writeStmt.args[0].decimals, null);

  const writelnNoArgs = ast.body.statements[3];
  assert.equal(writelnNoArgs.type, 'CallStatement');
  assert.equal(writelnNoArgs.args.length, 0);
});

test('Parser: strings literales con signos de puntuación no se confunden con delimitadores ni operadores', () => {
  const valid = parsePascal(`procedure p();
begin
  writeln(')');
  writeln('(', ',', ';', ':', '.', '^', '[', ']', ':=');
end;`);

  const call1 = valid.body.statements[0];
  assert.equal(call1.type, 'CallStatement');
  assert.equal(call1.args.length, 1);
  assert.equal(call1.args[0].type, 'StringLiteral');
  assert.equal(call1.args[0].value, ')');

  const call2 = valid.body.statements[1];
  assert.equal(call2.args.length, 9);
  assert.deepEqual(
    call2.args.map((a) => a.value),
    ['(', ',', ';', ':', '.', '^', '[', ']', ':=']
  );

  const invalidCases = [
    "procedure p(); begin x ':=' 1; end;",
    "procedure p(); begin x := 1 ';' x := 2; end;",
    "procedure p(); begin writeln('a' ',' 'b'); end;",
    "procedure p(); begin writeln(x ':' 2); end;",
    "procedure p(); begin x := a '.' b; end;",
    "procedure p(); begin x := a '[' 1 ']'; end;",
    "procedure p(); begin x := a '^'; end;",
    "procedure p(); begin x := a '(' 1 ')'; end;",
    "procedure p(); begin x := 1; end '.'",
    "procedure p(); begin if x > 0 then x := 1 ';' else x := 2; end;"
  ];

  for (const code of invalidCases) {
    assert.throws(
      () => parsePascal(code),
      (err) => err instanceof PascalSyntaxError && err.type === 'syntax',
      `Debió fallar código inválido: ${code}`
    );
  }
});

test('Parser: rechaza especificadores de formato en read/readln, l-values no modificables y reporta línea coherente', () => {
  assert.throws(
    () => parsePascal('procedure p();\nvar x: integer;\nbegin\n  read(x:2);\nend;'),
    (err) => err instanceof PascalSyntaxError && err.type === 'syntax' && err.line === 4
  );

  assert.throws(
    () => parsePascal('procedure p();\nvar x: integer;\nbegin\n  readln(x:2:2);\nend;'),
    (err) => err instanceof PascalSyntaxError && err.type === 'syntax' && err.line === 4
  );

  assert.throws(
    () => parsePascal('procedure p();\nbegin\n  f(1) := 2;\nend;'),
    (err) =>
      err instanceof PascalSyntaxError &&
      err.type === 'syntax' &&
      err.line === 3 &&
      /modificable/i.test(err.message)
  );

  assert.throws(
    () => parsePascal('procedure p();\nvar x, y: integer;\nbegin\n  x\n  y := 2;\nend;'),
    (err) =>
      err instanceof PascalSyntaxError &&
      err.type === 'syntax' &&
      err.line === 4 &&
      err.message.includes('en la línea 4')
  );

  assert.throws(
    () => parsePascal('procedure p();\nvar x: integer;\nbegin\n  while (x > 0 do\n    x := x - 1;\nend;'),
    (err) =>
      err instanceof PascalSyntaxError &&
      err.type === 'syntax' &&
      err.line === 4 &&
      !err.message.includes('. para cerrar')
  );
});
