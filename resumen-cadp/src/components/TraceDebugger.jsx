import React, { useReducer } from 'react';
import { TRAZA_EXERCISES } from '../data/trazaData.js';
import {
  Terminal,
  FileCode2,
  RotateCcw,
  SkipBack,
  SkipForward,
  Link,
  Eye,
  EyeOff,
  HelpCircle,
  Layers
} from 'lucide-react';

/**
 * Crea el estado inicial del trazador de ejecución.
 * @param {{ initialTraceId?: string, initialStepIndex?: number }} [options]
 */
export function createInitialTraceState({
  initialTraceId,
  initialStepIndex = 0
} = {}) {
  const validTrace =
    TRAZA_EXERCISES.find((t) => t.id === initialTraceId) || TRAZA_EXERCISES[0];
  const maxStep = Math.max(0, validTrace.steps.length - 1);
  const clampedStep = Math.max(
    0,
    Math.min(maxStep, Number.isFinite(initialStepIndex) ? initialStepIndex : 0)
  );

  return {
    selectedTraceId: validTrace.id,
    stepIndex: clampedStep
  };
}

/**
 * Reducer puro para la navegación paso a paso y selección de trazas.
 */
export function traceReducer(state, action) {
  const currentTrace =
    TRAZA_EXERCISES.find((t) => t.id === state.selectedTraceId) ||
    TRAZA_EXERCISES[0];
  const maxStep = Math.max(0, currentTrace.steps.length - 1);

  switch (action.type) {
    case 'SELECT_TRACE': {
      const nextTrace = TRAZA_EXERCISES.find((t) => t.id === action.traceId);
      if (!nextTrace) {
        return state;
      }
      return {
        selectedTraceId: nextTrace.id,
        stepIndex: 0
      };
    }

    case 'PREV_STEP':
      return {
        ...state,
        stepIndex: Math.max(0, state.stepIndex - 1)
      };

    case 'NEXT_STEP':
      return {
        ...state,
        stepIndex: Math.min(maxStep, state.stepIndex + 1)
      };

    case 'SET_STEP': {
      const nextIndex = Number.isFinite(action.stepIndex) ? action.stepIndex : 0;
      return {
        ...state,
        stepIndex: Math.max(0, Math.min(maxStep, nextIndex))
      };
    }

    case 'RESET_STEP':
      return {
        ...state,
        stepIndex: 0
      };

    default:
      return state;
  }
}

function parseProcedureParamModes(code) {
  const match = code.match(/procedure\s+[a-zA-Z0-9_]+\s*\(([^)]*)\)/i);
  if (!match) return {};

  const modes = {};
  for (const group of match[1].split(';')) {
    const trimmed = group.trim();
    if (!trimmed) continue;
    const isVar = /^var\b/i.test(trimmed);
    const withoutVar = isVar ? trimmed.replace(/^var\b\s*/i, '') : trimmed;
    const [namesPart] = withoutVar.split(':');
    if (!namesPart) continue;
    for (const rawName of namesPart.split(',')) {
      const name = rawName.trim();
      if (name) {
        modes[name] = isVar ? 'var' : 'val';
      }
    }
  }
  return modes;
}

function buildParamRefTargets(trace) {
  const targets = {};
  for (const s of trace.steps) {
    for (const key of Object.keys(s.vars)) {
      const m = key.match(/^param\.([a-zA-Z0-9_]+)\s*\(ref\s+([^)]+)\)$/);
      if (m) {
        targets[m[1]] = m[2].trim();
      }
    }
  }
  return targets;
}

/**
 * Clasifica las variables y parámetros del paso actual detectando pasaje, aliasing y shadowing.
 */
function analyzeTraceStepVars(trace, step) {
  const isInProcedure = step.scope.startsWith('procedure');
  const paramModes = parseProcedureParamModes(trace.code);
  const paramRefTargets = buildParamRefTargets(trace);
  const knownGlobalIdents = new Set();

  for (const s of trace.steps) {
    for (const key of Object.keys(s.vars)) {
      if (key.startsWith('global.')) {
        knownGlobalIdents.add(key.slice('global.'.length));
      }
    }
  }

  const parsedEntries = Object.entries(step.vars).map(([rawKey, value]) => {
    if (rawKey.startsWith('global.')) {
      return {
        rawKey,
        value,
        scopeKind: 'global',
        ident: rawKey.slice('global.'.length),
        passage: 'global',
        refTarget: null
      };
    }

    if (rawKey.startsWith('main.')) {
      return {
        rawKey,
        value,
        scopeKind: 'main',
        ident: rawKey.slice('main.'.length),
        passage: 'local',
        refTarget: null
      };
    }

    if (rawKey.startsWith('param.')) {
      const match = rawKey.match(/^param\.([a-zA-Z0-9_]+)(?:\s*\(([^)]+)\))?$/);
      const ident = match ? match[1] : rawKey.slice('param.'.length);
      const detail = match?.[2]?.trim() || '';

      if (detail === 'val') {
        return {
          rawKey,
          value,
          scopeKind: 'param',
          ident,
          passage: 'val',
          refTarget: null
        };
      }

      if (detail.startsWith('ref ')) {
        return {
          rawKey,
          value,
          scopeKind: 'param',
          ident,
          passage: 'var',
          refTarget: detail.slice(4).trim()
        };
      }

      const inferredPassage = paramModes[ident] || 'val';
      return {
        rawKey,
        value,
        scopeKind: 'param',
        ident,
        passage: inferredPassage,
        refTarget: inferredPassage === 'var' ? paramRefTargets[ident] || null : null
      };
    }

    const passage = isInProcedure ? paramModes[rawKey] || 'val' : 'local';
    return {
      rawKey,
      value,
      scopeKind: isInProcedure ? 'param' : 'local',
      ident: rawKey,
      passage,
      refTarget:
        isInProcedure && passage === 'var' ? paramRefTargets[rawKey] || null : null
    };
  });

  const activeParamIdents = isInProcedure
    ? new Set([
        ...Object.keys(paramModes),
        ...parsedEntries
          .filter((e) => e.scopeKind === 'param')
          .map((e) => e.ident)
      ])
    : new Set();

  const aliasedGlobals = new Map();
  for (const entry of parsedEntries) {
    if (
      entry.scopeKind === 'param' &&
      entry.refTarget &&
      entry.refTarget.startsWith('global.')
    ) {
      aliasedGlobals.set(entry.refTarget, entry.ident);
    }
  }

  return parsedEntries.map((entry) => {
    const isShadowed =
      entry.scopeKind === 'global' &&
      isInProcedure &&
      activeParamIdents.has(entry.ident);
    const aliasedByParam =
      entry.scopeKind === 'global' && !isShadowed
        ? aliasedGlobals.get(entry.rawKey) || null
        : null;
    const isAliasedGlobal = Boolean(aliasedByParam);
    const isAliasingParam =
      entry.scopeKind === 'param' &&
      Boolean(entry.refTarget && entry.refTarget.startsWith('global.'));
    const isShadowingParam =
      entry.scopeKind === 'param' &&
      isInProcedure &&
      knownGlobalIdents.has(entry.ident);

    return {
      ...entry,
      isShadowed,
      aliasedByParam,
      isAliasedGlobal,
      isAliasingParam,
      isShadowingParam,
      isUndefined: String(entry.value) === '?'
    };
  });
}

function PassageBadge({ passage }) {
  if (passage === 'var') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded bg-blue-500/15 text-blue-200 border border-blue-500/40 font-mono text-[11px] font-semibold whitespace-nowrap">
        var (ref)
      </span>
    );
  }
  if (passage === 'val') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded bg-lab-elevated text-zinc-200 border border-white/[0.12] font-mono text-[11px] font-medium whitespace-nowrap">
        valor
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded bg-lab-elevated text-zinc-300 border border-white/[0.08] font-mono text-[11px] whitespace-nowrap">
      {passage}
    </span>
  );
}

function SemanticStatusBadges({ entry }) {
  const badges = [];

  if (entry.isAliasingParam) {
    badges.push(
      <span
        key="aliasing-param"
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-500/15 text-blue-200 border border-blue-400/45 font-mono text-[11px] font-semibold whitespace-nowrap"
      >
        <Link className="w-3 h-3 text-blue-300 shrink-0" aria-hidden="true" />
        <span>Aliasing = {entry.refTarget}</span>
      </span>
    );
  } else if (entry.isAliasedGlobal) {
    badges.push(
      <span
        key="aliased-global"
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-500/15 text-blue-200 border border-blue-400/45 font-mono text-[11px] font-semibold whitespace-nowrap"
      >
        <Link className="w-3 h-3 text-blue-300 shrink-0" aria-hidden="true" />
        <span>Aliasing = param.{entry.aliasedByParam}</span>
      </span>
    );
  } else if (entry.passage === 'var' && entry.refTarget) {
    badges.push(
      <span
        key="ref-target"
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-500/10 text-blue-300 border border-blue-500/35 font-mono text-[11px] font-medium whitespace-nowrap"
      >
        <Link className="w-3 h-3 text-blue-400 shrink-0" aria-hidden="true" />
        <span>Ref -&gt; {entry.refTarget}</span>
      </span>
    );
  }

  if (entry.isShadowed) {
    badges.push(
      <span
        key="shadowed"
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 text-amber-200 border border-amber-500/45 font-mono text-[11px] font-semibold whitespace-nowrap"
      >
        <EyeOff className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
        <span>Shadowing · Oculta</span>
      </span>
    );
  }

  if (entry.isShadowingParam) {
    badges.push(
      <span
        key="shadowing-param"
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 text-amber-200 border border-amber-500/45 font-mono text-[11px] font-semibold whitespace-nowrap"
      >
        <EyeOff className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
        <span>Shadowing global.{entry.ident}</span>
      </span>
    );
  }

  if (badges.length === 0) {
    if (entry.passage === 'val') {
      badges.push(
        <span
          key="val-copy"
          className="inline-flex items-center px-2 py-0.5 rounded bg-lab-elevated text-zinc-300 border border-white/[0.08] font-mono text-[11px] whitespace-nowrap"
        >
          Copia local
        </span>
      );
    } else if (entry.isUndefined) {
      badges.push(
        <span
          key="undef"
          className="inline-flex items-center px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/35 font-mono text-[11px] whitespace-nowrap"
        >
          Sin inicializar
        </span>
      );
    } else {
      badges.push(
        <span
          key="active"
          className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/35 font-mono text-[11px] whitespace-nowrap"
        >
          En ámbito
        </span>
      );
    }
  }

  return <div className="flex flex-wrap items-center gap-1.5">{badges}</div>;
}

export default function TraceDebugger({
  initialTraceId,
  initialStepIndex = 0
} = {}) {
  const [state, dispatch] = useReducer(
    traceReducer,
    { initialTraceId, initialStepIndex },
    createInitialTraceState
  );
  const { selectedTraceId, stepIndex } = state;

  const trace =
    TRAZA_EXERCISES.find((t) => t.id === selectedTraceId) || TRAZA_EXERCISES[0];
  const step = trace.steps[stepIndex] || trace.steps[0];
  const totalSteps = trace.steps.length;
  const codeLines = trace.code.split('\n');
  const analyzedVars = analyzeTraceStepVars(trace, step);
  const outputLines = step.output ? step.output.split('\n') : [];

  return (
    <div className="space-y-5">
      {/* Cabecera y selector de trazas */}
      <div className="lab-panel p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-xl font-semibold text-zinc-100 tracking-tight">
              Trazador de Ejecución: Desarmando el Aliasing y Shadowing
            </h2>
            <p className="text-zinc-400 text-xs sm:text-sm mt-1 max-w-3xl leading-relaxed">
              En los parciales las variables siempre tienen nombres claros y no colisionan. En el{' '}
              <strong className="text-zinc-200 font-semibold">Final</strong>, te ponen variables globales que se llaman igual que parámetros formales, o que se pasan por referencia (<code className="text-amber-300 font-mono">var</code>) colisionando con el mismo identificador.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="px-2.5 py-1 rounded-md bg-lab-inset border border-white/[0.08] font-mono text-[11px] text-zinc-300">
              {trace.examDate}
            </span>
            <span className="px-2.5 py-1 rounded-md bg-blue-500/10 border border-blue-500/35 font-mono text-[11px] text-blue-300">
              {trace.difficulty}
            </span>
          </div>
        </div>

        {/* Trace Selector */}
        <div
          role="group"
          aria-label="Selector de trazas de examen"
          className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-white/[0.08]"
        >
          {TRAZA_EXERCISES.map((t) => {
            const isSelected = selectedTraceId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => dispatch({ type: 'SELECT_TRACE', traceId: t.id })}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium border lab-transition lab-focus flex items-center gap-2 text-left ${
                  isSelected
                    ? 'bg-lab-elevated border-blue-500/50 text-zinc-100 shadow-lab-highlight'
                    : 'bg-lab-inset border-white/[0.08] hover:border-white/[0.15] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isSelected ? 'bg-blue-400' : 'bg-zinc-600'
                  }`}
                  aria-hidden="true"
                />
                <span>{t.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: IDE Pascal Code Panel (6 cols) */}
        <div className="lg:col-span-6 lab-panel overflow-hidden flex flex-col">
          {/* IDE File Tab Bar */}
          <div className="bg-lab-elevated border-b border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <FileCode2 className="w-4 h-4 text-blue-400 shrink-0" aria-hidden="true" />
              <span className="font-mono text-xs font-medium text-zinc-100 truncate">
                traza.pas
              </span>
              <span className="hidden sm:inline-block px-2 py-0.5 rounded bg-lab-inset border border-white/[0.08] font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                Pascal
              </span>
            </div>

            <span className="px-2 py-0.5 rounded bg-blue-500/15 border border-blue-500/40 font-mono tabular-nums text-[11px] font-medium text-blue-300 shrink-0">
              Línea {step.line}
            </span>
          </div>

          {/* Code Gutter & Highlight */}
          <div className="bg-lab-inset font-mono text-xs overflow-x-auto flex-1 leading-relaxed py-2.5">
            {codeLines.map((line, idx) => {
              const lineNum = idx + 1;
              const isCurrent = step.line === lineNum;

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
                    className={`select-none w-6 text-right shrink-0 font-mono tabular-nums ${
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

          {/* Compact Stepper Transport Bar */}
          <div className="bg-lab-elevated border-t border-white/[0.08] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={stepIndex === 0}
                onClick={() => dispatch({ type: 'PREV_STEP' })}
                className="px-2.5 py-1.5 text-xs font-medium bg-lab-surface hover:bg-lab-inset disabled:opacity-40 disabled:hover:bg-lab-surface text-zinc-200 border border-white/[0.08] hover:border-white/[0.15] rounded-md lab-transition lab-focus flex items-center gap-1.5"
              >
                <SkipBack className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                <span>Anterior</span>
              </button>

              <button
                type="button"
                disabled={stepIndex === totalSteps - 1}
                onClick={() => dispatch({ type: 'NEXT_STEP' })}
                className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:hover:bg-blue-600 text-white border border-blue-400/40 rounded-md lab-transition lab-focus flex items-center gap-1.5"
              >
                <span>Siguiente</span>
                <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => dispatch({ type: 'RESET_STEP' })}
                title="Reiniciar traza"
                className="px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:text-zinc-100 bg-lab-surface hover:bg-lab-inset border border-white/[0.08] hover:border-white/[0.15] rounded-md lab-transition lab-focus flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                <span>Reiniciar</span>
              </button>
            </div>

            <div className="flex items-center gap-2.5 ml-auto">
              <div className="hidden sm:flex items-center gap-1" aria-label="Progreso de pasos">
                {trace.steps.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Ir al paso ${i + 1}`}
                    onClick={() => dispatch({ type: 'SET_STEP', stepIndex: i })}
                    className={`h-1.5 rounded-full lab-transition lab-focus ${
                      i === stepIndex
                        ? 'bg-blue-400 w-4'
                        : i < stepIndex
                        ? 'bg-blue-500/45 w-1.5'
                        : 'bg-zinc-700 w-1.5 hover:bg-zinc-500'
                    }`}
                  />
                ))}
              </div>

              <span className="px-2.5 py-1 bg-lab-inset border border-white/[0.08] rounded-md text-xs font-mono tabular-nums font-medium text-zinc-200">
                {stepIndex + 1} / {totalSteps}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Inspector, Variables Table & Terminal (6 cols) */}
        <div className="lg:col-span-6 space-y-4">
          <div className="lab-panel p-4 sm:p-5 space-y-4">
            {/* Active Scope Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
              <span className="text-xs font-mono font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
                <span>Ámbito Activo</span>
              </span>
              <span
                className={`px-2.5 py-0.5 rounded font-mono text-xs font-semibold border ${
                  step.scope.startsWith('procedure')
                    ? 'bg-blue-500/15 text-blue-200 border-blue-500/40'
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                }`}
              >
                {step.scope}
              </span>
            </div>

            {/* Step Explanation Surface */}
            <div className="bg-lab-inset border border-white/[0.08] border-l-2 border-l-blue-500/70 rounded-lg p-3.5 sm:p-4">
              <p className="text-zinc-200 text-xs sm:text-sm whitespace-pre-line leading-relaxed">
                {step.description}
              </p>
            </div>

            {/* Variables & Parameters Inspector Table */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-mono font-semibold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
                  <span>Inspector de Variables y Parámetros</span>
                </h3>
                <span className="font-mono tabular-nums text-[11px] text-zinc-500">
                  {analyzedVars.length} símbolos
                </span>
              </div>

              <div className="bg-lab-inset border border-white/[0.08] rounded-lg overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.08] bg-lab-elevated/70">
                      <th
                        scope="col"
                        className="py-2 px-3 font-mono text-zinc-500 uppercase tracking-wider text-[11px] font-semibold"
                      >
                        Variable
                      </th>
                      <th
                        scope="col"
                        className="py-2 px-3 font-mono text-zinc-500 uppercase tracking-wider text-[11px] font-semibold"
                      >
                        Pasaje
                      </th>
                      <th
                        scope="col"
                        className="py-2 px-3 font-mono text-zinc-500 uppercase tracking-wider text-[11px] font-semibold"
                      >
                        Estado
                      </th>
                      <th
                        scope="col"
                        className="py-2 px-3 font-mono text-zinc-500 uppercase tracking-wider text-[11px] font-semibold text-right"
                      >
                        Valor
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {analyzedVars.map((entry) => {
                      const hasHighlight =
                        entry.isAliasingParam ||
                        entry.isAliasedGlobal ||
                        entry.isShadowed ||
                        entry.isShadowingParam;

                      return (
                        <tr
                          key={entry.rawKey}
                          className={`lab-transition ${
                            entry.isShadowed
                              ? 'bg-amber-500/[0.04]'
                              : entry.isAliasingParam || entry.isAliasedGlobal
                              ? 'bg-blue-500/[0.04]'
                              : 'hover:bg-white/[0.02]'
                          }`}
                        >
                          <td className="py-2.5 px-3 font-mono text-xs text-zinc-100 font-medium whitespace-nowrap">
                            <span
                              className={
                                entry.isShadowed ? 'line-through text-zinc-400' : 'text-zinc-100'
                              }
                            >
                              {entry.rawKey}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <PassageBadge passage={entry.passage} />
                          </td>
                          <td className="py-2.5 px-3">
                            <SemanticStatusBadges entry={entry} />
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <span
                              className={`inline-flex items-center justify-end min-w-[2.5rem] px-2 py-0.5 rounded border font-mono tabular-nums text-xs font-semibold ${
                                entry.isShadowed
                                  ? 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                                  : entry.isAliasingParam || entry.isAliasedGlobal
                                  ? 'bg-blue-500/10 border-blue-500/35 text-blue-200'
                                  : entry.isUndefined
                                  ? 'bg-lab-elevated border-white/[0.08] text-zinc-400'
                                  : hasHighlight
                                  ? 'bg-lab-elevated border-white/[0.12] text-zinc-100'
                                  : 'bg-lab-elevated border-white/[0.08] text-zinc-100'
                              }`}
                            >
                              {String(entry.value)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Technical Terminal Output (writeln) */}
            <div className="bg-lab-inset border border-white/[0.08] rounded-lg overflow-hidden">
              <div className="bg-lab-elevated/80 border-b border-white/[0.08] px-3 py-2 flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span>stdout / writeln</span>
                </span>
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    outputLines.length > 0 ? 'text-emerald-400' : 'text-zinc-500'
                  }`}
                >
                  {outputLines.length > 0
                    ? `${outputLines.length} ${outputLines.length === 1 ? 'línea' : 'líneas'}`
                    : 'idle'}
                </span>
              </div>

              <div className="p-3.5 font-mono text-xs min-h-[68px] space-y-1">
                {outputLines.length > 0 ? (
                  outputLines.map((line, i) => (
                    <div key={i} className="flex items-start gap-2 leading-relaxed">
                      <span className="text-zinc-500 select-none shrink-0">&gt;</span>
                      <span className="text-emerald-400 whitespace-pre-wrap break-words">
                        {line}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-zinc-500 italic">Esperando instrucción writeln...</p>
                )}
              </div>
            </div>
          </div>

          {/* Docente Secret Rule Card */}
          <div className="lab-panel p-4 sm:p-5 space-y-2">
            <h4 className="text-xs font-mono font-semibold text-amber-300 flex items-center gap-1.5 uppercase tracking-wider">
              <HelpCircle className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              <span>Regla Práctica para Resolver Trazas en el Examen</span>
            </h4>
            <p className="text-xs text-zinc-300 leading-relaxed">
              En tu hoja de borrador, <strong className="text-zinc-100 font-semibold">dibujá cajitas con flechas</strong>. Si una variable global entra como parámetro por referencia (<code className="text-amber-300 font-mono">var</code>), no crees una cajita nueva: hacé que el nombre del parámetro apunte a la <em>misma cajita global</em>. Cada vez que el procedimiento escriba en ese parámetro, tachá el valor de la global inmediatamente.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
