import React, { useReducer } from 'react';
import { MEMORY_SCENARIOS } from '../data/memoryData.js';
import {
  Layers,
  Database,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  ArrowRight,
  ArrowLeft,
  Terminal,
  Code2,
  Cpu
} from 'lucide-react';

export const MEMORY_MODES = {
  GUIDED: 'guided',
  SANDBOX: 'sandbox'
};

const INITIAL_SANDBOX_LOGS = [
  'Sandbox iniciado. p1 y p2 valen nil en el Stack.'
];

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

/**
 * Crea el estado inicial del simulador Stack vs Heap.
 */
export function createInitialMemoryState({
  initialMode = MEMORY_MODES.GUIDED,
  initialScenarioId,
  initialStepIndex = 0
} = {}) {
  const mode =
    initialMode === MEMORY_MODES.SANDBOX
      ? MEMORY_MODES.SANDBOX
      : MEMORY_MODES.GUIDED;
  const scenario =
    MEMORY_SCENARIOS.find((s) => s.id === initialScenarioId) ||
    MEMORY_SCENARIOS[0];
  const maxStep = Math.max(0, scenario.steps.length - 1);
  const stepIndex = Math.max(0, Math.min(maxStep, initialStepIndex));

  return {
    mode,
    selectedScenarioId: scenario.id,
    stepIndex,
    sandboxStack: { p1: 'nil', p2: 'nil' },
    sandboxHeap: [],
    sandboxLogs: [...INITIAL_SANDBOX_LOGS]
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
  const existsInHeap = heap.some((h) => h.address === oldAddr);
  if (!existsInHeap) {
    return { heap, leaked: false };
  }
  return {
    heap: heap.map((h) =>
      h.address === oldAddr ? { ...h, status: 'LEAK' } : h
    ),
    leaked: true
  };
}

/**
 * Reducer puro para escenarios guiados y laboratorio Sandbox.
 */
export function memoryReducer(state, action) {
  switch (action.type) {
    case 'SET_MODE': {
      const nextMode =
        action.mode === MEMORY_MODES.SANDBOX
          ? MEMORY_MODES.SANDBOX
          : MEMORY_MODES.GUIDED;
      if (nextMode === state.mode) return state;
      return { ...state, mode: nextMode };
    }

    case 'SELECT_SCENARIO': {
      const scenario = MEMORY_SCENARIOS.find((s) => s.id === action.scenarioId);
      if (!scenario) return state;
      return {
        ...state,
        selectedScenarioId: scenario.id,
        stepIndex: 0
      };
    }

    case 'SET_STEP': {
      const scenario =
        MEMORY_SCENARIOS.find((s) => s.id === state.selectedScenarioId) ||
        MEMORY_SCENARIOS[0];
      const maxStep = Math.max(0, scenario.steps.length - 1);
      return {
        ...state,
        stepIndex: Math.max(0, Math.min(maxStep, action.step))
      };
    }

    case 'PREV_STEP':
      return {
        ...state,
        stepIndex: Math.max(0, state.stepIndex - 1)
      };

    case 'NEXT_STEP': {
      const scenario =
        MEMORY_SCENARIOS.find((s) => s.id === state.selectedScenarioId) ||
        MEMORY_SCENARIOS[0];
      const maxStep = Math.max(0, scenario.steps.length - 1);
      return {
        ...state,
        stepIndex: Math.min(maxStep, state.stepIndex + 1)
      };
    }

    case 'RESET_STEP':
      return { ...state, stepIndex: 0 };

    case 'SANDBOX_NEW': {
      const { varName } = action;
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
          size: '256B',
          content: `Nodo alocado para ${varName}`,
          status: 'ACTIVO'
        }
      ];
      const nextLogs = [
        `new(${varName}): Reservó ${newAddr} (256B) en Heap; ${varName} apunta a ${newAddr}.`,
        ...(leaked
          ? [
              `⚠️ FUGA DE MEMORIA: ${varName} sobrescribió ${oldAddr} sin dispose() previo.`
            ]
          : []),
        ...state.sandboxLogs
      ];
      return {
        ...state,
        sandboxStack: { ...state.sandboxStack, [varName]: newAddr },
        sandboxHeap: nextHeap,
        sandboxLogs: nextLogs
      };
    }

    case 'SANDBOX_NIL': {
      const { varName } = action;
      const oldAddr = state.sandboxStack[varName];
      const nextStack = { ...state.sandboxStack, [varName]: 'nil' };
      const { heap: nextHeap, leaked } = markOrphanLeakIfUnreferenced(
        state.sandboxStack,
        state.sandboxHeap,
        varName,
        oldAddr
      );
      const logEntry = leaked
        ? `⚠️ ${varName} := nil: ¡FUGA DE MEMORIA! Nadie apunta al bloque ${oldAddr} y nunca se hizo dispose().`
        : `${varName} := nil: Enlace cortado a nil.`;
      return {
        ...state,
        sandboxStack: nextStack,
        sandboxHeap: nextHeap,
        sandboxLogs: [logEntry, ...state.sandboxLogs]
      };
    }

    case 'SANDBOX_DISPOSE': {
      const { varName } = action;
      const targetAddr = state.sandboxStack[varName];
      if (!targetAddr || targetAddr === 'nil') {
        return {
          ...state,
          sandboxLogs: [
            `🚨 RTE 204 (ERROR FATAL): dispose(${varName}) sobre un puntero nil provoca fallo de ejecución.`,
            ...state.sandboxLogs
          ]
        };
      }
      const blockExists = state.sandboxHeap.some(
        (h) => h.address === targetAddr
      );
      if (!blockExists) {
        return {
          ...state,
          sandboxLogs: [
            `🚨 RTE 204 (ERROR FATAL): dispose(${varName}) sobre puntero colgante ${targetAddr} (memoria ya liberada).`,
            ...state.sandboxLogs
          ]
        };
      }
      return {
        ...state,
        sandboxHeap: state.sandboxHeap.filter((h) => h.address !== targetAddr),
        sandboxLogs: [
          `dispose(${varName}): Memoria ${targetAddr} liberada del Heap. ${varName} conserva ${targetAddr} en Stack (Puntero Colgante) hasta asignarle nil.`,
          ...state.sandboxLogs
        ]
      };
    }

    case 'SANDBOX_ASSIGN': {
      const { targetVar, sourceVar } = action;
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
      return {
        ...state,
        sandboxStack: nextStack,
        sandboxHeap: nextHeap,
        sandboxLogs: nextLogs
      };
    }

    case 'SANDBOX_RESET':
      return {
        ...state,
        sandboxStack: { p1: 'nil', p2: 'nil' },
        sandboxHeap: [],
        sandboxLogs: ['Sandbox reiniciado. p1 y p2 valen nil en el Stack.']
      };

    default:
      return state;
  }
}

const SLOT_STYLES = {
  valid: {
    card: 'bg-emerald-500/10 border-emerald-500/40 text-emerald-100',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    addr: 'bg-lab-inset border-emerald-500/35 text-emerald-300'
  },
  leak: {
    card: 'bg-amber-500/10 border-amber-500/45 text-amber-100',
    badge: 'bg-amber-500/20 text-amber-300 border-amber-500/45',
    addr: 'bg-lab-inset border-amber-500/35 text-amber-300'
  },
  dangling: {
    card: 'bg-red-500/15 border-red-500/50 text-red-100',
    badge: 'bg-red-500/20 text-red-300 border-red-500/50',
    addr: 'bg-lab-inset border-red-500/40 text-red-300'
  },
  error: {
    card: 'bg-red-500/15 border-red-500/60 text-red-100',
    badge: 'bg-red-500/25 text-red-200 border-red-500/60',
    addr: 'bg-lab-inset border-red-500/50 text-red-300'
  },
  neutral: {
    card: 'bg-lab-elevated border-white/[0.08] text-zinc-200',
    badge: 'bg-lab-inset text-zinc-400 border-white/[0.08]',
    addr: 'bg-lab-inset border-white/[0.08] text-zinc-400'
  }
};

function classifyGuidedStackItem(item, heap) {
  if (item.error) {
    return { variant: 'error', statusLabel: 'RTE 204' };
  }
  if (item.dangling) {
    return { variant: 'dangling', statusLabel: 'COLGANTE · RTE 204' };
  }
  if (item.leak) {
    return { variant: 'leak', statusLabel: 'FUGA' };
  }
  const rawHex = String(item.val || '').match(/^0x[0-9a-f]+/i)?.[0];
  if (rawHex) {
    const activeTarget = heap.some(
      (h) => h.address.toUpperCase() === rawHex.toUpperCase() && h.status === 'ACTIVO'
    );
    if (activeTarget || item.valid) {
      return { variant: 'valid', statusLabel: 'VÁLIDO' };
    }
    return { variant: 'dangling', statusLabel: 'COLGANTE · RTE 204' };
  }
  if (item.val === 'nil') {
    return { variant: 'neutral', statusLabel: 'NIL' };
  }
  return { variant: 'neutral', statusLabel: 'INDEF' };
}

function classifySandboxStackItem(address, heap) {
  if (!address || address === 'nil') {
    return { variant: 'neutral', statusLabel: 'NIL' };
  }
  const activeTarget = heap.some(
    (h) => h.address === address && h.status === 'ACTIVO'
  );
  if (activeTarget) {
    return { variant: 'valid', statusLabel: 'VÁLIDO' };
  }
  return { variant: 'dangling', statusLabel: 'COLGANTE · RTE 204' };
}

function getHeapBlockStyles(status) {
  if (status === 'LEAK') {
    return {
      card: 'bg-red-500/15 border-red-500/50 text-red-100',
      badge: 'bg-red-500/25 text-red-200 border-red-500/50',
      label: 'FUGA · HUÉRFANO'
    };
  }
  if (status === 'LIBERADO') {
    return {
      card: 'bg-amber-500/10 border-amber-500/45 text-amber-100',
      badge: 'bg-amber-500/20 text-amber-300 border-amber-500/45',
      label: 'LIBERADO'
    };
  }
  return {
    card: 'bg-emerald-500/10 border-emerald-500/40 text-emerald-100',
    badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    label: 'ACTIVO'
  };
}

function getLogToneClass(log) {
  if (log.includes('RTE 204') || log.includes('ERROR FATAL')) {
    return 'border-l-red-500 text-red-300 bg-red-500/[0.06]';
  }
  if (log.includes('FUGA DE MEMORIA') || log.includes('Puntero Colgante')) {
    return 'border-l-amber-500 text-amber-200 bg-amber-500/[0.05]';
  }
  if (log.startsWith('new(')) {
    return 'border-l-emerald-500 text-emerald-300';
  }
  if (log.includes(':=')) {
    return 'border-l-blue-500 text-blue-300';
  }
  return 'border-l-zinc-700 text-zinc-400';
}

function MemoryRegionPanel({
  title,
  accentColor,
  metricsText,
  extraBadge,
  footerText,
  children
}) {
  return (
    <section className="lab-panel overflow-hidden flex flex-col min-w-0">
      <header className="bg-lab-elevated px-3.5 py-2.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${accentColor}`}
            aria-hidden="true"
          />
          <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-zinc-200 truncate">
            {title}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {extraBadge}
          <span className="text-[11px] font-mono tabular-nums text-zinc-400 bg-lab-inset border border-white/[0.08] rounded px-2 py-0.5">
            {metricsText}
          </span>
        </div>
      </header>

      <div className="p-3 bg-lab-inset lab-dot-grid flex-1 space-y-2">
        {children}
      </div>

      <footer className="px-3.5 py-2 border-t border-white/[0.08] bg-lab-surface text-[11px] font-mono tabular-nums text-zinc-500">
        {footerText}
      </footer>
    </section>
  );
}

function StackSlotRow({ name, typeLabel, value, variant, statusLabel }) {
  const styles = SLOT_STYLES[variant] || SLOT_STYLES.neutral;
  return (
    <div
      className={`p-2.5 rounded-lg border lab-transition flex flex-wrap items-center justify-between gap-2 font-mono text-xs ${styles.card}`}
    >
      <div className="min-w-0">
        <span className="font-semibold text-zinc-100">{name}</span>
        <span className="text-[11px] text-zinc-400 block tabular-nums">
          {typeLabel}
        </span>
      </div>
      <div className="flex items-center gap-1.5 flex-wrap justify-end">
        <span
          className={`px-2 py-0.5 rounded border text-[11px] tabular-nums ${styles.addr}`}
        >
          {value}
        </span>
        <span
          className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold tracking-wide ${styles.badge}`}
        >
          {statusLabel}
        </span>
      </div>
    </div>
  );
}

function HeapBlockCard({ address, size, content, status }) {
  const styles = getHeapBlockStyles(status);
  return (
    <div
      className={`p-3 rounded-lg border lab-transition text-xs font-mono space-y-1.5 ${styles.card}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-zinc-100 tabular-nums">
            {address}
          </span>
          <span className="text-[11px] text-zinc-400 tabular-nums">
            {size}
          </span>
        </div>
        <span
          className={`text-[10px] px-1.5 py-0.5 rounded border font-semibold tracking-wide ${styles.badge}`}
        >
          {styles.label}
        </span>
      </div>
      <div className="text-[11px] text-zinc-300 font-sans leading-snug">
        {content}
      </div>
    </div>
  );
}

function SandboxPointerToolbar({ pointerName, accentTextClass, dispatch }) {
  return (
    <div className="bg-lab-surface border border-white/[0.08] rounded-lg p-3 space-y-2.5 min-w-0">
      <div className="flex items-center justify-between">
        <span className={`text-xs font-mono font-semibold ${accentTextClass}`}>
          Puntero {pointerName}
        </span>
        <span className="text-[10px] font-mono tabular-nums text-zinc-500">
          4 B Stack
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => dispatch({ type: 'SANDBOX_NEW', varName: pointerName })}
          className="px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 lab-transition lab-focus"
        >
          new({pointerName})
        </button>
        <button
          type="button"
          onClick={() =>
            dispatch({ type: 'SANDBOX_DISPOSE', varName: pointerName })
          }
          className="px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/40 lab-transition lab-focus"
        >
          dispose({pointerName})
        </button>
        <button
          type="button"
          onClick={() => dispatch({ type: 'SANDBOX_NIL', varName: pointerName })}
          className="px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 lab-transition lab-focus"
        >
          {pointerName} := nil
        </button>
        <button
          type="button"
          onClick={() =>
            dispatch({
              type: 'SANDBOX_ASSIGN',
              targetVar: pointerName,
              sourceVar: pointerName === 'p1' ? 'p2' : 'p1'
            })
          }
          className="px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold bg-blue-500/15 hover:bg-blue-500/25 text-blue-300 border border-blue-500/40 lab-transition lab-focus"
        >
          {pointerName} := {pointerName === 'p1' ? 'p2' : 'p1'}
        </button>
      </div>
    </div>
  );
}

export default function MemorySimulator({
  initialMode = MEMORY_MODES.GUIDED,
  initialScenarioId,
  initialStepIndex = 0
} = {}) {
  const [state, dispatch] = useReducer(
    memoryReducer,
    { initialMode, initialScenarioId, initialStepIndex },
    createInitialMemoryState
  );

  const {
    mode,
    selectedScenarioId,
    stepIndex,
    sandboxStack,
    sandboxHeap,
    sandboxLogs
  } = state;

  const scenario =
    MEMORY_SCENARIOS.find((s) => s.id === selectedScenarioId) ||
    MEMORY_SCENARIOS[0];
  const currentStep = scenario.steps[stepIndex] || scenario.steps[0];

  // Metrics (tabular-nums)
  const guidedStackCount = currentStep.stack.length;
  const guidedStackBytes = guidedStackCount * 4;
  const guidedHeapActive = currentStep.heap.filter(
    (h) => h.status !== 'LIBERADO'
  ).length;
  const guidedHeapLeaks = currentStep.heap.filter(
    (h) => h.status === 'LEAK'
  ).length;
  const guidedHeapBytes = currentStep.heap.reduce(
    (sum, h) => sum + parseByteSize(h.size),
    0
  );

  const sandboxHeapBytes = sandboxHeap.reduce(
    (sum, h) => sum + parseByteSize(h.size),
    0
  );
  const sandboxLeaks = sandboxHeap.filter((h) => h.status === 'LEAK').length;

  const codeLines = scenario.code.split('\n');
  const hasStepIssue = currentStep.stack.some(
    (item) => item.error || item.dangling || item.leak
  );

  return (
    <div className="space-y-5">
      {/* Header & Mode Selector */}
      <div className="lab-panel p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-xl font-semibold text-zinc-100 tracking-tight">
              Simulador Visual Stack (Estática) vs Heap (Dinámica)
            </h2>
            <p className="text-zinc-400 text-xs sm:text-sm mt-1 max-w-3xl leading-relaxed">
              Inspeccioná dónde vive cada byte: variables estáticas en la Pila (
              <strong className="text-blue-300 font-medium">Stack</strong>) y nodos
              dinámicos en el Montículo (
              <strong className="text-emerald-300 font-medium">Heap</strong>).
              Detectá fugas de memoria y punteros colgantes{' '}
              <span className="font-mono text-red-300">RTE 204</span>.
            </p>
          </div>

          <div
            role="group"
            aria-label="Modo del simulador de memoria"
            className="grid grid-cols-2 sm:inline-flex p-1 bg-lab-surface border border-white/[0.08] rounded-xl gap-1 w-full sm:w-auto shrink-0 self-start lg:self-auto"
          >
            <button
              type="button"
              onClick={() =>
                dispatch({ type: 'SET_MODE', mode: MEMORY_MODES.GUIDED })
              }
              aria-pressed={mode === MEMORY_MODES.GUIDED}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium lab-transition lab-focus flex items-center justify-center gap-2 ${
                mode === MEMORY_MODES.GUIDED
                  ? 'bg-lab-elevated border border-blue-500/40 text-zinc-100 shadow-lab-highlight'
                  : 'border border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]'
              }`}
            >
              <Layers
                className={`w-3.5 h-3.5 shrink-0 ${
                  mode === MEMORY_MODES.GUIDED ? 'text-blue-400' : 'text-zinc-500'
                }`}
                aria-hidden="true"
              />
              <span>Casos de Examen Real</span>
            </button>
            <button
              type="button"
              onClick={() =>
                dispatch({ type: 'SET_MODE', mode: MEMORY_MODES.SANDBOX })
              }
              aria-pressed={mode === MEMORY_MODES.SANDBOX}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium lab-transition lab-focus flex items-center justify-center gap-2 ${
                mode === MEMORY_MODES.SANDBOX
                  ? 'bg-lab-elevated border border-blue-500/40 text-zinc-100 shadow-lab-highlight'
                  : 'border border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]'
              }`}
            >
              <Terminal
                className={`w-3.5 h-3.5 shrink-0 ${
                  mode === MEMORY_MODES.SANDBOX
                    ? 'text-blue-400'
                    : 'text-zinc-500'
                }`}
                aria-hidden="true"
              />
              <span>Laboratorio Libre (Sandbox)</span>
            </button>
          </div>
        </div>

        {mode === MEMORY_MODES.GUIDED && (
          <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-white/[0.08]">
            {MEMORY_SCENARIOS.map((s) => {
              const isSelected = selectedScenarioId === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() =>
                    dispatch({ type: 'SELECT_SCENARIO', scenarioId: s.id })
                  }
                  aria-pressed={isSelected}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border lab-transition lab-focus ${
                    isSelected
                      ? 'bg-lab-elevated border-blue-500/40 text-zinc-100 shadow-lab-highlight'
                      : 'bg-lab-surface border-white/[0.08] hover:border-white/[0.15] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {s.title}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {mode === MEMORY_MODES.GUIDED ? (
        /* Guided Scenarios Mode */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Inspector: Stack vs Heap (8 cols) */}
          <div className="lg:col-span-8 lab-panel p-4 sm:p-5 space-y-5 min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-white/[0.08]">
              <div className="min-w-0">
                <h3 className="font-display font-semibold text-zinc-100 text-base tracking-tight flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-blue-400 shrink-0" aria-hidden="true" />
                  <span className="truncate">{scenario.title}</span>
                </h3>
                <span className="text-xs text-blue-300 font-mono block mt-0.5">
                  Ref: {scenario.examReference}
                </span>
              </div>
              <div className="text-xs px-2.5 py-1 bg-lab-inset rounded-md text-zinc-300 font-mono tabular-nums border border-white/[0.08] shrink-0">
                Paso {stepIndex + 1} de {scenario.steps.length}
              </div>
            </div>

            {/* Stack & Heap Split */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <MemoryRegionPanel
                title="STACK · MEMORIA ESTÁTICA"
                accentColor="bg-blue-400"
                metricsText={`${guidedStackCount} vars · ${guidedStackBytes} B`}
                footerText="Punteros de 4 B estáticos · Tiempo de compilación"
              >
                {currentStep.stack.map((item, idx) => {
                  const { variant, statusLabel } = classifyGuidedStackItem(
                    item,
                    currentStep.heap
                  );
                  return (
                    <StackSlotRow
                      key={`${item.name}-${idx}`}
                      name={item.name}
                      typeLabel={item.type}
                      value={item.val}
                      variant={variant}
                      statusLabel={statusLabel}
                    />
                  );
                })}
              </MemoryRegionPanel>

              <MemoryRegionPanel
                title="HEAP · MEMORIA DINÁMICA"
                accentColor="bg-emerald-400"
                metricsText={`${guidedHeapActive} blq · ${guidedHeapBytes} B`}
                extraBadge={
                  guidedHeapLeaks > 0 ? (
                    <span className="text-[10px] font-mono tabular-nums font-semibold px-1.5 py-0.5 rounded bg-red-500/15 text-red-300 border border-red-500/45">
                      {guidedHeapLeaks} {guidedHeapLeaks === 1 ? 'fuga' : 'fugas'}
                    </span>
                  ) : null
                }
                footerText="Alocado con new() · Liberado con dispose()"
              >
                {currentStep.heap.length === 0 ? (
                  <div className="h-28 flex items-center justify-center text-xs font-mono text-zinc-500 border border-dashed border-white/[0.08] rounded-lg">
                    Heap vacío · 0 bloques alocados
                  </div>
                ) : (
                  currentStep.heap.map((h, idx) => (
                    <HeapBlockCard
                      key={`${h.address}-${idx}`}
                      address={h.address}
                      size={h.size}
                      content={h.content}
                      status={h.status}
                    />
                  ))
                )}
              </MemoryRegionPanel>
            </div>

            {/* Step Explanation Callout */}
            <div
              className={`lab-inset p-4 flex items-start gap-3 border-l-2 ${
                hasStepIssue ? 'border-l-red-500' : 'border-l-blue-500'
              }`}
            >
              {hasStepIssue ? (
                <AlertTriangle
                  className="w-4 h-4 text-red-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2
                  className="w-4 h-4 text-blue-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0">
                <h4
                  className={`text-xs font-semibold uppercase tracking-wider font-mono ${
                    hasStepIssue ? 'text-red-300' : 'text-blue-300'
                  }`}
                >
                  {currentStep.label}
                </h4>
                <p className="text-zinc-200 text-xs sm:text-sm mt-1 whitespace-pre-line leading-relaxed">
                  {currentStep.desc}
                </p>
              </div>
            </div>

            {/* Stepper Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={() => dispatch({ type: 'RESET_STEP' })}
                aria-label="Reiniciar pasos"
                className="p-2 text-zinc-400 hover:text-zinc-100 bg-lab-surface hover:bg-lab-elevated border border-white/[0.08] rounded-lg lab-transition lab-focus"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={stepIndex === 0}
                  onClick={() => dispatch({ type: 'PREV_STEP' })}
                  className="px-3 py-1.5 text-xs font-medium bg-lab-surface hover:bg-lab-elevated border border-white/[0.08] disabled:opacity-40 text-zinc-200 rounded-lg lab-transition lab-focus flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Anterior</span>
                </button>
                <button
                  type="button"
                  disabled={stepIndex === scenario.steps.length - 1}
                  onClick={() => dispatch({ type: 'NEXT_STEP' })}
                  className="px-3.5 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white rounded-lg lab-transition lab-focus flex items-center gap-1.5"
                >
                  <span>Siguiente Paso</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Code Viewer & Rules (4 cols) */}
          <div className="lg:col-span-4 space-y-4 min-w-0">
            <div className="lab-panel p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-mono font-semibold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Code2 className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
                  <span>Código de Examen</span>
                </h4>
                <span className="text-[10px] font-mono tabular-nums text-zinc-500 bg-lab-inset border border-white/[0.08] rounded px-1.5 py-0.5">
                  {codeLines.length} líneas
                </span>
              </div>

              <div className="bg-lab-inset border border-white/[0.08] rounded-lg overflow-x-auto py-2.5 px-1">
                <div className="font-mono text-xs leading-relaxed min-w-max">
                  {codeLines.map((line, idx) => (
                    <div
                      key={idx}
                      className="flex items-start px-2 hover:bg-white/[0.03]"
                    >
                      <span className="w-7 shrink-0 text-right pr-3 text-zinc-600 select-none tabular-nums border-r border-white/[0.06]">
                        {idx + 1}
                      </span>
                      <span className="pl-3 text-zinc-200 whitespace-pre">
                        {line || ' '}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="lab-panel p-4 border-red-500/30 bg-red-500/[0.04] space-y-2.5">
              <div className="flex items-center gap-2 text-red-300 font-display font-semibold text-sm">
                <AlertOctagon className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
                <span>Las 3 Reglas de Oro de Cátedra:</span>
              </div>
              <ul className="text-xs text-zinc-300 space-y-2 list-disc pl-4 leading-relaxed">
                <li>
                  <strong className="font-mono text-emerald-300">new(p)</strong>{' '}
                  reserva en Heap. Si luego hacés{' '}
                  <strong className="font-mono text-amber-300">p := nil</strong>,
                  el bloque queda ocupado sin referencia:{' '}
                  <span className="text-red-300 font-medium underline">
                    Fuga de Memoria
                  </span>
                  .
                </li>
                <li>
                  <strong className="font-mono text-red-300">dispose(p)</strong>{' '}
                  libera el bloque en Heap, pero{' '}
                  <strong className="text-zinc-100">p sigue en el Stack</strong>{' '}
                  (<span className="font-mono tabular-nums">4 B</span>) como puntero colgante.
                </li>
                <li>
                  Ejecutar{' '}
                  <strong className="font-mono text-red-300">dispose()</strong>{' '}
                  sobre <span className="font-mono text-amber-300">nil</span> o
                  dirección liberada dispara{' '}
                  <span className="font-mono font-semibold text-red-300">
                    RTE 204
                  </span>
                  .
                </li>
              </ul>
            </div>
          </div>
        </div>
      ) : (
        /* Interactive Sandbox Mode */
        <div className="lab-panel p-4 sm:p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-white/[0.08]">
            <div className="min-w-0">
              <h3 className="font-display font-semibold text-zinc-100 text-base sm:text-lg tracking-tight flex items-center gap-2">
                <Database className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>Laboratorio Interactivo de Punteros en Tiempo Real</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Ejecutá instrucciones sobre <span className="font-mono text-blue-300">p1</span> y{' '}
                <span className="font-mono text-emerald-300">p2</span> para observar Stack, Heap, fugas y{' '}
                <span className="font-mono text-red-300">RTE 204</span>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => dispatch({ type: 'SANDBOX_RESET' })}
              className="px-3 py-1.5 text-xs font-medium bg-lab-elevated hover:bg-white/[0.06] text-zinc-200 border border-white/[0.08] hover:border-white/[0.15] rounded-lg flex items-center gap-1.5 lab-transition lab-focus shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
              <span>Reiniciar Sandbox</span>
            </button>
          </div>

          {/* Sandbox Toolbar */}
          <div className="bg-lab-elevated border border-white/[0.08] rounded-xl p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-zinc-400">
              <span className="uppercase tracking-wider font-semibold text-zinc-300">
                Toolbar de Instrucciones Pascal
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
                  Asignación
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-red-400" aria-hidden="true" />
                  Liberación
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400" aria-hidden="true" />
                  Nulo / Riesgo
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-blue-400" aria-hidden="true" />
                  Copia
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <SandboxPointerToolbar
                pointerName="p1"
                accentTextClass="text-blue-300"
                dispatch={dispatch}
              />
              <SandboxPointerToolbar
                pointerName="p2"
                accentTextClass="text-emerald-300"
                dispatch={dispatch}
              />
            </div>
          </div>

          {/* Sandbox Live Stack vs Heap */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <MemoryRegionPanel
              title="STACK · MEMORIA ESTÁTICA"
              accentColor="bg-blue-400"
              metricsText="2 vars · 8 B"
              footerText="p1 y p2 ocupan 4 B c/u en Stack"
            >
              {['p1', 'p2'].map((varName) => {
                const addr = sandboxStack[varName];
                const { variant, statusLabel } = classifySandboxStackItem(
                  addr,
                  sandboxHeap
                );
                return (
                  <StackSlotRow
                    key={varName}
                    name={varName}
                    typeLabel="^nodo (4 B)"
                    value={addr}
                    variant={variant}
                    statusLabel={statusLabel}
                  />
                );
              })}
            </MemoryRegionPanel>

            <MemoryRegionPanel
              title="HEAP · MEMORIA DINÁMICA"
              accentColor="bg-emerald-400"
              metricsText={`${sandboxHeap.length} blq · ${sandboxHeapBytes} B`}
              extraBadge={
                sandboxLeaks > 0 ? (
                  <span className="text-[10px] font-mono tabular-nums font-semibold px-1.5 py-0.5 rounded bg-red-500/15 text-red-300 border border-red-500/45">
                    {sandboxLeaks} {sandboxLeaks === 1 ? 'fuga' : 'fugas'}
                  </span>
                ) : null
              }
              footerText="Bloques de 256 B reservados dinámicamente"
            >
              {sandboxHeap.length === 0 ? (
                <div className="h-28 flex items-center justify-center text-xs font-mono text-zinc-500 border border-dashed border-white/[0.08] rounded-lg">
                  Heap vacío · 0 bloques alocados
                </div>
              ) : (
                sandboxHeap.map((h, i) => (
                  <HeapBlockCard
                    key={`${h.address}-${i}`}
                    address={h.address}
                    size={h.size}
                    content={h.content}
                    status={h.status}
                  />
                ))
              )}
            </MemoryRegionPanel>
          </div>

          {/* Activity Log Console */}
          <section className="lab-panel overflow-hidden">
            <header className="bg-lab-elevated px-3.5 py-2.5 border-b border-white/[0.08] flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-zinc-300">
                Registro de Eventos · Consola de Instrucciones
              </span>
              <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                {sandboxLogs.length} {sandboxLogs.length === 1 ? 'evento' : 'eventos'}
              </span>
            </header>
            <div className="bg-lab-inset p-3 max-h-44 overflow-y-auto space-y-1 font-mono text-xs">
              {sandboxLogs.map((log, i) => (
                <div
                  key={i}
                  className={`flex items-start gap-2.5 border-l-2 pl-2.5 py-1 rounded-r ${getLogToneClass(
                    log
                  )}`}
                >
                  <span className="text-zinc-600 select-none tabular-nums shrink-0 w-6 text-right">
                    {sandboxLogs.length - i}
                  </span>
                  <span className="min-w-0 break-words leading-relaxed">
                    {log}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
