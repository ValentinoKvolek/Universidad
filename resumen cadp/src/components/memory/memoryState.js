import { MEMORY_SCENARIOS } from '../../data/memoryData.js';

export const MEMORY_MODES = {
  FUNDAMENTALS: 'fundamentos',
  OPERATIONS: 'operaciones',
  TRAPS: 'trampas',
  SANDBOX: 'sandbox'
};

const VALID_MODES = new Set(Object.values(MEMORY_MODES));
const VALID_INSPECTOR_FOCUSES = new Set(['p', 'p^', 'ambos']);
const INSPECTOR_FOCUS_CYCLE = ['ambos', 'p', 'p^'];
const SANDBOX_VARS = new Set(['p1', 'p2']);

const INITIAL_SANDBOX_LOGS = [
  'Sandbox iniciado. p1 y p2 valen nil en el Stack.'
];

const INITIAL_SANDBOX_DIAGNOSTIC = {
  tone: 'neutral',
  title: 'Sandbox listo para experimentar',
  message:
    'p1 y p2 comienzan en nil en el Stack (8 B estáticos). Ejecutá new(p1) o new(p2) para reservar memoria en el Heap.'
};

/**
 * Parsea un tamaño en formato string (ej. "264B") a bytes numéricos.
 * @param {string|number} sizeStr
 * @returns {number}
 */
export function parseByteSize(sizeStr) {
  if (typeof sizeStr === 'number' && Number.isFinite(sizeStr)) {
    return sizeStr;
  }
  const match = String(sizeStr || '').match(/(\d+)/);
  return match ? Number(match[1]) : 0;
}

function formatByteSize(sizeInput, fallback = '256B') {
  if (typeof sizeInput === 'number' && Number.isFinite(sizeInput)) {
    return `${sizeInput}B`;
  }
  if (typeof sizeInput === 'string' && sizeInput.trim().length > 0) {
    return sizeInput.trim();
  }
  return fallback;
}

function getScenarioById(scenarioId) {
  return MEMORY_SCENARIOS.find((s) => s.id === scenarioId) || MEMORY_SCENARIOS[0];
}

function getFirstScenarioForLevel(level) {
  return MEMORY_SCENARIOS.find((s) => s.level === level) || MEMORY_SCENARIOS[0];
}

function clampStepIndex(scenario, step) {
  const maxStep = Math.max(0, scenario.steps.length - 1);
  const numeric = Number.isFinite(step) ? step : 0;
  return Math.max(0, Math.min(maxStep, numeric));
}

function countStaticBytes(stack) {
  if (Array.isArray(stack)) {
    return stack.reduce((sum, item) => {
      if (item && (item.bytes != null || item.size != null)) {
        return sum + parseByteSize(item.bytes ?? item.size);
      }
      return sum + 4;
    }, 0);
  }
  if (stack && typeof stack === 'object') {
    return Object.keys(stack).length * 4;
  }
  return 0;
}

/**
 * Calcula métricas de memoria uniformes para pasos guiados o estado del Sandbox.
 * @returns {{ staticBytes: number, dynamicActiveBytes: number, leakedBytes: number, totalBytes: number }}
 */
export function computeMemoryTelemetry(input, maybeHeap) {
  let stack = null;
  let heap = [];

  if (maybeHeap !== undefined) {
    stack = input;
    heap = Array.isArray(maybeHeap) ? maybeHeap : [];
  } else if (input && typeof input === 'object') {
    if ('stack' in input || 'heap' in input) {
      stack = input.stack;
      heap = Array.isArray(input.heap) ? input.heap : [];
    } else if ('sandboxStack' in input || 'sandboxHeap' in input) {
      if ('mode' in input && input.mode !== MEMORY_MODES.SANDBOX) {
        const scenario = getScenarioById(input.selectedScenarioId);
        const step =
          scenario.steps[clampStepIndex(scenario, input.stepIndex ?? 0)] ||
          scenario.steps[0];
        stack = step?.stack || [];
        heap = step?.heap || [];
      } else {
        stack = input.sandboxStack || {};
        heap = Array.isArray(input.sandboxHeap) ? input.sandboxHeap : [];
      }
    }
  }

  const staticBytes = countStaticBytes(stack);
  let dynamicActiveBytes = 0;
  let leakedBytes = 0;

  for (const block of heap) {
    if (!block) continue;
    const blockBytes = parseByteSize(block.size);
    if (block.status === 'ACTIVO') {
      dynamicActiveBytes += blockBytes;
    } else if (block.status === 'LEAK') {
      leakedBytes += blockBytes;
    }
  }

  return {
    staticBytes,
    dynamicActiveBytes,
    leakedBytes,
    totalBytes: staticBytes + dynamicActiveBytes + leakedBytes
  };
}

/**
 * Crea el estado inicial del simulador Stack vs Heap para los 4 niveles.
 */
export function createInitialMemoryState({
  initialMode = MEMORY_MODES.FUNDAMENTALS,
  initialScenarioId,
  initialStepIndex = 0,
  initialInspectorFocus = 'ambos'
} = {}) {
  const matchedScenario = initialScenarioId
    ? MEMORY_SCENARIOS.find((s) => s.id === initialScenarioId)
    : null;

  let mode = MEMORY_MODES.FUNDAMENTALS;
  if (VALID_MODES.has(initialMode)) {
    mode = initialMode;
  } else if (initialMode === 'guided') {
    mode = matchedScenario ? matchedScenario.level : MEMORY_MODES.OPERATIONS;
  }

  const scenario =
    matchedScenario ||
    (mode === MEMORY_MODES.OPERATIONS || mode === MEMORY_MODES.TRAPS
      ? getFirstScenarioForLevel(mode)
      : MEMORY_SCENARIOS[0]);

  const inspectorFocus = VALID_INSPECTOR_FOCUSES.has(initialInspectorFocus)
    ? initialInspectorFocus
    : 'ambos';

  return {
    mode,
    inspectorFocus,
    selectedScenarioId: scenario.id,
    stepIndex: clampStepIndex(scenario, initialStepIndex),
    sandboxStack: { p1: 'nil', p2: 'nil' },
    sandboxHeap: [],
    sandboxLogs: [...INITIAL_SANDBOX_LOGS],
    sandboxDiagnostic: { ...INITIAL_SANDBOX_DIAGNOSTIC }
  };
}

function generateUniqueHexAddress(heap) {
  const used = new Set(heap.map((item) => item.address));
  for (let attempt = 0; attempt < 32; attempt += 1) {
    const candidate =
      '0x' + Math.floor(Math.random() * 899 + 100).toString(16).toUpperCase();
    if (!used.has(candidate)) {
      return candidate;
    }
  }
  return `0x${(0x500 + heap.length * 16).toString(16).toUpperCase()}`;
}

function markOrphanLeakIfUnreferenced(stack, heap, varName, oldAddr) {
  if (!oldAddr || oldAddr === 'nil') {
    return { heap, leaked: false };
  }
  const stillReferenced = Object.entries(stack).some(
    ([key, val]) => key !== varName && val === oldAddr
  );
  if (stillReferenced) {
    return { heap, leaked: false };
  }
  const existsActiveInHeap = heap.some(
    (h) => h.address === oldAddr && h.status === 'ACTIVO'
  );
  if (!existsActiveInHeap) {
    return { heap, leaked: false };
  }
  return {
    heap: heap.map((h) =>
      h.address === oldAddr && h.status === 'ACTIVO'
        ? { ...h, status: 'LEAK' }
        : h
    ),
    leaked: true
  };
}

function findActiveHeapBlock(heap, address) {
  if (!address || address === 'nil') return null;
  return heap.find((h) => h.address === address && h.status === 'ACTIVO') || null;
}

function createDiagnostic(tone, title, message) {
  return { tone, title, message };
}

function handleSandboxNew(state, action) {
  const { varName } = action;
  if (!SANDBOX_VARS.has(varName)) return state;

  const blockSize = formatByteSize(action.size, '256B');
  const newAddr = action.address || generateUniqueHexAddress(state.sandboxHeap);
  const oldAddr = state.sandboxStack[varName];
  const { heap: checkedHeap, leaked } = markOrphanLeakIfUnreferenced(
    state.sandboxStack,
    state.sandboxHeap,
    varName,
    oldAddr
  );

  const nextHeap = [
    ...checkedHeap,
    {
      address: newAddr,
      size: blockSize,
      value: 'basura',
      content: `Nodo alocado para ${varName} (sin inicializar)`,
      status: 'ACTIVO'
    }
  ];

  const nextLogs = [
    `new(${varName}): Reservó ${newAddr} (${blockSize}) en Heap; ${varName} apunta a ${newAddr}.`,
    ...(leaked
      ? [
          `⚠️ FUGA DE MEMORIA: ${varName} sobrescribió ${oldAddr} sin dispose() previo.`
        ]
      : []),
    ...state.sandboxLogs
  ];

  const sandboxDiagnostic = leaked
    ? createDiagnostic(
        'warning',
        `Fuga de memoria por doble new(${varName})`,
        `new(${varName}) reservó ${newAddr} (${blockSize}), pero sobrescribió ${oldAddr} sin dispose() previo. El bloque ${oldAddr} quedó huérfano en el Heap.`
      )
    : createDiagnostic(
        'success',
        `Memoria dinámica reservada con new(${varName})`,
        `Se reservó el bloque ${newAddr} (${blockSize}) en el Heap y ${varName} ahora almacena esa dirección en el Stack.`
      );

  return {
    ...state,
    sandboxStack: { ...state.sandboxStack, [varName]: newAddr },
    sandboxHeap: nextHeap,
    sandboxLogs: nextLogs,
    sandboxDiagnostic
  };
}

function handleSandboxSetValue(state, action) {
  const { varName, value } = action;
  if (!SANDBOX_VARS.has(varName)) return state;

  const targetAddr = state.sandboxStack[varName];
  const nextValue = value ?? 0;

  if (!targetAddr || targetAddr === 'nil') {
    return {
      ...state,
      sandboxLogs: [
        `🚨 RTE 204 (ERROR FATAL): ${varName}^ := ${nextValue} sobre un puntero nil provoca fallo de ejecución.`,
        ...state.sandboxLogs
      ],
      sandboxDiagnostic: createDiagnostic(
        'error',
        `RTE 204 · Desreferencia inválida (${varName}^)`,
        `No podés escribir en ${varName}^ porque ${varName} vale nil y no apunta a ningún bloque del Heap. Ejecutá new(${varName}) antes de desreferenciar.`
      )
    };
  }

  const activeBlock = findActiveHeapBlock(state.sandboxHeap, targetAddr);
  if (!activeBlock) {
    return {
      ...state,
      sandboxLogs: [
        `🚨 RTE 204 (ERROR FATAL): ${varName}^ := ${nextValue} sobre puntero colgante ${targetAddr} (memoria ya liberada).`,
        ...state.sandboxLogs
      ],
      sandboxDiagnostic: createDiagnostic(
        'error',
        `RTE 204 · Desreferencia de puntero colgante (${varName}^)`,
        `${varName} conserva la dirección ${targetAddr}, pero ese bloque ya fue liberado con dispose(). Desreferenciar ${varName}^ produce RTE 204.`
      )
    };
  }

  const nextHeap = state.sandboxHeap.map((block) =>
    block.address === targetAddr && block.status === 'ACTIVO'
      ? { ...block, value: nextValue, content: `dato: ${nextValue}` }
      : block
  );

  return {
    ...state,
    sandboxHeap: nextHeap,
    sandboxLogs: [
      `${varName}^ := ${nextValue}: Escrito ${nextValue} en el bloque ${targetAddr} del Heap.`,
      ...state.sandboxLogs
    ],
    sandboxDiagnostic: createDiagnostic(
      'success',
      `Desreferencia exitosa (${varName}^ := ${nextValue})`,
      `Se siguió el puntero ${varName} hasta ${targetAddr} en el Heap y se guardó el valor ${nextValue} sin reservar memoria nueva.`
    )
  };
}

function handleSandboxNil(state, action) {
  const { varName } = action;
  if (!SANDBOX_VARS.has(varName)) return state;

  const oldAddr = state.sandboxStack[varName];
  const nextStack = { ...state.sandboxStack, [varName]: 'nil' };
  const { heap: nextHeap, leaked } = markOrphanLeakIfUnreferenced(
    state.sandboxStack,
    state.sandboxHeap,
    varName,
    oldAddr
  );

  const wasActive = Boolean(findActiveHeapBlock(state.sandboxHeap, oldAddr));
  let logEntry;
  let sandboxDiagnostic;

  if (leaked) {
    logEntry = `⚠️ ${varName} := nil: ¡FUGA DE MEMORIA! Nadie apunta al bloque ${oldAddr} y nunca se hizo dispose().`;
    sandboxDiagnostic = createDiagnostic(
      'warning',
      `Fuga de memoria detectada (${varName} := nil)`,
      `${varName} pasó a nil sin ejecutar dispose(${varName}) previo. El bloque ${oldAddr} sigue ocupado en el Heap sin ninguna referencia.`
    );
  } else if (oldAddr !== 'nil' && wasActive) {
    logEntry = `${varName} := nil: Enlace cortado a nil (el otro puntero conserva ${oldAddr}).`;
    sandboxDiagnostic = createDiagnostic(
      'success',
      `Desacople seguro (${varName} := nil)`,
      `${varName} ahora vale nil, pero no hay fuga porque el otro puntero todavía conserva la referencia a ${oldAddr}.`
    );
  } else if (oldAddr !== 'nil') {
    logEntry = `${varName} := nil: Puntero colgante ${oldAddr} limpiado a nil.`;
    sandboxDiagnostic = createDiagnostic(
      'success',
      `Puntero colgante neutralizado (${varName} := nil)`,
      `${varName} dejó de apuntar a la dirección liberada ${oldAddr} y ahora vale nil de forma segura.`
    );
  } else {
    logEntry = `${varName} := nil: ${varName} ya valía nil.`;
    sandboxDiagnostic = createDiagnostic(
      'neutral',
      `${varName} := nil sin cambios`,
      `${varName} ya valía nil en el Stack; no se modificó ninguna referencia ni bloque del Heap.`
    );
  }

  return {
    ...state,
    sandboxStack: nextStack,
    sandboxHeap: nextHeap,
    sandboxLogs: [logEntry, ...state.sandboxLogs],
    sandboxDiagnostic
  };
}

function handleSandboxDispose(state, action) {
  const { varName } = action;
  if (!SANDBOX_VARS.has(varName)) return state;

  const targetAddr = state.sandboxStack[varName];
  if (!targetAddr || targetAddr === 'nil') {
    return {
      ...state,
      sandboxLogs: [
        `🚨 RTE 204 (ERROR FATAL): dispose(${varName}) sobre un puntero nil provoca fallo de ejecución.`,
        ...state.sandboxLogs
      ],
      sandboxDiagnostic: createDiagnostic(
        'error',
        `RTE 204 · dispose(${varName}) sobre nil`,
        `Error fatal en tiempo de ejecución: ${varName} vale nil. Nunca debe invocarse dispose() sobre un puntero nulo o sin inicializar.`
      )
    };
  }

  const activeBlock = findActiveHeapBlock(state.sandboxHeap, targetAddr);
  if (!activeBlock) {
    return {
      ...state,
      sandboxLogs: [
        `🚨 RTE 204 (ERROR FATAL): dispose(${varName}) sobre puntero colgante ${targetAddr} (memoria ya liberada).`,
        ...state.sandboxLogs
      ],
      sandboxDiagnostic: createDiagnostic(
        'error',
        `RTE 204 · Doble dispose(${varName}) sobre puntero colgante`,
        `Error fatal en tiempo de ejecución: ${varName} apunta a ${targetAddr}, pero esa memoria ya fue liberada anteriormente.`
      )
    };
  }

  return {
    ...state,
    sandboxHeap: state.sandboxHeap.filter((h) => h.address !== targetAddr),
    sandboxLogs: [
      `dispose(${varName}): Memoria ${targetAddr} liberada del Heap. ${varName} conserva ${targetAddr} en Stack (Puntero Colgante) hasta asignarle nil.`,
      ...state.sandboxLogs
    ],
    sandboxDiagnostic: createDiagnostic(
      'warning',
      `Bloque ${targetAddr} liberado · ${varName} quedó colgante`,
      `dispose(${varName}) liberó ${activeBlock.size} en ${targetAddr}, pero ${varName} aún conserva esa dirección en el Stack. Asignale ${varName} := nil para evitar RTE 204.`
    )
  };
}

function handleSandboxAssign(state, action) {
  const { targetVar, sourceVar } = action;
  if (!SANDBOX_VARS.has(targetVar) || !SANDBOX_VARS.has(sourceVar)) {
    return state;
  }

  const oldAddr = state.sandboxStack[targetVar];
  const sourceAddr = state.sandboxStack[sourceVar];
  const nextStack = { ...state.sandboxStack, [targetVar]: sourceAddr };
  const shouldCheckLeak = oldAddr !== sourceAddr;
  const { heap: nextHeap, leaked } = shouldCheckLeak
    ? markOrphanLeakIfUnreferenced(
        state.sandboxStack,
        state.sandboxHeap,
        targetVar,
        oldAddr
      )
    : { heap: state.sandboxHeap, leaked: false };

  const nextLogs = [
    `${targetVar} := ${sourceVar}: ${targetVar} ahora apunta a ${sourceAddr} (compartido con ${sourceVar}).`,
    ...(leaked
      ? [
          `⚠️ FUGA DE MEMORIA: Al reasignar ${targetVar}, el bloque ${oldAddr} quedó huérfano.`
        ]
      : []),
    ...state.sandboxLogs
  ];

  let sandboxDiagnostic;
  if (leaked) {
    sandboxDiagnostic = createDiagnostic(
      'warning',
      `Fuga de memoria por sobrescritura (${targetVar} := ${sourceVar})`,
      `${targetVar} copió ${sourceAddr} de ${sourceVar}, pero pisó su única referencia a ${oldAddr} sin dispose() previo.`
    );
  } else if (sourceAddr === 'nil') {
    sandboxDiagnostic = createDiagnostic(
      'neutral',
      `${targetVar} := ${sourceVar} (ambos en nil)`,
      `${targetVar} copió el valor nil de ${sourceVar}; ninguno apunta actualmente a memoria dinámica.`
    );
  } else {
    sandboxDiagnostic = createDiagnostic(
      'success',
      `Aliasing activo (${targetVar} := ${sourceVar})`,
      `${targetVar} ahora apunta a ${sourceAddr}, compartiendo exactamente el mismo bloque del Heap con ${sourceVar}.`
    );
  }

  return {
    ...state,
    sandboxStack: nextStack,
    sandboxHeap: nextHeap,
    sandboxLogs: nextLogs,
    sandboxDiagnostic
  };
}

/**
 * Reducer puro para escenarios guiados de 4 niveles y laboratorio Sandbox.
 */
export function memoryReducer(state, action) {
  switch (action.type) {
    case 'SET_MODE': {
      const nextMode = action.mode;
      if (!VALID_MODES.has(nextMode)) return state;

      if (
        nextMode === MEMORY_MODES.OPERATIONS ||
        nextMode === MEMORY_MODES.TRAPS
      ) {
        const currentScenario = MEMORY_SCENARIOS.find(
          (s) => s.id === state.selectedScenarioId
        );
        const matchesLevel = currentScenario && currentScenario.level === nextMode;
        if (nextMode === state.mode && matchesLevel) {
          return state;
        }
        const nextScenario = matchesLevel
          ? currentScenario
          : getFirstScenarioForLevel(nextMode);
        return {
          ...state,
          mode: nextMode,
          selectedScenarioId: nextScenario.id,
          stepIndex: 0
        };
      }

      if (nextMode === state.mode) return state;
      return { ...state, mode: nextMode };
    }

    case 'SELECT_SCENARIO': {
      const scenario = MEMORY_SCENARIOS.find((s) => s.id === action.scenarioId);
      if (!scenario) return state;
      return {
        ...state,
        mode: scenario.level,
        selectedScenarioId: scenario.id,
        stepIndex: 0
      };
    }

    case 'SET_STEP': {
      const scenario = getScenarioById(state.selectedScenarioId);
      return {
        ...state,
        stepIndex: clampStepIndex(scenario, action.step)
      };
    }

    case 'PREV_STEP':
      return {
        ...state,
        stepIndex: Math.max(0, state.stepIndex - 1)
      };

    case 'NEXT_STEP': {
      const scenario = getScenarioById(state.selectedScenarioId);
      return {
        ...state,
        stepIndex: clampStepIndex(scenario, state.stepIndex + 1)
      };
    }

    case 'RESET_STEP':
      return { ...state, stepIndex: 0 };

    case 'SET_INSPECTOR_FOCUS': {
      if (action.focus === undefined) {
        const currentIdx = INSPECTOR_FOCUS_CYCLE.indexOf(state.inspectorFocus);
        const nextFocus =
          INSPECTOR_FOCUS_CYCLE[(currentIdx + 1) % INSPECTOR_FOCUS_CYCLE.length];
        return { ...state, inspectorFocus: nextFocus };
      }
      if (!VALID_INSPECTOR_FOCUSES.has(action.focus)) {
        return state;
      }
      return { ...state, inspectorFocus: action.focus };
    }

    case 'SANDBOX_NEW':
      return handleSandboxNew(state, action);

    case 'SANDBOX_SET_VALUE':
      return handleSandboxSetValue(state, action);

    case 'SANDBOX_NIL':
      return handleSandboxNil(state, action);

    case 'SANDBOX_DISPOSE':
      return handleSandboxDispose(state, action);

    case 'SANDBOX_ASSIGN':
      return handleSandboxAssign(state, action);

    case 'SANDBOX_RESET':
      return {
        ...state,
        sandboxStack: { p1: 'nil', p2: 'nil' },
        sandboxHeap: [],
        sandboxLogs: ['Sandbox reiniciado. p1 y p2 valen nil en el Stack.'],
        sandboxDiagnostic: {
          ...INITIAL_SANDBOX_DIAGNOSTIC,
          title: 'Sandbox reiniciado',
          message:
            'p1 y p2 volvieron a nil en el Stack y se limpió todo el Heap dinámico.'
        }
      };

    default:
      return state;
  }
}
