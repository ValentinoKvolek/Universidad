import { ALGORITHMS } from './algorithmsData.js';
import { parsePascal, PascalSyntaxError } from '../engine/pascalParser.js';
import { simulatePascal } from '../engine/pascalSimulator.js';

const ALGORITHMS_BY_ID = new Map(ALGORITHMS.map((alg) => [alg.id, alg]));

function getCanonicalCode(id) {
  const alg = ALGORITHMS_BY_ID.get(id);
  if (!alg || typeof alg.pascalCode !== 'string') {
    throw new Error(`No se encontró código canónico en ALGORITHMS para '${id}'.`);
  }
  return alg.pascalCode;
}

function deepClone(value) {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => deepClone(item));
  }
  const copy = {};
  for (const [key, val] of Object.entries(value)) {
    copy[key] = deepClone(val);
  }
  return copy;
}

function deepFreeze(value) {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      deepFreeze(value[i]);
    }
    return Object.freeze(value);
  }
  for (const key of Object.keys(value)) {
    deepFreeze(value[key]);
  }
  return Object.freeze(value);
}

/**
 * Construye un estado inicial de heap y argumentos posicionales para listas simples (`.elem`, `.sig`).
 * @param {Array<number>} values Valores iniciales de la lista.
 * @param {Array<*>} [extraArgs=[]] Argumentos adicionales posteriores al puntero `l`.
 * @returns {Object} Estado inicial compatible con `simulatePascal`.
 */
function buildElemListState(values, extraArgs = []) {
  const heap = {};
  values.forEach((val, idx) => {
    const id = `n${idx + 1}`;
    const nextId = idx + 1 < values.length ? `n${idx + 2}` : null;
    heap[id] = { id, elem: val, sig: nextId };
  });
  const headId = values.length > 0 ? 'n1' : null;
  return {
    args: [headId, ...extraArgs],
    heap
  };
}

/**
 * Construye un estado inicial de heap para corte de control (`.dato.codigo`, `.dato.precio`, `.sig`).
 * @param {Array<{codigo: number, precio: number}>} items Ítems ordenados por categoría.
 * @returns {Object} Estado inicial compatible con `simulatePascal`.
 */
function buildCorteListState(items) {
  const heap = {};
  items.forEach((item, idx) => {
    const id = `n${idx + 1}`;
    const nextId = idx + 1 < items.length ? `n${idx + 2}` : null;
    heap[id] = {
      id,
      dato: { codigo: item.codigo, precio: item.precio },
      sig: nextId
    };
  });
  const headId = items.length > 0 ? 'n1' : null;
  return {
    args: [headId],
    heap
  };
}

function formatList(values) {
  return `[${values.join(', ')}]`;
}

function formatVector(values) {
  return `[${values.map((v) => (v === null || v === undefined ? '_' : v)).join(', ')}]`;
}

function extractListValues(finalState) {
  return finalState.listOrder.map((id) => finalState.heap[id]?.elem);
}

function arraysEqual(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      return false;
    }
  }
  return true;
}

function formatVariableValue(val) {
  return val === undefined ? 'sin definir' : String(val);
}

function validateRefParam(ast, paramIndex, expectedLabel) {
  const param = ast?.params?.[paramIndex];
  if (!param) {
    return {
      valid: false,
      message: `Falta el parámetro de salida \`var ${expectedLabel}\` en la firma (posición ${paramIndex + 1}).`
    };
  }
  if (!param.byRef) {
    return {
      valid: false,
      message: `El parámetro \`${param.name}\` debe pasarse por referencia (\`var ${param.name}\`) para devolver el resultado al invocador.`
    };
  }
  return { valid: true, paramName: param.normalizedName };
}

function extractNumbersFromLine(line) {
  if (typeof line !== 'string' || line.trim().length === 0) {
    return [];
  }
  const matches = line.match(/-?\d+(?:\.\d+)?/g);
  return matches ? matches.map((token) => Number.parseFloat(token)) : [];
}

function verifySortedInsert(simResult, expectedValues) {
  const actualValues = extractListValues(simResult.finalState);
  const actualSummary = `Lista final: ${formatList(actualValues)}`;
  if (!arraysEqual(actualValues, expectedValues)) {
    return {
      passed: false,
      actualSummary,
      message: `Se esperaba la lista ${formatList(expectedValues)}, pero se obtuvo ${formatList(actualValues)}.`
    };
  }
  return { passed: true, actualSummary, message: '' };
}

function verifyRemoveDuplicates(simResult, ast, expectedValues, expectedCantElim) {
  const actualValues = extractListValues(simResult.finalState);
  const cantParamCheck = validateRefParam(ast, 1, 'cantElim');
  const cantParamName = ast?.params?.[1]?.normalizedName;
  const actualCantElim = cantParamName ? simResult.finalState.variables[cantParamName] : undefined;
  const actualSummary = `Lista: ${formatList(actualValues)}, cantElim = ${formatVariableValue(actualCantElim)}`;

  if (!cantParamCheck.valid) {
    return {
      passed: false,
      actualSummary,
      message: cantParamCheck.message
    };
  }
  if (!arraysEqual(actualValues, expectedValues)) {
    return {
      passed: false,
      actualSummary,
      message: `Se esperaba la lista ${formatList(expectedValues)}, pero se obtuvo ${formatList(actualValues)}.`
    };
  }
  if (actualCantElim !== expectedCantElim) {
    return {
      passed: false,
      actualSummary,
      message: `Se esperaba cantElim = ${expectedCantElim}, pero se obtuvo ${formatVariableValue(actualCantElim)}.`
    };
  }
  return { passed: true, actualSummary, message: '' };
}

function verifyCorteOutput(simResult, expectedNumbers) {
  const outputLines = simResult.finalState.output || [];
  const nonEmptyLines = outputLines
    .map((line) => String(line).trim())
    .filter((line) => line.length > 0);
  const actualSummary =
    nonEmptyLines.length > 0
      ? `Salida: ${nonEmptyLines.join(' | ')}`
      : 'Salida vacía (no se imprimió nada)';

  if (nonEmptyLines.length === 0) {
    return {
      passed: false,
      actualSummary,
      message: 'No se imprimió ningún resultado con writeln (se esperaban los subtotales y el total general).'
    };
  }

  if (nonEmptyLines.length !== expectedNumbers.length) {
    return {
      passed: false,
      actualSummary,
      message: `Se esperaban exactamente ${expectedNumbers.length} líneas de salida (1 por cada categoría más 1 línea final para el total general), pero se imprimieron ${nonEmptyLines.length}.`
    };
  }

  for (let i = 0; i < expectedNumbers.length; i += 1) {
    const lineNumbers = extractNumbersFromLine(nonEmptyLines[i]);
    const expected = expectedNumbers[i];
    const hasExpected = lineNumbers.some((num) => Math.abs(num - expected) < 1e-6);
    if (!hasExpected) {
      const label = i === expectedNumbers.length - 1 ? 'el total general' : `el subtotal de la categoría ${i + 1}`;
      return {
        passed: false,
        actualSummary,
        message: `En la línea ${i + 1} ("${nonEmptyLines[i]}") se esperaba ${label} (${expected}).`
      };
    }
  }

  return { passed: true, actualSummary, message: '' };
}

function verifyBinarySearch(simResult, expectedReturn) {
  const actualReturn = simResult.finalState.returnValue;
  const actualSummary = `Retorno: ${actualReturn === null ? 'sin retorno' : actualReturn}`;
  if (actualReturn !== expectedReturn) {
    return {
      passed: false,
      actualSummary,
      message: `Se esperaba retorno ${expectedReturn}, pero la función devolvió ${actualReturn === null ? 'sin retorno' : actualReturn}.`
    };
  }
  return { passed: true, actualSummary, message: '' };
}

function verifyVectorInsert(simResult, ast, expectedVector, expectedDimL, expectedExito) {
  const actualVector = simResult.finalState.vector || [];
  const dimLCheck = validateRefParam(ast, 1, 'dimL');
  const exitoCheck = validateRefParam(ast, 5, 'exito');
  const dimLName = ast?.params?.[1]?.normalizedName;
  const exitoName = ast?.params?.[5]?.normalizedName;
  const actualDimL = dimLName ? simResult.finalState.variables[dimLName] : undefined;
  const actualExito = exitoName ? simResult.finalState.variables[exitoName] : undefined;
  const actualSummary = `v = ${formatVector(actualVector)}, dimL = ${formatVariableValue(actualDimL)}, exito = ${formatVariableValue(actualExito)}`;

  if (!dimLCheck.valid) {
    return {
      passed: false,
      actualSummary,
      message: dimLCheck.message
    };
  }
  if (!exitoCheck.valid) {
    return {
      passed: false,
      actualSummary,
      message: exitoCheck.message
    };
  }
  if (!arraysEqual(actualVector, expectedVector)) {
    return {
      passed: false,
      actualSummary,
      message: `Se esperaba vector ${formatVector(expectedVector)}, pero se obtuvo ${formatVector(actualVector)}.`
    };
  }
  if (actualDimL !== expectedDimL) {
    return {
      passed: false,
      actualSummary,
      message: `Se esperaba dimL = ${expectedDimL}, pero se obtuvo ${formatVariableValue(actualDimL)}.`
    };
  }
  if (actualExito !== expectedExito) {
    return {
      passed: false,
      actualSummary,
      message: `Se esperaba exito = ${expectedExito}, pero se obtuvo ${formatVariableValue(actualExito)}.`
    };
  }
  return { passed: true, actualSummary, message: '' };
}

function appendErrorStep(steps, errorObj, finalState, fallbackLine = 1) {
  const prev = steps.at(-1);
  const line = errorObj.line || prev?.line || fallbackLine;
  let vectorSnapshot = null;
  if (prev?.vector) {
    vectorSnapshot = deepClone(prev.vector);
    if (Array.isArray(finalState?.vector)) {
      vectorSnapshot.values = deepClone(finalState.vector);
    }
  } else if (Array.isArray(finalState?.vector)) {
    vectorSnapshot = {
      values: deepClone(finalState.vector),
      dimF: finalState.vector.length,
      dimL: finalState.vector.filter((v) => v !== null && v !== undefined).length,
      activeIndex: null,
      modifiedIndex: null
    };
  }

  const errorSnapshot = deepFreeze({
    stepIndex: steps.length,
    line,
    explanation: errorObj.message,
    error: deepClone(errorObj),
    heap: finalState?.heap ? deepClone(finalState.heap) : (prev ? deepClone(prev.heap) : {}),
    listOrder: Array.isArray(finalState?.listOrder) ? [...finalState.listOrder] : (prev ? [...prev.listOrder] : []),
    pointers: prev ? deepClone(prev.pointers) : {},
    vector: vectorSnapshot,
    variables: prev ? deepClone(prev.variables) : {},
    output: Array.isArray(finalState?.output) ? [...finalState.output] : (prev ? [...prev.output] : [])
  });
  return [...steps, errorSnapshot];
}

/**
 * Definición de los 5 desafíos prácticos correspondientes a los algoritmos canónicos de CADP.
 */
export const PRACTICE_CHALLENGES = [
  {
    id: 'insertar-ordenado',
    title: 'Inserción Ordenada en Lista Enlazada',
    category: 'Listas',
    kind: 'list',
    prompt:
      'Implementá `procedure insertarOrdenado(var l: lista; d: dato);` para insertar `d` en la lista `l` manteniendo el orden ascendente (de menor a mayor). Cada nodo dispone de los campos `.elem` (entero) y `.sig` (puntero al siguiente nodo). El procedimiento debe funcionar correctamente con la lista vacía, al principio, en el medio, al final y con valores repetidos, sin generar ciclos ni nodos huérfanos.',
    starterCode: `procedure insertarOrdenado(var l: lista; d: dato);
var
  nue, act, ant: lista;
begin
  { Reservá el nodo con new(nue), buscá la posición respetando el cortocircuito y enlazá }
end;`,
    solutionCode: getCanonicalCode('insertar-ordenado'),
    hints: [
      'Reservá memoria con `new(nue); nue^.elem := d;` e inicializá `act := l; ant := l;` antes de recorrer la lista.',
      'En el `while`, verificá primero `(act <> nil)` antes de `(act^.elem < d)` para evitar Run-time Error 216 al llegar al final de la lista.',
      'Al salir del bucle: si `act = l` (lista vacía o inserción al principio), hacé `l := nue`; en caso contrario, hacé `ant^.sig := nue`. Finalmente conectá `nue^.sig := act;`.'
    ],
    mainTest: {
      id: 'main',
      name: 'Inserción en el medio: [10, 25, 40] + 28',
      initialState: buildElemListState([10, 25, 40], [28]),
      expectedSummary: 'Lista: [10, 25, 28, 40], sin ciclos ni fugas',
      verify: (simResult) => verifySortedInsert(simResult, [10, 25, 28, 40])
    },
    edgeTests: [
      {
        id: 'edge-empty',
        name: 'Lista vacía: [] + 15',
        initialState: buildElemListState([], [15]),
        expectedSummary: 'Lista: [15], sin ciclos ni fugas',
        verify: (simResult) => verifySortedInsert(simResult, [15])
      },
      {
        id: 'edge-head',
        name: 'Inserción al principio: [10, 25, 40] + 5',
        initialState: buildElemListState([10, 25, 40], [5]),
        expectedSummary: 'Lista: [5, 10, 25, 40], sin ciclos ni fugas',
        verify: (simResult) => verifySortedInsert(simResult, [5, 10, 25, 40])
      },
      {
        id: 'edge-tail',
        name: 'Inserción al final: [10, 25, 40] + 50',
        initialState: buildElemListState([10, 25, 40], [50]),
        expectedSummary: 'Lista: [10, 25, 40, 50], sin ciclos ni fugas',
        verify: (simResult) => verifySortedInsert(simResult, [10, 25, 40, 50])
      },
      {
        id: 'edge-duplicate',
        name: 'Valor repetido: [10, 25, 40] + 25',
        initialState: buildElemListState([10, 25, 40], [25]),
        expectedSummary: 'Lista: [10, 25, 25, 40], sin ciclos ni fugas',
        verify: (simResult) => verifySortedInsert(simResult, [10, 25, 25, 40])
      }
    ]
  },
  {
    id: 'eliminar-repetidos',
    title: 'Eliminar Repetidos en Lista',
    category: 'Listas',
    kind: 'list',
    prompt:
      'Implementá `procedure eliminarRepetidos(var l: lista; var cantElim: integer);` sobre una lista `l` ordenada ascendentemente cuyos nodos tienen campos `.elem` y `.sig`. Debe conservar una sola aparición de cada valor, contar en `cantElim` cuántos nodos fueron eliminados y liberar cada nodo duplicado del Heap con `dispose(...)` antes o después de avanzar sin acceder a memoria ya liberada.',
    starterCode: `procedure eliminarRepetidos(var l: lista; var cantElim: integer);
var
  act, ant, aux: lista;
begin
  { Inicializá cantElim en 0, compará nodos consecutivos y liberá duplicados con dispose }
end;`,
    solutionCode: getCanonicalCode('eliminar-repetidos'),
    hints: [
      'Inicializá `cantElim := 0; act := l; ant := nil;` al comenzar el procedimiento.',
      'Dentro de `while (act <> nil) do`, detectá un duplicado con `(ant <> nil) and (act^.elem = ant^.elem)`.',
      'Antes de liberar con `dispose(aux)`, guardá `aux := act;`, puenteá `ant^.sig := act^.sig;` y avanzá `act := act^.sig;` para no desreferenciar un puntero colgante (RTE 204).'
    ],
    mainTest: {
      id: 'main',
      name: 'Duplicado intermedio: [1, 2, 2, 3]',
      initialState: buildElemListState([1, 2, 2, 3]),
      expectedSummary: 'Lista: [1, 2, 3], cantElim = 1, 0 nodos huérfanos',
      verify: (simResult, ast) => verifyRemoveDuplicates(simResult, ast, [1, 2, 3], 1)
    },
    edgeTests: [
      {
        id: 'edge-empty',
        name: 'Lista vacía: []',
        initialState: buildElemListState([]),
        expectedSummary: 'Lista: [], cantElim = 0',
        verify: (simResult, ast) => verifyRemoveDuplicates(simResult, ast, [], 0)
      },
      {
        id: 'edge-single',
        name: 'Un solo elemento: [7]',
        initialState: buildElemListState([7]),
        expectedSummary: 'Lista: [7], cantElim = 0',
        verify: (simResult, ast) => verifyRemoveDuplicates(simResult, ast, [7], 0)
      },
      {
        id: 'edge-all-same',
        name: 'Todos repetidos: [5, 5, 5]',
        initialState: buildElemListState([5, 5, 5]),
        expectedSummary: 'Lista: [5], cantElim = 2, 0 nodos huérfanos',
        verify: (simResult, ast) => verifyRemoveDuplicates(simResult, ast, [5], 2)
      },
      {
        id: 'edge-no-dupes',
        name: 'Sin repetidos: [1, 3, 5]',
        initialState: buildElemListState([1, 3, 5]),
        expectedSummary: 'Lista: [1, 3, 5], cantElim = 0',
        verify: (simResult, ast) => verifyRemoveDuplicates(simResult, ast, [1, 3, 5], 0)
      },
      {
        id: 'edge-ends-dupes',
        name: 'Repetidos al inicio y al final: [2, 2, 4, 8, 8]',
        initialState: buildElemListState([2, 2, 4, 8, 8]),
        expectedSummary: 'Lista: [2, 4, 8], cantElim = 2, 0 nodos huérfanos',
        verify: (simResult, ast) => verifyRemoveDuplicates(simResult, ast, [2, 4, 8], 2)
      }
    ]
  },
  {
    id: 'corte-de-control',
    title: 'Corte de Control sobre Estructuras Ordenadas',
    category: 'Patrones de Final',
    kind: 'corte-control',
    prompt:
      'Implementá `procedure corteDeControl(l: lista);` para procesar una lista ordenada por código de categoría. Cada nodo posee `.dato.codigo` (entero), `.dato.precio` (real/entero) y `.sig`. Usá dos bucles `while` anidados para acumular e imprimir con `writeln` el subtotal de cada categoría y, al finalizar, el total general (incluyendo `0` si la lista está vacía).',
    starterCode: `procedure corteDeControl(l: lista);
var
  actualCategoria: integer;
  totalCategoria, totalGeneral: real;
begin
  { Inicializá totalGeneral, agrupá por l^.dato.codigo e imprimí subtotales y total }
end;`,
    solutionCode: getCanonicalCode('corte-de-control'),
    hints: [
      'Inicializá `totalGeneral := 0;` antes del primer `while (l <> nil) do` para que una lista vacía informe total `0` sin errores.',
      'Al comenzar cada grupo, guardá `actualCategoria := l^.dato.codigo;` y reiniciá `totalCategoria := 0;`.',
      'En el bucle interno usá `while (l <> nil) and (l^.dato.codigo = actualCategoria) do`, acumulá `l^.dato.precio` y avanzá `l := l^.sig;`. Luego imprimí el subtotal y sumalo a `totalGeneral`.'
    ],
    mainTest: {
      id: 'main',
      name: 'Dos categorías: Cat 1 ($50, $30) y Cat 2 ($120)',
      initialState: buildCorteListState([
        { codigo: 1, precio: 50 },
        { codigo: 1, precio: 30 },
        { codigo: 2, precio: 120 }
      ]),
      expectedSummary: 'Subtotales: 80 y 120; Total general: 200',
      verify: (simResult) => verifyCorteOutput(simResult, [80, 120, 200])
    },
    edgeTests: [
      {
        id: 'edge-empty',
        name: 'Lista vacía: []',
        initialState: buildCorteListState([]),
        expectedSummary: 'Total general: 0 (sin crash)',
        verify: (simResult) => verifyCorteOutput(simResult, [0])
      },
      {
        id: 'edge-single-cat',
        name: 'Única categoría con múltiples ítems: Cat 4 ($25, $75, $50)',
        initialState: buildCorteListState([
          { codigo: 4, precio: 25 },
          { codigo: 4, precio: 75 },
          { codigo: 4, precio: 50 }
        ]),
        expectedSummary: 'Subtotal Cat 4: 150; Total general: 150',
        verify: (simResult) => verifyCorteOutput(simResult, [150, 150])
      },
      {
        id: 'edge-many-singletons',
        name: 'Múltiples categorías de 1 ítem: Cat 1 ($40), Cat 2 ($60), Cat 3 ($100)',
        initialState: buildCorteListState([
          { codigo: 1, precio: 40 },
          { codigo: 2, precio: 60 },
          { codigo: 3, precio: 100 }
        ]),
        expectedSummary: 'Subtotales: 40, 60, 100; Total general: 200',
        verify: (simResult) => verifyCorteOutput(simResult, [40, 60, 100, 200])
      },
      {
        id: 'edge-multi-cat-multi-items',
        name: 'Múltiples categorías con varios ítems: Cat 1 ($20, $30) y Cat 2 ($40, $60)',
        initialState: buildCorteListState([
          { codigo: 1, precio: 20 },
          { codigo: 1, precio: 30 },
          { codigo: 2, precio: 40 },
          { codigo: 2, precio: 60 }
        ]),
        expectedSummary: 'Subtotales: 50 y 100; Total general: 150',
        verify: (simResult) => verifyCorteOutput(simResult, [50, 100, 150])
      }
    ]
  },
  {
    id: 'busqueda-dicotomica',
    title: 'Búsqueda Dicotómica (Binaria) en Vector Ordenado',
    category: 'Vectores',
    kind: 'vector',
    prompt:
      'Implementá `function busquedaDicotomica(v: vector; dimL: integer; x: integer): integer;` que busque el valor `x` en el vector ordenado ascendentemente `v` (índices válidos `1..dimL`). Debe retornar la posición `1..dimL` donde se encuentra `x`, o `0` si no existe o el vector está vacío (`dimL = 0`).',
    starterCode: `function busquedaDicotomica(v: vector; dimL: integer; x: integer): integer;
var
  pri, ult, medio: integer;
  encontre: boolean;
begin
  { Inicializá pri := 1, ult := dimL, encontre := false y dividí el rango a la mitad }
end;`,
    solutionCode: getCanonicalCode('busqueda-dicotomica'),
    hints: [
      'Inicializá `pri := 1; ult := dimL; encontre := false;` y repetí mientras `(pri <= ult) and (not encontre)`.',
      'Calculá `medio := (pri + ult) div 2;`. Si `v[medio] = x`, marcá `encontre := true`; si `v[medio] > x`, achicá `ult := medio - 1`; si no, adelantá `pri := medio + 1`.',
      'Al terminar el bucle, asigná el retorno al nombre de la función: si `encontre` entonces `busquedaDicotomica := medio`, si no `busquedaDicotomica := 0`.'
    ],
    mainTest: {
      id: 'main',
      name: 'Búsqueda con múltiples iteraciones: x = 55 en [12, 24, 31, 42, 55, 68, 80]',
      initialState: {
        args: [{ values: [12, 24, 31, 42, 55, 68, 80], dimF: 7, dimL: 7 }, 7, 55],
        vector: { values: [12, 24, 31, 42, 55, 68, 80], dimF: 7, dimL: 7 }
      },
      expectedSummary: 'Retorna posición 5',
      verify: (simResult) => verifyBinarySearch(simResult, 5)
    },
    edgeTests: [
      {
        id: 'edge-middle',
        name: 'Elemento justo en el medio: x = 42',
        initialState: {
          args: [{ values: [12, 24, 31, 42, 55, 68, 80], dimF: 7, dimL: 7 }, 7, 42],
          vector: { values: [12, 24, 31, 42, 55, 68, 80], dimF: 7, dimL: 7 }
        },
        expectedSummary: 'Retorna posición 4',
        verify: (simResult) => verifyBinarySearch(simResult, 4)
      },
      {
        id: 'edge-first',
        name: 'Primer índice: x = 12',
        initialState: {
          args: [{ values: [12, 24, 31, 42, 55, 68, 80], dimF: 7, dimL: 7 }, 7, 12],
          vector: { values: [12, 24, 31, 42, 55, 68, 80], dimF: 7, dimL: 7 }
        },
        expectedSummary: 'Retorna posición 1',
        verify: (simResult) => verifyBinarySearch(simResult, 1)
      },
      {
        id: 'edge-last',
        name: 'Último índice: x = 80',
        initialState: {
          args: [{ values: [12, 24, 31, 42, 55, 68, 80], dimF: 7, dimL: 7 }, 7, 80],
          vector: { values: [12, 24, 31, 42, 55, 68, 80], dimF: 7, dimL: 7 }
        },
        expectedSummary: 'Retorna posición 7',
        verify: (simResult) => verifyBinarySearch(simResult, 7)
      },
      {
        id: 'edge-missing',
        name: 'Elemento inexistente intermedio: x = 35',
        initialState: {
          args: [{ values: [12, 24, 31, 42, 55, 68, 80], dimF: 7, dimL: 7 }, 7, 35],
          vector: { values: [12, 24, 31, 42, 55, 68, 80], dimF: 7, dimL: 7 }
        },
        expectedSummary: 'Retorna 0',
        verify: (simResult) => verifyBinarySearch(simResult, 0)
      },
      {
        id: 'edge-below-min',
        name: 'Elemento menor que todos: x = 5',
        initialState: {
          args: [{ values: [12, 24, 31, 42, 55, 68, 80], dimF: 7, dimL: 7 }, 7, 5],
          vector: { values: [12, 24, 31, 42, 55, 68, 80], dimF: 7, dimL: 7 }
        },
        expectedSummary: 'Retorna 0',
        verify: (simResult) => verifyBinarySearch(simResult, 0)
      },
      {
        id: 'edge-empty',
        name: 'Vector vacío: dimL = 0',
        initialState: {
          args: [{ values: [null, null, null, null], dimF: 4, dimL: 0 }, 0, 10],
          vector: { values: [null, null, null, null], dimF: 4, dimL: 0 }
        },
        expectedSummary: 'Retorna 0',
        verify: (simResult) => verifyBinarySearch(simResult, 0)
      }
    ]
  },
  {
    id: 'vector-insertar-corrimiento',
    title: 'Inserción con Corrimiento en Vector',
    category: 'Vectores',
    kind: 'vector',
    prompt:
      'Implementá `procedure insertarEnVector(var v: vector; var dimL: integer; dimF: integer; pos: integer; elem: integer; var exito: boolean);` para insertar `elem` en la posición `pos` (1-based) de `v` desplazando hacia la derecha los elementos desde `pos` hasta `dimL`. Si hay espacio (`dimL < dimF`) y la posición es válida (`1 <= pos <= dimL + 1`), debe insertar, incrementar `dimL` y devolver `exito := true`; caso contrario, devolver `exito := false` sin modificar `v` ni `dimL`.',
    starterCode: `procedure insertarEnVector(var v: vector; var dimL: integer; dimF: integer; pos: integer; elem: integer; var exito: boolean);
var
  i: integer;
begin
  { Inicializá exito := false, validá dimL < dimF y 1 <= pos <= dimL + 1, y corré con downto }
end;`,
    solutionCode: getCanonicalCode('vector-insertar-corrimiento'),
    hints: [
      'Empezá con `exito := false;` y validá `(dimL < dimF) and (pos >= 1) and (pos <= dimL + 1)`.',
      'Para no pisar valores al desplazar a la derecha, usá un bucle descendente: `for i := dimL downto pos do v[i + 1] := v[i];`.',
      'Después del corrimiento, escribí `v[pos] := elem;`, incrementá `dimL := dimL + 1;` y marcá `exito := true;`.'
    ],
    mainTest: {
      id: 'main',
      name: 'Inserción en pos = 3: [10, 20, 40, 50, _, _] <- 30',
      initialState: {
        args: [{ values: [10, 20, 40, 50, null, null], dimF: 6, dimL: 4 }, 4, 6, 3, 30],
        vector: { values: [10, 20, 40, 50, null, null], dimF: 6, dimL: 4 }
      },
      expectedSummary: 'v = [10, 20, 30, 40, 50, _], dimL = 5, exito = true',
      verify: (simResult, ast) =>
        verifyVectorInsert(simResult, ast, [10, 20, 30, 40, 50, null], 5, true)
    },
    edgeTests: [
      {
        id: 'edge-start',
        name: 'Insertar al principio (pos = 1)',
        initialState: {
          args: [{ values: [10, 20, 40, 50, null, null], dimF: 6, dimL: 4 }, 4, 6, 1, 5],
          vector: { values: [10, 20, 40, 50, null, null], dimF: 6, dimL: 4 }
        },
        expectedSummary: 'v = [5, 10, 20, 40, 50, _], dimL = 5, exito = true',
        verify: (simResult, ast) =>
          verifyVectorInsert(simResult, ast, [5, 10, 20, 40, 50, null], 5, true)
      },
      {
        id: 'edge-end',
        name: 'Insertar al final lógico (pos = dimL + 1)',
        initialState: {
          args: [{ values: [10, 20, 40, 50, null, null], dimF: 6, dimL: 4 }, 4, 6, 5, 60],
          vector: { values: [10, 20, 40, 50, null, null], dimF: 6, dimL: 4 }
        },
        expectedSummary: 'v = [10, 20, 40, 50, 60, _], dimL = 5, exito = true',
        verify: (simResult, ast) =>
          verifyVectorInsert(simResult, ast, [10, 20, 40, 50, 60, null], 5, true)
      },
      {
        id: 'edge-full',
        name: 'Vector lleno (dimL = dimF = 4)',
        initialState: {
          args: [{ values: [10, 20, 30, 40], dimF: 4, dimL: 4 }, 4, 4, 2, 99],
          vector: { values: [10, 20, 30, 40], dimF: 4, dimL: 4 }
        },
        expectedSummary: 'v = [10, 20, 30, 40], dimL = 4, exito = false',
        verify: (simResult, ast) =>
          verifyVectorInsert(simResult, ast, [10, 20, 30, 40], 4, false)
      },
      {
        id: 'edge-pos-zero',
        name: 'Posición inválida (pos = 0)',
        initialState: {
          args: [{ values: [10, 20, 40, 50, null, null], dimF: 6, dimL: 4 }, 4, 6, 0, 99],
          vector: { values: [10, 20, 40, 50, null, null], dimF: 6, dimL: 4 }
        },
        expectedSummary: 'v = [10, 20, 40, 50, _, _], dimL = 4, exito = false',
        verify: (simResult, ast) =>
          verifyVectorInsert(simResult, ast, [10, 20, 40, 50, null, null], 4, false)
      },
      {
        id: 'edge-pos-out',
        name: 'Posición mayor a dimL + 1 (pos = 6)',
        initialState: {
          args: [{ values: [10, 20, 40, 50, null, null], dimF: 6, dimL: 4 }, 4, 6, 6, 99],
          vector: { values: [10, 20, 40, 50, null, null], dimF: 6, dimL: 4 }
        },
        expectedSummary: 'v = [10, 20, 40, 50, _, _], dimL = 4, exito = false',
        verify: (simResult, ast) =>
          verifyVectorInsert(simResult, ast, [10, 20, 40, 50, null, null], 4, false)
      }
    ]
  }
];

/**
 * Busca un desafío práctico por su identificador.
 * @param {string} id Identificador del desafío.
 * @returns {Object|null} Objeto del desafío o `null` si no existe.
 */
export function getChallengeById(id) {
  return PRACTICE_CHALLENGES.find((challenge) => challenge.id === id) || null;
}

function runSingleTestCase(challenge, testCase, isMain, userCode, ast) {
  const simResult = simulatePascal(userCode, deepClone(testCase.initialState), { maxSteps: 200 });
  let trace = [...simResult.steps];
  const lastLine = trace.at(-1)?.line || ast.body?.line || 1;

  if (!simResult.ok && simResult.error) {
    return {
      id: testCase.id,
      name: testCase.name,
      isMain,
      passed: false,
      error: simResult.error,
      expectedSummary: testCase.expectedSummary,
      actualSummary: simResult.error.message,
      trace
    };
  }

  const checksMemory = challenge.kind === 'list' || challenge.kind === 'corte-control';
  if (checksMemory && simResult.finalState.hasCycle) {
    const cycleError = {
      type: 'memory_cycle',
      line: lastLine,
      message: 'Se detectó un ciclo infinito en los punteros `.sig` de la lista enlazada.'
    };
    trace = appendErrorStep(trace, cycleError, simResult.finalState, lastLine);
    return {
      id: testCase.id,
      name: testCase.name,
      isMain,
      passed: false,
      error: cycleError,
      expectedSummary: testCase.expectedSummary,
      actualSummary: cycleError.message,
      trace
    };
  }

  if (checksMemory && simResult.finalState.orphanNodes.length > 0) {
    const orphans = simResult.finalState.orphanNodes;
    const leakError = {
      type: 'memory_leak',
      code: 'MEMORY_LEAK',
      line: lastLine,
      orphanNodes: [...orphans],
      message: `Fuga de memoria: quedaron ${orphans.length} nodo(s) huérfano(s) sin liberar con dispose (${orphans.join(', ')}).`
    };
    trace = appendErrorStep(trace, leakError, simResult.finalState, lastLine);
    return {
      id: testCase.id,
      name: testCase.name,
      isMain,
      passed: false,
      error: leakError,
      expectedSummary: testCase.expectedSummary,
      actualSummary: leakError.message,
      trace
    };
  }

  const verification = testCase.verify(simResult, ast);
  if (!verification.passed) {
    const assertionError = {
      type: 'assertion',
      line: lastLine,
      message: verification.message
    };
    trace = appendErrorStep(trace, assertionError, simResult.finalState, lastLine);
    return {
      id: testCase.id,
      name: testCase.name,
      isMain,
      passed: false,
      error: assertionError,
      expectedSummary: testCase.expectedSummary,
      actualSummary: verification.actualSummary,
      trace
    };
  }

  return {
    id: testCase.id,
    name: testCase.name,
    isMain,
    passed: true,
    error: null,
    expectedSummary: testCase.expectedSummary,
    actualSummary: verification.actualSummary,
    trace
  };
}

/**
 * Ejecuta y valida el código del estudiante sobre el caso principal y los casos borde del desafío.
 * @param {string} challengeId Identificador del desafío.
 * @param {string} userCode Código fuente Pascal ingresado por el estudiante.
 * @returns {Object} Resultado completo con estado general, traza seleccionada y detalle por test.
 */
export function evaluateChallenge(challengeId, userCode) {
  const challenge = getChallengeById(challengeId);
  if (!challenge) {
    const notFoundError = {
      type: 'not_found',
      line: 1,
      message: `No se encontró ningún desafío con el identificador '${challengeId}'.`
    };
    return {
      passed: false,
      trace: [],
      primaryTrace: [],
      selectedTestId: null,
      error: notFoundError,
      testResults: [],
      summary: notFoundError.message
    };
  }

  let ast;
  try {
    ast = parsePascal(userCode);
  } catch (err) {
    if (err instanceof PascalSyntaxError) {
      const syntaxError = {
        type: 'syntax',
        line: err.line || 1,
        col: err.col || 1,
        message: err.message
      };
      return {
        passed: false,
        trace: [],
        primaryTrace: [],
        selectedTestId: challenge.mainTest.id,
        error: syntaxError,
        testResults: [],
        summary: `Error de sintaxis en la línea ${syntaxError.line}: ${syntaxError.message}`
      };
    }
    throw err;
  }

  const allTests = [
    { testCase: challenge.mainTest, isMain: true },
    ...challenge.edgeTests.map((edgeTest) => ({ testCase: edgeTest, isMain: false }))
  ];

  const testResults = allTests.map(({ testCase, isMain }) =>
    runSingleTestCase(challenge, testCase, isMain, userCode, ast)
  );

  const primaryResult = testResults[0];
  const primaryTrace = primaryResult ? primaryResult.trace : [];
  const firstFailed = testResults.find((res) => !res.passed) || null;
  const passed = firstFailed === null;

  if (passed) {
    const edgeCount = Math.max(0, testResults.length - 1);
    return {
      passed: true,
      trace: primaryTrace,
      primaryTrace,
      selectedTestId: challenge.mainTest.id,
      error: null,
      testResults,
      summary: `¡Excelente! "${challenge.title}" superó los ${testResults.length} casos de prueba (caso principal y ${edgeCount} casos borde) sin errores ni fugas de memoria.`
    };
  }

  const passedCount = testResults.filter((res) => res.passed).length;
  return {
    passed: false,
    trace: firstFailed.trace,
    primaryTrace,
    selectedTestId: firstFailed.id,
    error: firstFailed.error,
    testResults,
    summary: `Pasaron ${passedCount} de ${testResults.length} pruebas. Falló "${firstFailed.name}": ${firstFailed.error?.message || firstFailed.actualSummary}`
  };
}
