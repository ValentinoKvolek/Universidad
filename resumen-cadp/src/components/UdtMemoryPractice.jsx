import React, { useEffect, useReducer } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileCode2,
  Lock,
  RotateCcw,
  XCircle
} from 'lucide-react';
import {
  UDT_PRACTICE_EXERCISES,
  UDT_CLASSIC_TRAPS
} from '../data/udtPracticeData.js';

export const UDT_PRACTICE_STORAGE_KEY = 'cadp_udt_practice_completed';

export const PRACTICE_STAGES = ['static', 'dynamic', 'ut'];

export const STAGE_META = {
  static: {
    key: 'static',
    index: 0,
    label: '1. Estática',
    shortLabel: 'Estática',
    unit: 'bytes',
    acknowledgeLabel: 'Entendido, seguir a Dinámica →'
  },
  dynamic: {
    key: 'dynamic',
    index: 1,
    label: '2. Dinámica',
    shortLabel: 'Dinámica',
    unit: 'bytes',
    acknowledgeLabel: 'Entendido, seguir a UT →'
  },
  ut: {
    key: 'ut',
    index: 2,
    label: '3. Tiempo (UT)',
    shortLabel: 'Tiempo (UT)',
    unit: 'UT',
    acknowledgeLabel: 'Entendido, finalizar ejercicio'
  }
};

const VALID_EXERCISE_IDS = new Set(UDT_PRACTICE_EXERCISES.map((ex) => ex.id));
const DEFAULT_EXERCISE_ID = UDT_PRACTICE_EXERCISES[0]?.id || 'mayo-2025';

function getDefaultStorage() {
  try {
    if (typeof window !== 'undefined' && window?.localStorage) {
      return window.localStorage;
    }
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function normalizeCompletedIds(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  const seen = new Set();
  const normalized = [];
  for (const item of value) {
    if (typeof item === 'string' && VALID_EXERCISE_IDS.has(item) && !seen.has(item)) {
      seen.add(item);
      normalized.push(item);
    }
  }
  return normalized;
}

function getExerciseById(exerciseId) {
  return (
    UDT_PRACTICE_EXERCISES.find((ex) => ex.id === exerciseId) ||
    UDT_PRACTICE_EXERCISES[0]
  );
}

function parseNonNegativeInteger(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    return null;
  }
  return parsed;
}

/**
 * Lee de forma segura los IDs de ejercicios de Memoria y UDT completados.
 * @param {Storage | null} [storage] Almacenamiento compatible con Web Storage API.
 * @returns {string[]} Lista deduplicada de IDs válidos.
 */
export function readCompletedUdtExercises(storage = getDefaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') {
    return [];
  }
  try {
    const raw = storage.getItem(UDT_PRACTICE_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    return normalizeCompletedIds(parsed);
  } catch {
    return [];
  }
}

/**
 * Persiste de forma segura los IDs de ejercicios completados bajo UDT_PRACTICE_STORAGE_KEY.
 * @param {string[]} ids Lista de IDs de ejercicios completados.
 * @param {Storage | null} [storage] Almacenamiento compatible con Web Storage API.
 */
export function writeCompletedUdtExercises(ids, storage = getDefaultStorage()) {
  if (!storage || typeof storage.setItem !== 'function') {
    return;
  }
  try {
    const normalized = normalizeCompletedIds(ids);
    storage.setItem(UDT_PRACTICE_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignorar errores de cuota o modo privado sin interrumpir la sesión.
  }
}

/**
 * Construye el estado inicial puro del flujo guiado en 3 etapas para ejercicios de Memoria y UDT.
 * @param {{ initialExerciseId?: string, completedIds?: string[] }} [options]
 */
export function createInitialUdtPracticeState({
  initialExerciseId,
  completedIds
} = {}) {
  const validExerciseId = VALID_EXERCISE_IDS.has(initialExerciseId)
    ? initialExerciseId
    : DEFAULT_EXERCISE_ID;

  return {
    selectedExerciseId: validExerciseId,
    currentStageIndex: 0,
    unlockedStageIndex: 0,
    inputValue: '',
    stageStatus: 'idle',
    exerciseOutcome: 'in_progress',
    stageHistory: {},
    completedIds: normalizeCompletedIds(completedIds),
    trapsOpen: false,
    lastFeedback: null,
    validationError: null
  };
}

function resetExerciseProgress(state, nextExerciseId = state.selectedExerciseId) {
  return {
    ...state,
    selectedExerciseId: nextExerciseId,
    currentStageIndex: 0,
    unlockedStageIndex: 0,
    inputValue: '',
    stageStatus: 'idle',
    exerciseOutcome: 'in_progress',
    stageHistory: {},
    lastFeedback: null,
    validationError: null
  };
}

function handleSubmitAnswer(state) {
  if (state.exerciseOutcome !== 'in_progress') {
    return state;
  }

  const parsed = parseNonNegativeInteger(state.inputValue);
  if (parsed === null) {
    return {
      ...state,
      validationError: 'Ingresá un número entero no negativo válido.'
    };
  }

  const exercise = getExerciseById(state.selectedExerciseId);
  const currentStageKey = PRACTICE_STAGES[state.currentStageIndex];
  const stageMeta = STAGE_META[currentStageKey];
  const expected = exercise?.stages?.[currentStageKey]?.expected;

  if (parsed === expected) {
    const nextHistory = {
      ...state.stageHistory,
      [currentStageKey]: { status: 'correct', userAnswer: parsed }
    };
    const stageNumber = state.currentStageIndex + 1;

    if (state.currentStageIndex < PRACTICE_STAGES.length - 1) {
      const nextStageIndex = state.currentStageIndex + 1;
      return {
        ...state,
        currentStageIndex: nextStageIndex,
        unlockedStageIndex: Math.max(state.unlockedStageIndex, nextStageIndex),
        inputValue: '',
        stageStatus: 'idle',
        validationError: null,
        stageHistory: nextHistory,
        lastFeedback: {
          type: 'correct',
          stage: currentStageKey,
          stageIndex: state.currentStageIndex,
          expected,
          message: `¡Correcto! Etapa ${stageNumber} (${stageMeta.shortLabel}) confirmada: ${expected} ${stageMeta.unit}.`
        }
      };
    }

    const nextCompletedIds = state.completedIds.includes(exercise.id)
      ? state.completedIds
      : [...state.completedIds, exercise.id];

    return {
      ...state,
      stageStatus: 'correct',
      exerciseOutcome: 'completed',
      validationError: null,
      stageHistory: nextHistory,
      completedIds: nextCompletedIds,
      lastFeedback: {
        type: 'correct',
        stage: currentStageKey,
        stageIndex: state.currentStageIndex,
        expected,
        message: `¡Ejercicio completado! Etapa ${stageNumber} (${stageMeta.shortLabel}) confirmada: ${expected} ${stageMeta.unit}.`
      }
    };
  }

  return {
    ...state,
    stageStatus: 'incorrect',
    validationError: null,
    lastFeedback: null,
    stageHistory: {
      ...state.stageHistory,
      [currentStageKey]: { status: 'incorrect', userAnswer: parsed }
    }
  };
}

function handleAcknowledgeAndAdvance(state) {
  if (state.exerciseOutcome !== 'in_progress' || state.stageStatus !== 'incorrect') {
    return state;
  }

  const currentStageKey = PRACTICE_STAGES[state.currentStageIndex];
  const prevEntry = state.stageHistory[currentStageKey] || {};
  const nextHistory = {
    ...state.stageHistory,
    [currentStageKey]: {
      ...prevEntry,
      status: 'reviewed'
    }
  };

  if (state.currentStageIndex < PRACTICE_STAGES.length - 1) {
    const nextStageIndex = state.currentStageIndex + 1;
    return {
      ...state,
      currentStageIndex: nextStageIndex,
      unlockedStageIndex: Math.max(state.unlockedStageIndex, nextStageIndex),
      inputValue: '',
      stageStatus: 'idle',
      validationError: null,
      lastFeedback: null,
      stageHistory: nextHistory
    };
  }

  return {
    ...state,
    stageStatus: 'reviewed',
    exerciseOutcome: 'reviewed',
    validationError: null,
    lastFeedback: null,
    stageHistory: nextHistory
  };
}

/**
 * Reducer puro para la máquina de estados guiada en 3 etapas (Estática -> Dinámica -> UT).
 */
export function udtPracticeReducer(state, action) {
  if (!action || typeof action.type !== 'string') {
    return state;
  }

  switch (action.type) {
    case 'SELECT_EXERCISE': {
      if (!VALID_EXERCISE_IDS.has(action.exerciseId)) {
        return state;
      }
      return resetExerciseProgress(state, action.exerciseId);
    }

    case 'SET_INPUT': {
      if (state.exerciseOutcome !== 'in_progress') {
        return state;
      }
      return {
        ...state,
        inputValue: typeof action.value === 'string' ? action.value : String(action.value ?? ''),
        stageStatus: state.stageStatus === 'incorrect' ? 'idle' : state.stageStatus,
        validationError: null
      };
    }

    case 'SUBMIT_ANSWER':
      return handleSubmitAnswer(state);

    case 'RETRY_STAGE': {
      if (state.exerciseOutcome !== 'in_progress') {
        return state;
      }
      return {
        ...state,
        inputValue: '',
        stageStatus: 'idle',
        validationError: null
      };
    }

    case 'ACKNOWLEDGE_AND_ADVANCE':
      return handleAcknowledgeAndAdvance(state);

    case 'RESET_EXERCISE':
      return resetExerciseProgress(state, state.selectedExerciseId);

    case 'TOGGLE_TRAPS':
      return {
        ...state,
        trapsOpen: !state.trapsOpen
      };

    default:
      return state;
  }
}

const BREAKDOWN_ROW_STYLES = {
  total: 'bg-white/[0.04] font-semibold text-zinc-100',
  subtotal: 'bg-white/[0.02] font-medium text-zinc-200',
  free: 'text-emerald-300',
  leak: 'text-amber-300',
  note: 'text-zinc-400',
  type: 'text-zinc-400'
};

function getPascalFileName(exercise) {
  return `${exercise?.programName || 'programa'}.pas`;
}

function getNextExercise(currentExerciseId) {
  if (UDT_PRACTICE_EXERCISES.length <= 1) {
    return null;
  }
  const idx = UDT_PRACTICE_EXERCISES.findIndex((ex) => ex.id === currentExerciseId);
  const nextIdx = idx >= 0 ? (idx + 1) % UDT_PRACTICE_EXERCISES.length : 0;
  return UDT_PRACTICE_EXERCISES[nextIdx] || null;
}

function formatBreakdownResult(result, unit) {
  if (typeof result === 'number') {
    return `${result} ${unit === 'UT' ? 'UT' : 'B'}`;
  }
  return String(result ?? '');
}

function ExerciseSelectorHeader({ state, activeExercise, dispatch }) {
  return (
    <section className="lab-panel p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display tracking-tight text-xl font-semibold text-zinc-100">
            Práctica Guiada de Memoria y UDT
          </h2>
          <p className="text-sm text-zinc-400">
            Resolvé ejercicios reales de finales en 3 etapas: memoria estática, dinámica y tiempo de ejecución (UT).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="lab-inset px-3 py-1.5 text-xs font-mono tabular-nums text-zinc-200">
            Completados: {state.completedIds.length}/{UDT_PRACTICE_EXERCISES.length}
          </div>
          <button
            type="button"
            onClick={() => dispatch({ type: 'RESET_EXERCISE' })}
            className="lab-focus focus-visible:ring-2 inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-lab-elevated hover:border-white/[0.15] hover:bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-zinc-100 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reiniciar ejercicio</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
        {UDT_PRACTICE_EXERCISES.map((exercise) => {
          const isSelected = exercise.id === activeExercise.id;
          const isCompleted = state.completedIds.includes(exercise.id);
          const examLabel = `Final ${exercise.date} — ${exercise.theme}`;

          return (
            <button
              key={exercise.id}
              type="button"
              aria-pressed={isSelected}
              data-exercise-id={exercise.id}
              data-completed={isCompleted ? 'true' : 'false'}
              onClick={() => dispatch({ type: 'SELECT_EXERCISE', exerciseId: exercise.id })}
              className={`lab-focus focus-visible:ring-2 text-left rounded-lg border px-3.5 py-2.5 transition-colors flex items-start justify-between gap-2.5 ${
                isSelected
                  ? 'bg-blue-500/15 border-blue-500/40 text-zinc-100'
                  : 'bg-lab-inset border-white/[0.08] text-zinc-400 hover:border-white/[0.15] hover:text-zinc-200'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-medium leading-snug">{examLabel}</div>
                <div className="font-mono text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                  {getPascalFileName(exercise)}
                </div>
              </div>
              {isCompleted && (
                <CheckCircle2
                  className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5"
                  aria-label="Completado"
                />
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function PascalCodePanel({ activeExercise }) {
  const codeLines = activeExercise.pascalCode.split('\n');
  const fileName = getPascalFileName(activeExercise);

  return (
    <section
      aria-label={`Código fuente ${fileName}`}
      className="bg-lab-inset border border-white/[0.08] rounded-lg overflow-hidden"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-lab-elevated border-b border-white/[0.08]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex items-center gap-1.5" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-white/[0.12]" />
            <span className="w-2.5 h-2.5 rounded-full bg-white/[0.12]" />
            <span className="w-2.5 h-2.5 rounded-full bg-white/[0.12]" />
          </span>
          <FileCode2 className="w-4 h-4 text-blue-400 shrink-0" aria-hidden="true" />
          <span className="font-mono text-xs font-medium text-zinc-200 truncate">
            {fileName}
          </span>
        </div>
        <span className="font-mono text-[11px] text-zinc-400 tabular-nums shrink-0">
          {activeExercise.date} · {codeLines.length} líneas
        </span>
      </div>

      <div className="overflow-x-auto py-3">
        <pre className="min-w-max font-mono text-[13px] leading-6 text-zinc-200">
          {codeLines.map((line, index) => (
            <div key={index} className="flex px-3 hover:bg-white/[0.02]">
              <span
                aria-hidden="true"
                className="w-8 shrink-0 pr-3 text-right font-mono tabular-nums select-none text-zinc-600 text-xs leading-6"
              >
                {index + 1}
              </span>
              <code className="whitespace-pre">{line || ' '}</code>
            </div>
          ))}
        </pre>
      </div>
    </section>
  );
}

function TypeTablePanel({ activeExercise }) {
  const entries = Object.entries(activeExercise.typeTable || {});

  return (
    <section className="lab-panel p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display tracking-tight text-sm font-semibold text-zinc-100">
          Tabla Oficial de Tipos
        </h3>
        <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
          {activeExercise.date}
        </span>
      </div>

      <div className="overflow-x-auto rounded-md border border-white/[0.08] bg-lab-inset">
        <table className="w-full text-xs">
          <thead className="border-b border-white/[0.08] text-zinc-400">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-medium">
                Tipo
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Tamaño en bytes
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {entries.map(([typeName, sizeLabel]) => (
              <tr key={typeName}>
                <td className="px-3 py-1.5 font-mono text-zinc-300">{typeName}</td>
                <td className="px-3 py-1.5 text-right font-mono tabular-nums text-zinc-100">
                  {sizeLabel}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function StageProgressBar({ state }) {
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="Progreso de etapas">
      {PRACTICE_STAGES.map((stageKey, index) => {
        const meta = STAGE_META[stageKey];
        const historyEntry = state.stageHistory[stageKey];
        const isCurrent =
          state.exerciseOutcome === 'in_progress' && index === state.currentStageIndex;
        const isLocked =
          state.exerciseOutcome === 'in_progress' && index > state.unlockedStageIndex;

        let stageState = 'pending';
        let pillClass = 'bg-lab-inset border-white/[0.08] text-zinc-400';
        let icon = null;

        if (historyEntry?.status === 'correct') {
          stageState = 'correct';
          pillClass = 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300';
          icon = <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />;
        } else if (historyEntry?.status === 'reviewed') {
          stageState = 'reviewed';
          pillClass = 'bg-amber-500/10 border-amber-500/30 text-amber-300';
          icon = <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />;
        } else if (isCurrent) {
          stageState = 'active';
          pillClass = 'bg-blue-500/15 border-blue-500/40 text-blue-300';
          icon = <span className="w-2 h-2 rounded-full bg-blue-400 shrink-0" aria-hidden="true" />;
        } else if (isLocked) {
          stageState = 'locked';
          pillClass = 'bg-lab-inset border-white/[0.06] text-zinc-500 opacity-60';
          icon = <Lock className="w-3.5 h-3.5 text-zinc-500 shrink-0" aria-hidden="true" />;
        }

        return (
          <li
            key={stageKey}
            data-stage-key={stageKey}
            data-stage-state={stageState}
            aria-current={isCurrent ? 'step' : undefined}
            aria-disabled={isLocked ? 'true' : undefined}
            className={`rounded-lg border px-2.5 py-2 text-xs font-medium flex items-center justify-between gap-1.5 ${pillClass}`}
          >
            <span className="truncate font-mono tabular-nums">{meta.label}</span>
            {icon}
          </li>
        );
      })}
    </ol>
  );
}

function StageBreakdownPanel({ stageData, stageMeta, userAnswer, dispatch }) {
  const rows = stageData.breakdown || [];

  return (
    <div className="space-y-3 pt-1">
      <div
        role="alert"
        className="rounded-lg bg-red-500/10 border border-red-500/30 p-3 space-y-1.5"
      >
        <div className="flex items-start gap-2 text-xs font-medium text-red-300">
          <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Ingresaste{' '}
            <span className="font-mono tabular-nums text-red-200">
              {userAnswer} {stageMeta.unit}
            </span>
            , pero no coincide con el valor esperado (
            <span className="font-mono tabular-nums text-amber-300">
              {stageData.expected} {stageMeta.unit}
            </span>
            ).
          </span>
        </div>
        <p className="text-xs text-zinc-300 pl-6 leading-relaxed">{stageData.summary}</p>
      </div>

      <div className="overflow-x-auto rounded-lg border border-white/[0.08] bg-lab-inset">
        <table className="w-full text-xs">
          <thead className="border-b border-white/[0.08] text-zinc-400">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-medium">
                Concepto
              </th>
              <th scope="col" className="px-3 py-2 text-left font-medium">
                Cálculo
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Resultado
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {rows.map((row, idx) => {
              const rowClass = BREAKDOWN_ROW_STYLES[row.kind] || 'text-zinc-200';
              return (
                <tr key={idx} className={rowClass}>
                  <td className="px-3 py-2 align-top">{row.item}</td>
                  <td className="px-3 py-2 align-top font-mono text-[11px] text-zinc-400">
                    {row.calc}
                  </td>
                  <td className="px-3 py-2 align-top text-right font-mono tabular-nums whitespace-nowrap">
                    {formatBreakdownResult(row.result, stageMeta.unit)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="bg-amber-500/10 border border-amber-500/25 rounded-lg p-3 flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-0.5 text-xs">
          <div className="font-semibold text-amber-300">Trampa clásica de esta etapa</div>
          <p className="text-amber-100/90 leading-relaxed">{stageData.trap}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => dispatch({ type: 'RETRY_STAGE' })}
          className="lab-focus focus-visible:ring-2 inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-lab-elevated hover:border-white/[0.2] hover:bg-white/[0.05] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors"
        >
          Reintentar
        </button>
        <button
          type="button"
          onClick={() => dispatch({ type: 'ACKNOWLEDGE_AND_ADVANCE' })}
          className="lab-focus focus-visible:ring-2 inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-2 text-xs font-medium text-amber-200 transition-colors"
        >
          {stageMeta.acknowledgeLabel}
        </button>
      </div>
    </div>
  );
}

function ExerciseOutcomeBanner({ state, activeExercise, dispatch }) {
  const isCompleted = state.exerciseOutcome === 'completed';
  const nextExercise = getNextExercise(activeExercise.id);

  const metrics = [
    {
      key: 'static',
      label: 'Estática',
      value: `${activeExercise.stages.static.expected} B`
    },
    {
      key: 'dynamic',
      label: 'Dinámica',
      value: `${activeExercise.stages.dynamic.expected} B`
    },
    {
      key: 'ut',
      label: 'Tiempo (UT)',
      value: `${activeExercise.stages.ut.expected} UT`
    }
  ];

  return (
    <div
      role="status"
      className={`rounded-lg border p-4 space-y-3.5 ${
        isCompleted
          ? 'bg-emerald-500/10 border-emerald-500/30'
          : 'bg-amber-500/10 border-amber-500/30'
      }`}
    >
      <div className="flex items-start gap-2.5">
        {isCompleted ? (
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
        ) : (
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
        )}
        <div className="space-y-1">
          <h4
            className={`font-display tracking-tight text-sm font-semibold ${
              isCompleted ? 'text-emerald-200' : 'text-amber-200'
            }`}
          >
            {isCompleted ? '¡Ejercicio completado!' : 'Ejercicio revisado paso a paso'}
          </h4>
          <p className="text-xs text-zinc-300 leading-relaxed">
            {isCompleted
              ? 'Confirmaste correctamente las 3 etapas del examen y quedó registrado en tu progreso.'
              : 'Revisaste la solución guiada en al menos una etapa. Volvé a intentarlo desde la Etapa 1 para marcarlo como completado.'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {metrics.map((metric) => {
          const entry = state.stageHistory[metric.key];
          const wasReviewed = entry?.status === 'reviewed';
          return (
            <div
              key={metric.key}
              className="bg-lab-inset border border-white/[0.08] rounded-md px-3 py-2 space-y-0.5"
            >
              <div className="text-[11px] text-zinc-400">{metric.label}</div>
              <div className="font-mono text-sm font-semibold tabular-nums text-zinc-100">
                {metric.value}
              </div>
              <div
                className={`text-[10px] font-mono ${
                  wasReviewed ? 'text-amber-400' : 'text-emerald-400'
                }`}
              >
                {wasReviewed ? 'Revisado' : 'Confirmado'}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {isCompleted && nextExercise && (
          <button
            type="button"
            onClick={() => dispatch({ type: 'SELECT_EXERCISE', exerciseId: nextExercise.id })}
            className="lab-focus focus-visible:ring-2 inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/20 hover:bg-emerald-500/30 px-3 py-2 text-xs font-medium text-emerald-100 transition-colors"
          >
            <span>Siguiente final</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={() => dispatch({ type: 'RESET_EXERCISE' })}
          className="lab-focus focus-visible:ring-2 inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-lab-elevated hover:border-white/[0.2] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isCompleted ? 'Volver a practicar' : 'Reintentar desde Etapa 1'}</span>
        </button>
      </div>
    </div>
  );
}

function ClassicTrapsAccordion({ trapsOpen, dispatch }) {
  return (
    <section className="lab-panel overflow-hidden">
      <button
        type="button"
        aria-expanded={trapsOpen}
        onClick={() => dispatch({ type: 'TOGGLE_TRAPS' })}
        className="lab-focus focus-visible:ring-2 w-full flex items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-white/[0.02] transition-colors"
      >
        <div className="flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
          <span className="font-display tracking-tight text-sm font-semibold text-zinc-100">
            Trampas Clásicas de Examen
          </span>
          <span className="lab-inset px-2 py-0.5 text-[11px] font-mono tabular-nums text-zinc-400">
            {UDT_CLASSIC_TRAPS.length}
          </span>
        </div>
        {trapsOpen ? (
          <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" aria-hidden="true" />
        )}
      </button>

      {trapsOpen && (
        <div className="border-t border-white/[0.08] p-5 grid grid-cols-1 md:grid-cols-2 gap-3">
          {UDT_CLASSIC_TRAPS.map((trap, index) => (
            <article key={trap.id} className="lab-elevated p-3.5 space-y-2">
              <div className="flex items-start gap-2.5">
                <span className="lab-inset w-6 h-6 shrink-0 flex items-center justify-center text-xs font-mono tabular-nums font-semibold text-amber-400">
                  {index + 1}
                </span>
                <h4 className="text-sm font-medium text-zinc-100 leading-snug">
                  {trap.title}
                </h4>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">{trap.summary}</p>
              <div className="bg-lab-inset border border-white/[0.06] rounded px-2.5 py-1.5 font-mono text-[11px] text-zinc-300 overflow-x-auto">
                {trap.example}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * Vista presentacional pura del módulo guiado de Memoria y UDT.
 */
export function UdtMemoryPracticeView({ state, dispatch }) {
  const activeExercise = getExerciseById(state.selectedExerciseId);
  const currentStageKey = PRACTICE_STAGES[state.currentStageIndex];
  const currentStageMeta = STAGE_META[currentStageKey];
  const currentStage = activeExercise.stages[currentStageKey];

  const handleSubmit = (event) => {
    event.preventDefault();
    dispatch({ type: 'SUBMIT_ANSWER' });
  };

  return (
    <div className="space-y-5">
      <ExerciseSelectorHeader
        state={state}
        activeExercise={activeExercise}
        dispatch={dispatch}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7">
          <PascalCodePanel activeExercise={activeExercise} />
        </div>

        <div className="lg:col-span-5 space-y-4">
          <TypeTablePanel activeExercise={activeExercise} />

          <section className="lab-panel p-4 sm:p-5 space-y-4">
            <StageProgressBar state={state} />

            {state.lastFeedback && state.exerciseOutcome === 'in_progress' && (
              <div
                role="status"
                className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-3 space-y-1 text-xs"
              >
                <div className="flex items-start gap-2 font-medium text-emerald-300">
                  <CheckCircle2
                    className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{state.lastFeedback.message}</span>
                </div>
                <p className="text-emerald-200/80 pl-6 leading-relaxed">
                  {activeExercise.stages[state.lastFeedback.stage]?.summary}
                </p>
              </div>
            )}

            {state.exerciseOutcome === 'in_progress' ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-blue-400">
                      Etapa {state.currentStageIndex + 1} de 3 · {currentStageMeta.shortLabel}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-zinc-500">
                      Unidad: {currentStageMeta.unit}
                    </span>
                  </div>
                  <p className="text-sm text-zinc-100 leading-relaxed">
                    {currentStage.question}
                  </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-2.5">
                  <label htmlFor="udt-stage-answer" className="sr-only">
                    Respuesta para {currentStageMeta.label} en {currentStageMeta.unit}
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[150px] flex items-center">
                      <input
                        id="udt-stage-answer"
                        type="number"
                        min="0"
                        step="1"
                        inputMode="numeric"
                        value={state.inputValue}
                        onChange={(e) =>
                          dispatch({ type: 'SET_INPUT', value: e.target.value })
                        }
                        placeholder="Ingresá tu cálculo"
                        className="lab-focus focus-visible:outline-none focus:border-blue-500/60 focus:ring-2 focus:ring-blue-500/30 w-full rounded-lg bg-lab-inset border border-white/[0.1] px-3 py-2 pr-14 text-sm font-mono tabular-nums text-zinc-100 placeholder:text-zinc-600"
                      />
                      <span className="pointer-events-none absolute right-3 text-xs font-mono text-zinc-400">
                        {currentStageMeta.unit}
                      </span>
                    </div>
                    <button
                      type="submit"
                      className="lab-focus focus-visible:ring-2 inline-flex items-center justify-center rounded-lg bg-blue-600/20 border border-blue-500/40 hover:bg-blue-600/30 hover:border-blue-400/50 px-4 py-2 text-sm font-medium text-blue-200 transition-colors"
                    >
                      Verificar
                    </button>
                  </div>

                  {state.validationError && (
                    <p role="alert" className="text-xs text-red-400">
                      {state.validationError}
                    </p>
                  )}
                </form>

                {state.stageStatus === 'incorrect' && (
                  <StageBreakdownPanel
                    stageData={currentStage}
                    stageMeta={currentStageMeta}
                    userAnswer={state.stageHistory[currentStageKey]?.userAnswer}
                    dispatch={dispatch}
                  />
                )}
              </div>
            ) : (
              <ExerciseOutcomeBanner
                state={state}
                activeExercise={activeExercise}
                dispatch={dispatch}
              />
            )}
          </section>
        </div>
      </div>

      <ClassicTrapsAccordion trapsOpen={state.trapsOpen} dispatch={dispatch} />
    </div>
  );
}

export default function UdtMemoryPractice({ initialExerciseId } = {}) {
  const [state, dispatch] = useReducer(
    udtPracticeReducer,
    { initialExerciseId },
    ({ initialExerciseId: initId }) =>
      createInitialUdtPracticeState({
        initialExerciseId: initId,
        completedIds: readCompletedUdtExercises()
      })
  );

  useEffect(() => {
    writeCompletedUdtExercises(state.completedIds);
  }, [state.completedIds]);

  return <UdtMemoryPracticeView state={state} dispatch={dispatch} />;
}
