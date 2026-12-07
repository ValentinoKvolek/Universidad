import React, { useId, useReducer, useState } from 'react';
import { GOLD_RULES, MEMORY_SCENARIOS } from '../data/memoryData.js';
import {
  MEMORY_MODES,
  parseByteSize,
  createInitialMemoryState,
  memoryReducer,
  computeMemoryTelemetry
} from './memory/memoryState.js';
import MemoryTelemetryBar from './memory/MemoryTelemetryBar.jsx';
import MemoryDiagram from './memory/MemoryDiagram.jsx';
import PascalCodeViewer from './memory/PascalCodeViewer.jsx';
import FundamentosView from './memory/FundamentosView.jsx';
import {
  BookOpen,
  Layers,
  Database,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Info,
  RotateCcw,
  Terminal,
  Cpu
} from 'lucide-react';

export {
  MEMORY_MODES,
  parseByteSize,
  createInitialMemoryState,
  memoryReducer,
  computeMemoryTelemetry,
  MemoryTelemetryBar,
  MemoryDiagram,
  PascalCodeViewer,
  FundamentosView
};

const MODE_TABS = [
  { id: MEMORY_MODES.FUNDAMENTALS, label: '1. Fundamentos', icon: BookOpen },
  {
    id: MEMORY_MODES.OPERATIONS,
    label: '2. Operaciones Paso a Paso',
    icon: Layers
  },
  { id: MEMORY_MODES.TRAPS, label: '3. Trampas de Final', icon: AlertTriangle },
  { id: MEMORY_MODES.SANDBOX, label: '4. Sandbox Libre', icon: Terminal }
];

const DIAGNOSTIC_TONE_STYLES = {
  success: {
    container: 'border-emerald-500/40 bg-emerald-500/10',
    eyebrow: 'text-emerald-300',
    title: 'text-emerald-200',
    iconClass: 'text-emerald-400',
    icon: CheckCircle2
  },
  warning: {
    container: 'border-amber-500/45 bg-amber-500/10',
    eyebrow: 'text-amber-300',
    title: 'text-amber-200',
    iconClass: 'text-amber-400',
    icon: AlertTriangle
  },
  error: {
    container: 'border-red-500/50 bg-red-500/10',
    eyebrow: 'text-red-300',
    title: 'text-red-200',
    iconClass: 'text-red-400',
    icon: AlertOctagon
  },
  neutral: {
    container: 'border-blue-500/40 bg-blue-500/10',
    eyebrow: 'text-blue-300',
    title: 'text-blue-200',
    iconClass: 'text-blue-400',
    icon: Info
  }
};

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

function SandboxPointerToolbar({ pointerName, accentTextClass, dispatch }) {
  const inputId = useId();
  const [draftValue, setDraftValue] = useState(pointerName === 'p1' ? '42' : '99');
  const otherPointer = pointerName === 'p1' ? 'p2' : 'p1';

  const handleWriteValue = () => {
    const trimmed = draftValue.trim();
    const parsedValue =
      trimmed === ''
        ? 0
        : Number.isFinite(Number(trimmed))
          ? Number(trimmed)
          : trimmed;
    dispatch({
      type: 'SANDBOX_SET_VALUE',
      varName: pointerName,
      value: parsedValue
    });
  };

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
              sourceVar: otherPointer
            })
          }
          className="px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold bg-blue-500/15 hover:bg-blue-500/25 text-blue-300 border border-blue-500/40 lab-transition lab-focus"
        >
          {pointerName} := {otherPointer}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06]">
        <label
          htmlFor={inputId}
          className="text-[11px] font-mono text-zinc-400 shrink-0"
        >
          Valor:
        </label>
        <input
          id={inputId}
          type="text"
          value={draftValue}
          onChange={(e) => setDraftValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleWriteValue();
            }
          }}
          placeholder="42"
          aria-label={`Valor para ${pointerName}^`}
          className="w-20 px-2.5 py-1.5 rounded-lg text-xs font-mono tabular-nums bg-lab-inset border border-white/[0.08] text-zinc-100 placeholder:text-zinc-500 lab-focus"
        />
        <button
          type="button"
          onClick={handleWriteValue}
          title={`Escribir valor en ${pointerName}^`}
          className="px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 lab-transition lab-focus"
        >
          {pointerName}^ := valor
        </button>
      </div>
    </div>
  );
}

function SandboxDiagnosticBanner({ diagnostic }) {
  const toneKey = DIAGNOSTIC_TONE_STYLES[diagnostic?.tone]
    ? diagnostic.tone
    : 'neutral';
  const style = DIAGNOSTIC_TONE_STYLES[toneKey];
  const IconComponent = style.icon;

  return (
    <div
      role="status"
      aria-live="polite"
      data-diagnostic-tone={toneKey}
      className={`rounded-xl border p-3.5 sm:p-4 flex items-start gap-3 lab-transition ${style.container}`}
    >
      <IconComponent
        className={`w-4 h-4 shrink-0 mt-0.5 ${style.iconClass}`}
        aria-hidden="true"
      />
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`text-[10px] font-mono font-semibold uppercase tracking-wider ${style.eyebrow}`}
          >
            Diagnóstico Instantáneo
          </span>
          <span className={`text-xs sm:text-sm font-semibold ${style.title}`}>
            {diagnostic?.title}
          </span>
        </div>
        <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed">
          {diagnostic?.message}
        </p>
      </div>
    </div>
  );
}

export default function MemorySimulator({
  initialMode = MEMORY_MODES.FUNDAMENTALS,
  initialScenarioId,
  initialStepIndex = 0
} = {}) {
  const [state, dispatch] = useReducer(
    memoryReducer,
    { initialMode, initialScenarioId, initialStepIndex },
    createInitialMemoryState
  );
  const [isPlaying, setIsPlaying] = useState(false);

  const {
    mode,
    inspectorFocus,
    selectedScenarioId,
    stepIndex,
    sandboxStack,
    sandboxHeap,
    sandboxLogs,
    sandboxDiagnostic
  } = state;

  const isGuidedMode =
    mode === MEMORY_MODES.OPERATIONS || mode === MEMORY_MODES.TRAPS;

  const levelScenarios = isGuidedMode
    ? MEMORY_SCENARIOS.filter((s) => s.level === mode)
    : MEMORY_SCENARIOS;

  const scenario =
    levelScenarios.find((s) => s.id === selectedScenarioId) ||
    levelScenarios[0] ||
    MEMORY_SCENARIOS[0];
  const currentStep = scenario.steps[stepIndex] || scenario.steps[0];

  const guidedTelemetry = isGuidedMode
    ? computeMemoryTelemetry(currentStep)
    : null;
  const sandboxTelemetry =
    mode === MEMORY_MODES.SANDBOX
      ? computeMemoryTelemetry(sandboxStack, sandboxHeap)
      : null;

  const hasStepError =
    currentStep.stack.some((item) => item.error || item.dangling) ||
    /RTE 204/i.test(
      `${currentStep.label || ''} ${currentStep.explanation || currentStep.desc || ''}`
    );
  const hasStepIssue =
    hasStepError ||
    currentStep.stack.some((item) => item.leak) ||
    (currentStep.heap || []).some(
      (h) => h.status === 'LEAK' || h.status === 'LIBERADO'
    );

  const calloutBorderClass = hasStepError
    ? 'border-l-red-500'
    : hasStepIssue
      ? 'border-l-amber-500'
      : 'border-l-blue-500';
  const calloutTitleClass = hasStepError
    ? 'text-red-300'
    : hasStepIssue
      ? 'text-amber-300'
      : 'text-blue-300';
  const whatChangedBadgeClass = hasStepError
    ? 'bg-red-500/15 text-red-300 border-red-500/40'
    : hasStepIssue
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/45'
      : 'bg-blue-500/15 text-blue-300 border-blue-500/40';

  return (
    <div className="space-y-5">
      {/* Header & 4-Level Segmented Mode Selector */}
      <div className="lab-panel p-4 sm:p-5">
        <div className="flex flex-col gap-4">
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
            className="grid grid-cols-2 lg:inline-flex p-1 bg-lab-surface border border-white/[0.08] rounded-xl gap-1 w-full lg:w-auto self-start"
          >
            {MODE_TABS.map((tab) => {
              const Icon = tab.icon;
              const isSelected = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    dispatch({ type: 'SET_MODE', mode: tab.id });
                  }}
                  aria-pressed={isSelected}
                  className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium lab-transition lab-focus flex items-center justify-center gap-1.5 min-w-0 text-center ${
                    isSelected
                      ? 'bg-lab-elevated border border-blue-500/40 text-zinc-100 shadow-lab-highlight'
                      : 'border border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isSelected ? 'text-blue-400' : 'text-zinc-500'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {isGuidedMode && (
          <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-white/[0.08]">
            {levelScenarios.map((s) => {
              const isSelected = scenario.id === s.id;

              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    dispatch({ type: 'SELECT_SCENARIO', scenarioId: s.id });
                  }}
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

      {mode === MEMORY_MODES.FUNDAMENTALS ? (
        <FundamentosView
          inspectorFocus={inspectorFocus}
          onSelectFocus={(focus) =>
            dispatch({ type: 'SET_INSPECTOR_FOCUS', focus })
          }
          onContinue={() => {
            setIsPlaying(false);
            dispatch({ type: 'SET_MODE', mode: MEMORY_MODES.OPERATIONS });
          }}
        />
      ) : isGuidedMode ? (
        /* Guided Scenarios Mode (Nivel 2: Operaciones & Nivel 3: Trampas) */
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

            <MemoryTelemetryBar telemetry={guidedTelemetry} />

            <MemoryDiagram
              stack={currentStep.stack}
              heap={currentStep.heap}
            />

            {/* Step Explanation Callout with whatChanged badge */}
            <div
              className={`lab-inset p-4 flex items-start gap-3 border-l-2 ${calloutBorderClass}`}
            >
              {hasStepError ? (
                <AlertOctagon
                  className="w-4 h-4 text-red-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              ) : hasStepIssue ? (
                <AlertTriangle
                  className="w-4 h-4 text-amber-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2
                  className="w-4 h-4 text-blue-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h4
                    className={`text-xs font-semibold uppercase tracking-wider font-mono ${calloutTitleClass}`}
                  >
                    {currentStep.label}
                  </h4>
                  {currentStep.whatChanged && (
                    <span
                      data-what-changed="true"
                      className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-mono font-semibold tabular-nums ${whatChangedBadgeClass}`}
                    >
                      {currentStep.whatChanged}
                    </span>
                  )}
                </div>
                <p className="text-zinc-200 text-xs sm:text-sm whitespace-pre-line leading-relaxed">
                  {currentStep.explanation || currentStep.desc}
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Code Viewer & Rules (4 cols) */}
          <div className="lg:col-span-4 space-y-4 min-w-0">
            <PascalCodeViewer
              scenario={scenario}
              activeLine={currentStep.activeLine}
              hasError={hasStepError}
              stepIndex={stepIndex}
              totalSteps={scenario.steps.length}
              isPlaying={isPlaying}
              onTogglePlay={() => setIsPlaying((prev) => !prev)}
              onStopPlay={() => setIsPlaying(false)}
              onPrevStep={() => dispatch({ type: 'PREV_STEP' })}
              onNextStep={() => dispatch({ type: 'NEXT_STEP' })}
              onResetStep={() => dispatch({ type: 'RESET_STEP' })}
            />

            <div className="lab-panel p-4 border-red-500/30 bg-red-500/[0.04] space-y-2.5">
              <div className="flex items-center gap-2 text-red-300 font-display font-semibold text-sm">
                <AlertOctagon className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
                <span>Las 3 Reglas de Oro de Cátedra:</span>
              </div>
              <ul className="text-xs text-zinc-300 space-y-2 list-disc pl-4 leading-relaxed">
                {GOLD_RULES.map((rule) => (
                  <li key={rule.id}>
                    <strong className="font-mono text-amber-300">
                      {rule.keyword}
                    </strong>
                    : {rule.summary}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      ) : (
        /* Nivel 4: Interactive Sandbox Mode */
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
              aria-label="Reiniciar Sandbox"
              className="px-3 py-1.5 text-xs font-medium bg-lab-elevated hover:bg-white/[0.06] text-zinc-200 border border-white/[0.08] hover:border-white/[0.15] rounded-lg flex items-center gap-1.5 lab-transition lab-focus shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
              <span>Reiniciar</span>
            </button>
          </div>

          <MemoryTelemetryBar telemetry={sandboxTelemetry} />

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

          {/* Banner de Diagnóstico Instantáneo */}
          <SandboxDiagnosticBanner diagnostic={sandboxDiagnostic} />

          {/* Sandbox Live Stack vs Heap */}
          <MemoryDiagram
            stack={sandboxStack}
            heap={sandboxHeap}
            stackMetricsText="2 vars · 8 B"
            heapMetricsText={`${sandboxHeap.length} blq · ${sandboxTelemetry.dynamicActiveBytes + sandboxTelemetry.leakedBytes} B`}
            stackFooter="p1 y p2 ocupan 4 B c/u en Stack"
            heapFooter="Bloques de 256 B reservados dinámicamente"
          />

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
                  key={sandboxLogs.length - i}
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
