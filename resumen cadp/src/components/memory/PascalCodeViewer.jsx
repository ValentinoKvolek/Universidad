import React, { useEffect, useState } from 'react';
import {
  Code2,
  FileCode2,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw
} from 'lucide-react';

/**
 * Visor de código Pascal estilo IDE con resaltado de línea activa y controles de reproducción.
 */
export default function PascalCodeViewer({
  scenario,
  code,
  fileName,
  title = 'Código de Examen',
  activeLine,
  hasError = false,
  stepIndex = 0,
  totalSteps,
  isPlaying,
  onTogglePlay,
  onStopPlay,
  onPrevStep,
  onNextStep,
  onResetStep,
  playIntervalMs = 1500
} = {}) {
  const isControlledPlay = typeof isPlaying === 'boolean';
  const [internalPlaying, setInternalPlaying] = useState(false);
  const effectiveIsPlaying = isControlledPlay ? isPlaying : internalPlaying;

  const resolvedCode = code ?? scenario?.code ?? '';
  const resolvedFileName = fileName ?? scenario?.fileName ?? 'codigo.pas';
  const resolvedTotalSteps = Math.max(
    1,
    totalSteps ?? scenario?.steps?.length ?? 1
  );
  const clampedStepIndex = Math.max(
    0,
    Math.min(resolvedTotalSteps - 1, stepIndex)
  );
  const displayStep = clampedStepIndex + 1;
  const codeLines = resolvedCode.split('\n');

  useEffect(() => {
    if (!effectiveIsPlaying) return undefined;

    if (clampedStepIndex >= resolvedTotalSteps - 1) {
      if (isControlledPlay) {
        if (onStopPlay) {
          onStopPlay();
        } else if (onTogglePlay) {
          onTogglePlay();
        }
      } else {
        setInternalPlaying(false);
      }
      return undefined;
    }

    const timerId = setTimeout(() => {
      if (onNextStep) {
        onNextStep();
      }
    }, playIntervalMs);

    return () => clearTimeout(timerId);
  }, [
    effectiveIsPlaying,
    clampedStepIndex,
    resolvedTotalSteps,
    isControlledPlay,
    onStopPlay,
    onTogglePlay,
    onNextStep,
    playIntervalMs
  ]);

  const handleTogglePlay = () => {
    if (!effectiveIsPlaying && clampedStepIndex >= resolvedTotalSteps - 1) {
      onResetStep?.();
    }
    if (onTogglePlay) {
      onTogglePlay();
    }
    if (!isControlledPlay) {
      setInternalPlaying((prev) => !prev);
    }
  };

  const handlePrev = () => {
    if (effectiveIsPlaying) {
      if (onStopPlay) onStopPlay();
      if (!isControlledPlay) setInternalPlaying(false);
    }
    onPrevStep?.();
  };

  const handleNext = () => {
    if (effectiveIsPlaying) {
      if (onStopPlay) onStopPlay();
      if (!isControlledPlay) setInternalPlaying(false);
    }
    onNextStep?.();
  };

  const handleReset = () => {
    if (effectiveIsPlaying) {
      if (onStopPlay) onStopPlay();
      if (!isControlledPlay) setInternalPlaying(false);
    }
    onResetStep?.();
  };

  return (
    <section
      className="lab-panel overflow-hidden flex flex-col"
      aria-label={`Visor Pascal ${resolvedFileName}`}
    >
      {/* IDE Header */}
      <header className="bg-lab-elevated border-b border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0 flex flex-col gap-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <FileCode2
              className="w-3.5 h-3.5 text-blue-400 shrink-0"
              aria-hidden="true"
            />
            <span className="font-mono text-xs font-medium text-zinc-100 truncate">
              {resolvedFileName}
            </span>
          </div>
          <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider flex items-center gap-1">
            <Code2 className="w-3 h-3 text-zinc-500 shrink-0" aria-hidden="true" />
            <span>{title}</span>
          </span>
        </div>

        <span className="text-[10px] font-mono tabular-nums text-zinc-400 bg-lab-inset border border-white/[0.08] rounded px-2 py-0.5 shrink-0">
          {codeLines.length} {codeLines.length === 1 ? 'línea' : 'líneas'}
        </span>
      </header>

      {/* Code Lines */}
      <div className="bg-lab-inset border-b border-white/[0.08] overflow-x-auto py-2.5">
        <div className="font-mono text-xs leading-relaxed min-w-max">
          {codeLines.map((line, idx) => {
            const lineNum = idx + 1;
            const isActive = Number(activeLine) === lineNum;
            const rowHighlightClass = isActive
              ? hasError
                ? 'bg-red-500/15 border-l-2 border-red-500 text-red-100 font-medium'
                : 'bg-blue-500/15 border-l-2 border-blue-500 text-zinc-100 font-medium'
              : 'border-l-2 border-transparent text-zinc-300 hover:bg-white/[0.03]';
            const gutterClass = isActive
              ? hasError
                ? 'text-red-400 font-semibold'
                : 'text-blue-400 font-semibold'
              : 'text-zinc-500';

            return (
              <div
                key={lineNum}
                data-line={lineNum}
                data-active-line={isActive ? 'true' : undefined}
                className={`flex items-start px-2.5 py-0.5 lab-transition ${rowHighlightClass}`}
              >
                <span
                  className={`w-7 shrink-0 text-right pr-3 select-none tabular-nums border-r border-white/[0.06] ${gutterClass}`}
                >
                  {lineNum}
                </span>
                <span className="pl-3 whitespace-pre">{line || ' '}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Debugger Playback Controls */}
      <div className="bg-lab-elevated px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={
              effectiveIsPlaying
                ? 'Pausar reproducción'
                : 'Reproducir paso a paso'
            }
            className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white border border-blue-500/50 rounded-md lab-transition lab-focus flex items-center gap-1.5"
          >
            {effectiveIsPlaying ? (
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
            disabled={clampedStepIndex <= 0}
            onClick={handlePrev}
            aria-label="Paso anterior"
            title="Anterior"
            className="px-2.5 py-1.5 text-xs font-medium bg-lab-surface hover:bg-lab-inset disabled:opacity-40 text-zinc-200 border border-white/[0.08] hover:border-white/[0.15] rounded-md lab-transition lab-focus flex items-center gap-1"
          >
            <SkipBack className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
            <span>Anterior</span>
          </button>

          <button
            type="button"
            disabled={clampedStepIndex >= resolvedTotalSteps - 1}
            onClick={handleNext}
            aria-label="Paso siguiente"
            title="Siguiente"
            className="px-2.5 py-1.5 text-xs font-medium bg-lab-surface hover:bg-lab-inset disabled:opacity-40 text-zinc-200 border border-white/[0.08] hover:border-white/[0.15] rounded-md lab-transition lab-focus flex items-center gap-1"
          >
            <span>Siguiente</span>
            <SkipForward
              className="w-3.5 h-3.5 text-zinc-400"
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={handleReset}
            aria-label="Reiniciar pasos"
            title="Reiniciar"
            className="px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:text-zinc-100 bg-lab-surface hover:bg-lab-inset border border-white/[0.08] hover:border-white/[0.15] rounded-md lab-transition lab-focus flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
            <span>Reiniciar</span>
          </button>
        </div>

        <span className="px-2.5 py-1 bg-lab-inset border border-white/[0.08] rounded-md text-xs font-mono tabular-nums font-medium text-zinc-200 ml-auto">
          Paso {displayStep} de {resolvedTotalSteps}
        </span>
      </div>
    </section>
  );
}
