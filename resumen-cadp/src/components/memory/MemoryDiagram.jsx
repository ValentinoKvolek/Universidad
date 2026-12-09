import React, { useId } from 'react';
import { parseByteSize } from './memoryState.js';

const ROW_HEIGHT = 80;
const ROW_GAP = 10;
const LIST_PADDING_Y = 12;
const SVG_WIDTH = 120;

const SLOT_STYLES = {
  valid: {
    card: 'bg-emerald-500/10 border-emerald-500/40 text-emerald-100',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    addr: 'bg-lab-inset border-emerald-500/35 text-emerald-300'
  },
  leak: {
    card: 'bg-amber-500/10 border-amber-500/45 text-amber-100',
    badge: 'bg-amber-500/20 text-amber-300 border-amber-500/45',
    addr: 'bg-lab-inset border-amber-500/35 text-amber-300'
  },
  dangling: {
    card: 'bg-red-500/15 border-red-500/50 text-red-100',
    badge: 'bg-red-500/20 text-red-300 border-red-500/50',
    addr: 'bg-lab-inset border-red-500/40 text-red-300'
  },
  error: {
    card: 'bg-red-500/15 border-red-500/60 text-red-100',
    badge: 'bg-red-500/25 text-red-200 border-red-500/60',
    addr: 'bg-lab-inset border-red-500/50 text-red-300'
  },
  neutral: {
    card: 'bg-lab-elevated border-white/[0.08] text-zinc-200',
    badge: 'bg-lab-inset text-zinc-400 border-white/[0.08]',
    addr: 'bg-lab-inset border-white/[0.08] text-zinc-400'
  }
};

function extractHexAddress(rawValue) {
  return String(rawValue || '').match(/^0x[0-9a-f]+/i)?.[0] || null;
}

function classifyGuidedStackItem(item, heap) {
  if (item.error) {
    return { variant: 'error', statusLabel: 'RTE 204' };
  }
  if (item.dangling) {
    return { variant: 'dangling', statusLabel: 'COLGANTE · RTE 204' };
  }
  if (item.leak) {
    return { variant: 'leak', statusLabel: 'FUGA' };
  }
  const rawHex = extractHexAddress(item.val);
  if (rawHex) {
    const activeTarget = heap.some(
      (h) =>
        h.address.toUpperCase() === rawHex.toUpperCase() &&
        h.status === 'ACTIVO'
    );
    if (activeTarget || item.valid) {
      return { variant: 'valid', statusLabel: 'VÁLIDO' };
    }
    return { variant: 'dangling', statusLabel: 'COLGANTE · RTE 204' };
  }
  if (item.val === 'nil') {
    return { variant: 'neutral', statusLabel: 'NIL' };
  }
  return { variant: 'neutral', statusLabel: 'INDEF' };
}

function classifySandboxStackItem(address, heap) {
  if (!address || address === 'nil') {
    return { variant: 'neutral', statusLabel: 'NIL' };
  }
  const activeTarget = heap.some(
    (h) => h.address === address && h.status === 'ACTIVO'
  );
  if (activeTarget) {
    return { variant: 'valid', statusLabel: 'VÁLIDO' };
  }
  return { variant: 'dangling', statusLabel: 'COLGANTE · RTE 204' };
}

function normalizeStackItems(stack, heap) {
  if (Array.isArray(stack)) {
    return stack.map((item) => {
      const val = item?.val ?? item?.value ?? 'nil';
      const { variant, statusLabel } = classifyGuidedStackItem(
        { ...item, val },
        heap
      );
      return {
        name: item?.name || 'ptr',
        typeLabel: item?.type || '^nodo (4 B)',
        value: val,
        targetAddress: extractHexAddress(val),
        variant,
        statusLabel
      };
    });
  }

  if (stack && typeof stack === 'object') {
    return Object.entries(stack).map(([varName, addr]) => {
      const val = addr ?? 'nil';
      const { variant, statusLabel } = classifySandboxStackItem(val, heap);
      return {
        name: varName,
        typeLabel: '^nodo (4 B)',
        value: val,
        targetAddress: extractHexAddress(val),
        variant,
        statusLabel
      };
    });
  }

  return [];
}

function getHeapBlockStyles(status) {
  if (status === 'LEAK') {
    return {
      card: 'bg-amber-500/10 border-amber-500/45 text-amber-100',
      badge: 'bg-amber-500/20 text-amber-300 border-amber-500/45',
      label: 'FUGA · HUÉRFANO'
    };
  }
  if (status === 'LIBERADO') {
    return {
      card: 'bg-red-500/15 border-red-500/50 text-red-100',
      badge: 'bg-red-500/20 text-red-300 border-red-500/50',
      label: 'LIBERADO'
    };
  }
  return {
    card: 'bg-emerald-500/10 border-emerald-500/40 text-emerald-100',
    badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    label: 'ACTIVO'
  };
}

function getRowCenterY(rowIndex) {
  return LIST_PADDING_Y + rowIndex * (ROW_HEIGHT + ROW_GAP) + ROW_HEIGHT / 2;
}

function buildPointerConnections(stackItems, heapItems) {
  const arrows = [];
  const incomingCountByHeapIndex = new Array(heapItems.length).fill(0);

  stackItems.forEach((slot, stackIdx) => {
    if (!slot.targetAddress) return;
    const targetUpper = slot.targetAddress.toUpperCase();
    const heapIdx = heapItems.findIndex(
      (h) => String(h?.address || '').toUpperCase() === targetUpper
    );

    const y1 = getRowCenterY(stackIdx);

    if (heapIdx !== -1) {
      incomingCountByHeapIndex[heapIdx] += 1;
      const targetBlock = heapItems[heapIdx];
      const isDangling =
        slot.variant === 'dangling' ||
        slot.variant === 'error' ||
        targetBlock.status === 'LIBERADO';
      const y2 = getRowCenterY(heapIdx);
      const x1 = 4;
      const x2 = SVG_WIDTH - 8;
      const cx1 = 52;
      const cx2 = 68;
      arrows.push({
        id: `arrow-${stackIdx}-${heapIdx}`,
        d: `M ${x1} ${y1} C ${cx1} ${y1}, ${cx2} ${y2}, ${x2} ${y2}`,
        x1,
        y1,
        x2,
        y2,
        tone: isDangling ? 'dangling' : 'active',
        danglingStub: false
      });
    } else if (slot.variant === 'dangling' || slot.variant === 'error') {
      const x1 = 4;
      const x2 = SVG_WIDTH - 18;
      const cx1 = 46;
      const cx2 = 62;
      arrows.push({
        id: `arrow-stub-${stackIdx}`,
        d: `M ${x1} ${y1} C ${cx1} ${y1}, ${cx2} ${y1}, ${x2} ${y1}`,
        x1,
        y1,
        x2,
        y2: y1,
        tone: 'dangling',
        danglingStub: true
      });
    }
  });

  return { arrows, incomingCountByHeapIndex };
}

/**
 * Arena visual determinista Stack -> Canal SVG -> Heap compatible con SSR.
 */
export default function MemoryDiagram({
  stack = [],
  heap = [],
  inspectorFocus = 'ambos',
  stackTitle = 'STACK · MEMORIA ESTÁTICA',
  heapTitle = 'HEAP · MEMORIA DINÁMICA',
  stackFooter = 'Punteros de 4 B estáticos · Tiempo de compilación',
  heapFooter = 'Alocado con new() · Liberado con dispose()',
  stackMetricsText,
  heapMetricsText
} = {}) {
  const uid = useId().replace(/:/g, '');
  const emeraldMarkerId = `${uid}-arrow-emerald`;
  const redMarkerId = `${uid}-arrow-red`;

  const safeHeap = Array.isArray(heap) ? heap : [];
  const normalizedStack = normalizeStackItems(stack, safeHeap);

  const { arrows, incomingCountByHeapIndex } = buildPointerConnections(
    normalizedStack,
    safeHeap
  );

  const stackBytes = normalizedStack.length * 4;
  const heapActiveCount = safeHeap.filter(
    (h) => h.status !== 'LIBERADO'
  ).length;
  const heapLeakCount = safeHeap.filter((h) => h.status === 'LEAK').length;
  const heapBytes = safeHeap.reduce(
    (sum, h) => sum + parseByteSize(h.size),
    0
  );

  const resolvedStackMetrics =
    stackMetricsText || `${normalizedStack.length} vars · ${stackBytes} B`;
  const resolvedHeapMetrics =
    heapMetricsText || `${heapActiveCount} blq · ${heapBytes} B`;

  const rowCount = Math.max(normalizedStack.length, safeHeap.length, 1);
  const svgHeight =
    LIST_PADDING_Y * 2 +
    rowCount * ROW_HEIGHT +
    Math.max(0, rowCount - 1) * ROW_GAP;

  const stackFocusClass =
    inspectorFocus === 'p^' ? 'opacity-75' : 'opacity-100';
  const heapFocusClass =
    inspectorFocus === 'p' ? 'opacity-75' : 'opacity-100';

  return (
    <section
      className="lab-panel overflow-hidden"
      aria-label="Diagrama de memoria Stack hacia Heap"
    >
      <div className="bg-lab-elevated px-3.5 py-2 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-zinc-400">
        <span className="uppercase tracking-wider font-semibold text-zinc-200">
          Mapa Stack → Heap
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span
              className="w-2 h-2 rounded-full bg-emerald-400"
              aria-hidden="true"
            />
            Puntero activo
          </span>
          <span className="flex items-center gap-1.5">
            <span
              className="w-2 h-2 rounded-full bg-red-400"
              aria-hidden="true"
            />
            Colgante / RTE 204
          </span>
          <span className="flex items-center gap-1.5">
            <span
              className="w-2 h-2 rounded-full bg-amber-400"
              aria-hidden="true"
            />
            Fuga (Leak)
          </span>
        </div>
      </div>

      <div className="overflow-x-auto bg-lab-inset lab-dot-grid">
        <div className="min-w-[640px]">
          {/* Column Headers */}
          <div className="grid grid-cols-[minmax(220px,1fr)_120px_minmax(220px,1fr)] border-b border-white/[0.08] bg-lab-elevated">
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0 bg-blue-400"
                  aria-hidden="true"
                />
                <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-zinc-200 truncate">
                  {stackTitle}
                </span>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-zinc-400 bg-lab-inset border border-white/[0.08] rounded px-2 py-0.5 shrink-0">
                {resolvedStackMetrics}
              </span>
            </div>

            <div className="px-2 py-2.5 flex items-center justify-center border-x border-white/[0.08]">
              <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                Punteros
              </span>
            </div>

            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0 bg-emerald-400"
                  aria-hidden="true"
                />
                <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-zinc-200 truncate">
                  {heapTitle}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {heapLeakCount > 0 && (
                  <span className="text-[10px] font-mono tabular-nums font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/45">
                    {heapLeakCount} {heapLeakCount === 1 ? 'fuga' : 'fugas'}
                  </span>
                )}
                <span className="text-[11px] font-mono tabular-nums text-zinc-400 bg-lab-inset border border-white/[0.08] rounded px-2 py-0.5">
                  {resolvedHeapMetrics}
                </span>
              </div>
            </div>
          </div>

          {/* Arena Body: Stack | SVG Canal | Heap */}
          <div className="grid grid-cols-[minmax(220px,1fr)_120px_minmax(220px,1fr)] items-start">
            {/* STACK Column */}
            <div
              className={`px-3 py-3 flex flex-col gap-2.5 lab-transition ${stackFocusClass}`}
            >
              {normalizedStack.map((slot, idx) => {
                const styles = SLOT_STYLES[slot.variant] || SLOT_STYLES.neutral;
                return (
                  <div
                    key={`${slot.name}-${idx}`}
                    style={{ height: `${ROW_HEIGHT}px` }}
                    className={`px-2.5 py-2 rounded-lg border lab-transition flex items-center justify-between gap-2 font-mono text-xs ${styles.card}`}
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-zinc-100 block truncate">
                        {slot.name}
                      </span>
                      <span className="text-[11px] text-zinc-400 block tabular-nums truncate">
                        {slot.typeLabel}
                      </span>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded border text-[11px] tabular-nums ${styles.addr}`}
                      >
                        {slot.value}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold tracking-wide ${styles.badge}`}
                      >
                        {slot.statusLabel}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Central SVG Channel */}
            <div className="w-[120px] shrink-0 border-x border-white/[0.06]">
              <svg
                width={SVG_WIDTH}
                height={svgHeight}
                viewBox={`0 0 ${SVG_WIDTH} ${svgHeight}`}
                className="block w-[120px]"
                role="img"
                aria-label="Flechas de punteros desde el Stack hacia el Heap"
              >
                <defs>
                  <marker
                    id={emeraldMarkerId}
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#10b981" />
                  </marker>
                  <marker
                    id={redMarkerId}
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#ef4444" />
                  </marker>
                </defs>

                {arrows.map((arrow) => {
                  const isDangling = arrow.tone === 'dangling';
                  return (
                    <g key={arrow.id}>
                      <circle
                        cx={arrow.x1}
                        cy={arrow.y1}
                        r={3}
                        fill={isDangling ? '#ef4444' : '#10b981'}
                      />
                      <path
                        d={arrow.d}
                        fill="none"
                        stroke={isDangling ? '#ef4444' : '#10b981'}
                        strokeWidth={2}
                        strokeDasharray={isDangling ? '5 4' : undefined}
                        markerEnd={`url(#${
                          isDangling ? redMarkerId : emeraldMarkerId
                        })`}
                      />
                      {arrow.danglingStub && (
                        <g
                          stroke="#ef4444"
                          strokeWidth={1.75}
                          strokeLinecap="round"
                        >
                          <line
                            x1={arrow.x2 + 4}
                            y1={arrow.y2 - 4}
                            x2={arrow.x2 + 12}
                            y2={arrow.y2 + 4}
                          />
                          <line
                            x1={arrow.x2 + 12}
                            y1={arrow.y2 - 4}
                            x2={arrow.x2 + 4}
                            y2={arrow.y2 + 4}
                          />
                        </g>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* HEAP Column */}
            <div
              className={`px-3 py-3 flex flex-col gap-2.5 lab-transition ${heapFocusClass}`}
            >
              {safeHeap.length === 0 ? (
                <div
                  style={{ height: `${ROW_HEIGHT}px` }}
                  className="flex items-center justify-center text-xs font-mono text-zinc-500 border border-dashed border-white/[0.08] rounded-lg px-3 text-center"
                >
                  Heap vacío · 0 bloques alocados
                </div>
              ) : (
                safeHeap.map((h, idx) => {
                  const styles = getHeapBlockStyles(h.status);
                  const isOrphanLeak =
                    h.status === 'LEAK' && incomingCountByHeapIndex[idx] === 0;
                  return (
                    <div
                      key={`${h.address}-${idx}`}
                      style={{ height: `${ROW_HEIGHT}px` }}
                      className={`px-3 py-2 rounded-lg border lab-transition text-xs font-mono flex flex-col justify-between ${styles.card}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold text-zinc-100 tabular-nums">
                            {h.address}
                          </span>
                          <span className="text-[11px] text-zinc-400 tabular-nums">
                            {h.size}
                          </span>
                        </div>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded border font-semibold tracking-wide shrink-0 ${styles.badge}`}
                        >
                          {styles.label}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <span className="text-[11px] text-zinc-300 font-sans truncate">
                          {h.content}
                        </span>
                        {isOrphanLeak && (
                          <span className="text-[10px] font-mono font-semibold text-amber-300 bg-amber-500/15 border border-amber-500/45 rounded px-1.5 py-0.5 shrink-0">
                            Sin puntero (Fuga)
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Footers */}
          <div className="grid grid-cols-[minmax(220px,1fr)_120px_minmax(220px,1fr)] border-t border-white/[0.08] bg-lab-surface text-[11px] font-mono tabular-nums text-zinc-500">
            <div className="px-3.5 py-2 truncate">{stackFooter}</div>
            <div className="border-x border-white/[0.08]" aria-hidden="true" />
            <div className="px-3.5 py-2 truncate">{heapFooter}</div>
          </div>
        </div>
      </div>
    </section>
  );
}
