import React, { useEffect, useReducer, useRef } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Lightbulb,
  Eye,
  Code2,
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

export const COMPLETED_STORAGE_KEY = 'cadp_practice_completed_v1';
const PLAYBACK_INTERVAL_MS = 1200;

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

/**
 * Crea el estado inicial del modo práctica de algoritmos.
 * @param {string} [initialAlgoId] Algoritmo seleccionado inicialmente.
 * @param {string[]} [completedIds] Lista inicial de algoritmos completados.
 * @returns {Object}
 */
export function createInitialPracticeState(initialAlgoId, completedIds = []) {
  const validChallenge = getChallengeById(initialAlgoId) || PRACTICE_CHALLENGES[0];
  return {
    selectedAlgoId: validChallenge.id,
    draftsByAlgo: buildInitialDrafts(),
    resultsByAlgo: {},
    selectedTestIdByAlgo: {},
    currentStepByAlgo: {},
    hintsRevealedByAlgo: {},
    completedIds: normalizeCompletedList(completedIds),
    isPlaying: false,
    confirmSolution: false
  };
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

    case 'UPDATE_CODE': {
      return {
        ...state,
        draftsByAlgo: {
          ...state.draftsByAlgo,
          [algoId]: action.code
        },
        isPlaying: false,
        confirmSolution: false
      };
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
      return {
        ...state,
        draftsByAlgo: {
          ...state.draftsByAlgo,
          [algoId]: challenge.solutionCode
        },
        resultsByAlgo: {
          ...state.resultsByAlgo,
          [algoId]: null
        },
        selectedTestIdByAlgo: {
          ...state.selectedTestIdByAlgo,
          [algoId]: null
        },
        currentStepByAlgo: {
          ...state.currentStepByAlgo,
          [algoId]: 0
        },
        isPlaying: false,
        confirmSolution: false
      };
    }

    case 'RESET_CHALLENGE': {
      const challenge = getChallengeById(algoId);
      if (!challenge) {
        return state;
      }
      return {
        ...state,
        draftsByAlgo: {
          ...state.draftsByAlgo,
          [algoId]: challenge.starterCode
        },
        resultsByAlgo: {
          ...state.resultsByAlgo,
          [algoId]: null
        },
        selectedTestIdByAlgo: {
          ...state.selectedTestIdByAlgo,
          [algoId]: null
        },
        currentStepByAlgo: {
          ...state.currentStepByAlgo,
          [algoId]: 0
        },
        hintsRevealedByAlgo: {
          ...state.hintsRevealedByAlgo,
          [algoId]: 0
        },
        isPlaying: false,
        confirmSolution: false
      };
    }

    default:
      return state;
  }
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
          className="px-1.5 py-0.5 mx-0.5 rounded bg-slate-800/90 border border-slate-700 text-blue-300 font-mono text-[11px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function PascalCodeEditor({ code, activeLine, errorLine, onChange, onRunSimulate }) {
  const gutterRef = useRef(null);
  const highlightRef = useRef(null);
  const textareaRef = useRef(null);

  const lines = code.split('\n');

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
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart ?? 0;
      const end = target.selectionEnd ?? start;
      const nextCode = `${code.slice(0, start)}  ${code.slice(end)}`;
      onChange(nextCode);

      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => {
          if (textareaRef.current) {
            textareaRef.current.selectionStart = start + 2;
            textareaRef.current.selectionEnd = start + 2;
          }
        });
      }
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <Code2 className="w-4 h-4 text-blue-400 shrink-0" />
          <span className="text-xs font-mono font-bold text-slate-200 uppercase tracking-wider">
            Editor Pascal Interactivo
          </span>
        </div>
        <span className="text-[11px] font-mono text-slate-400">
          {lines.length} líneas · Tab = 2 espacios
        </span>
      </div>

      {/* Editor surface with synchronized line numbers and active/error line highlight */}
      <div className="relative flex rounded-xl border border-slate-800 bg-slate-950 overflow-hidden h-[360px] focus-within:border-blue-500/70 transition-colors">
        {/* Line number gutter */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-11 shrink-0 py-3 bg-slate-900/70 border-r border-slate-800/90 overflow-hidden select-none font-mono text-xs text-right"
        >
          {lines.map((_, idx) => {
            const lineNum = idx + 1;
            const isError = errorLine === lineNum;
            const isActive = !isError && activeLine === lineNum;

            return (
              <div
                key={lineNum}
                className={`h-6 leading-6 pr-2.5 transition-colors ${
                  isError
                    ? 'bg-red-500/25 text-red-300 font-bold'
                    : isActive
                    ? 'bg-blue-500/20 text-blue-300 font-bold'
                    : 'text-slate-600'
                }`}
              >
                {lineNum}
              </div>
            );
          })}
        </div>

        {/* Code layer + transparent textarea */}
        <div className="relative flex-1 overflow-hidden">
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
                  className={`h-6 leading-6 w-full transition-colors ${
                    isError
                      ? 'bg-red-500/20 border-l-2 border-red-500'
                      : isActive
                      ? 'bg-blue-500/15 border-l-2 border-amber-400'
                      : ''
                  }`}
                />
              );
            })}
          </div>

          <textarea
            ref={textareaRef}
            value={code}
            onChange={(e) => onChange(e.target.value)}
            onScroll={(e) => syncScroll(e.currentTarget)}
            onKeyDown={handleKeyDown}
            wrap="off"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            aria-label="Editor de código Pascal"
            className="relative z-10 w-full h-full py-3 px-3 bg-transparent text-slate-100 font-mono text-xs leading-6 resize-none overflow-auto focus:outline-none whitespace-pre caret-blue-400 selection:bg-blue-600/40"
          />
        </div>
      </div>

      <button
        type="button"
        onClick={onRunSimulate}
        className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm shadow-lg shadow-blue-600/20 transition flex items-center justify-center gap-2"
      >
        <Play className="w-4 h-4" />
        <span>Ejecutar y Simular</span>
      </button>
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
        <div className="rounded-2xl border border-emerald-500/70 bg-emerald-950/30 p-5 shadow-lg flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-500/50 flex items-center justify-center shrink-0">
            <Award className="w-6 h-6 text-emerald-400" />
          </div>
          <div className="space-y-1">
            <h4 className="text-base sm:text-lg font-bold text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>¡Perfecto! ¡Pasado!</span>
            </h4>
            <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed">
              {evalResult.summary}
            </p>
          </div>
        </div>
      ) : (
        <div
          className={`rounded-2xl border p-5 shadow-lg flex items-start gap-3.5 ${
            diagnostic?.tone === 'amber'
              ? 'border-amber-500/70 bg-amber-950/25 text-amber-100'
              : 'border-red-500/70 bg-red-950/30 text-red-100'
          }`}
        >
          <div
            className={`p-2 rounded-xl border shrink-0 mt-0.5 ${
              diagnostic?.tone === 'amber'
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                : 'bg-red-500/20 border-red-500/50 text-red-300'
            }`}
          >
            <AlertTriangle className="w-5 h-5 text-amber-400" />
          </div>
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-red-200">
                {diagnostic?.title || 'Error en la Evaluación'}
              </span>
              {diagnostic?.codeLabel && (
                <span className="px-2 py-0.5 rounded bg-red-500/25 border border-red-400/60 font-mono text-[11px] font-bold text-amber-200">
                  {diagnostic.codeLabel}
                </span>
              )}
              {evalResult.error?.line && (
                <span className="px-2 py-0.5 rounded bg-slate-900/80 border border-red-500/40 font-mono text-[11px] text-red-200">
                  Línea {evalResult.error.line}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm leading-relaxed text-slate-200 break-words">
              {evalResult.error?.message || evalResult.summary}
            </p>
            {evalResult.summary && evalResult.error?.message && evalResult.summary !== evalResult.error.message && (
              <p className="text-xs text-amber-200/90 font-mono pt-0.5">
                {evalResult.summary}
              </p>
            )}
          </div>
        </div>
      )}

      {testResults.length > 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <ListChecks className="w-4 h-4 text-blue-400 shrink-0" />
              <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-200">
                Casos de Prueba ({testResults.filter((t) => t.passed).length}/{testResults.length} aprobados)
              </h4>
            </div>
            <span className="text-[11px] text-slate-400">
              Hacé clic en cualquier caso para animar su traza paso a paso
            </span>
          </div>

          <div className="overflow-x-auto">
            <div className="space-y-2 min-w-[540px]">
              {testResults.map((test) => {
                const isSelected = test.id === selectedTestId;
                return (
                  <button
                    key={test.id}
                    type="button"
                    onClick={() => onSelectTest(test.id)}
                    aria-pressed={isSelected}
                    className={`w-full text-left p-3 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isSelected
                        ? test.passed
                          ? 'bg-blue-950/35 border-blue-500/80 ring-1 ring-blue-500/40'
                          : 'bg-red-950/35 border-red-500/80 ring-1 ring-red-500/40'
                        : test.passed
                        ? 'bg-slate-950/70 border-slate-800 hover:border-slate-700 hover:bg-slate-900/80'
                        : 'bg-red-950/15 border-red-900/60 hover:border-red-500/60 hover:bg-red-950/25'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      {test.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-slate-100">
                            {test.name}
                          </span>
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-300 border border-slate-700">
                            {test.isMain ? 'Caso Principal' : 'Caso Borde'}
                          </span>
                          {isSelected && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-blue-500/20 text-blue-300 border border-blue-500/40">
                              Traza activa
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-[11px] font-mono">
                          <div className="text-slate-400">
                            <span className="text-slate-500">Esperado: </span>
                            <span className="text-slate-200">{test.expectedSummary}</span>
                          </div>
                          <div className={test.passed ? 'text-emerald-300' : 'text-red-300'}>
                            <span className="text-slate-500">Obtenido: </span>
                            <span>{test.actualSummary}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <span className="text-[11px] font-mono text-blue-300 shrink-0">
                      Simular ({Array.isArray(test.trace) ? test.trace.length : 0} pasos)
                    </span>
                  </button>
                );
              })}
            </div>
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

  return (
    <div className="space-y-6">
      {/* Top Challenge Selector & Prompt Card */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-400 shrink-0" />
              <span>Modo Práctica: Programá y Simulá en Pascal</span>
            </h2>
            <p className="text-slate-300 text-xs sm:text-sm mt-1">
              Elegí uno de los 5 algoritmos canónicos, escribí tu procedimiento y validalo frente al caso principal y los casos borde de examen.
            </p>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs font-mono text-slate-300 self-start lg:self-auto shrink-0">
            Completados:{' '}
            <strong className="text-emerald-400">
              {state.completedIds.length}/{PRACTICE_CHALLENGES.length}
            </strong>
          </div>
        </div>

        {/* 5 Canonical Algorithm Selector Pills */}
        <div className="flex flex-wrap gap-2 pt-4 border-t border-slate-800">
          {PRACTICE_CHALLENGES.map((item) => {
            const isSelected = item.id === challenge.id;
            const isCompleted = state.completedIds.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectAlgorithm(item.id)}
                aria-pressed={isSelected}
                data-completed={isCompleted ? 'true' : 'false'}
                className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-2 border ${
                  isSelected
                    ? 'bg-blue-600 text-white border-blue-400/50 shadow-sm font-semibold'
                    : 'bg-slate-800/80 text-slate-300 border-slate-700/70 hover:bg-slate-700'
                }`}
              >
                {isCompleted && (
                  <CheckCircle2
                    aria-label="Completado"
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isSelected ? 'text-emerald-200' : 'text-emerald-400'
                    }`}
                  />
                )}
                <span>{item.title}</span>
              </button>
            );
          })}
        </div>

        {/* Challenge Prompt & Helper Action Buttons */}
        <div className="bg-slate-950/80 border border-slate-800/90 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-blue-500/15 border border-blue-500/30 text-blue-300 font-mono text-[11px] font-semibold">
                  {challenge.category}
                </span>
                <h3 className="text-sm sm:text-base font-bold text-white">
                  {challenge.title}
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {renderInlineCodeText(challenge.prompt)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => dispatch({ type: 'REVEAL_HINT', algoId: challenge.id })}
                disabled={hintsCount >= totalHints}
                className="px-3 py-1.5 rounded-xl text-xs font-medium bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-50 text-amber-300 border border-amber-500/40 transition flex items-center gap-1.5"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                <span>
                  {hintsCount > 0 ? `Pista (${hintsCount}/${totalHints})` : 'Pista'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => dispatch({ type: 'REQUEST_SOLUTION' })}
                className="px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition flex items-center gap-1.5"
              >
                <Eye className="w-3.5 h-3.5 text-blue-400" />
                <span>Ver solución</span>
              </button>

              <button
                type="button"
                onClick={() => dispatch({ type: 'RESET_CHALLENGE', algoId: challenge.id })}
                className="px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-300" />
                <span>Reiniciar</span>
              </button>
            </div>
          </div>

          {/* Inline confirmation for loading canonical solution */}
          {state.confirmSolution && (
            <div className="rounded-xl border border-amber-500/60 bg-amber-950/30 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-xs text-amber-200 font-medium">
                ¿Seguro que querés cargar la solución? Se reemplazará el código actual del editor.
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'CONFIRM_SOLUTION', algoId: challenge.id })}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 transition"
                >
                  Confirmar solución
                </button>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'CANCEL_SOLUTION' })}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {/* Progressive hints list */}
          {revealedHints.length > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-950/15 p-3.5 space-y-2">
              <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-300">
                Pistas reveladas ({hintsCount}/{totalHints})
              </div>
              <ol className="space-y-1.5 list-decimal list-inside text-xs text-slate-200 leading-relaxed">
                {revealedHints.map((hint, idx) => (
                  <li key={idx}>{renderInlineCodeText(hint)}</li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </div>

      {/* Main Side-by-Side Workspace (Editor + Visual Arena) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Pascal Editor (5 cols) */}
        <div className="lg:col-span-5">
          <PascalCodeEditor
            code={code}
            activeLine={activeLine}
            errorLine={errorLine}
            onChange={(nextCode) =>
              dispatch({ type: 'UPDATE_CODE', algoId: challenge.id, code: nextCode })
            }
            onRunSimulate={onRunSimulate}
          />
        </div>

        {/* Right: Visual Arena & Playback Controls (7 cols) */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <span>Simulación Paso a Paso</span>
                {selectedTestMeta && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[11px] font-mono font-normal text-slate-300 truncate max-w-[260px]">
                    {selectedTestMeta.name}
                  </span>
                )}
              </h3>
            </div>
            <div className="px-2.5 py-1 bg-slate-800 border border-slate-700 rounded-lg text-xs font-mono font-medium text-blue-400">
              {totalSteps > 0 ? `Paso ${currentStepIdx + 1} de ${totalSteps}` : 'Sin ejecución'}
            </div>
          </div>

          <PracticeVisualArena
            step={currentStepData}
            kind={challenge.kind}
            hasError={Boolean(stepError)}
          />

          {/* Step Explanation Box */}
          {currentStepData && (
            <div
              className={`rounded-xl p-3.5 border-l-4 text-xs sm:text-sm leading-relaxed transition-colors ${
                stepError
                  ? 'bg-red-950/35 border-red-500 text-red-100'
                  : 'bg-slate-950/80 border-blue-500 text-slate-200'
              }`}
            >
              <span
                className={`text-[11px] font-mono uppercase tracking-wider block mb-1 ${
                  stepError ? 'text-red-300 font-bold' : 'text-blue-400'
                }`}
              >
                {stepError
                  ? `Error en línea ${errorLine || currentStepData.line || '?'}`
                  : `Línea ${currentStepData.line || '?'}`}
              </span>
              {currentStepData.explanation}
            </div>
          )}

          {/* Playback Controls */}
          <div className="pt-2 space-y-2.5">
            {totalSteps > 0 && (
              <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    stepError ? 'bg-red-500' : 'bg-blue-500'
                  }`}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={totalSteps === 0}
                  onClick={() => dispatch({ type: 'RESET_PLAYBACK', algoId: challenge.id })}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg transition flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reiniciar</span>
                </button>

                <button
                  type="button"
                  disabled={totalSteps === 0 || currentStepIdx <= 0}
                  onClick={() => dispatch({ type: 'PREV_STEP', algoId: challenge.id })}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg transition flex items-center gap-1"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                  <span>Paso Anterior</span>
                </button>

                <button
                  type="button"
                  disabled={totalSteps <= 1}
                  onClick={() => dispatch({ type: 'TOGGLE_PLAY', algoId: challenge.id })}
                  className="px-4 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:hover:bg-blue-600 text-white rounded-lg transition flex items-center gap-1.5 shadow-sm"
                >
                  {state.isPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pausar</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>Reproducir</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={totalSteps === 0 || currentStepIdx >= totalSteps - 1}
                  onClick={() => dispatch({ type: 'NEXT_STEP', algoId: challenge.id })}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg transition flex items-center gap-1"
                >
                  <span>Paso Siguiente</span>
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
              </div>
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
 * @param {{ selectedAlgoId?: string, onSelectAlgoId?: (algoId: string) => void }} props
 */
export default function AlgorithmPractice({ selectedAlgoId, onSelectAlgoId }) {
  const [state, dispatch] = useReducer(
    practiceReducer,
    selectedAlgoId,
    (initialId) => createInitialPracticeState(initialId, readCompletedAlgorithms())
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
