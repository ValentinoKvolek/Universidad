import React, { useState, useEffect, useReducer } from 'react';
import { ALGORITHMS } from '../data/algorithmsData.js';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ArrowDown,
  Code2,
  Copy,
  Check,
  Eye,
  Terminal,
  FileCode2
} from 'lucide-react';
import AlgorithmPractice from './AlgorithmPractice.jsx';

export const LAB_MODES = {
  VIEW: 'view',
  PRACTICE: 'practice'
};

export const CATEGORY_FILTERS = ['Todos', 'Listas', 'Vectores', 'Patrones'];

export function matchesAlgorithmCategory(algo, categoryFilter) {
  if (!categoryFilter || categoryFilter === 'Todos') {
    return true;
  }
  if (categoryFilter === 'Patrones') {
    return Boolean(algo?.category?.startsWith('Patrones'));
  }
  return algo?.category === categoryFilter;
}

export function filterAlgorithms(categoryFilter, algorithms = ALGORITHMS) {
  return algorithms.filter((algo) => matchesAlgorithmCategory(algo, categoryFilter));
}

/**
 * Crea el estado inicial del laboratorio de algoritmos.
 * @param {{ initialMode?: string, initialAlgoId?: string, initialCategory?: string, initialStep?: number }} [options]
 */
export function createInitialLabState({
  initialMode = LAB_MODES.VIEW,
  initialAlgoId,
  initialCategory = 'Todos',
  initialStep = 0
} = {}) {
  const validMode =
    initialMode === LAB_MODES.PRACTICE ? LAB_MODES.PRACTICE : LAB_MODES.VIEW;
  const validAlgo =
    ALGORITHMS.find((a) => a.id === initialAlgoId) || ALGORITHMS[0];
  const validCategory = CATEGORY_FILTERS.includes(initialCategory)
    ? initialCategory
    : 'Todos';
  const maxStep = Math.max(0, validAlgo.steps.length - 1);
  const clampedStep = Number.isInteger(initialStep)
    ? Math.max(0, Math.min(maxStep, initialStep))
    : 0;

  return {
    mode: validMode,
    selectedAlgoId: validAlgo.id,
    categoryFilter: validCategory,
    currentStep: clampedStep,
    isPlaying: false
  };
}

/**
 * Reducer para coordinar modo, filtro, algoritmo seleccionado y reproducción del visualizador.
 */
export function labReducer(state, action) {
  switch (action.type) {
    case 'SET_MODE': {
      const nextMode =
        action.mode === LAB_MODES.PRACTICE ? LAB_MODES.PRACTICE : LAB_MODES.VIEW;
      if (nextMode === state.mode) {
        return state;
      }
      return {
        ...state,
        mode: nextMode,
        isPlaying: false
      };
    }

    case 'SET_CATEGORY': {
      const nextCategory = CATEGORY_FILTERS.includes(action.category)
        ? action.category
        : 'Todos';
      if (nextCategory === state.categoryFilter) {
        return state;
      }
      return {
        ...state,
        categoryFilter: nextCategory
      };
    }

    case 'SELECT_ALGO': {
      const validAlgo = ALGORITHMS.find((a) => a.id === action.algoId);
      if (!validAlgo) {
        return state;
      }
      return {
        ...state,
        selectedAlgoId: validAlgo.id,
        currentStep: 0,
        isPlaying: false
      };
    }

    case 'SET_STEP': {
      const algo =
        ALGORITHMS.find((a) => a.id === state.selectedAlgoId) || ALGORITHMS[0];
      const maxStep = Math.max(0, algo.steps.length - 1);
      return {
        ...state,
        currentStep: Math.max(0, Math.min(maxStep, action.step))
      };
    }

    case 'PREV_STEP':
      return {
        ...state,
        currentStep: Math.max(0, state.currentStep - 1)
      };

    case 'NEXT_STEP': {
      const algo =
        ALGORITHMS.find((a) => a.id === state.selectedAlgoId) || ALGORITHMS[0];
      const maxStep = Math.max(0, algo.steps.length - 1);
      return {
        ...state,
        currentStep: Math.min(maxStep, state.currentStep + 1)
      };
    }

    case 'TOGGLE_PLAY':
      if (state.mode !== LAB_MODES.VIEW) {
        return { ...state, isPlaying: false };
      }
      return {
        ...state,
        isPlaying: !state.isPlaying
      };

    case 'TICK_PLAY': {
      if (state.mode !== LAB_MODES.VIEW || !state.isPlaying) {
        return state;
      }
      const algo =
        ALGORITHMS.find((a) => a.id === state.selectedAlgoId) || ALGORITHMS[0];
      const maxStep = Math.max(0, algo.steps.length - 1);
      if (state.currentStep < maxStep) {
        return {
          ...state,
          currentStep: state.currentStep + 1
        };
      }
      return {
        ...state,
        isPlaying: false
      };
    }

    default:
      return state;
  }
}

const POINTER_TONES = {
  emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/45',
  blue: 'bg-blue-500/15 text-blue-300 border-blue-500/45',
  amber: 'bg-amber-500/15 text-amber-300 border-amber-500/45',
  red: 'bg-red-500/15 text-red-300 border-red-500/45'
};

function getPascalFileName(algo) {
  const match = algo.pascalCode?.match(/^(?:procedure|function)\s+([a-zA-Z_]\w*)/m);
  return `${match?.[1] || algo.id}.pas`;
}

function PointerTag({ label, tone = 'blue' }) {
  return (
    <span
      className={`px-1.5 py-0.5 border text-[10px] font-mono font-semibold rounded leading-none ${
        POINTER_TONES[tone] || POINTER_TONES.blue
      }`}
    >
      {label}
    </span>
  );
}

function HeadPointerL({ pointsToNil = false }) {
  return (
    <div className="flex flex-col items-center shrink-0">
      <span className="text-xs font-mono font-semibold text-emerald-400 mb-1">L</span>
      <div className="w-7 h-7 rounded-md bg-emerald-500/15 border border-emerald-500/50 flex items-center justify-center text-xs font-mono text-emerald-300">
        {pointsToNil ? '∅' : '●'}
      </div>
      <span className="text-[10px] text-zinc-500 font-mono mt-1">puntero</span>
    </div>
  );
}

function LinkedListNode({
  value,
  tags = [],
  variant = 'default',
  sigHighlight = false,
  statusBadge = null
}) {
  const boxStyles = {
    default: 'border-white/[0.14] bg-lab-surface text-zinc-100',
    active: 'border-blue-500/60 bg-blue-500/10 text-zinc-100',
    amber: 'border-amber-500/60 bg-amber-500/10 text-zinc-100',
    emerald: 'border-emerald-500/60 bg-emerald-500/10 text-emerald-100',
    error: 'border-red-500/60 bg-red-500/10 text-red-200 line-through opacity-80',
    done: 'border-white/[0.08] bg-lab-inset text-zinc-500'
  };

  return (
    <div className="relative shrink-0">
      <div className="absolute -top-6 left-1/2 -translate-x-1/2 flex justify-center gap-1 whitespace-nowrap">
        {tags.map((tag) => (
          <PointerTag key={tag.label} label={tag.label} tone={tag.tone} />
        ))}
      </div>
      <div
        className={`w-24 h-16 rounded-md border flex overflow-hidden lab-transition ${
          boxStyles[variant] || boxStyles.default
        }`}
      >
        <div className="w-2/3 flex items-center justify-center font-mono font-semibold text-xs sm:text-sm px-1 text-center border-r border-white/[0.08] bg-lab-elevated/70">
          {value}
        </div>
        <div
          className={`w-1/3 flex items-center justify-center font-mono text-[10px] ${
            sigHighlight
              ? variant === 'emerald'
                ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                : 'bg-amber-500/20 text-amber-300 font-semibold'
              : 'text-zinc-500 bg-lab-inset'
          }`}
        >
          ^sig
        </div>
      </div>
      {statusBadge && (
        <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap">
          <span className="px-1.5 py-0.5 rounded bg-red-500/15 border border-red-500/40 text-[10px] font-mono font-semibold text-red-300">
            {statusBadge}
          </span>
        </div>
      )}
    </div>
  );
}

function LinkArrow({ label, tone = 'blue' }) {
  return (
    <div className="flex flex-col items-center shrink-0 px-0.5">
      {label && (
        <span
          className={`text-[10px] font-mono mb-0.5 font-semibold ${
            tone === 'amber'
              ? 'text-amber-400'
              : tone === 'emerald'
              ? 'text-emerald-400'
              : 'text-zinc-400'
          }`}
        >
          {label}
        </span>
      )}
      <div className="flex items-center">
        <div className="w-5 h-px bg-blue-500/60" />
        <ArrowRight className="w-3.5 h-3.5 text-blue-400 -ml-1" aria-hidden="true" />
      </div>
    </div>
  );
}

function NilTerminator() {
  return (
    <div className="flex items-center shrink-0 ml-1">
      <div className="w-3 h-px bg-zinc-600" />
      <span className="px-2 py-1 bg-lab-elevated border border-white/[0.12] text-zinc-400 rounded text-xs font-mono font-semibold">
        nil
      </span>
    </div>
  );
}

/**
 * Visualizador genérico de listas enlazadas (soporta L, ult, nue en Heap, ant, act, aux y nodos desconectados).
 */
export function LinkedListVisualizer({ algoId, step }) {
  if (!step?.nodes) {
    return null;
  }

  const pointers = step.pointers || {};
  const hasUltNil = 'ult' in pointers && pointers.ult === null;
  const hasAnyStatusBadge = step.nodes.some((n) => n.isDetached || n.isDupe);

  return (
    <div className="w-fit min-w-full m-auto flex flex-col items-center gap-5 py-4 px-2">
      <div
        className={`flex items-center justify-center gap-2.5 ${
          hasAnyStatusBadge ? 'pb-4' : ''
        }`}
      >
        <HeadPointerL pointsToNil={pointers.l === null} />
        <ArrowRight className="w-4 h-4 text-zinc-500 shrink-0" aria-hidden="true" />

        {step.nodes.map((node, idx) => {
          const isHeadHere = pointers.l === node.id;
          const isAnt = pointers.ant === node.id;
          const isAct = pointers.act === node.id;
          const isUlt = pointers.ult === node.id;
          const isNue = pointers.nue === node.id;
          const isAux = pointers.aux === node.id;

          const tags = [];
          if (isHeadHere) tags.push({ label: 'l', tone: 'emerald' });
          if (isAnt) tags.push({ label: 'ant', tone: 'amber' });
          if (isAct) tags.push({ label: 'act', tone: 'blue' });
          if (isUlt) tags.push({ label: 'ult', tone: 'amber' });
          if (isNue) tags.push({ label: 'nue', tone: 'emerald' });
          if (isAux) tags.push({ label: 'aux', tone: 'red' });

          const variant =
            node.isDupe || node.isDetached
              ? 'error'
              : isNue && (step.connectNueL || step.connectUltNue) && !node.done
              ? 'emerald'
              : isAct || node.active
              ? 'active'
              : node.done
              ? 'done'
              : 'default';

          const statusBadge = node.isDetached
            ? 'desconectado'
            : node.isDupe
            ? 'duplicado'
            : null;

          const nextNode = step.nodes[idx + 1];
          const arrowProps =
            step.connectUltNue && isUlt
              ? { label: 'ult^.sig', tone: 'emerald' }
              : nextNode?.isDetached
              ? { label: 'saltea', tone: 'amber' }
              : {};

          return (
            <React.Fragment key={node.id ?? idx}>
              <LinkedListNode
                value={node.val}
                tags={tags}
                variant={variant}
                sigHighlight={Boolean(step.connectUltNue && isUlt)}
                statusBadge={statusBadge}
              />
              {idx < step.nodes.length - 1 && <LinkArrow {...arrowProps} />}
            </React.Fragment>
          );
        })}

        <NilTerminator />
      </div>

      {hasUltNil && (
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-mono tabular-nums">
          <span className="px-2.5 py-1 rounded bg-lab-surface border border-amber-500/35 text-amber-300">
            ult = nil
          </span>
        </div>
      )}

      {step.newNode?.visible && (
        <div className="mt-2 flex flex-col items-center">
          {step.connectNueL ? (
            <div className="mb-7 flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-500/10 border border-emerald-500/35 text-emerald-300 text-xs font-mono">
              <span>nue^.sig → l</span>
              <ArrowRight className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            </div>
          ) : (
            <span className="text-[11px] font-mono font-semibold text-amber-300 mb-7">
              nue (Heap)
            </span>
          )}
          <div className="flex items-center gap-2">
            <LinkedListNode
              value={step.newNode.val}
              tags={
                pointers.nue === 'newNode' || !pointers.nue
                  ? [{ label: 'nue', tone: 'emerald' }]
                  : []
              }
              variant={step.connectNueL ? 'emerald' : 'amber'}
              sigHighlight={step.newNode.sig !== undefined}
            />
            {step.newNode.sig === null && <NilTerminator />}
          </div>
        </div>
      )}

      {algoId === 'corte-de-control' && (
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-mono tabular-nums">
          <span className="px-2.5 py-1 rounded bg-lab-surface border border-white/[0.08] text-zinc-300">
            actualCat:{' '}
            <strong className="text-blue-400">
              {pointers.actualCat ?? 'nil'}
            </strong>
          </span>
          <span className="px-2.5 py-1 rounded bg-lab-surface border border-white/[0.08] text-zinc-300">
            totalCat:{' '}
            <strong className="text-amber-300">
              ${pointers.subtotal ?? 0}
            </strong>
          </span>
          <span className="px-2.5 py-1 rounded bg-lab-surface border border-white/[0.08] text-zinc-300">
            totalGen:{' '}
            <strong className="text-emerald-400">
              ${pointers.totalGen ?? 0}
            </strong>
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Visualizador de vectores 1-indexed con soporte para dimL = 0, pos, i, ok/exito y corrimientos.
 */
export function VectorVisualizer({ algoId, step }) {
  if (!step?.vector) {
    return null;
  }

  const pointers = step.pointers || {};
  const hasDimL = step.dimL !== undefined && step.dimL !== null;
  const okValue = step.ok ?? pointers.ok ?? step.exito ?? pointers.exito;
  const hasOk = okValue !== undefined && okValue !== null;
  const okLabel =
    step.exito !== undefined || pointers.exito !== undefined ? 'exito' : 'ok';

  const hasShiftI = pointers.i !== undefined && pointers.i !== null;
  const isShiftLeft =
    hasShiftI &&
    (algoId === 'vector-eliminar-posicion' || step.shiftDirection === 'left');
  const isShiftRight =
    hasShiftI &&
    !isShiftLeft &&
    (algoId === 'vector-insertar-corrimiento' ||
      algoId === 'vector-insertar-ordenado' ||
      step.shiftDirection === 'right');

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap justify-center gap-1.5 p-2.5 bg-lab-surface border border-white/[0.08] rounded-lg">
        {step.vector.map((val, idx) => {
          const isPri = pointers.pri === idx;
          const isUlt = pointers.ult === idx;
          const isMed = pointers.medio === idx;
          const isPos = pointers.pos === idx;
          const isI = pointers.i === idx;

          const isShiftSource =
            (isShiftRight && idx === pointers.i) ||
            (isShiftLeft && idx === pointers.i + 1);
          const isShiftTarget =
            (isShiftRight && idx === pointers.i + 1) ||
            (isShiftLeft && idx === pointers.i);

          const isSuccessCell =
            (isMed && pointers.found) ||
            (isPos && (pointers.inserted || okValue === true));

          let cellStyle =
            val !== null
              ? 'border-white/[0.14] bg-lab-elevated text-zinc-100'
              : 'border-dashed border-white/[0.08] bg-lab-inset text-zinc-600';

          if (isSuccessCell) {
            cellStyle = 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200';
          } else if (isShiftTarget) {
            cellStyle = 'border-blue-500/60 bg-blue-500/15 text-blue-200';
          } else if (isShiftSource || isMed) {
            cellStyle = 'border-amber-500/60 bg-amber-500/15 text-amber-200';
          } else if (isPos) {
            cellStyle = 'border-blue-500/60 bg-blue-500/15 text-blue-200';
          }

          return (
            <div key={idx} className="flex flex-col items-center">
              <div className="h-6 flex items-center gap-0.5">
                {isPri && <PointerTag label="pri" tone="emerald" />}
                {isMed && <PointerTag label="medio" tone="amber" />}
                {isUlt && <PointerTag label="ult" tone="red" />}
                {isPos && <PointerTag label="pos" tone="blue" />}
                {isI && <PointerTag label="i" tone="amber" />}
              </div>

              <div
                className={`w-14 h-14 rounded-md border flex items-center justify-center font-mono font-semibold text-base tabular-nums lab-transition ${cellStyle}`}
              >
                {val !== null ? val : '∅'}
              </div>
              <span className="text-[10px] text-zinc-500 font-mono tabular-nums mt-1">
                [{idx + 1}]
              </span>
            </div>
          );
        })}
      </div>

      {(hasDimL || hasOk || isShiftRight || isShiftLeft) && (
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-mono tabular-nums">
          {hasDimL && (
            <div className="text-zinc-400 px-2.5 py-1 rounded bg-lab-surface border border-white/[0.08]">
              dimL = <strong className="text-blue-400">{step.dimL}</strong> | dimF ={' '}
              <strong className="text-zinc-200">{step.vector.length}</strong>
            </div>
          )}
          {hasOk && (
            <div
              className={`px-2.5 py-1 rounded border ${
                okValue
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-lab-surface border-white/[0.08] text-zinc-400'
              }`}
            >
              {okLabel} ={' '}
              <strong className={okValue ? 'text-emerald-300' : 'text-zinc-200'}>
                {String(okValue)}
              </strong>
            </div>
          )}
          {isShiftRight && (
            <div className="px-2.5 py-1 rounded bg-amber-500/10 border border-amber-500/35 text-amber-300">
              corrimiento → v[{pointers.i + 2}] := v[{pointers.i + 1}]
            </div>
          )}
          {isShiftLeft && (
            <div className="px-2.5 py-1 rounded bg-amber-500/10 border border-amber-500/35 text-amber-300">
              corrimiento ← v[{pointers.i + 1}] := v[{pointers.i + 2}]
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function AlgorithmLab({
  initialMode = LAB_MODES.VIEW,
  initialAlgoId,
  initialCategory = 'Todos',
  initialStep = 0
} = {}) {
  const [state, dispatch] = useReducer(
    labReducer,
    { initialMode, initialAlgoId, initialCategory, initialStep },
    createInitialLabState
  );
  const { mode, selectedAlgoId, categoryFilter, currentStep, isPlaying } = state;
  const [copied, setCopied] = useState(false);

  const filteredAlgorithms = filterAlgorithms(categoryFilter);
  const algo = ALGORITHMS.find((a) => a.id === selectedAlgoId) || ALGORITHMS[0];
  const step = algo.steps[currentStep] || algo.steps[0];
  const totalSteps = algo.steps.length;
  const pascalFileName = getPascalFileName(algo);

  useEffect(() => {
    if (!isPlaying || mode !== LAB_MODES.VIEW) {
      return undefined;
    }
    const timer = setInterval(() => {
      dispatch({ type: 'TICK_PLAY' });
    }, 2000);
    return () => clearInterval(timer);
  }, [isPlaying, mode, selectedAlgoId]);

  const handleSelectAlgo = (algoId) => {
    dispatch({ type: 'SELECT_ALGO', algoId });
  };

  const handleCopyCode = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(algo.pascalCode);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getInsertarTags = (nodeId) => {
    const tags = [];
    if (step.pointers?.ant === nodeId) tags.push({ label: 'ant', tone: 'amber' });
    if (step.pointers?.act === nodeId) tags.push({ label: 'act', tone: 'blue' });
    return tags;
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="lab-panel p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-xl font-semibold text-zinc-100 tracking-tight">
              Laboratorio Interactivo de Algoritmos Canónicos
            </h2>
            <p className="text-zinc-400 text-xs sm:text-sm mt-1 max-w-3xl leading-relaxed">
              Si tu código del primer ejercicio tiene un error conceptual en el manejo de punteros o bucles, los docentes no corrigen la teoría. Practicá y visualizá cada paso de los algoritmos clásicos de examen.
            </p>
          </div>

          {/* Segmented Mode Selector */}
          <div
            role="group"
            aria-label="Modo del laboratorio"
            className="grid grid-cols-2 sm:inline-flex p-1 bg-lab-surface border border-white/[0.08] rounded-xl gap-1 w-full sm:w-auto shrink-0 self-start lg:self-auto"
          >
            <button
              type="button"
              onClick={() => dispatch({ type: 'SET_MODE', mode: LAB_MODES.VIEW })}
              aria-pressed={mode === LAB_MODES.VIEW}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium lab-transition lab-focus flex items-center justify-center gap-2 ${
                mode === LAB_MODES.VIEW
                  ? 'bg-lab-elevated border border-blue-500/40 text-zinc-100 shadow-lab-highlight'
                  : 'border border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]'
              }`}
            >
              <Eye
                className={`w-3.5 h-3.5 shrink-0 ${
                  mode === LAB_MODES.VIEW ? 'text-blue-400' : 'text-zinc-500'
                }`}
                aria-hidden="true"
              />
              <span>Ver Algoritmo</span>
            </button>
            <button
              type="button"
              onClick={() => dispatch({ type: 'SET_MODE', mode: LAB_MODES.PRACTICE })}
              aria-pressed={mode === LAB_MODES.PRACTICE}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium lab-transition lab-focus flex items-center justify-center gap-2 ${
                mode === LAB_MODES.PRACTICE
                  ? 'bg-lab-elevated border border-blue-500/40 text-zinc-100 shadow-lab-highlight'
                  : 'border border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]'
              }`}
            >
              <Terminal
                className={`w-3.5 h-3.5 shrink-0 ${
                  mode === LAB_MODES.PRACTICE ? 'text-blue-400' : 'text-zinc-500'
                }`}
                aria-hidden="true"
              />
              <span>Practicar Algoritmo</span>
            </button>
          </div>
        </div>

        {/* Algorithm Category Filter & Selector Buttons (only in View mode) */}
        {mode === LAB_MODES.VIEW && (
          <div className="mt-4 pt-4 border-t border-white/[0.08] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Filtrar algoritmos por categoría"
                className="inline-flex flex-wrap items-center gap-1.5"
              >
                {CATEGORY_FILTERS.map((category) => {
                  const isActive = categoryFilter === category;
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
                {filteredAlgorithms.length} de {ALGORITHMS.length} algoritmos
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {filteredAlgorithms.map((a) => {
                const isSelected = selectedAlgoId === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => handleSelectAlgo(a.id)}
                    aria-pressed={isSelected}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border lab-transition lab-focus ${
                      isSelected
                        ? 'bg-lab-elevated border-blue-500/40 text-zinc-100 shadow-lab-highlight'
                        : 'bg-lab-surface border-white/[0.08] hover:border-white/[0.15] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {a.title}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {mode === LAB_MODES.PRACTICE ? (
        <AlgorithmPractice
          selectedAlgoId={selectedAlgoId}
          onSelectAlgoId={handleSelectAlgo}
        />
      ) : (
        /* Main Interactive Stage: Side-by-side on large screens (8 cols vs 4 cols) */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Canonical Algorithm Visualizer (8 cols) */}
          <div className="lg:col-span-8 space-y-4">
            <div className="lab-panel p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-white/[0.08]">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display font-semibold text-base text-zinc-100 tracking-tight">
                      {algo.title}
                    </h3>
                    <span className="px-2 py-0.5 rounded bg-lab-inset border border-white/[0.08] font-mono text-[11px] text-zinc-400">
                      {algo.category}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                    {algo.description}
                  </p>
                </div>

                <span className="px-2.5 py-1 bg-lab-inset border border-white/[0.08] rounded-md text-[11px] font-mono text-zinc-400 shrink-0">
                  {algo.difficulty}
                </span>
              </div>

              {/* Animation Stage / Arena */}
              <div className="min-h-[360px] py-8 px-4 sm:px-6 flex flex-col justify-center bg-lab-inset lab-dot-grid border border-white/[0.08] rounded-lg relative overflow-x-auto">
                {/* Specialized Interactive View for Insertar Ordenado */}
                {algo.id === 'insertar-ordenado' ? (
                  <div className="w-fit min-w-full m-auto flex flex-col items-center py-4 px-2">
                    <div className="flex items-center gap-2.5">
                      <HeadPointerL />
                      <ArrowRight className="w-4 h-4 text-zinc-500 shrink-0" aria-hidden="true" />

                      {/* Node 1: 10 */}
                      <LinkedListNode
                        value={10}
                        tags={getInsertarTags(1)}
                        variant={step.pointers?.act === 1 ? 'active' : 'default'}
                      />

                      <LinkArrow />

                      {/* Node 2: 25 */}
                      <LinkedListNode
                        value={25}
                        tags={getInsertarTags(2)}
                        variant={
                          step.connectAntNue
                            ? 'amber'
                            : step.pointers?.act === 2
                            ? 'active'
                            : 'default'
                        }
                        sigHighlight={Boolean(step.connectAntNue)}
                      />

                      {/* Connection logic between Node 2 (25) and Node 3 (40) */}
                      {step.connectNueAct ? (
                        <>
                          <LinkArrow label="ant^.sig" tone="amber" />
                          <LinkedListNode
                            value={step.newNode.val}
                            tags={[{ label: 'nue', tone: 'emerald' }]}
                            variant="emerald"
                            sigHighlight
                          />
                          <LinkArrow label="nue^.sig" tone="emerald" />
                        </>
                      ) : (
                        <div className="flex items-center shrink-0 relative px-1.5 w-16 justify-center">
                          {!step.connectAntNue ? (
                            <LinkArrow />
                          ) : (
                            <span className="text-[10px] font-mono font-semibold text-red-300 bg-red-500/15 border border-red-500/40 px-1.5 py-0.5 rounded">
                              cortado
                            </span>
                          )}
                        </div>
                      )}

                      {/* Node 3: 40 */}
                      <LinkedListNode
                        value={40}
                        tags={getInsertarTags(3)}
                        variant={step.pointers?.act === 3 ? 'active' : 'default'}
                      />

                      <NilTerminator />
                    </div>

                    {/* Heap staging node 'nue' (Steps 1 to 11) */}
                    {step.newNode && step.newNode.visible && !step.connectNueAct && (
                      <div className="mt-7 flex flex-col items-center">
                        {step.connectAntNue ? (
                          <div className="mb-2 flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-500/10 border border-amber-500/35 text-amber-300 text-xs font-mono">
                            <span>ant^.sig redirigido a nue</span>
                            <ArrowDown className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                          </div>
                        ) : (
                          <span className="text-[11px] font-mono font-semibold text-amber-300 mb-1.5">
                            nue (Heap)
                          </span>
                        )}
                        <LinkedListNode value={step.newNode.val} variant="amber" />
                      </div>
                    )}

                    {/* Step 12 Success Message */}
                    {step.connectNueAct && (
                      <div className="mt-7 max-w-xl w-full mx-auto px-4 py-3 rounded-lg bg-emerald-500/10 border border-emerald-500/40 flex items-center gap-3">
                        <div className="w-8 h-8 rounded-md bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center shrink-0 text-emerald-400">
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <div className="text-xs sm:text-sm leading-snug">
                          <div className="font-mono font-semibold text-emerald-300 text-[11px] tracking-wider uppercase mb-0.5">
                            Unión Completa en Memoria
                          </div>
                          <p className="text-zinc-200 text-xs sm:text-sm">
                            <strong className="text-amber-300 font-mono">ant (25)</strong> se enlaza con{' '}
                            <strong className="text-emerald-300 font-mono">nue (28)</strong> y{' '}
                            <strong className="text-emerald-300 font-mono">nue (28)</strong> con{' '}
                            <strong className="text-blue-300 font-mono">act (40)</strong>.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  /* Generic Linked List Algorithms */
                  <LinkedListVisualizer algoId={algo.id} step={step} />
                )}

                {/* Vector Visualization if active */}
                <VectorVisualizer algoId={algo.id} step={step} />
              </div>

              {/* Explanation box of current step */}
              <div className="p-3.5 bg-lab-inset border border-white/[0.08] rounded-lg flex items-start gap-3">
                <div className="p-1.5 rounded-md bg-blue-500/10 border border-blue-500/25 text-blue-400 shrink-0 mt-0.5">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-blue-400 font-mono">
                    Acción en Tiempo Real
                  </h4>
                  <p className="text-zinc-200 text-sm mt-0.5 leading-relaxed">
                    {step.explanation}
                  </p>
                </div>
              </div>

              {/* Debugger Transport Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 bg-lab-inset border border-white/[0.08] rounded-lg">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentStep === 0}
                    onClick={() => dispatch({ type: 'PREV_STEP' })}
                    className="px-2.5 py-1.5 text-xs font-medium bg-lab-surface hover:bg-lab-elevated disabled:opacity-40 disabled:hover:bg-lab-surface text-zinc-200 border border-white/[0.08] hover:border-white/[0.15] rounded-md lab-transition lab-focus flex items-center gap-1.5"
                  >
                    <SkipBack className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                    <span>Paso Anterior</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'TOGGLE_PLAY' })}
                    className="px-3.5 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white border border-blue-500/50 rounded-md lab-transition lab-focus flex items-center gap-1.5"
                  >
                    {isPlaying ? (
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
                    disabled={currentStep === totalSteps - 1}
                    onClick={() => dispatch({ type: 'NEXT_STEP' })}
                    className="px-2.5 py-1.5 text-xs font-medium bg-lab-surface hover:bg-lab-elevated disabled:opacity-40 disabled:hover:bg-lab-surface text-zinc-200 border border-white/[0.08] hover:border-white/[0.15] rounded-md lab-transition lab-focus flex items-center gap-1.5"
                  >
                    <span>Paso Siguiente</span>
                    <SkipForward className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'SET_STEP', step: 0 })}
                    title="Reiniciar"
                    className="px-2.5 py-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-100 bg-lab-surface hover:bg-lab-elevated border border-white/[0.08] hover:border-white/[0.15] rounded-md lab-transition lab-focus flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reiniciar</span>
                  </button>
                </div>

                <div className="flex items-center gap-3 ml-auto">
                  {/* Progress dots */}
                  <div className="hidden sm:flex items-center gap-1" aria-label="Progreso de pasos">
                    {algo.steps.map((_, i) => (
                      <button
                        key={i}
                        type="button"
                        aria-label={`Ir al paso ${i + 1}`}
                        onClick={() => dispatch({ type: 'SET_STEP', step: i })}
                        className={`h-1.5 rounded-full lab-transition lab-focus ${
                          i === currentStep
                            ? 'bg-blue-400 w-4'
                            : i < currentStep
                            ? 'bg-blue-500/50 w-1.5'
                            : 'bg-zinc-700 w-1.5 hover:bg-zinc-500'
                        }`}
                      />
                    ))}
                  </div>

                  {/* Step counter */}
                  <span className="px-2.5 py-1 bg-lab-elevated border border-white/[0.08] rounded-md text-xs font-mono tabular-nums font-medium text-zinc-200">
                    Paso {currentStep + 1} de {totalSteps}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Col: IDE Pascal Code & Docente Advice (4 cols) */}
          <div className="lg:col-span-4 space-y-4">
            {/* IDE Pascal Code Card */}
            <div className="lab-panel overflow-hidden flex flex-col">
              {/* IDE Top File Tab Bar */}
              <div className="bg-lab-elevated border-b border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0 flex flex-col gap-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <FileCode2 className="w-3.5 h-3.5 text-blue-400 shrink-0" aria-hidden="true" />
                    <span className="font-mono text-xs font-medium text-zinc-100 truncate">
                      {pascalFileName}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider flex items-center gap-1">
                    <Code2 className="w-3 h-3 text-zinc-500 shrink-0" aria-hidden="true" />
                    Código Pascal Canónico
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="px-2.5 py-1.5 bg-lab-surface hover:bg-lab-inset text-zinc-200 border border-white/[0.08] hover:border-white/[0.15] rounded-md text-xs font-medium lab-transition lab-focus flex items-center gap-1.5 shrink-0"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
                  )}
                  <span>{copied ? '¡Copiado!' : 'Copiar Pascal'}</span>
                </button>
              </div>

              {/* Code lines */}
              <div className="bg-lab-inset font-mono text-xs overflow-x-auto leading-relaxed max-h-[420px] py-2">
                {algo.pascalCode.split('\n').map((line, idx) => {
                  const lineNum = idx + 1;
                  const isCurrent = step.activeLine === lineNum;

                  return (
                    <div
                      key={idx}
                      className={`flex items-start gap-3 py-0.5 px-3 border-l-2 lab-transition ${
                        isCurrent
                          ? 'bg-blue-500/15 border-blue-500 text-zinc-100 font-medium'
                          : 'border-transparent text-zinc-300 hover:bg-white/[0.03]'
                      }`}
                    >
                      <span
                        className={`select-none w-5 text-right shrink-0 font-mono tabular-nums ${
                          isCurrent ? 'text-blue-400 font-semibold' : 'text-zinc-500'
                        }`}
                      >
                        {lineNum}
                      </span>
                      <span className="whitespace-pre">{line}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Docente Advice Callout & Complexity */}
            <div className="lab-panel p-4 sm:p-5 text-zinc-300">
              <div className="flex items-center gap-2 text-amber-300 mb-2.5 font-semibold text-xs uppercase tracking-wide">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                <span>Criterio de Corrección UNLP</span>
              </div>
              <p className="text-xs leading-relaxed text-zinc-300 bg-lab-inset p-3 rounded-lg border border-white/[0.08]">
                {algo.complexity.docenteNote}
              </p>

              {/* Complexity badges */}
              <div className="mt-3 pt-3 border-t border-white/[0.08] grid grid-cols-2 gap-2 text-xs">
                <div className="bg-lab-inset p-2.5 rounded-lg border border-white/[0.08]">
                  <span className="text-zinc-500 block text-[10px] uppercase font-mono">
                    Tiempo:
                  </span>
                  <span className="text-emerald-400 font-semibold font-mono text-xs truncate block">
                    {algo.complexity.time}
                  </span>
                </div>
                <div className="bg-lab-inset p-2.5 rounded-lg border border-white/[0.08]">
                  <span className="text-zinc-500 block text-[10px] uppercase font-mono">
                    Memoria:
                  </span>
                  <span className="text-blue-400 font-semibold font-mono text-xs truncate block">
                    {algo.complexity.space}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
