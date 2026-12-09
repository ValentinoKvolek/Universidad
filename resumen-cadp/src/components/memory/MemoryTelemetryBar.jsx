import React from 'react';

/**
 * Barra compacta de telemetría de memoria (Stack, Heap activo, Fuga y Total).
 */
export default function MemoryTelemetryBar({
  telemetry,
  staticBytes,
  dynamicActiveBytes,
  leakedBytes,
  totalBytes
} = {}) {
  const resolvedStatic = staticBytes ?? telemetry?.staticBytes ?? 0;
  const resolvedDynamic =
    dynamicActiveBytes ?? telemetry?.dynamicActiveBytes ?? 0;
  const resolvedLeaked = leakedBytes ?? telemetry?.leakedBytes ?? 0;
  const resolvedTotal =
    totalBytes ??
    telemetry?.totalBytes ??
    resolvedStatic + resolvedDynamic + resolvedLeaked;

  const hasLeak = resolvedLeaked > 0;

  const cards = [
    {
      id: 'static',
      label: 'Estática (Stack)',
      value: `${resolvedStatic} B`,
      dotClass: 'bg-blue-400',
      valueClass: 'text-blue-300',
      cardClass: ''
    },
    {
      id: 'dynamic',
      label: 'Dinámica Activa (Heap)',
      value: `${resolvedDynamic} B`,
      dotClass: 'bg-emerald-400',
      valueClass: 'text-emerald-300',
      cardClass: ''
    },
    {
      id: 'leak',
      label: 'Fugada (Leak)',
      value: `${resolvedLeaked} B`,
      dotClass: hasLeak ? 'bg-amber-400' : 'bg-zinc-500',
      valueClass: hasLeak ? 'text-amber-300' : 'text-zinc-300',
      cardClass: hasLeak
        ? 'border-l-2 border-l-amber-400 bg-amber-500/[0.08]'
        : ''
    },
    {
      id: 'total',
      label: 'Total Ocupada',
      value: `${resolvedTotal} B`,
      dotClass: 'bg-zinc-300',
      valueClass: 'text-zinc-100',
      cardClass: ''
    }
  ];

  return (
    <div
      className="grid grid-cols-2 lg:grid-cols-4 gap-2.5"
      aria-label="Telemetría de memoria"
    >
      {cards.map((card) => (
        <div
          key={card.id}
          className={`lab-elevated border border-white/[0.08] rounded-lg px-3 py-2.5 font-mono tabular-nums min-w-0 ${card.cardClass}`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${card.dotClass}`}
              aria-hidden="true"
            />
            <span className="text-[11px] text-zinc-400 truncate">
              {card.label}
            </span>
          </div>
          <div
            className={`mt-1 text-sm sm:text-base font-semibold tracking-tight ${card.valueClass}`}
          >
            {card.value}
          </div>
        </div>
      ))}
    </div>
  );
}
