import React, { useReducer, useState } from 'react';
import { MEMORY_SCENARIOS } from '../data/memoryData.js';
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
  Layers,
  Database,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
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
    sandboxLogs
  } = state;

  const scenario =
    MEMORY_SCENARIOS.find((s) => s.id === selectedScenarioId) ||
    MEMORY_SCENARIOS[0];
  const currentStep = scenario.steps[stepIndex] || scenario.steps[0];

  const guidedTelemetry = computeMemoryTelemetry(currentStep);
  const sandboxTelemetry = computeMemoryTelemetry(state);

  const hasStepIssue = currentStep.stack.some(
    (item) => item.error || item.dangling || item.leak
  );
  const hasStepError =
    currentStep.stack.some((item) => item.error || item.dangling) ||
    /RTE 204/i.test(
      `${currentStep.label || ''} ${currentStep.explanation || currentStep.desc || ''}`
    );

  const isGuidedMode =
    mode === MEMORY_MODES.OPERATIONS || mode === MEMORY_MODES.TRAPS;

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
              onClick={() => {
                setIsPlaying(false);
                dispatch({ type: 'SET_MODE', mode: MEMORY_MODES.OPERATIONS });
              }}
              aria-pressed={isGuidedMode}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium lab-transition lab-focus flex items-center justify-center gap-2 ${
                isGuidedMode
                  ? 'bg-lab-elevated border border-blue-500/40 text-zinc-100 shadow-lab-highlight'
                  : 'border border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]'
              }`}
            >
              <Layers
                className={`w-3.5 h-3.5 shrink-0 ${
                  isGuidedMode ? 'text-blue-400' : 'text-zinc-500'
                }`}
                aria-hidden="true"
              />
              <span>Casos de Examen Real</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                dispatch({ type: 'SET_MODE', mode: MEMORY_MODES.SANDBOX });
              }}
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

        {isGuidedMode && (
          <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-white/[0.08]">
            {MEMORY_SCENARIOS.map((s) => {
              const isSelected = selectedScenarioId === s.id;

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

            <MemoryTelemetryBar telemetry={guidedTelemetry} />

            <MemoryDiagram
              stack={currentStep.stack}
              heap={currentStep.heap}
              inspectorFocus={inspectorFocus}
            />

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
