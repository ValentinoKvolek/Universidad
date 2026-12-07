import React, { useId, useState } from 'react';
import {
  AlertOctagon,
  Cpu,
  HardDrive,
  Layers
} from 'lucide-react';
import { GOLD_RULES } from '../../data/memoryData.js';

const VALID_FOCUSES = new Set(['p', 'p^', 'ambos']);

const MEMORY_COMPARISON_COLUMNS = [
  {
    id: 'stack',
    title: 'Stack · Memoria Estática',
    badge: '4 B por puntero',
    dotClass: 'bg-blue-400',
    accentClass: 'text-blue-300',
    borderAccentClass: 'border-blue-500/30',
    points: [
      {
        label: 'Qué guarda:',
        detail:
          'Variables declaradas en var: simples, registros, vectores y la propia variable puntero (4 B en Stack).'
      },
      {
        label: 'Cuándo se reserva:',
        detail:
          'En tiempo de compilación o al entrar al módulo/programa, con tamaño fijo conocido de antemano.'
      },
      {
        label: 'Cómo se libera:',
        detail:
          'Liberación automática al finalizar el módulo o programa (orden LIFO), sin llamar a dispose().'
      }
    ],
    snippet: 'var p: ^integer; { reserva 4 B en Stack }'
  },
  {
    id: 'heap',
    title: 'Heap · Memoria Dinámica',
    badge: '4 B / 264 B con new(p)',
    dotClass: 'bg-emerald-400',
    accentClass: 'text-emerald-300',
    borderAccentClass: 'border-emerald-500/30',
    points: [
      {
        label: 'Qué guarda:',
        detail:
          'Bloques dinámicos sin nombre propio del programa, creados en tiempo de ejecución únicamente con new(p).'
      },
      {
        label: 'Cuándo se reserva:',
        detail:
          'Solo cuando se ejecuta new(p), asignando una dirección libre (ej. 0x100) y guardándola en p.'
      },
      {
        label: 'Cómo se libera:',
        detail:
          'Nunca se liberan solos al salir del módulo; solo se liberan explícitamente invocando dispose(p).'
      }
    ],
    snippet: 'new(p); { reserva bloque en Heap } · dispose(p); { lo libera }'
  }
];

const INSPECTOR_FOCUS_OPTIONS = [
  { id: 'p', label: 'p (el puntero en Stack)' },
  { id: 'p^', label: 'p^ (el dato en Heap)' },
  { id: 'ambos', label: 'ambos' }
];

const OPERATION_EXPLANATIONS = [
  {
    id: 'p',
    syntax: 'p := ...',
    target: 'Modifica la celda en Stack (4 B)',
    example: 'Ej: p := q  o  p := nil',
    description:
      'Cambia la dirección guardada dentro de p y redirige (o corta) la flecha hacia otro bloque, sin alterar el dato almacenado en el Heap.',
    activeCardClass: 'border-blue-500/50 bg-blue-500/10',
    syntaxClass: 'text-blue-300'
  },
  {
    id: 'p^',
    syntax: 'p^ := ...',
    target: 'Modifica el contenido en Heap (dato: 42)',
    example: 'Ej: p^ := 99',
    description:
      'Sigue la flecha desde 0x100 hasta el bloque dinámico y escribe un nuevo valor en su contenido, manteniendo intacta la dirección en p.',
    activeCardClass: 'border-emerald-500/50 bg-emerald-500/10',
    syntaxClass: 'text-emerald-300'
  }
];

function ComparisonColumn({ column }) {
  return (
    <section
      className="lab-panel p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0"
      aria-label={column.title}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${column.dotClass}`}
              aria-hidden="true"
            />
            <h3 className="font-display text-base font-semibold text-zinc-100 tracking-tight truncate">
              {column.title}
            </h3>
          </div>
          <span
            className={`text-[11px] font-mono tabular-nums px-2 py-0.5 rounded bg-lab-inset border ${column.borderAccentClass} ${column.accentClass} shrink-0`}
          >
            {column.badge}
          </span>
        </div>

        <ul className="space-y-2.5 text-xs sm:text-sm text-zinc-300 leading-relaxed">
          {column.points.map((point) => (
            <li key={point.label} className="flex items-start gap-2">
              <span
                className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${column.dotClass}`}
                aria-hidden="true"
              />
              <span>
                <strong className="text-zinc-100 font-medium">
                  {point.label}
                </strong>{' '}
                {point.detail}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="lab-inset px-3 py-2 font-mono text-xs tabular-nums text-zinc-300 overflow-x-auto whitespace-nowrap">
        {column.snippet}
      </div>
    </section>
  );
}

/**
 * Vista pedagógica de Nivel 1: Stack vs Heap, mini-inspector p vs p^ y 3 reglas de oro.
 */
export default function FundamentosView({
  inspectorFocus,
  onSelectFocus,
  onContinue
} = {}) {
  const uid = useId().replace(/:/g, '');
  const arrowMarkerId = `${uid}-fundamentos-arrow`;
  const [internalFocus, setInternalFocus] = useState('ambos');

  const isControlled = VALID_FOCUSES.has(inspectorFocus);
  const activeFocus = isControlled ? inspectorFocus : internalFocus;

  const isPointerFocused = activeFocus === 'p' || activeFocus === 'ambos';
  const isDataFocused = activeFocus === 'p^' || activeFocus === 'ambos';

  function handleSelectFocus(nextFocus) {
    if (!isControlled) {
      setInternalFocus(nextFocus);
    }
    if (typeof onSelectFocus === 'function') {
      onSelectFocus(nextFocus);
    }
  }

  return (
    <div className="space-y-5">
      {/* 1. Comparativa visual directa de 2 columnas */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        {MEMORY_COMPARISON_COLUMNS.map((column) => (
          <ComparisonColumn key={column.id} column={column} />
        ))}
      </div>

      {/* 2. Mini-inspector interactivo p vs p^ */}
      <section
        className="lab-panel p-4 sm:p-5 space-y-4"
        aria-label="Mini-inspector interactivo p vs p^"
        data-inspector-focus={activeFocus}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 border-b border-white/[0.08]">
          <div className="min-w-0">
            <h3 className="font-display text-base font-semibold text-zinc-100 tracking-tight flex items-center gap-2">
              <Layers
                className="w-4 h-4 text-blue-400 shrink-0"
                aria-hidden="true"
              />
              <span>Mini-inspector: p vs p^</span>
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Seleccioná qué parte querés inspeccionar para distinguir entre la
              variable puntero (<span className="font-mono text-blue-300">p</span>
              ) y el bloque al que apunta (
              <span className="font-mono text-emerald-300">p^</span>).
            </p>
          </div>

          <div
            role="group"
            aria-label="Foco del mini-inspector p vs p^"
            className="flex flex-wrap gap-2 shrink-0"
          >
            {INSPECTOR_FOCUS_OPTIONS.map((option) => {
              const selected = activeFocus === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleSelectFocus(option.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium border lab-transition lab-focus ${
                    selected
                      ? 'bg-lab-elevated border-blue-500/50 text-zinc-100 shadow-lab-highlight'
                      : 'bg-lab-inset border-white/[0.08] text-zinc-400 hover:text-zinc-200 hover:border-white/[0.15]'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Diagrama SVG limpio Stack (0x100, 4 B) -> Heap (dato: 42, 4 B) */}
        <div className="lab-inset lab-dot-grid overflow-x-auto p-4">
          <div className="min-w-[540px] grid grid-cols-[minmax(180px,1fr)_120px_minmax(200px,1fr)] items-center">
            {/* Celda p en Stack */}
            <div
              className={`rounded-lg border p-3 lab-transition ${
                isPointerFocused
                  ? 'bg-blue-500/15 border-blue-500/50 text-zinc-100 opacity-100'
                  : 'bg-lab-surface border-white/[0.08] text-zinc-400 opacity-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-blue-300 flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Stack · Variable p
                </span>
                <span className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-lab-inset border border-white/[0.08] text-zinc-300">
                  4 B
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 font-mono text-xs">
                <span className="text-zinc-200 font-semibold">p (^integer)</span>
                <span className="px-2 py-0.5 rounded bg-lab-inset border border-blue-500/40 text-blue-300 tabular-nums font-semibold">
                  0x100
                </span>
              </div>
            </div>

            {/* Canal SVG con flecha */}
            <div className="flex items-center justify-center">
              <svg
                width={120}
                height={72}
                viewBox="0 0 120 72"
                className={`block w-[120px] lab-transition ${
                  isPointerFocused ? 'opacity-100' : 'opacity-45'
                }`}
                role="img"
                aria-label="Flecha del puntero p en Stack (0x100) hacia dato: 42 en Heap"
              >
                <defs>
                  <marker
                    id={arrowMarkerId}
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path
                      d="M 0 1 L 10 5 L 0 9 z"
                      fill={isPointerFocused ? '#3b82f6' : '#10b981'}
                    />
                  </marker>
                </defs>
                <circle
                  cx={8}
                  cy={36}
                  r={3.5}
                  fill={isPointerFocused ? '#3b82f6' : '#10b981'}
                />
                <path
                  d="M 8 36 C 46 36, 70 36, 110 36"
                  fill="none"
                  stroke={isPointerFocused ? '#3b82f6' : '#10b981'}
                  strokeWidth={2.25}
                  markerEnd={`url(#${arrowMarkerId})`}
                />
              </svg>
            </div>

            {/* Bloque 0x100 en Heap */}
            <div
              className={`rounded-lg border p-3 lab-transition ${
                isDataFocused
                  ? 'bg-emerald-500/15 border-emerald-500/50 text-zinc-100 opacity-100'
                  : 'bg-lab-surface border-white/[0.08] text-zinc-400 opacity-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                  <HardDrive
                    className="w-3.5 h-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  Heap · Bloque 0x100
                </span>
                <span className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-lab-inset border border-white/[0.08] text-zinc-300">
                  4 B
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 font-mono text-xs">
                <span className="text-zinc-400 tabular-nums">0x100</span>
                <span className="px-2 py-0.5 rounded bg-lab-inset border border-emerald-500/40 text-emerald-300 tabular-nums font-semibold">
                  dato: 42
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Texto explicativo diferenciado entre p := ... y p^ := ... */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {OPERATION_EXPLANATIONS.map((op) => {
            const isActive = activeFocus === 'ambos' || activeFocus === op.id;
            return (
              <div
                key={op.id}
                className={`rounded-lg border p-3.5 space-y-1.5 lab-transition ${
                  isActive
                    ? op.activeCardClass
                    : 'bg-lab-inset border-white/[0.08] opacity-65'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-mono text-xs font-semibold ${op.syntaxClass}`}
                  >
                    {op.syntax}
                  </span>
                  <span className="text-[11px] font-mono text-zinc-400">
                    {op.example}
                  </span>
                </div>
                <div className="text-xs font-semibold text-zinc-100">
                  {op.target}
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  {op.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Las 3 Reglas de Oro de Cátedra */}
      <section
        className="lab-panel p-4 sm:p-5 border-red-500/30 bg-red-500/[0.04] space-y-3"
        aria-label="Las 3 Reglas de Oro de Cátedra"
      >
        <div className="flex items-center gap-2 text-red-300">
          <AlertOctagon className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
          <h3 className="font-display text-sm sm:text-base font-semibold tracking-tight text-red-200">
            Las 3 Reglas de Oro de Cátedra
          </h3>
        </div>
        <ul className="space-y-2.5 text-xs sm:text-sm text-zinc-300">
          {GOLD_RULES.map((rule) => (
            <li
              key={rule.id}
              data-gold-rule={rule.id}
              className="lab-inset px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-3"
            >
              <span className="font-mono text-xs font-semibold text-amber-300 shrink-0">
                {rule.keyword}
              </span>
              <div className="min-w-0">
                <span className="font-medium text-zinc-100 block">
                  {rule.title}
                </span>
                <span className="text-xs text-zinc-400 leading-relaxed block mt-0.5">
                  {rule.summary}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* 4. CTA de progresión hacia Nivel 2 (Operaciones) */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => {
            if (typeof onContinue === 'function') {
              onContinue();
            }
          }}
          className="px-4 py-2.5 rounded-lg text-xs sm:text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white border border-blue-400/40 shadow-lab-highlight flex items-center gap-2 lab-transition lab-focus"
        >
          <span>Continuar a Operaciones Paso a Paso →</span>
        </button>
      </div>
    </div>
  );
}
