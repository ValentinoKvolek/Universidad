import { parsePascal, PascalSyntaxError } from './pascalParser.js';

export { parsePascal, PascalSyntaxError };

const UNINITIALIZED = Symbol('UNINITIALIZED');

const POINTER_TYPE_HINTS = ['lista', 'puntero', 'ptr', 'nodo', 'tlista', 'tpuntero', 'pnodo'];
const VECTOR_TYPE_HINTS = ['vector', 'tvector', 'arreglo', 'array'];
const SCALAR_NON_POINTER_TYPES = ['integer', 'real', 'boolean', 'char', 'word', 'byte', 'longint'];

/**
 * Error interno controlado para interrumpir la simulación ante fallos de ejecución o límite de pasos.
 */
class SimulationAbortError extends Error {
  /**
   * @param {'runtime' | 'infinite_loop' | 'structural'} type Tipo de error.
   * @param {number} line Línea 1-based donde ocurrió.
   * @param {string} message Mensaje pedagógico en español.
   * @param {string} [code] Código opcional (ej. 'RTE 216', 'RTE 204').
   */
  constructor(type, line, message, code) {
    super(message);
    this.type = type;
    this.line = line;
    if (code !== undefined) {
      this.code = code;
    }
  }
}

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function deepClone(value) {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => deepClone(item));
  }
  const copy = {};
  for (const [k, v] of Object.entries(value)) {
    copy[k] = deepClone(v);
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

function isPointerType(normalizedType) {
  if (!normalizedType) {
    return false;
  }
  return (
    normalizedType.startsWith('^') ||
    POINTER_TYPE_HINTS.some((hint) => normalizedType.includes(hint))
  );
}

function isNonPointerPrimitiveType(normalizedType) {
  if (!normalizedType) {
    return false;
  }
  return (
    SCALAR_NON_POINTER_TYPES.includes(normalizedType) ||
    normalizedType.startsWith('string') ||
    normalizedType.startsWith('cadena')
  );
}

function isVectorType(normalizedType) {
  if (!normalizedType) {
    return false;
  }
  return VECTOR_TYPE_HINTS.some((hint) => normalizedType.includes(hint));
}

function isVectorValue(val) {
  return Boolean(val && typeof val === 'object' && val.__isVector === true);
}

function normalizeVectorInput(rawVec) {
  if (Array.isArray(rawVec)) {
    return {
      __isVector: true,
      values: deepClone(rawVec),
      dimF: rawVec.length,
      initialDimL: null
    };
  }
  if (rawVec && typeof rawVec === 'object' && Array.isArray(rawVec.values)) {
    const dimF = Number.isInteger(rawVec.dimF) ? rawVec.dimF : rawVec.values.length;
    const values = [];
    for (let i = 0; i < dimF; i += 1) {
      values.push(i < rawVec.values.length ? deepClone(rawVec.values[i]) : null);
    }
    return {
      __isVector: true,
      values,
      dimF,
      initialDimL: Number.isInteger(rawVec.dimL) ? rawVec.dimL : null
    };
  }
  return null;
}

function normalizeInitialHeapNode(id, item) {
  return {
    ...deepClone(item),
    id,
    sig: item.sig !== undefined ? item.sig : null,
    sigAssigned: item.sigAssigned !== undefined ? Boolean(item.sigAssigned) : true,
    freed: Boolean(item.freed),
    isNew: Boolean(item.isNew)
  };
}

function normalizeInitialHeap(rawHeap) {
  const heap = {};
  let maxIdNum = 0;

  const trackId = (id) => {
    const match = /^n(\d+)$/i.exec(id);
    if (match) {
      const num = Number.parseInt(match[1], 10);
      if (num > maxIdNum) {
        maxIdNum = num;
      }
    }
  };

  if (Array.isArray(rawHeap)) {
    for (const item of rawHeap) {
      if (!item || typeof item !== 'object' || !item.id) {
        continue;
      }
      const id = String(item.id);
      trackId(id);
      heap[id] = normalizeInitialHeapNode(id, item);
    }
  } else if (rawHeap && typeof rawHeap === 'object') {
    for (const [key, item] of Object.entries(rawHeap)) {
      if (!item || typeof item !== 'object') {
        continue;
      }
      const id = item.id !== undefined ? String(item.id) : String(key);
      trackId(id);
      heap[id] = normalizeInitialHeapNode(id, item);
    }
  }

  return { heap, nextNodeCounter: maxIdNum + 1 };
}

function normalizeArgsMap(rawArgs) {
  const byName = new Map();
  const byIndex = new Map();

  if (Array.isArray(rawArgs)) {
    rawArgs.forEach((val, idx) => {
      byIndex.set(idx, val);
    });
  } else if (rawArgs && typeof rawArgs === 'object') {
    for (const [key, val] of Object.entries(rawArgs)) {
      if (/^\d+$/.test(key)) {
        byIndex.set(Number.parseInt(key, 10), val);
      } else {
        byName.set(key.toLowerCase(), val);
      }
    }
  }

  return { byName, byIndex };
}

function findFieldKey(obj, normalizedField) {
  if (hasOwn(obj, normalizedField)) {
    return normalizedField;
  }
  for (const key of Object.keys(obj)) {
    if (key.toLowerCase() === normalizedField) {
      return key;
    }
  }
  return normalizedField;
}

function formatValueForExplanation(val) {
  if (val === UNINITIALIZED || val === undefined) {
    return 'sin inicializar';
  }
  if (val === null) {
    return 'nil';
  }
  if (typeof val === 'string') {
    return `'${val}'`;
  }
  if (isVectorValue(val)) {
    return `[${val.values.join(', ')}]`;
  }
  return String(val);
}

function formatForOutput(val, width, decimals) {
  let text;
  if (decimals !== null && typeof val === 'number') {
    text = val.toFixed(decimals);
  } else if (val === null) {
    text = 'nil';
  } else if (val === UNINITIALIZED || val === undefined) {
    text = '';
  } else {
    text = String(val);
  }

  if (width !== null && width > text.length) {
    return text.padStart(width, ' ');
  }
  return text;
}

/**
 * Analiza la estructura de listas enlazadas en el Heap: orden de recorrido, ciclos y nodos huérfanos.
 */
function analyzeHeapStructure(heap, headId, reachableRootIds) {
  const listOrder = [];
  const visited = new Set();
  const cycleNodes = new Set();
  let hasCycle = false;

  let curr = headId;
  while (typeof curr === 'string' && hasOwn(heap, curr) && !heap[curr].freed) {
    if (visited.has(curr)) {
      break;
    }
    visited.add(curr);
    listOrder.push(curr);
    curr = heap[curr].sig;
  }

  // Detectar ciclos en todos los nodos no liberados del heap (incluyendo listas secundarias y subgrafos huérfanos)
  const nodeState = new Map();
  for (const id of Object.keys(heap)) {
    if (heap[id].freed || nodeState.has(id)) {
      continue;
    }
    const path = [];
    let nodeCurr = id;
    while (typeof nodeCurr === 'string' && hasOwn(heap, nodeCurr) && !heap[nodeCurr].freed) {
      const state = nodeState.get(nodeCurr);
      if (state === 2) {
        break;
      }
      if (state === 1) {
        hasCycle = true;
        const cycleStart = path.indexOf(nodeCurr);
        if (cycleStart !== -1) {
          for (let i = cycleStart; i < path.length; i += 1) {
            cycleNodes.add(path[i]);
          }
        }
        break;
      }
      nodeState.set(nodeCurr, 1);
      path.push(nodeCurr);
      nodeCurr = heap[nodeCurr].sig;
    }
    for (const visitedId of path) {
      nodeState.set(visitedId, 2);
    }
  }

  const reachable = new Set();
  const queue = [];
  for (const rootId of reachableRootIds) {
    if (typeof rootId === 'string' && hasOwn(heap, rootId) && !heap[rootId].freed && !reachable.has(rootId)) {
      reachable.add(rootId);
      queue.push(rootId);
    }
  }

  while (queue.length > 0) {
    const id = queue.shift();
    const nextId = heap[id].sig;
    if (typeof nextId === 'string' && hasOwn(heap, nextId) && !heap[nextId].freed && !reachable.has(nextId)) {
      reachable.add(nextId);
      queue.push(nextId);
    }
  }

  const orphanNodes = [];
  const heapSnapshot = {};
  for (const [id, node] of Object.entries(heap)) {
    const isOrphan = !node.freed && !reachable.has(id);
    if (isOrphan) {
      orphanNodes.push(id);
    }
    const clonedNode = {};
    for (const [fieldKey, fieldVal] of Object.entries(node)) {
      if (fieldVal !== UNINITIALIZED) {
        clonedNode[fieldKey] = deepClone(fieldVal);
      }
    }
    clonedNode.id = id;
    clonedNode.sig = node.sig !== undefined ? node.sig : null;
    clonedNode.sigAssigned = node.sigAssigned !== undefined ? Boolean(node.sigAssigned) : true;
    clonedNode.freed = Boolean(node.freed);
    clonedNode.isNew = Boolean(node.isNew);
    clonedNode.isOrphan = isOrphan;
    clonedNode.isCycle = cycleNodes.has(id);
    heapSnapshot[id] = clonedNode;
  }

  return {
    heapSnapshot,
    listOrder,
    orphanNodes,
    hasCycle
  };
}

/**
 * Evalúa paso a paso un procedimiento o función Pascal de CADP generando una traza inmutable.
 *
 * @param {string} code Código fuente Pascal.
 * @param {Object} [initialState={}] Estado inicial (`args`, `heap`, `vector`, `l`, etc.).
 * @param {Object} [options={}] Opciones de ejecución (`maxSteps`).
 * @returns {Object} Resultado con `ok`, `steps`, `error` y `finalState`.
 */
export function simulatePascal(code, initialState = {}, options = {}) {
  const maxSteps = Number.isInteger(options?.maxSteps) && options.maxSteps >= 0 ? options.maxSteps : 150;

  let ast;
  try {
    ast = parsePascal(code);
  } catch (err) {
    if (err instanceof PascalSyntaxError) {
      return {
        ok: false,
        steps: [],
        error: {
          type: 'syntax',
          line: err.line || 1,
          message: err.message
        },
        finalState: {
          variables: {},
          returnValue: null,
          heap: {},
          listOrder: [],
          orphanNodes: [],
          hasCycle: false,
          vector: null,
          output: []
        }
      };
    }
    throw err;
  }

  const safeInitial = initialState && typeof initialState === 'object' ? initialState : {};
  const { heap, nextNodeCounter: initialNodeCounter } = normalizeInitialHeap(safeInitial.heap);
  let nextNodeCounter = initialNodeCounter;

  const { byName: argsByName, byIndex: argsByIndex } = normalizeArgsMap(safeInitial.args);
  const initialTopLevelVec = normalizeVectorInput(safeInitial.vector);

  const env = {};
  const declaredTypes = {};
  const paramMeta = new Map();
  const callerArgs = {};
  let primaryVectorName = null;
  let callerVector = initialTopLevelVec ? deepClone(initialTopLevelVec) : null;

  // 1. Vincular parámetros
  ast.params.forEach((param, idx) => {
    const pName = param.normalizedName;
    declaredTypes[pName] = param.normalizedType;
    paramMeta.set(pName, param);

    let rawVal;
    if (argsByName.has(pName)) {
      rawVal = argsByName.get(pName);
    } else if (argsByIndex.has(idx)) {
      rawVal = argsByIndex.get(idx);
    } else if (hasOwn(safeInitial, pName)) {
      rawVal = safeInitial[pName];
    } else if (safeInitial && typeof safeInitial === 'object') {
      const ciKey = Object.keys(safeInitial).find((k) => k.toLowerCase() === pName);
      if (ciKey) {
        rawVal = safeInitial[ciKey];
      }
    }

    if (rawVal === undefined && (isVectorType(param.normalizedType) || pName === 'v') && initialTopLevelVec) {
      rawVal = initialTopLevelVec;
    }

    if (rawVal === undefined && isPointerType(param.normalizedType) && pName === 'l' && safeInitial.heap) {
      rawVal = null;
    }

    const maybeVec = normalizeVectorInput(rawVal);
    if (maybeVec && (isVectorType(param.normalizedType) || pName === 'v' || Array.isArray(rawVal) || Array.isArray(rawVal?.values))) {
      if (!primaryVectorName) {
        primaryVectorName = pName;
      }
      if (!callerVector) {
        callerVector = deepClone(maybeVec);
      }
      env[pName] = deepClone(maybeVec);
      callerArgs[pName] = deepClone(maybeVec);
    } else if (rawVal !== undefined) {
      env[pName] = deepClone(rawVal);
      callerArgs[pName] = deepClone(rawVal);
    } else {
      env[pName] = UNINITIALIZED;
      callerArgs[pName] = UNINITIALIZED;
    }
  });

  // 2. Inicializar variables locales (siempre sin inicializar hasta asignación / new)
  for (const vDecl of ast.variables) {
    const vName = vDecl.normalizedName;
    declaredTypes[vName] = vDecl.normalizedType;
    env[vName] = UNINITIALIZED;
  }

  // 3. Slot de retorno para funciones
  const isFunction = ast.type === 'FunctionDeclaration';
  if (isFunction) {
    declaredTypes[ast.normalizedName] = ast.normalizedReturnType;
    env[ast.normalizedName] = UNINITIALIZED;
  }

  // Determinar puntero cabecera de lista ('l' si existe, o primer puntero)
  let headVarName = null;
  if (hasOwn(env, 'l')) {
    headVarName = 'l';
  } else {
    for (const [name, normType] of Object.entries(declaredTypes)) {
      if (
        isPointerType(normType) ||
        (!isNonPointerPrimitiveType(normType) && typeof env[name] === 'string' && hasOwn(heap, env[name]))
      ) {
        headVarName = name;
        break;
      }
    }
  }

  const output = [];
  let pendingWriteLine = '';
  const steps = [];
  let executedSteps = 0;
  let activeVectorIndex = null;
  let modifiedVectorIndex = null;

  function isPointerVar(varName) {
    if (constantNames.has(varName)) {
      return false;
    }
    const normType = declaredTypes[varName];
    if (isPointerType(normType)) {
      return true;
    }
    if (isNonPointerPrimitiveType(normType)) {
      return false;
    }
    const val = env[varName];
    return typeof val === 'string' && hasOwn(heap, val);
  }

  function getActiveVectorObject() {
    if (primaryVectorName && isVectorValue(env[primaryVectorName])) {
      return env[primaryVectorName];
    }
    for (const val of Object.values(env)) {
      if (isVectorValue(val)) {
        return val;
      }
    }
    return callerVector;
  }

  // 4. Inyectar constantes globales (sin sobreescribir parámetros, variables locales ni retorno)
  const constantNames = new Set();
  if (safeInitial.constants && typeof safeInitial.constants === 'object' && !Array.isArray(safeInitial.constants)) {
    for (const [rawConstName, rawConstVal] of Object.entries(safeInitial.constants)) {
      if (rawConstVal === undefined) {
        continue;
      }
      const cName = rawConstName.toLowerCase();
      if (!hasOwn(env, cName)) {
        env[cName] = deepClone(rawConstVal);
        constantNames.add(cName);
      }
    }
  }

  const activeVectorForConst = getActiveVectorObject();
  if (activeVectorForConst && !hasOwn(env, 'dimf')) {
    const fallbackDimF = safeInitial.dimF ?? activeVectorForConst.dimF;
    if (fallbackDimF !== undefined && fallbackDimF !== null) {
      env.dimf = fallbackDimF;
      constantNames.add('dimf');
    }
  }

  function buildVectorSnapshot(vecObj) {
    if (!vecObj) {
      return null;
    }
    let dimL = vecObj.dimF;
    if (hasOwn(env, 'diml') && Number.isInteger(env.diml)) {
      dimL = env.diml;
    } else if (Number.isInteger(vecObj.initialDimL)) {
      dimL = vecObj.initialDimL;
    } else {
      dimL = vecObj.values.filter((item) => item !== null && item !== undefined).length;
    }
    return {
      values: deepClone(vecObj.values),
      dimF: vecObj.dimF,
      dimL,
      activeIndex: activeVectorIndex,
      modifiedIndex: modifiedVectorIndex
    };
  }

  function captureSnapshot(line, explanation, error = null) {
    const pointers = {};
    const variables = {};

    for (const [name, val] of Object.entries(env)) {
      if (isVectorValue(val)) {
        continue;
      }
      const cleanVal = val === UNINITIALIZED ? undefined : deepClone(val);
      if (isPointerVar(name)) {
        pointers[name] = cleanVal;
      } else {
        variables[name] = cleanVal;
      }
    }

    const headId = headVarName ? env[headVarName] : null;
    const activePtrRoots = [];
    for (const name of Object.keys(pointers)) {
      if (typeof env[name] === 'string') {
        activePtrRoots.push(env[name]);
      }
    }

    const { heapSnapshot, listOrder } = analyzeHeapStructure(
      heap,
      headId,
      activePtrRoots
    );

    const effectiveOutput = pendingWriteLine ? [...output, pendingWriteLine] : [...output];
    const snapshot = {
      stepIndex: steps.length,
      line,
      explanation,
      error: error ? deepClone(error) : null,
      heap: heapSnapshot,
      listOrder,
      pointers,
      vector: buildVectorSnapshot(getActiveVectorObject()),
      variables,
      output: effectiveOutput
    };

    activeVectorIndex = null;
    modifiedVectorIndex = null;

    steps.push(deepFreeze(snapshot));
  }

  function ensureCanAdvance(line) {
    if (executedSteps >= maxSteps) {
      throw new SimulationAbortError(
        'infinite_loop',
        line,
        `Se alcanzó el límite de ${maxSteps} pasos ejecutados en la línea ${line}. Posible bucle infinito (verifique si falta avanzar el puntero o actualizar la variable de control).`
      );
    }
    executedSteps += 1;
  }

  function resolvePointerNode(ptrVal, line, context = null) {
    if (ptrVal === UNINITIALIZED) {
      throw new SimulationAbortError(
        'runtime',
        line,
        `Error en tiempo de ejecución en la línea ${line}: intento de desreferenciar un puntero no inicializado (contiene basura de memoria porque no fue asignado ni reservado con new).`
      );
    }
    if (ptrVal === null) {
      const orderHint = context === 'condition'
        ? ' Verifique el orden de evaluación de izquierda a derecha (coloque "(ptr <> nil)" antes de desreferenciar "ptr^").'
        : '';
      throw new SimulationAbortError(
        'runtime',
        line,
        `Run-time Error 216 (RTE 216) en la línea ${line}: acceso a puntero NIL al intentar desreferenciar memoria.${orderHint}`,
        'RTE 216'
      );
    }
    const node = typeof ptrVal === 'string' && hasOwn(heap, ptrVal) ? heap[ptrVal] : null;
    if (!node || node.freed) {
      throw new SimulationAbortError(
        'runtime',
        line,
        `Run-time Error 204 (RTE 204) en la línea ${line}: acceso a puntero colgante cuyo nodo ('${ptrVal}') ya fue liberado mediante dispose.`,
        'RTE 204'
      );
    }
    return node;
  }

  function ensureInitializedValue(val, label, line) {
    if (val === UNINITIALIZED) {
      throw new SimulationAbortError(
        'runtime',
        line,
        `Error en tiempo de ejecución en la línea ${line}: '${label}' no fue inicializada y contiene basura de memoria.`
      );
    }
    return val;
  }

  function validateVectorAccess(vecObj, indexVal, line) {
    if (!isVectorValue(vecObj)) {
      throw new SimulationAbortError(
        'runtime',
        line,
        `Error en tiempo de ejecución en la línea ${line}: la variable indexada no es un vector válido.`
      );
    }
    const dimF = vecObj.dimF;
    if (indexVal === UNINITIALIZED || typeof indexVal !== 'number' || !Number.isInteger(indexVal)) {
      throw new SimulationAbortError(
        'runtime',
        line,
        `Range Check Error en la línea ${line}: el índice (${formatValueForExplanation(indexVal)}) debe ser un entero dentro del rango válido 1..${dimF}.`,
        'RANGE_CHECK_ERROR'
      );
    }
    if (indexVal < 1 || indexVal > dimF) {
      throw new SimulationAbortError(
        'runtime',
        line,
        `Range Check Error en la línea ${line}: índice ${indexVal} fuera de rango (los límites válidos son 1..${dimF}).`,
        'RANGE_CHECK_ERROR'
      );
    }
  }

  function evaluate(node, evalContext = {}) {
    const effectiveLine = evalContext.conditionLine ?? node.line;

    switch (node.type) {
      case 'NumberLiteral':
      case 'StringLiteral':
      case 'BooleanLiteral':
        return node.value;

      case 'NilLiteral':
        return null;

      case 'Identifier': {
        if (!hasOwn(env, node.normalizedName)) {
          throw new SimulationAbortError(
            'runtime',
            effectiveLine,
            `Error en tiempo de ejecución en la línea ${effectiveLine}: identificador '${node.name}' no declarado.`
          );
        }
        return env[node.normalizedName];
      }

      case 'Dereference': {
        const ptrVal = evaluate(node.expression, evalContext);
        return resolvePointerNode(ptrVal, effectiveLine, evalContext.inCondition ? 'condition' : null);
      }

      case 'FieldAccess': {
        const targetObj = evaluate(node.object, evalContext);
        if (targetObj === UNINITIALIZED || targetObj === null || typeof targetObj !== 'object') {
          throw new SimulationAbortError(
            'runtime',
            effectiveLine,
            `Error en tiempo de ejecución en la línea ${effectiveLine}: no se puede acceder al campo '.${node.field}' sobre un valor inválido.`
          );
        }
        const key = findFieldKey(targetObj, node.normalizedField);
        return hasOwn(targetObj, key) ? targetObj[key] : UNINITIALIZED;
      }

      case 'IndexAccess': {
        const vecObj = evaluate(node.object, evalContext);
        const idxVal = evaluate(node.index, evalContext);
        validateVectorAccess(vecObj, idxVal, effectiveLine);
        activeVectorIndex = idxVal;
        return vecObj.values[idxVal - 1];
      }

      case 'UnaryExpression': {
        const operand = evaluate(node.operand, evalContext);
        if (node.operator === 'not') {
          ensureInitializedValue(operand, 'expresión booleana', effectiveLine);
          return !operand;
        }
        ensureInitializedValue(operand, 'expresión numérica', effectiveLine);
        if (typeof operand !== 'number') {
          throw new SimulationAbortError(
            'runtime',
            effectiveLine,
            `Error en tiempo de ejecución en la línea ${effectiveLine}: el operador unario '${node.operator}' requiere un operando numérico.`
          );
        }
        return node.operator === '-' ? -operand : +operand;
      }

      case 'BinaryExpression': {
        const op = node.operator;

        // Cortocircuito estricto de izquierda a derecha para 'and' y 'or'
        if (op === 'and') {
          const leftVal = evaluate(node.left, evalContext);
          ensureInitializedValue(leftVal, 'operando izquierdo de and', effectiveLine);
          if (typeof leftVal !== 'boolean') {
            throw new SimulationAbortError(
              'runtime',
              effectiveLine,
              `Error en tiempo de ejecución en la línea ${effectiveLine}: el operador 'and' requiere operandos booleanos.`
            );
          }
          if (!leftVal) {
            return false;
          }
          const rightVal = evaluate(node.right, evalContext);
          ensureInitializedValue(rightVal, 'operando derecho de and', effectiveLine);
          if (typeof rightVal !== 'boolean') {
            throw new SimulationAbortError(
              'runtime',
              effectiveLine,
              `Error en tiempo de ejecución en la línea ${effectiveLine}: el operador 'and' requiere operandos booleanos.`
            );
          }
          return rightVal;
        }

        if (op === 'or') {
          const leftVal = evaluate(node.left, evalContext);
          ensureInitializedValue(leftVal, 'operando izquierdo de or', effectiveLine);
          if (typeof leftVal !== 'boolean') {
            throw new SimulationAbortError(
              'runtime',
              effectiveLine,
              `Error en tiempo de ejecución en la línea ${effectiveLine}: el operador 'or' requiere operandos booleanos.`
            );
          }
          if (leftVal) {
            return true;
          }
          const rightVal = evaluate(node.right, evalContext);
          ensureInitializedValue(rightVal, 'operando derecho de or', effectiveLine);
          if (typeof rightVal !== 'boolean') {
            throw new SimulationAbortError(
              'runtime',
              effectiveLine,
              `Error en tiempo de ejecución en la línea ${effectiveLine}: el operador 'or' requiere operandos booleanos.`
            );
          }
          return rightVal;
        }

        const left = evaluate(node.left, evalContext);
        const right = evaluate(node.right, evalContext);

        ensureInitializedValue(left, 'operando izquierdo', effectiveLine);
        ensureInitializedValue(right, 'operando derecho', effectiveLine);

        if (op === '=') {
          return left === right;
        }
        if (op === '<>') {
          return left !== right;
        }

        switch (op) {
          case '<':
            return left < right;
          case '<=':
            return left <= right;
          case '>':
            return left > right;
          case '>=':
            return left >= right;
          case '+':
            return left + right;
          case '-':
            return left - right;
          case '*':
            return left * right;
          case '/':
            if (right === 0) {
              throw new SimulationAbortError(
                'runtime',
                effectiveLine,
                `Run-time Error 200 en la línea ${effectiveLine}: división por cero.`,
                'RTE 200'
              );
            }
            return left / right;
          case 'div':
            if (right === 0) {
              throw new SimulationAbortError(
                'runtime',
                effectiveLine,
                `Run-time Error 200 en la línea ${effectiveLine}: división entera (div) por cero.`,
                'RTE 200'
              );
            }
            return Math.trunc(left / right);
          case 'mod':
            if (right === 0) {
              throw new SimulationAbortError(
                'runtime',
                effectiveLine,
                `Run-time Error 200 en la línea ${effectiveLine}: módulo (mod) por cero.`,
                'RTE 200'
              );
            }
            return left % right;
          default:
            throw new SimulationAbortError(
              'runtime',
              effectiveLine,
              `Operador no soportado '${op}' en la línea ${effectiveLine}.`
            );
        }
      }

      case 'CallExpression': {
        return evaluateBuiltinFunction(node, evalContext);
      }

      default:
        throw new SimulationAbortError(
          'runtime',
          effectiveLine,
          `Expresión AST no soportada '${node.type}' en la línea ${effectiveLine}.`
        );
    }
  }

  function evaluateBuiltinFunction(node, evalContext) {
    const name = node.normalizedCallee;
    const args = node.args.map((arg) => evaluate(arg, evalContext));
    const line = evalContext.conditionLine ?? node.line;

    switch (name) {
      case 'abs':
        return Math.abs(ensureInitializedValue(args[0], 'abs', line));
      case 'sqr': {
        const v = ensureInitializedValue(args[0], 'sqr', line);
        return v * v;
      }
      case 'sqrt':
        return Math.sqrt(ensureInitializedValue(args[0], 'sqrt', line));
      case 'trunc':
        return Math.trunc(ensureInitializedValue(args[0], 'trunc', line));
      case 'round':
        return Math.round(ensureInitializedValue(args[0], 'round', line));
      case 'odd':
        return Math.abs(ensureInitializedValue(args[0], 'odd', line)) % 2 === 1;
      case 'succ':
        return ensureInitializedValue(args[0], 'succ', line) + 1;
      case 'pred':
        return ensureInitializedValue(args[0], 'pred', line) - 1;
      case 'length':
        return String(ensureInitializedValue(args[0], 'length', line)).length;
      case 'ord': {
        const v = ensureInitializedValue(args[0], 'ord', line);
        return typeof v === 'string' ? v.charCodeAt(0) : Number(v);
      }
      case 'chr':
        return String.fromCharCode(ensureInitializedValue(args[0], 'chr', line));
      case 'upcase':
        return String(ensureInitializedValue(args[0], 'upcase', line)).toUpperCase();
      case 'lowercase':
        return String(ensureInitializedValue(args[0], 'lowercase', line)).toLowerCase();
      default:
        throw new SimulationAbortError(
          'runtime',
          line,
          `Función '${node.callee}' no definida o no soportada en la línea ${line}.`
        );
    }
  }

  function resolveWritableContainer(node, line) {
    if (node.type === 'Identifier') {
      if (!hasOwn(env, node.normalizedName)) {
        throw new SimulationAbortError(
          'runtime',
          line,
          `Error en tiempo de ejecución en la línea ${line}: variable '${node.name}' no declarada.`
        );
      }
      if (constantNames.has(node.normalizedName)) {
        throw new SimulationAbortError(
          'runtime',
          line,
          `Error en tiempo de ejecución en la línea ${line}: no se puede modificar la constante '${node.name}'.`
        );
      }
      return {
        get: () => env[node.normalizedName],
        set: (val) => {
          env[node.normalizedName] = val;
        },
        label: node.name
      };
    }

    if (node.type === 'IndexAccess') {
      const vecObj = evaluate(node.object);
      const idxVal = evaluate(node.index);
      validateVectorAccess(vecObj, idxVal, line);
      return {
        get: () => vecObj.values[idxVal - 1],
        set: (val) => {
          vecObj.values[idxVal - 1] = val;
          activeVectorIndex = idxVal;
          modifiedVectorIndex = idxVal;
        },
        label: `${node.object.name || 'v'}[${idxVal}]`
      };
    }

    if (node.type === 'Dereference') {
      const ptrVal = evaluate(node.expression);
      const heapNode = resolvePointerNode(ptrVal, line);
      return {
        get: () => heapNode,
        set: (val) => {
          if (val && typeof val === 'object' && !Array.isArray(val)) {
            const cloned = deepClone(val);
            const hasExplicitSig = hasOwn(cloned, 'sig');
            const clonedSigAssigned = hasOwn(cloned, 'sigAssigned') ? Boolean(cloned.sigAssigned) : hasExplicitSig;
            delete cloned.id;
            delete cloned.freed;
            delete cloned.isNew;
            delete cloned.sigAssigned;
            for (const existingKey of Object.keys(heapNode)) {
              if (
                existingKey !== 'id' &&
                existingKey !== 'freed' &&
                existingKey !== 'isNew' &&
                existingKey !== 'sigAssigned'
              ) {
                delete heapNode[existingKey];
              }
            }
            Object.assign(heapNode, cloned);
            if (!hasOwn(heapNode, 'sig')) {
              heapNode.sig = null;
            }
            if (hasExplicitSig) {
              heapNode.sigAssigned = clonedSigAssigned;
            }
          } else {
            heapNode.value = val;
          }
        },
        label: `${node.expression.name || 'ptr'}^`
      };
    }

    if (node.type === 'FieldAccess') {
      let containerObj;
      let isHeapNodeTarget = false;
      if (node.object.type === 'Dereference') {
        const ptrVal = evaluate(node.object.expression);
        containerObj = resolvePointerNode(ptrVal, line);
        isHeapNodeTarget = true;
      } else if (
        node.object.type === 'FieldAccess' ||
        node.object.type === 'Identifier' ||
        node.object.type === 'IndexAccess'
      ) {
        if (
          node.object.type === 'Identifier' &&
          hasOwn(declaredTypes, node.object.normalizedName) &&
          isPointerType(declaredTypes[node.object.normalizedName])
        ) {
          throw new SimulationAbortError(
            'runtime',
            line,
            `Error en tiempo de ejecución en la línea ${line}: '${node.object.name}' es un puntero y requiere desreferencia ('${node.object.name}^.${node.field}') para acceder al campo.`
          );
        }
        const parentRef = resolveWritableContainer(node.object, line);
        let current = parentRef.get();
        if (
          current === UNINITIALIZED ||
          current === undefined ||
          (current === null && node.object.type !== 'Identifier')
        ) {
          current = {};
          parentRef.set(current);
        } else if (current === null || typeof current !== 'object' || isVectorValue(current)) {
          throw new SimulationAbortError(
            'runtime',
            line,
            `Error en tiempo de ejecución en la línea ${line}: no se puede asignar al campo '.${node.field}' sobre un valor que no es un registro.`
          );
        }
        containerObj = current;
      } else {
        containerObj = evaluate(node.object);
        if (containerObj === UNINITIALIZED || containerObj === null || typeof containerObj !== 'object' || isVectorValue(containerObj)) {
          throw new SimulationAbortError(
            'runtime',
            line,
            `Error en tiempo de ejecución en la línea ${line}: no se puede asignar al campo '.${node.field}' sobre un registro no inicializado.`
          );
        }
      }

      const key = findFieldKey(containerObj, node.normalizedField);
      return {
        get: () => (hasOwn(containerObj, key) ? containerObj[key] : UNINITIALIZED),
        set: (val) => {
          containerObj[key] = val;
          if (isHeapNodeTarget && key.toLowerCase() === 'sig') {
            containerObj.sigAssigned = true;
          }
        },
        label: `.${node.field}`
      };
    }

    throw new SimulationAbortError(
      'runtime',
      line,
      `Error en tiempo de ejecución en la línea ${line}: destino de asignación inválido.`
    );
  }

  function formatArgLabel(argNode) {
    if (!argNode) {
      return 'puntero';
    }
    switch (argNode.type) {
      case 'NilLiteral':
        return 'nil';
      case 'Identifier':
        return argNode.name;
      case 'FieldAccess':
        return `${formatArgLabel(argNode.object)}.${argNode.field}`;
      case 'Dereference':
        return `${formatArgLabel(argNode.expression)}^`;
      case 'IndexAccess':
        return `${formatArgLabel(argNode.object)}[...]`;
      default:
        return 'puntero';
    }
  }

  function evaluateCondition(conditionNode, line, label) {
    const rawVal = evaluate(conditionNode, { inCondition: true, conditionLine: line });
    const initializedVal = ensureInitializedValue(rawVal, label, line);
    if (typeof initializedVal !== 'boolean') {
      throw new SimulationAbortError(
        'runtime',
        line,
        `Error en tiempo de ejecución en la línea ${line}: la condición de '${label}' debe evaluar a boolean (se obtuvo ${formatValueForExplanation(initializedVal)}).`
      );
    }
    return initializedVal;
  }

  function executeCallStatement(stmt) {
    const name = stmt.normalizedCallee;
    const line = stmt.line;

    if (name === 'new') {
      if (stmt.args.length !== 1) {
        throw new SimulationAbortError('runtime', line, `new() espera exactamente 1 argumento en la línea ${line}.`);
      }
      const target = resolveWritableContainer(stmt.args[0], line);
      let newId = `n${nextNodeCounter}`;
      nextNodeCounter += 1;
      while (hasOwn(heap, newId)) {
        newId = `n${nextNodeCounter}`;
        nextNodeCounter += 1;
      }
      heap[newId] = {
        id: newId,
        sig: null,
        sigAssigned: false,
        freed: false,
        isNew: true
      };
      target.set(newId);
      captureSnapshot(line, `new(${target.label}): se reserva el nodo '${newId}' en el Heap y ${target.label} apunta a él.`);
      return;
    }

    if (name === 'dispose') {
      if (stmt.args.length !== 1) {
        throw new SimulationAbortError('runtime', line, `dispose() espera exactamente 1 argumento en la línea ${line}.`);
      }
      const argNode = stmt.args[0];
      const label = formatArgLabel(argNode);
      const ptrVal = evaluate(argNode);

      if (ptrVal === UNINITIALIZED) {
        throw new SimulationAbortError(
          'runtime',
          line,
          `Run-time Error 204 (RTE 204) en la línea ${line}: dispose sobre puntero no inicializado '${label}'.`,
          'RTE 204'
        );
      }
      if (ptrVal === null) {
        throw new SimulationAbortError(
          'runtime',
          line,
          `Run-time Error 204 (RTE 204) en la línea ${line}: no se puede ejecutar dispose(nil) sobre '${label}'.`,
          'RTE 204'
        );
      }
      const node = typeof ptrVal === 'string' && hasOwn(heap, ptrVal) ? heap[ptrVal] : null;
      if (!node || node.freed) {
        throw new SimulationAbortError(
          'runtime',
          line,
          `Run-time Error 204 (RTE 204) en la línea ${line}: doble dispose o liberación de puntero colgante '${label}' ('${ptrVal}').`,
          'RTE 204'
        );
      }

      node.freed = true;
      captureSnapshot(
        line,
        `dispose(${label}): se libera el nodo '${ptrVal}' en el Heap (freed = true). '${label}' queda como puntero colgante.`
      );
      return;
    }

    if (name === 'write' || name === 'writeln') {
      let chunk = '';
      for (const arg of stmt.args) {
        if (arg.type === 'FormattedExpression') {
          const val = evaluate(arg.expression);
          const w = arg.width ? evaluate(arg.width) : null;
          const d = arg.decimals ? evaluate(arg.decimals) : null;
          chunk += formatForOutput(val, w, d);
        } else {
          const val = evaluate(arg);
          chunk += formatForOutput(val, null, null);
        }
      }
      pendingWriteLine += chunk;
      if (name === 'writeln') {
        output.push(pendingWriteLine);
        pendingWriteLine = '';
      }
      captureSnapshot(line, `${name}(...): salida actual "${output.at(-1) ?? pendingWriteLine}".`);
      return;
    }

    if (name === 'inc' || name === 'dec') {
      if (stmt.args.length < 1 || stmt.args.length > 2) {
        throw new SimulationAbortError('runtime', line, `${name}() espera 1 o 2 argumentos en la línea ${line}.`);
      }
      const target = resolveWritableContainer(stmt.args[0], line);
      const current = ensureInitializedValue(target.get(), target.label, line);
      const delta = stmt.args.length === 2 ? ensureInitializedValue(evaluate(stmt.args[1]), name, line) : 1;
      const nextVal = name === 'inc' ? current + delta : current - delta;
      target.set(nextVal);
      captureSnapshot(line, `${name}(${target.label}): ${target.label} pasa a valer ${nextVal}.`);
      return;
    }

    throw new SimulationAbortError(
      'runtime',
      line,
      `Procedimiento '${stmt.callee}' no definido o no soportado en la línea ${line}.`
    );
  }

  function executeStatement(stmt) {
    switch (stmt.type) {
      case 'Block': {
        for (const inner of stmt.statements) {
          executeStatement(inner);
        }
        return;
      }

      case 'AssignmentStatement': {
        ensureCanAdvance(stmt.line);
        const val = ensureInitializedValue(
          evaluate(stmt.value),
          'expresión asignada',
          stmt.line
        );
        const target = resolveWritableContainer(stmt.target, stmt.line);
        target.set(val !== null && typeof val === 'object' ? deepClone(val) : val);
        captureSnapshot(
          stmt.line,
          `${target.label} := ${formatValueForExplanation(val)}`
        );
        return;
      }

      case 'CallStatement': {
        ensureCanAdvance(stmt.line);
        executeCallStatement(stmt);
        return;
      }

      case 'IfStatement': {
        ensureCanAdvance(stmt.line);
        const condResult = evaluateCondition(stmt.condition, stmt.line, 'if');
        captureSnapshot(
          stmt.line,
          `Condición if evaluada a ${condResult ? 'verdadero' : 'falso'}.`
        );
        if (condResult) {
          executeStatement(stmt.thenBranch);
        } else if (stmt.elseBranch) {
          executeStatement(stmt.elseBranch);
        }
        return;
      }

      case 'WhileStatement': {
        while (true) {
          ensureCanAdvance(stmt.line);
          const condResult = evaluateCondition(stmt.condition, stmt.line, 'while');
          captureSnapshot(
            stmt.line,
            `Condición while evaluada a ${condResult ? 'verdadero (entra al bucle)' : 'falso (sale del bucle)'}.`
          );
          if (!condResult) {
            break;
          }
          executeStatement(stmt.body);
        }
        return;
      }

      case 'ForStatement': {
        const startVal = ensureInitializedValue(evaluate(stmt.start), 'inicio de for', stmt.line);
        const endVal = ensureInitializedValue(evaluate(stmt.end), 'fin de for', stmt.line);
        if (typeof startVal !== 'number' || typeof endVal !== 'number') {
          throw new SimulationAbortError(
            'runtime',
            stmt.line,
            `Error en tiempo de ejecución en la línea ${stmt.line}: los límites del bucle for deben ser numéricos.`
          );
        }
        const stepDelta = stmt.direction === 'to' ? 1 : -1;
        const loopVar = resolveWritableContainer(stmt.variable, stmt.line);

        for (
          let current = startVal;
          stmt.direction === 'to' ? current <= endVal : current >= endVal;
          current += stepDelta
        ) {
          ensureCanAdvance(stmt.line);
          loopVar.set(current);
          captureSnapshot(
            stmt.line,
            `Bucle for: ${loopVar.label} := ${current} (límite ${endVal}).`
          );
          executeStatement(stmt.body);
        }
        return;
      }

      case 'RepeatStatement': {
        while (true) {
          for (const inner of stmt.statements) {
            executeStatement(inner);
          }
          const condLine = stmt.condition.line || stmt.line;
          ensureCanAdvance(condLine);
          const condResult = evaluateCondition(stmt.condition, condLine, 'until');
          captureSnapshot(
            condLine,
            `Condición until evaluada a ${condResult ? 'verdadero (sale del bucle)' : 'falso (continúa)'}.`
          );
          if (condResult) {
            break;
          }
        }
        return;
      }

      default:
        throw new SimulationAbortError(
          'runtime',
          stmt.line,
          `Sentencia AST no soportada '${stmt.type}' en la línea ${stmt.line}.`
        );
    }
  }

  function buildFinalState(finalHeadId, survivingRootIds, finalVectorObj) {
    const finalVars = {};
    for (const [name, val] of Object.entries(env)) {
      if (!isVectorValue(val)) {
        finalVars[name] = val === UNINITIALIZED ? undefined : deepClone(val);
      }
    }

    const { heapSnapshot, listOrder, orphanNodes, hasCycle } = analyzeHeapStructure(
      heap,
      finalHeadId,
      survivingRootIds
    );

    const finalOutput = pendingWriteLine ? [...output, pendingWriteLine] : [...output];
    const returnValue = isFunction && env[ast.normalizedName] !== UNINITIALIZED
      ? deepClone(env[ast.normalizedName])
      : null;

    return {
      variables: finalVars,
      returnValue,
      heap: heapSnapshot,
      listOrder,
      orphanNodes,
      hasCycle,
      vector: finalVectorObj ? deepClone(finalVectorObj.values) : null,
      output: finalOutput
    };
  }

  // Paso 0: snapshot inicial antes de ejecutar el cuerpo
  captureSnapshot(
    ast.body.line || ast.line,
    `Estado inicial previo a ejecutar ${ast.name}.`
  );

  try {
    executeStatement(ast.body);

    if (pendingWriteLine) {
      output.push(pendingWriteLine);
      pendingWriteLine = '';
    }

    // Al salir normalmente, las variables locales desaparecen y los parámetros por valor conservan el puntero del invocador
    let finalHeadId = null;
    if (headVarName && paramMeta.has(headVarName)) {
      const meta = paramMeta.get(headVarName);
      finalHeadId = meta.byRef ? env[headVarName] : callerArgs[headVarName];
    } else if (isFunction && isPointerVar(ast.normalizedName)) {
      finalHeadId = env[ast.normalizedName];
    }

    const survivingRootIds = [];
    if (typeof finalHeadId === 'string' && hasOwn(heap, finalHeadId)) {
      survivingRootIds.push(finalHeadId);
    }
    for (const param of ast.params) {
      const pName = param.normalizedName;
      const rootVal = param.byRef ? env[pName] : callerArgs[pName];
      const looksLikePointer =
        isPointerType(param.normalizedType) ||
        (!isNonPointerPrimitiveType(param.normalizedType) &&
          typeof rootVal === 'string' &&
          hasOwn(heap, rootVal));
      if (looksLikePointer && typeof rootVal === 'string' && hasOwn(heap, rootVal)) {
        survivingRootIds.push(rootVal);
      }
    }
    if (
      isFunction &&
      isPointerVar(ast.normalizedName) &&
      typeof env[ast.normalizedName] === 'string' &&
      hasOwn(heap, env[ast.normalizedName])
    ) {
      survivingRootIds.push(env[ast.normalizedName]);
    }

    let finalVectorObj = getActiveVectorObject();
    if (primaryVectorName) {
      const vecMeta = paramMeta.get(primaryVectorName);
      if (vecMeta && !vecMeta.byRef) {
        finalVectorObj = callerVector;
      }
    }

    return {
      ok: true,
      steps,
      error: null,
      finalState: buildFinalState(finalHeadId, survivingRootIds, finalVectorObj)
    };
  } catch (err) {
    if (err instanceof SimulationAbortError) {
      const errorObj = {
        type: err.type,
        ...(err.code ? { code: err.code } : {}),
        line: err.line,
        message: err.message
      };

      captureSnapshot(err.line, err.message, errorObj);

      const headId = headVarName ? env[headVarName] : null;
      const activePtrRoots = [];
      for (const [name, val] of Object.entries(env)) {
        if (isPointerVar(name) && typeof val === 'string') {
          activePtrRoots.push(val);
        }
      }

      return {
        ok: false,
        steps,
        error: errorObj,
        finalState: buildFinalState(headId, activePtrRoots, getActiveVectorObject())
      };
    }
    throw err;
  }
}
