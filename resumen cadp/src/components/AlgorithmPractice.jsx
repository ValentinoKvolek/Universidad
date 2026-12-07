import React, { useEffect, useLayoutEffect, useReducer, useRef } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  Undo2,
  Redo2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Lightbulb,
  Eye,
  FileCode2,
  Sparkles,
  Award,
  ListChecks
} from 'lucide-react';
import {
  PRACTICE_CHALLENGES,
  getChallengeById,
  evaluateChallenge
} from '../data/practiceChallenges.js';
import PracticeVisualArena from './PracticeVisualArena.jsx';
import {
  applyTabIndent,
  canRedoHistory,
  canUndoHistory,
  createEditorHistory,
  pushHistorySnapshot,
  undoHistory,
  redoHistory
} from '../utils/pascalEditorUtils.js';

export const COMPLETED_STORAGE_KEY = 'cadp_practice_completed_v1';
export const CATEGORY_FILTERS = ['Todos', 'Listas', 'Vectores', 'Patrones'];
const PLAYBACK_INTERVAL_MS = 1200;

export function matchesChallengeCategory(challenge, categoryFilter) {
  if (!categoryFilter || categoryFilter === 'Todos') {
    return true;
  }
  if (categoryFilter === 'Patrones') {
    return Boolean(challenge?.category?.startsWith('Patrones'));
  }
  return challenge?.category === categoryFilter;
}

export function filterPracticeChallenges(categoryFilter, challenges = PRACTICE_CHALLENGES) {
  return challenges.filter((challenge) => matchesChallengeCategory(challenge, categoryFilter));
}

const DIAGNOSTIC_TYPE_MAP = {
  syntax: {
    title: 'Error de Sintaxis',
    tone: 'red'
  },
  runtime: {
    title: 'Error de Ejecución (Runtime)',
    tone: 'red'
  },
  infinite_loop: {
    title: 'Bucle Infinito',
    tone: 'amber'
  },
  memory_cycle: {
    title: 'Ciclo en Memoria',
    tone: 'red'
  },
  memory_leak: {
    title: 'Fuga de Memoria',
    tone: 'amber'
  },
  assertion: {
    title: 'Resultado Incorrecto',
    tone: 'red'
  },
  structural: {
    title: 'Error Estructural',
    tone: 'red'
  }
};

function getDefaultStorage() {
  return typeof localStorage !== 'undefined' ? localStorage : null;
}

function normalizeCompletedList(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  const seen = new Set();
  const result = [];
  for (const item of value) {
    if (typeof item === 'string' && item.trim().length > 0 && !seen.has(item)) {
      seen.add(item);
      result.push(item);
    }
  }
  return result;
}

/**
 * Lee los IDs de algoritmos completados desde localStorage de forma segura.
 * @param {Storage | null} [storage] Almacenamiento opcional para pruebas.
 * @returns {string[]} Lista de IDs de algoritmos aprobados.
 */
export function readCompletedAlgorithms(storage = getDefaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') {
    return [];
  }
  try {
    const raw = storage.getItem(COMPLETED_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    return normalizeCompletedList(parsed);
  } catch {
    return [];
  }
}

/**
 * Persiste los IDs de algoritmos completados en localStorage de forma segura.
 * @param {string[]} completedIds Lista de IDs completados.
 * @param {Storage | null} [storage] Almacenamiento opcional para pruebas.
 */
export function saveCompletedAlgorithms(completedIds, storage = getDefaultStorage()) {
  if (!storage || typeof storage.setItem !== 'function') {
    return;
  }
  try {
    const normalized = normalizeCompletedList(completedIds);
    storage.setItem(COMPLETED_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignorar errores de cuota o modo privado sin romper la interfaz.
  }
}

/**
 * Devuelve metadata pedagógica de diagnóstico para un error de evaluación o simulación.
 * @param {Object | null} error Objeto de error devuelto por el evaluador/simulador.
 * @returns {{ title: string, codeLabel: string | null, tone: 'red' | 'amber' } | null}
 */
export function getErrorDiagnosticMeta(error) {
  if (!error) {
    return null;
  }
  if (error.code === 'RANGE_CHECK_ERROR') {
    return {
      title: 'Índice Fuera de Rango',
      codeLabel: 'RANGE_CHECK_ERROR',
      tone: 'red'
    };
  }
  const base = DIAGNOSTIC_TYPE_MAP[error.type] || {
    title: 'Error de Simulación',
    tone: 'red'
  };
  return {
    title: base.title,
    codeLabel: error.code || null,
    tone: base.tone
  };
}

/**
 * Obtiene la traza activa correspondiente al resultado de evaluación y test seleccionado.
 * @param {Object | null} evalResult Resultado devuelto por evaluateChallenge.
 * @param {string | null} selectedTestId ID del caso de prueba seleccionado.
 * @returns {Array<Object>}
 */
export function getActiveTrace(evalResult, selectedTestId) {
  if (!evalResult) {
    return [];
  }
  if (selectedTestId && Array.isArray(evalResult.testResults)) {
    const matched = evalResult.testResults.find((t) => t.id === selectedTestId);
    if (matched && Array.isArray(matched.trace)) {
      return matched.trace;
    }
  }
  return Array.isArray(evalResult.trace) ? evalResult.trace : [];
}

function buildInitialDrafts() {
  const drafts = {};
  for (const challenge of PRACTICE_CHALLENGES) {
    drafts[challenge.id] = challenge.starterCode;
  }
  return drafts;
}

function buildInitialSelection() {
  const selectionByAlgo = {};
  for (const challenge of PRACTICE_CHALLENGES) {
    selectionByAlgo[challenge.id] = { selectionStart: 0, selectionEnd: 0 };
  }
  return selectionByAlgo;
}

function buildInitialHistory() {
  const historyByAlgo = {};
  for (const challenge of PRACTICE_CHALLENGES) {
    historyByAlgo[challenge.id] = createEditorHistory({
      code: challenge.starterCode,
      selectionStart: 0,
      selectionEnd: 0
    });
  }
  return historyByAlgo;
}

/**
 * Crea el estado inicial del modo práctica de algoritmos.
 * @param {string} [initialAlgoId] Algoritmo seleccionado inicialmente.
 * @param {string[]} [completedIds] Lista inicial de algoritmos completados.
 * @param {string} [initialCategory] Filtro inicial por categoría.
 * @returns {Object}
 */
export function createInitialPracticeState(
  initialAlgoId,
  completedIds = [],
  initialCategory = 'Todos'
) {
  const validChallenge = getChallengeById(initialAlgoId) || PRACTICE_CHALLENGES[0];
  const validCategory = CATEGORY_FILTERS.includes(initialCategory)
    ? initialCategory
    : 'Todos';
  return {
    selectedAlgoId: validChallenge.id,
    categoryFilter: validCategory,
    draftsByAlgo: buildInitialDrafts(),
    selectionByAlgo: buildInitialSelection(),
    historyByAlgo: buildInitialHistory(),
    resultsByAlgo: {},
    selectedTestIdByAlgo: {},
    currentStepByAlgo: {},
    hintsRevealedByAlgo: {},
    completedIds: normalizeCompletedList(completedIds),
    isPlaying: false,
    confirmSolution: false
  };
}

function getAlgoHistory(state, algoId) {
  const existing = state.historyByAlgo?.[algoId];
  if (existing && Array.isArray(existing.entries) && existing.entries.length > 0) {
    return existing;
  }
  const challenge = getChallengeById(algoId);
  const currentCode = state.draftsByAlgo?.[algoId] ?? challenge?.starterCode ?? '';
  const currentSelection = state.selectionByAlgo?.[algoId] || { selectionStart: 0, selectionEnd: 0 };
  return createEditorHistory({
    code: currentCode,
    selectionStart: currentSelection.selectionStart,
    selectionEnd: currentSelection.selectionEnd
  });
}

function applyEditorSnapshot(state, algoId, nextHistory, snapshot) {
  return {
    ...state,
    draftsByAlgo: {
      ...state.draftsByAlgo,
      [algoId]: snapshot.code
    },
    selectionByAlgo: {
      ...state.selectionByAlgo,
      [algoId]: {
        selectionStart: snapshot.selectionStart,
        selectionEnd: snapshot.selectionEnd
      }
    },
    historyByAlgo: {
      ...state.historyByAlgo,
      [algoId]: nextHistory
    },
    isPlaying: false,
    confirmSolution: false
  };
}

function commitCodeSnapshot(state, algoId, snapshotInput) {
  const nextHistory = pushHistorySnapshot(getAlgoHistory(state, algoId), snapshotInput);
  const activeSnapshot = nextHistory.entries[nextHistory.index];
  return applyEditorSnapshot(state, algoId, nextHistory, activeSnapshot);
}

function resolveAlgoTrace(state, algoId) {
  const evalResult = state.resultsByAlgo[algoId] || null;
  const selectedTestId = state.selectedTestIdByAlgo[algoId] || evalResult?.selectedTestId || null;
  return getActiveTrace(evalResult, selectedTestId);
}

/**
 * Reducer puro para gestionar borradores, evaluación, reproducción, pistas y reinicios.
 * @param {Object} state Estado actual.
 * @param {Object} action Acción despachada.
 * @returns {Object} Nuevo estado.
 */
export function practiceReducer(state, action) {
  const algoId = action.algoId || state.selectedAlgoId;

  switch (action.type) {
    case 'SELECT_ALGO': {
      const challenge = getChallengeById(action.algoId);
      if (!challenge) {
        return state;
      }
      return {
        ...state,
        selectedAlgoId: challenge.id,
        isPlaying: false,
        confirmSolution: false
      };
    }

    case 'SET_CATEGORY': {
      const nextCategory = CATEGORY_FILTERS.includes(action.category)
        ? action.category
        : 'Todos';
      return {
        ...state,
        categoryFilter: nextCategory
      };
    }

    case 'UPDATE_CODE': {
      const nextCode = typeof action.code === 'string' ? action.code : String(action.code ?? '');
      const selectionStart = action.selectionStart ?? action.selection?.selectionStart;
      const selectionEnd = action.selectionEnd ?? action.selection?.selectionEnd;
      return commitCodeSnapshot(state, algoId, {
        code: nextCode,
        selectionStart,
        selectionEnd
      });
    }

    case 'UNDO_CODE': {
      const result = undoHistory(getAlgoHistory(state, algoId));
      return result ? applyEditorSnapshot(state, algoId, result.history, result.snapshot) : state;
    }

    case 'REDO_CODE': {
      const result = redoHistory(getAlgoHistory(state, algoId));
      return result ? applyEditorSnapshot(state, algoId, result.history, result.snapshot) : state;
    }

    case 'EVALUATE_CODE': {
      const result = action.result;
      const nextCompleted =
        result?.passed && !state.completedIds.includes(algoId)
          ? [...state.completedIds, algoId]
          : state.completedIds;
      const trace = getActiveTrace(result, result?.selectedTestId || null);
      const canAutoPlay = result?.error?.type !== 'syntax' && trace.length > 1;

      return {
        ...state,
        resultsByAlgo: {
          ...state.resultsByAlgo,
          [algoId]: result
        },
        selectedTestIdByAlgo: {
          ...state.selectedTestIdByAlgo,
          [algoId]: result?.selectedTestId || null
        },
        currentStepByAlgo: {
          ...state.currentStepByAlgo,
          [algoId]: 0
        },
        completedIds: nextCompleted,
        isPlaying: canAutoPlay,
        confirmSolution: false
      };
    }

    case 'SELECT_TEST': {
      const evalResult = state.resultsByAlgo[algoId];
      if (!evalResult || !Array.isArray(evalResult.testResults)) {
        return state;
      }
      const exists = evalResult.testResults.some((t) => t.id === action.testId);
      if (!exists) {
        return state;
      }
      return {
        ...state,
        selectedTestIdByAlgo: {
          ...state.selectedTestIdByAlgo,
          [algoId]: action.testId
        },
        currentStepByAlgo: {
          ...state.currentStepByAlgo,
          [algoId]: 0
        },
        isPlaying: false
      };
    }

    case 'PLAY': {
      const trace = resolveAlgoTrace(state, algoId);
      if (trace.length <= 1) {
        return { ...state, isPlaying: false };
      }
      const current = state.currentStepByAlgo[algoId] ?? 0;
      const nextStep = current >= trace.length - 1 ? 0 : current;
      return {
        ...state,
        currentStepByAlgo: {
          ...state.currentStepByAlgo,
          [algoId]: nextStep
        },
        isPlaying: true
      };
    }

    case 'PAUSE': {
      if (!state.isPlaying) {
        return state;
      }
      return {
        ...state,
        isPlaying: false
      };
    }

    case 'TOGGLE_PLAY': {
      if (state.isPlaying) {
        return { ...state, isPlaying: false };
      }
      const trace = resolveAlgoTrace(state, algoId);
      if (trace.length <= 1) {
        return { ...state, isPlaying: false };
      }
      const current = state.currentStepByAlgo[algoId] ?? 0;
      const nextStep = current >= trace.length - 1 ? 0 : current;
      return {
        ...state,
        currentStepByAlgo: {
          ...state.currentStepByAlgo,
          [algoId]: nextStep
        },
        isPlaying: true
      };
    }

    case 'TICK_PLAY': {
      if (!state.isPlaying) {
        return state;
      }
      const trace = resolveAlgoTrace(state, algoId);
      if (trace.length <= 1) {
        return { ...state, isPlaying: false };
      }
      const current = state.currentStepByAlgo[algoId] ?? 0;
      if (current >= trace.length - 1) {
        return { ...state, isPlaying: false };
      }
      const nextStep = current + 1;
      const reachedEnd = nextStep >= trace.length - 1;
      return {
        ...state,
        currentStepByAlgo: {
          ...state.currentStepByAlgo,
          [algoId]: nextStep
        },
        isPlaying: !reachedEnd
      };
    }

    case 'PREV_STEP': {
      const current = state.currentStepByAlgo[algoId] ?? 0;
      return {
        ...state,
        currentStepByAlgo: {
          ...state.currentStepByAlgo,
          [algoId]: Math.max(0, current - 1)
        },
        isPlaying: false
      };
    }

    case 'NEXT_STEP': {
      const trace = resolveAlgoTrace(state, algoId);
      const maxIndex = Math.max(0, trace.length - 1);
      const current = state.currentStepByAlgo[algoId] ?? 0;
      return {
        ...state,
        currentStepByAlgo: {
          ...state.currentStepByAlgo,
          [algoId]: Math.min(maxIndex, current + 1)
        },
        isPlaying: false
      };
    }

    case 'RESET_PLAYBACK': {
      return {
        ...state,
        currentStepByAlgo: {
          ...state.currentStepByAlgo,
          [algoId]: 0
        },
        isPlaying: false
      };
    }

    case 'REVEAL_HINT': {
      const challenge = getChallengeById(algoId);
      const maxHints = challenge?.hints?.length || 0;
      const currentCount = state.hintsRevealedByAlgo[algoId] ?? 0;
      if (currentCount >= maxHints) {
        return state;
      }
      return {
        ...state,
        hintsRevealedByAlgo: {
          ...state.hintsRevealedByAlgo,
          [algoId]: currentCount + 1
        }
      };
    }

    case 'REQUEST_SOLUTION': {
      return {
        ...state,
        confirmSolution: true
      };
    }

    case 'CANCEL_SOLUTION': {
      return {
        ...state,
        confirmSolution: false
      };
    }

    case 'CONFIRM_SOLUTION': {
      const challenge = getChallengeById(algoId);
      if (!challenge) {
        return { ...state, confirmSolution: false };
      }
      const selectionStart = action.selectionStart ?? action.selection?.selectionStart ?? 0;
      const selectionEnd =
        action.selectionEnd ?? action.selection?.selectionEnd ?? selectionStart;
      const nextState = commitCodeSnapshot(state, algoId, {
        code: challenge.solutionCode,
        selectionStart,
        selectionEnd
      });
      return {
        ...nextState,
        resultsByAlgo: {
          ...nextState.resultsByAlgo,
          [algoId]: null
        },
        selectedTestIdByAlgo: {
          ...nextState.selectedTestIdByAlgo,
          [algoId]: null
        },
        currentStepByAlgo: {
          ...nextState.currentStepByAlgo,
          [algoId]: 0
        }
      };
    }

    case 'RESET_CHALLENGE': {
      const challenge = getChallengeById(algoId);
      if (!challenge) {
        return state;
      }
      const selectionStart = action.selectionStart ?? action.selection?.selectionStart ?? 0;
      const selectionEnd =
        action.selectionEnd ?? action.selection?.selectionEnd ?? selectionStart;
      const nextState = commitCodeSnapshot(state, algoId, {
        code: challenge.starterCode,
        selectionStart,
        selectionEnd
      });
      return {
        ...nextState,
        resultsByAlgo: {
          ...nextState.resultsByAlgo,
          [algoId]: null
        },
        selectedTestIdByAlgo: {
          ...nextState.selectedTestIdByAlgo,
          [algoId]: null
        },
        currentStepByAlgo: {
          ...nextState.currentStepByAlgo,
          [algoId]: 0
        },
        hintsRevealedByAlgo: {
          ...nextState.hintsRevealedByAlgo,
          [algoId]: 0
        }
      };
    }

    default:
      return state;
  }
}

function getPascalFileName(challenge) {
  const match = challenge?.starterCode?.match(/^(?:procedure|function)\s+([a-zA-Z_]\w*)/m);
  return `${match?.[1] || challenge?.id || 'practica'}.pas`;
}

function renderInlineCodeText(text) {
  if (typeof text !== 'string') {
    return null;
  }
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 mx-0.5 rounded bg-lab-elevated border border-white/[0.08] text-blue-300 font-mono text-[11px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * Restaura de forma segura la posición de cursor/selección en un textarea controlado.
 * @param {HTMLTextAreaElement | null} textarea
 * @param {number} selectionStart
 * @param {number} selectionEnd
 */
export function restoreTextareaSelection(textarea, selectionStart, selectionEnd) {
  if (!textarea) {
    return;
  }
  const maxLen = typeof textarea.value === 'string' ? textarea.value.length : 0;
  const rawStart = Number.isFinite(selectionStart) ? Math.trunc(selectionStart) : 0;
  const rawEnd = Number.isFinite(selectionEnd) ? Math.trunc(selectionEnd) : rawStart;
  const clampedStart = Math.max(0, Math.min(maxLen, rawStart));
  const clampedEnd = Math.max(0, Math.min(maxLen, rawEnd));
  const start = Math.min(clampedStart, clampedEnd);
  const end = Math.max(clampedStart, clampedEnd);

  if (textarea.selectionStart === start && textarea.selectionEnd === end) {
    return;
  }

  if (typeof textarea.setSelectionRange === 'function') {
    textarea.setSelectionRange(start, end);
  } else {
    textarea.selectionStart = start;
    textarea.selectionEnd = end;
  }
}

/**
 * Maneja atajos de teclado del editor Pascal (`Tab`, `Shift+Tab`, `Undo`, `Redo`).
 * @param {KeyboardEvent | Object} e
 * @param {Object} handlers
 * @returns {{ start: number, end: number } | null}
 */
export function handlePascalEditorKeyDown(
  e,
  { code, selectionStart = 0, selectionEnd, onChange, onUndo, onRedo }
) {
  if (!e) {
    return null;
  }

  if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault?.();
    const target = e.currentTarget || e.target;
    const start = Number.isInteger(target?.selectionStart)
      ? target.selectionStart
      : selectionStart;
    const end = Number.isInteger(target?.selectionEnd)
      ? target.selectionEnd
      : (selectionEnd ?? start);
    const { nextCode, nextStart, nextEnd } = applyTabIndent(
      code,
      start,
      end,
      Boolean(e.shiftKey)
    );
    if (nextCode === code && nextStart === start && nextEnd === end) {
      return null;
    }
    if (typeof onChange === 'function') {
      onChange(nextCode, nextStart, nextEnd);
    }
    return { start: nextStart, end: nextEnd };
  }

  const key = typeof e.key === 'string' ? e.key.toLowerCase() : '';
  if ((e.ctrlKey || e.metaKey) && !e.altKey) {
    if (key === 'z' && !e.shiftKey) {
      e.preventDefault?.();
      if (typeof onUndo === 'function') {
        onUndo();
      }
      return null;
    }
    if ((e.ctrlKey && !e.metaKey && key === 'y' && !e.shiftKey) || (key === 'z' && e.shiftKey)) {
      e.preventDefault?.();
      if (typeof onRedo === 'function') {
        onRedo();
      }
      return null;
    }
  }

  return null;
}

export function PascalCodeEditor({
  code,
  fileName,
  activeLine,
  errorLine,
  selectionStart,
  selectionEnd,
  historyIndex,
  canUndo = false,
  canRedo = false,
  onChange,
  onUndo,
  onRedo,
  onRunSimulate
}) {
  const gutterRef = useRef(null);
  const highlightRef = useRef(null);
  const textareaRef = useRef(null);
  const pendingSelectionRef = useRef(null);

  const lines = code.split('\n');

  useIsomorphicLayoutEffect(() => {
    const hasExplicitSelection =
      Number.isInteger(selectionStart) || Number.isInteger(selectionEnd);
    const targetSelection =
      pendingSelectionRef.current ??
      (hasExplicitSelection
        ? {
            start: selectionStart ?? 0,
            end: selectionEnd ?? selectionStart ?? 0
          }
        : null);
    pendingSelectionRef.current = null;

    if (targetSelection && textareaRef.current) {
      restoreTextareaSelection(textareaRef.current, targetSelection.start, targetSelection.end);
    }
  }, [code, selectionStart, selectionEnd, historyIndex]);

  const syncScroll = (target) => {
    if (gutterRef.current) {
      gutterRef.current.scrollTop = target.scrollTop;
    }
    if (highlightRef.current) {
      highlightRef.current.scrollTop = target.scrollTop;
      highlightRef.current.scrollLeft = target.scrollLeft;
    }
  };

  const handleKeyDown = (e) => {
    const nextSelection = handlePascalEditorKeyDown(e, {
      code,
      selectionStart,
      selectionEnd,
      onChange,
      onUndo,
      onRedo
    });
    if (nextSelection) {
      pendingSelectionRef.current = nextSelection;
    }
  };

  return (
    <div className="lab-panel overflow-hidden flex flex-col">
      {/* IDE Top File Tab Bar */}
      <div className="bg-lab-elevated border-b border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <FileCode2 className="w-3.5 h-3.5 text-blue-400 shrink-0" aria-hidden="true" />
          <span className="font-mono text-xs font-medium text-zinc-100 truncate">
            {fileName}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1" role="group" aria-label="Historial del editor">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              aria-label="Deshacer"
              title="Deshacer (Ctrl+Z)"
              className="p-1.5 rounded-md bg-lab-surface hover:bg-lab-inset disabled:opacity-40 disabled:hover:bg-lab-surface disabled:hover:border-white/[0.08] disabled:hover:text-zinc-300 disabled:cursor-not-allowed text-zinc-300 hover:text-zinc-100 border border-white/[0.08] hover:border-white/[0.15] lab-transition lab-focus inline-flex items-center justify-center"
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              aria-label="Rehacer"
              title="Rehacer (Ctrl+Y / Ctrl+Shift+Z)"
              className="p-1.5 rounded-md bg-lab-surface hover:bg-lab-inset disabled:opacity-40 disabled:hover:bg-lab-surface disabled:hover:border-white/[0.08] disabled:hover:text-zinc-300 disabled:cursor-not-allowed text-zinc-300 hover:text-zinc-100 border border-white/[0.08] hover:border-white/[0.15] lab-transition lab-focus inline-flex items-center justify-center"
            >
              <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-zinc-400 hidden sm:inline">
            {lines.length} líneas · Tab = 2 espacios
          </span>
        </div>
      </div>

      {/* Editor surface with synchronized line numbers and active/error line highlight */}
      <div className="relative flex bg-lab-inset overflow-hidden h-[360px] focus-within:ring-1 focus-within:ring-blue-500/60 lab-transition">
        {/* Line number gutter */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-11 shrink-0 py-3 bg-lab-surface/60 border-r border-white/[0.08] overflow-hidden select-none font-mono tabular-nums text-xs text-right"
        >
          {lines.map((_, idx) => {
            const lineNum = idx + 1;
            const isError = errorLine === lineNum;
            const isActive = !isError && activeLine === lineNum;

            return (
              <div
                key={lineNum}
                className={`h-6 leading-6 pr-2.5 lab-transition ${
                  isError
                    ? 'bg-red-500/20 text-red-300 font-semibold'
                    : isActive
                    ? 'bg-blue-500/15 text-blue-300 font-semibold'
                    : 'text-zinc-600'
                }`}
              >
                {lineNum}
              </div>
            );
          })}
        </div>

        {/* Code layer + transparent textarea */}
        <div className="relative flex-1 min-w-0 overflow-hidden">
          <div
            ref={highlightRef}
            aria-hidden="true"
            className="absolute inset-0 py-3 overflow-hidden pointer-events-none font-mono text-xs"
          >
            {lines.map((_, idx) => {
              const lineNum = idx + 1;
              const isError = errorLine === lineNum;
              const isActive = !isError && activeLine === lineNum;

              return (
                <div
                  key={lineNum}
                  className={`h-6 leading-6 w-full lab-transition ${
                    isError
                      ? 'bg-red-500/20 border-l-2 border-red-500'
                      : isActive
                      ? 'bg-blue-500/15 border-l-2 border-blue-500'
                      : ''
                  }`}
                />
              );
            })}
          </div>

          <textarea
            ref={textareaRef}
            value={code}
            onChange={(e) =>
              onChange?.(
                e.currentTarget.value,
                e.currentTarget.selectionStart,
                e.currentTarget.selectionEnd
              )
            }
            onScroll={(e) => syncScroll(e.currentTarget)}
            onKeyDown={handleKeyDown}
            wrap="off"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            aria-label="Editor de código Pascal"
            className="relative z-10 w-full h-full py-3 px-3 bg-transparent text-zinc-100 font-mono text-xs leading-6 resize-none overflow-auto focus:outline-none whitespace-pre caret-blue-400 selection:bg-blue-600/40"
          />
        </div>
      </div>

      {/* Primary Execution CTA Bar */}
      <div className="bg-lab-elevated border-t border-white/[0.08] p-3">
        <button
          type="button"
          onClick={onRunSimulate}
          className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-white border border-blue-500/50 font-semibold text-sm lab-transition lab-focus flex items-center justify-center gap-2"
        >
          <Play className="w-4 h-4" aria-hidden="true" />
          <span>Ejecutar y Simular</span>
        </button>
      </div>
    </div>
  );
}

function VerdictAndTestsPanel({
  evalResult,
  selectedTestId,
  onSelectTest
}) {
  if (!evalResult) {
    return null;
  }

  const diagnostic = getErrorDiagnosticMeta(evalResult.error);
  const testResults = Array.isArray(evalResult.testResults) ? evalResult.testResults : [];

  return (
    <div className="space-y-4">
      {evalResult.passed ? (
        <div className="lab-panel border-emerald-500/45 bg-emerald-500/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5 text-emerald-400" aria-hidden="true" />
          </div>
          <div className="space-y-1 min-w-0">
            <h4 className="font-display text-base sm:text-lg font-semibold text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>¡Perfecto! ¡Pasado!</span>
            </h4>
            <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed">
              {evalResult.summary}
            </p>
          </div>
        </div>
      ) : (
        <div
          className={`lab-panel p-4 sm:p-5 flex items-start gap-3.5 ${
            diagnostic?.tone === 'amber'
              ? 'border-amber-500/50 bg-amber-500/10 text-amber-100'
              : 'border-red-500/60 bg-red-500/10 text-red-100'
          }`}
        >
          <div
            className={`p-2 rounded-lg border shrink-0 mt-0.5 ${
              diagnostic?.tone === 'amber'
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                : 'bg-red-500/15 border-red-500/40 text-red-300'
            }`}
          >
            <AlertTriangle className="w-5 h-5 text-amber-400" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`font-display text-sm font-semibold ${
                  diagnostic?.tone === 'amber' ? 'text-amber-200' : 'text-red-200'
                }`}
              >
                {diagnostic?.title || 'Error en la Evaluación'}
              </span>
              {diagnostic?.codeLabel && (
                <span
                  className={`px-2 py-0.5 rounded bg-lab-inset border font-mono tabular-nums text-[11px] font-semibold ${
                    diagnostic?.tone === 'amber'
                      ? 'border-amber-500/40 text-amber-200'
                      : 'border-red-500/40 text-amber-200'
                  }`}
                >
                  {diagnostic.codeLabel}
                </span>
              )}
              {evalResult.error?.line && (
                <span className="px-2 py-0.5 rounded bg-lab-inset border border-white/[0.08] font-mono tabular-nums text-[11px] text-zinc-300">
                  Línea {evalResult.error.line}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm leading-relaxed text-zinc-200 break-words">
              {evalResult.error?.message || evalResult.summary}
            </p>
            {evalResult.summary && evalResult.error?.message && evalResult.summary !== evalResult.error.message && (
              <p className="text-xs text-amber-200/90 font-mono pt-0.5 break-words">
                {evalResult.summary}
              </p>
            )}
          </div>
        </div>
      )}

      {testResults.length > 0 && (
        <div className="lab-panel p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
            <div className="flex items-center gap-2">
              <ListChecks className="w-4 h-4 text-blue-400 shrink-0" aria-hidden="true" />
              <h4 className="text-xs font-mono tabular-nums font-semibold uppercase tracking-wider text-zinc-200">
                Casos de Prueba ({testResults.filter((t) => t.passed).length}/{testResults.length} aprobados)
              </h4>
            </div>
            <span className="text-[11px] text-zinc-400">
              Hacé clic en cualquier caso para animar su traza paso a paso
            </span>
          </div>

          <div className="space-y-2">
            {testResults.map((test) => {
              const isSelected = test.id === selectedTestId;
              return (
                <button
                  key={test.id}
                  type="button"
                  onClick={() => onSelectTest(test.id)}
                  aria-pressed={isSelected}
                  className={`w-full text-left p-3 rounded-lg border lab-transition lab-focus flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isSelected
                      ? test.passed
                        ? 'bg-blue-500/10 border-blue-500/60'
                        : 'bg-red-500/10 border-red-500/60'
                      : test.passed
                      ? 'bg-lab-inset border-white/[0.08] hover:border-white/[0.15] hover:bg-lab-elevated'
                      : 'bg-red-500/[0.06] border-red-500/30 hover:border-red-500/50 hover:bg-red-500/10'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    {test.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-zinc-100">
                          {test.name}
                        </span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-lab-elevated text-zinc-300 border border-white/[0.08]">
                          {test.isMain ? 'Caso Principal' : 'Caso Borde'}
                        </span>
                        {isSelected && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-blue-500/15 text-blue-300 border border-blue-500/40">
                            Traza activa
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-[11px] font-mono">
                        <div className="text-zinc-400 min-w-0 break-words">
                          <span className="text-zinc-500">Esperado: </span>
                          <span className="text-zinc-200">{test.expectedSummary}</span>
                        </div>
                        <div className={`min-w-0 break-words ${test.passed ? 'text-emerald-300' : 'text-red-300'}`}>
                          <span className="text-zinc-500">Obtenido: </span>
                          <span>{test.actualSummary}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <span className="text-[11px] font-mono tabular-nums text-blue-400 shrink-0">
                    Simular ({Array.isArray(test.trace) ? test.trace.length : 0} pasos)
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Vista presentacional pura del modo Practicar Algoritmo (exportada para pruebas SSR/unitarias).
 */
export function PracticeView({
  state,
  activeAlgoId,
  dispatch,
  onSelectAlgo,
  onRunSimulate
}) {
  const challenge = getChallengeById(activeAlgoId) || PRACTICE_CHALLENGES[0];
  const code = state.draftsByAlgo[challenge.id] ?? challenge.starterCode;
  const evalResult = state.resultsByAlgo[challenge.id] || null;
  const selectedTestId =
    state.selectedTestIdByAlgo[challenge.id] || evalResult?.selectedTestId || null;
  const trace = getActiveTrace(evalResult, selectedTestId);
  const totalSteps = trace.length;
  const currentStepIdx =
    totalSteps > 0
      ? Math.min(state.currentStepByAlgo[challenge.id] ?? 0, totalSteps - 1)
      : 0;

  const isSyntaxError = Boolean(evalResult && evalResult.error?.type === 'syntax' && totalSteps === 0);
  const syntaxStep = isSyntaxError
    ? {
        stepIndex: 0,
        line: evalResult.error.line || 1,
        explanation: evalResult.error.message,
        error: evalResult.error,
        heap: {},
        listOrder: [],
        pointers: {},
        vector: null,
        variables: {},
        output: []
      }
    : null;

  const currentStepData = totalSteps > 0 ? trace[currentStepIdx] : syntaxStep;
  const stepError = currentStepData?.error || null;
  const activeLine = currentStepData?.line || null;
  const errorLine = stepError ? stepError.line || currentStepData?.line || null : null;

  const hintsCount = state.hintsRevealedByAlgo[challenge.id] ?? 0;
  const totalHints = challenge.hints?.length || 0;
  const revealedHints = (challenge.hints || []).slice(0, hintsCount);

  const selectedTestMeta =
    evalResult && Array.isArray(evalResult.testResults)
      ? evalResult.testResults.find((t) => t.id === selectedTestId) || null
      : null;

  const progressPercent =
    totalSteps > 1 ? Math.round((currentStepIdx / (totalSteps - 1)) * 100) : totalSteps === 1 ? 100 : 0;

  const handleSelectAlgorithm = (algoId) => {
    if (typeof onSelectAlgo === 'function') {
      onSelectAlgo(algoId);
    } else {
      dispatch({ type: 'SELECT_ALGO', algoId });
    }
  };

  const pascalFileName = getPascalFileName(challenge);
  const activeCategory = CATEGORY_FILTERS.includes(state.categoryFilter)
    ? state.categoryFilter
    : 'Todos';
  const filteredChallenges = filterPracticeChallenges(activeCategory);
  const algoHistory = state.historyByAlgo?.[challenge.id] || null;
  const selection = state.selectionByAlgo?.[challenge.id] || {
    selectionStart: 0,
    selectionEnd: 0
  };
  const canUndo = canUndoHistory(algoHistory);
  const canRedo = canRedoHistory(algoHistory);
  const historyIndex = Number.isInteger(algoHistory?.index) ? algoHistory.index : 0;

  return (
    <div className="space-y-5">
      {/* Top Challenge Selector & Prompt Card */}
      <div className="lab-panel p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-xl font-semibold text-zinc-100 tracking-tight flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              <span>Modo Práctica: Programá y Simulá en Pascal</span>
            </h2>
            <p className="text-zinc-400 text-xs sm:text-sm mt-1 leading-relaxed">
              Elegí uno de los {PRACTICE_CHALLENGES.length} algoritmos canónicos, escribí tu procedimiento y validalo frente al caso principal y los casos borde de examen.
            </p>
          </div>
          <div className="px-3 py-1.5 rounded-md bg-lab-inset border border-white/[0.08] text-xs font-mono tabular-nums text-zinc-300 self-start lg:self-auto shrink-0">
            Completados:{' '}
            <strong className="text-emerald-400">
              {state.completedIds.length}/{PRACTICE_CHALLENGES.length}
            </strong>
          </div>
        </div>

        {/* Category Filter & Canonical Algorithm Selector Pills */}
        <div className="pt-4 border-t border-white/[0.08] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Filtrar desafíos por categoría"
              className="inline-flex flex-wrap items-center gap-1.5"
            >
              {CATEGORY_FILTERS.map((category) => {
                const isActive = activeCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => dispatch({ type: 'SET_CATEGORY', category })}
                    aria-pressed={isActive}
                    className={`px-2.5 py-1 rounded-md text-xs font-mono font-medium border lab-transition lab-focus ${
                      isActive
                        ? 'bg-lab-elevated border-blue-500/40 text-zinc-100 shadow-lab-highlight'
                        : 'bg-lab-surface border-white/[0.08] hover:border-white/[0.15] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] font-mono tabular-nums text-zinc-500">
              {filteredChallenges.length} de {PRACTICE_CHALLENGES.length} desafíos
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {filteredChallenges.map((item) => {
              const isSelected = item.id === challenge.id;
              const isCompleted = state.completedIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectAlgorithm(item.id)}
                  aria-pressed={isSelected}
                  data-completed={isCompleted ? 'true' : 'false'}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium lab-transition lab-focus flex items-center gap-2 border ${
                    isSelected
                      ? 'bg-lab-elevated border-blue-500/50 text-zinc-100 shadow-lab-highlight'
                      : 'bg-lab-surface border-white/[0.08] hover:border-white/[0.15] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {isCompleted && (
                    <CheckCircle2
                      aria-label="Completado"
                      className="w-3.5 h-3.5 shrink-0 text-emerald-400"
                    />
                  )}
                  <span>{item.title}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Challenge Prompt & Helper Action Buttons */}
        <div className="bg-lab-inset border border-white/[0.08] rounded-lg p-4 space-y-3.5">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-blue-500/10 border border-blue-500/30 text-blue-300 font-mono text-[11px] font-semibold">
                  {challenge.category}
                </span>
                <h3 className="font-display text-sm sm:text-base font-semibold text-zinc-100 tracking-tight">
                  {challenge.title}
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                {renderInlineCodeText(challenge.prompt)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => dispatch({ type: 'REVEAL_HINT', algoId: challenge.id })}
                disabled={hintsCount >= totalHints}
                className="px-2.5 py-1.5 rounded-md text-xs font-medium font-mono tabular-nums bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-45 text-amber-300 border border-amber-500/35 lab-transition lab-focus flex items-center gap-1.5"
              >
                <Lightbulb className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {hintsCount > 0 ? `Pista (${hintsCount}/${totalHints})` : 'Pista'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => dispatch({ type: 'REQUEST_SOLUTION' })}
                className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-lab-surface hover:bg-lab-elevated text-zinc-200 border border-white/[0.08] hover:border-white/[0.15] lab-transition lab-focus flex items-center gap-1.5"
              >
                <Eye className="w-3.5 h-3.5 text-blue-400 shrink-0" aria-hidden="true" />
                <span>Ver solución</span>
              </button>

              <button
                type="button"
                onClick={() => dispatch({ type: 'RESET_CHALLENGE', algoId: challenge.id })}
                className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-lab-surface hover:bg-lab-elevated text-zinc-300 hover:text-zinc-100 border border-white/[0.08] hover:border-white/[0.15] lab-transition lab-focus flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
                <span>Reiniciar</span>
              </button>
            </div>
          </div>

          {/* Inline confirmation for loading canonical solution */}
          {state.confirmSolution && (
            <div className="rounded-lg border border-amber-500/45 bg-amber-500/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-xs text-amber-200 font-medium">
                ¿Seguro que querés cargar la solución? Se reemplazará el código actual del editor.
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'CONFIRM_SOLUTION', algoId: challenge.id })}
                  className="px-3 py-1.5 rounded-md text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-zinc-950 lab-transition lab-focus"
                >
                  Confirmar solución
                </button>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'CANCEL_SOLUTION' })}
                  className="px-3 py-1.5 rounded-md text-xs font-medium bg-lab-surface hover:bg-lab-elevated text-zinc-200 border border-white/[0.08] hover:border-white/[0.15] lab-transition lab-focus"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {/* Progressive hints list */}
          {revealedHints.length > 0 && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/[0.06] p-3.5 space-y-2">
              <div className="text-[11px] font-mono tabular-nums font-semibold uppercase tracking-wider text-amber-300">
                Pistas reveladas ({hintsCount}/{totalHints})
              </div>
              <ol className="space-y-1.5 list-decimal list-inside text-xs text-zinc-200 leading-relaxed">
                {revealedHints.map((hint, idx) => (
                  <li key={idx}>{renderInlineCodeText(hint)}</li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </div>

      {/* Main Side-by-Side Workspace (Editor + Visual Arena) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Pascal Editor (5 cols) */}
        <div className="lg:col-span-5 min-w-0">
          <PascalCodeEditor
            code={code}
            fileName={pascalFileName}
            activeLine={activeLine}
            errorLine={errorLine}
            selectionStart={selection.selectionStart}
            selectionEnd={selection.selectionEnd}
            historyIndex={historyIndex}
            canUndo={canUndo}
            canRedo={canRedo}
            onChange={(nextCode, nextStart, nextEnd) =>
              dispatch({
                type: 'UPDATE_CODE',
                algoId: challenge.id,
                code: nextCode,
                selectionStart: nextStart,
                selectionEnd: nextEnd
              })
            }
            onUndo={() => dispatch({ type: 'UNDO_CODE', algoId: challenge.id })}
            onRedo={() => dispatch({ type: 'REDO_CODE', algoId: challenge.id })}
            onRunSimulate={onRunSimulate}
          />
        </div>

        {/* Right: Visual Arena & Debugger Console (7 cols) */}
        <div className="lg:col-span-7 min-w-0 lab-panel p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-white/[0.08]">
            <div className="min-w-0 flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-semibold text-zinc-100 tracking-tight">
                Simulación Paso a Paso
              </h3>
              {selectedTestMeta && (
                <span className="px-2 py-0.5 rounded bg-lab-elevated border border-white/[0.08] text-[11px] font-mono font-normal text-zinc-300 truncate max-w-[260px]">
                  {selectedTestMeta.name}
                </span>
              )}
            </div>
            <span className="px-2.5 py-1 bg-lab-elevated border border-white/[0.08] rounded-md text-xs font-mono tabular-nums font-medium text-blue-400">
              {totalSteps > 0 ? `Paso ${currentStepIdx + 1} de ${totalSteps}` : 'Sin ejecución'}
            </span>
          </div>

          <PracticeVisualArena
            step={currentStepData}
            kind={challenge.kind}
            hasError={Boolean(stepError)}
          />

          {/* Step Explanation Box */}
          {currentStepData && (
            <div
              className={`rounded-lg p-3.5 border border-l-2 text-xs sm:text-sm leading-relaxed lab-transition ${
                stepError
                  ? 'bg-red-500/10 border-red-500/40 border-l-red-500 text-red-100'
                  : 'bg-lab-inset border-white/[0.08] border-l-blue-500 text-zinc-200'
              }`}
            >
              <span
                className={`text-[11px] font-mono tabular-nums uppercase tracking-wider block mb-1 ${
                  stepError ? 'text-red-300 font-semibold' : 'text-blue-400 font-semibold'
                }`}
              >
                {stepError
                  ? `Error en línea ${errorLine || currentStepData.line || '?'}`
                  : `Línea ${currentStepData.line || '?'}`}
              </span>
              {currentStepData.explanation}
            </div>
          )}

          {/* Debugger Transport Console */}
          <div className="bg-lab-inset border border-white/[0.08] rounded-lg p-3 space-y-2.5">
            {totalSteps > 0 && (
              <div className="w-full h-1 bg-lab-elevated rounded-full overflow-hidden">
                <div
                  className={`h-full lab-transition ${
                    stepError ? 'bg-red-500' : 'bg-blue-500'
                  }`}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={totalSteps === 0 || currentStepIdx <= 0}
                  onClick={() => dispatch({ type: 'PREV_STEP', algoId: challenge.id })}
                  className="px-2.5 py-1.5 text-xs font-medium bg-lab-surface hover:bg-lab-elevated disabled:opacity-40 disabled:hover:bg-lab-surface text-zinc-200 border border-white/[0.08] hover:border-white/[0.15] rounded-md lab-transition lab-focus flex items-center gap-1.5"
                >
                  <SkipBack className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                  <span>Paso Anterior</span>
                </button>

                <button
                  type="button"
                  disabled={totalSteps <= 1}
                  onClick={() => dispatch({ type: 'TOGGLE_PLAY', algoId: challenge.id })}
                  className="px-3.5 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:hover:bg-blue-600 text-white border border-blue-500/50 rounded-md lab-transition lab-focus flex items-center gap-1.5"
                >
                  {state.isPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Pausar</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reproducir</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={totalSteps === 0 || currentStepIdx >= totalSteps - 1}
                  onClick={() => dispatch({ type: 'NEXT_STEP', algoId: challenge.id })}
                  className="px-2.5 py-1.5 text-xs font-medium bg-lab-surface hover:bg-lab-elevated disabled:opacity-40 disabled:hover:bg-lab-surface text-zinc-200 border border-white/[0.08] hover:border-white/[0.15] rounded-md lab-transition lab-focus flex items-center gap-1.5"
                >
                  <span>Paso Siguiente</span>
                  <SkipForward className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  disabled={totalSteps === 0}
                  onClick={() => dispatch({ type: 'RESET_PLAYBACK', algoId: challenge.id })}
                  className="px-2.5 py-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-100 bg-lab-surface hover:bg-lab-elevated disabled:opacity-40 disabled:hover:bg-lab-surface border border-white/[0.08] hover:border-white/[0.15] rounded-md lab-transition lab-focus flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reiniciar</span>
                </button>
              </div>

              <span className="px-2.5 py-1 bg-lab-elevated border border-white/[0.08] rounded-md text-xs font-mono tabular-nums font-medium text-zinc-200 ml-auto">
                {totalSteps > 0 ? `Paso ${currentStepIdx + 1} de ${totalSteps}` : 'Paso 0 de 0'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Verdict Banner & Test Cases Breakdown */}
      <VerdictAndTestsPanel
        evalResult={evalResult}
        selectedTestId={selectedTestId}
        onSelectTest={(testId) =>
          dispatch({ type: 'SELECT_TEST', algoId: challenge.id, testId })
        }
      />
    </div>
  );
}

/**
 * Componente principal del modo "Practicar Algoritmo".
 * @param {{ selectedAlgoId?: string, onSelectAlgoId?: (algoId: string) => void, initialCategory?: string }} props
 */
export default function AlgorithmPractice({
  selectedAlgoId,
  onSelectAlgoId,
  initialCategory = 'Todos'
}) {
  const [state, dispatch] = useReducer(
    practiceReducer,
    { initialAlgoId: selectedAlgoId, initialCategory },
    ({ initialAlgoId: initId, initialCategory: initCat }) =>
      createInitialPracticeState(initId, readCompletedAlgorithms(), initCat)
  );

  const activeAlgoId =
    selectedAlgoId && getChallengeById(selectedAlgoId) ? selectedAlgoId : state.selectedAlgoId;

  // Pausar reproducción y cerrar confirmación si el algoritmo seleccionado cambia desde el padre.
  useEffect(() => {
    dispatch({ type: 'PAUSE' });
    dispatch({ type: 'CANCEL_SOLUTION' });
  }, [activeAlgoId]);

  // Timer de reproducción automática (~1200ms) con auto-pausa al llegar al último paso.
  useEffect(() => {
    if (!state.isPlaying) {
      return undefined;
    }
    const timer = setInterval(() => {
      dispatch({ type: 'TICK_PLAY', algoId: activeAlgoId });
    }, PLAYBACK_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [state.isPlaying, activeAlgoId]);

  const handleSelectAlgo = (algoId) => {
    dispatch({ type: 'SELECT_ALGO', algoId });
    if (typeof onSelectAlgoId === 'function') {
      onSelectAlgoId(algoId);
    }
  };

  const handleRunSimulate = () => {
    const challenge = getChallengeById(activeAlgoId) || PRACTICE_CHALLENGES[0];
    const code = state.draftsByAlgo[challenge.id] ?? challenge.starterCode;
    const result = evaluateChallenge(challenge.id, code);
    dispatch({ type: 'EVALUATE_CODE', algoId: challenge.id, result });

    if (result.passed && !state.completedIds.includes(challenge.id)) {
      saveCompletedAlgorithms([...state.completedIds, challenge.id]);
    }
  };

  return (
    <PracticeView
      state={state}
      activeAlgoId={activeAlgoId}
      dispatch={dispatch}
      onSelectAlgo={handleSelectAlgo}
      onRunSimulate={handleRunSimulate}
    />
  );
}
