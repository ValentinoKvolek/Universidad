import React, { useEffect, useReducer } from 'react';
import { UDT_PRACTICE_EXERCISES } from '../data/udtPracticeData.js';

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

  const activeExercise = getExerciseById(state.selectedExerciseId);
  const currentStageKey = PRACTICE_STAGES[state.currentStageIndex];
  const currentStageMeta = STAGE_META[currentStageKey];

  return (
    <section className="lab-panel rounded-xl border border-white/[0.08] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display tracking-tight text-lg font-semibold text-zinc-100">
            {activeExercise.title}
          </h2>
          <p className="text-xs text-zinc-400">
            Etapa actual: {currentStageMeta.label} ({currentStageMeta.unit})
          </p>
        </div>
        <div className="text-xs text-zinc-400 tabular-nums">
          Completados: {state.completedIds.length}/{UDT_PRACTICE_EXERCISES.length}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          inputMode="numeric"
          value={state.inputValue}
          onChange={(e) => dispatch({ type: 'SET_INPUT', value: e.target.value })}
          placeholder={`Respuesta en ${currentStageMeta.unit}`}
          className="lab-focus rounded-lg bg-lab-inset border border-white/[0.08] px-3 py-1.5 text-sm text-zinc-100 tabular-nums"
        />
        <button
          type="button"
          onClick={() => dispatch({ type: 'SUBMIT_ANSWER' })}
          className="lab-focus rounded-lg bg-blue-600/20 border border-blue-500/30 px-3 py-1.5 text-sm font-medium text-blue-300"
        >
          Verificar
        </button>
      </div>
    </section>
  );
}
