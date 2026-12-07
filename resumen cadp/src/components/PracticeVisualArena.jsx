import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  Cpu,
  Play,
  RefreshCw,
  Terminal,
  Trash2
} from 'lucide-react';

const POINTER_STYLES = {
  act: 'bg-blue-500/20 text-blue-300 border-blue-500/60',
  ant: 'bg-amber-500/20 text-amber-300 border-amber-500/60',
  nue: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/60',
  ult: 'bg-red-500/20 text-red-300 border-red-500/60',
  aux: 'bg-red-500/20 text-red-300 border-red-500/60'
};

const VECTOR_INDEX_VARS = [
  { key: 'pri', label: 'pri', style: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/70' },
  { key: 'medio', label: 'medio', style: 'bg-amber-500/20 text-amber-300 border-amber-500/70' },
  { key: 'ult', label: 'ult', style: 'bg-red-500/15 text-red-300 border-red-500/70' },
  { key: 'pos', label: 'pos', style: 'bg-blue-500/20 text-blue-300 border-blue-500/70' },
  { key: 'i', label: 'i', style: 'bg-amber-500/20 text-amber-300 border-amber-500/70' }
];

const VARIABLE_DISPLAY_NAMES = {
  diml: 'dimL',
  dimf: 'dimF',
  cantelim: 'cantElim',
  actualcategoria: 'actualCategoria',
  totalcategoria: 'totalCategoria',
  totalgeneral: 'totalGeneral'
};

function formatVariableName(name) {
  return VARIABLE_DISPLAY_NAMES[name.toLowerCase()] || name;
}

function getVariableValue(variables, targetKey) {
  if (!variables || typeof variables !== 'object') {
    return undefined;
  }
  if (targetKey in variables) {
    return variables[targetKey];
  }
  const lower = targetKey.toLowerCase();
  const matchedKey = Object.keys(variables).find((k) => k.toLowerCase() === lower);
  return matchedKey ? variables[matchedKey] : undefined;
}

const ERROR_TYPE_LABELS = {
  runtime: 'Error de Ejecución',
  infinite_loop: 'Bucle Infinito',
  memory_cycle: 'Ciclo en Memoria',
  memory_leak: 'Fuga de Memoria',
  syntax: 'Error de Sintaxis',
  assertion: 'Validación Fallida',
  structural: 'Error Estructural'
};

function getPointerBadgeStyle(name) {
  return POINTER_STYLES[name.toLowerCase()] || 'bg-lab-elevated text-zinc-200 border-white/[0.15]';
}

function formatNodeValue(node, kind) {
  if (!node || typeof node !== 'object') {
    return '?';
  }
  if (node.dato && typeof node.dato === 'object') {
    if (node.dato.codigo !== undefined && node.dato.precio !== undefined) {
      return `Cat ${node.dato.codigo}: $${node.dato.precio}`;
    }
    if (node.dato.categoria !== undefined && node.dato.monto !== undefined) {
      return `Cat ${node.dato.categoria}: $${node.dato.monto}`;
    }
    const entries = Object.entries(node.dato);
    if (entries.length > 0) {
      return entries.map(([k, v]) => `${k}: ${v}`).join(', ');
    }
  }
  if (node.categoria !== undefined && node.monto !== undefined) {
    return `Cat ${node.categoria}: $${node.monto}`;
  }
  if (kind === 'corte-control' && node.codigo !== undefined && node.precio !== undefined) {
    return `Cat ${node.codigo}: $${node.precio}`;
  }
  if (node.elem !== undefined) {
    return String(node.elem);
  }
  if (node.val !== undefined) {
    return String(node.val);
  }
  if (node.value !== undefined) {
    return String(node.value);
  }
  return '?';
}

function formatScalarValue(val) {
  if (val === undefined) {
    return 'sin inicializar';
  }
  if (val === null) {
    return 'nil';
  }
  if (typeof val === 'boolean') {
    return val ? 'true' : 'false';
  }
  if (typeof val === 'object') {
    return JSON.stringify(val);
  }
  return String(val);
}

function getVariableValueClass(val) {
  if (val === undefined) {
    return 'text-amber-300/80 italic';
  }
  if (val === true) {
    return 'text-emerald-300 font-semibold';
  }
  if (val === false) {
    return 'text-red-300 font-semibold';
  }
  if (val === null) {
    return 'text-zinc-400';
  }
  return 'text-blue-300 font-semibold tabular-nums';
}

function findHeadPointerKey(pointers) {
  const keys = Object.keys(pointers);
  const lKey = keys.find((k) => k.toLowerCase() === 'l');
  if (lKey) {
    return lKey;
  }
  return keys.length > 0 ? keys[0] : 'l';
}

function groupPointersByNode(pointerEntries) {
  const map = new Map();
  for (const [name, target] of pointerEntries) {
    if (typeof target !== 'string') {
      continue;
    }
    if (!map.has(target)) {
      map.set(target, []);
    }
    map.get(target).push(name);
  }
  return map;
}

function PointerBadgesRow({ names }) {
  if (!names || names.length === 0) {
    return null;
  }
  return (
    <div className="flex justify-center gap-1 flex-wrap">
      {names.map((name) => (
        <span
          key={name}
          className={`px-1.5 py-0.5 border text-[11px] font-mono tabular-nums font-bold rounded tracking-tight ${getPointerBadgeStyle(name)}`}
        >
          {name}
        </span>
      ))}
    </div>
  );
}

function renderSigFooter(node, heap) {
  if (!node.sig) {
    return (
      <span className="text-[10px] font-mono tabular-nums text-zinc-400 mt-1.5">
        {node.id} → nil
      </span>
    );
  }
  const target = heap[node.sig];
  const isDanglingSig = typeof node.sig === 'string' && (!target || target.freed);
  if (isDanglingSig) {
    return (
      <span className="text-[10px] font-mono tabular-nums text-red-300 font-semibold mt-1.5">
        {node.id} → {node.sig} (puntero colgante)
      </span>
    );
  }
  return (
    <span className="text-[10px] font-mono tabular-nums text-zinc-400 mt-1.5">
      {node.id} → {node.sig}
    </span>
  );
}

function LinkedListArena({ step, kind }) {
  const pointers = step.pointers || {};
  const heap = step.heap || {};
  const listOrder = Array.isArray(step.listOrder) ? step.listOrder : [];

  const headKey = findHeadPointerKey(pointers);
  const headVal = pointers[headKey];
  const hasExplicitHead = headKey in pointers;

  const allPointerEntries = Object.entries(pointers);
  const otherPointerEntries = allPointerEntries.filter(
    ([name]) => name.toLowerCase() !== headKey.toLowerCase()
  );

  const otherPtrsByNode = groupPointersByNode(otherPointerEntries);
  const allPtrsByNode = groupPointersByNode(allPointerEntries);

  const nilOrUninitPointers = otherPointerEntries.filter(
    ([, val]) => val === null || val === undefined
  );
  const invalidPointers = otherPointerEntries.filter(
    ([, val]) => typeof val === 'string' && !heap[val]
  );

  const lastId = listOrder.length > 0 ? listOrder[listOrder.length - 1] : null;
  const lastSig = lastId && heap[lastId] ? heap[lastId].sig : null;
  const listCycleTarget =
    typeof lastSig === 'string' && listOrder.includes(lastSig) ? lastSig : null;
  const lastSigPointsToFreed =
    typeof lastSig === 'string' && !listCycleTarget && Boolean(heap[lastSig]?.freed);
  const lastSigPointsToMissing =
    typeof lastSig === 'string' && !listCycleTarget && !heap[lastSig];
  const lastSigDangling = lastSigPointsToFreed || lastSigPointsToMissing;

  const hasCycle = Boolean(
    step.hasCycle ||
      listCycleTarget ||
      Object.values(heap).some((node) => node?.isCycle)
  );

  const sigRefsToNode = new Map();
  for (const srcNode of Object.values(heap)) {
    if (!srcNode || typeof srcNode !== 'object' || srcNode.freed) {
      continue;
    }
    if (typeof srcNode.sig === 'string') {
      if (!sigRefsToNode.has(srcNode.sig)) {
        sigRefsToNode.set(srcNode.sig, []);
      }
      sigRefsToNode.get(srcNode.sig).push(`${srcNode.id}^.sig`);
    }
  }

  const listOrderSet = new Set(listOrder);
  const unlinkedHeapNodes = [];
  const orphanNodes = [];
  const danglingFreedNodes = [];

  for (const node of Object.values(heap)) {
    if (!node || typeof node !== 'object' || listOrderSet.has(node.id)) {
      continue;
    }
    const pointingHere = allPtrsByNode.get(node.id) || [];
    const sigRefsHere = sigRefsToNode.get(node.id) || [];
    if (node.freed) {
      if (pointingHere.length > 0 || sigRefsHere.length > 0) {
        danglingFreedNodes.push({ node, ptrs: pointingHere, sigRefs: sigRefsHere });
      }
      continue;
    }
    if (node.isOrphan) {
      orphanNodes.push({ node, ptrs: pointingHere });
    } else {
      unlinkedHeapNodes.push({ node, ptrs: pointingHere });
    }
  }

  const headPointsToFreed = typeof headVal === 'string' && Boolean(heap[headVal]?.freed);
  const headPointsToMissing = typeof headVal === 'string' && !heap[headVal];
  const headDangling = headPointsToFreed || headPointsToMissing;
  const headUninitialized = hasExplicitHead && headVal === undefined;

  return (
    <div className="space-y-4">
      {/* Main Linked List Track */}
      <div className="w-full overflow-x-auto pb-2">
        <div className="w-fit min-w-full m-auto flex items-center justify-center gap-2.5 sm:gap-3 pt-8 pb-3 px-2">
          {/* Head Pointer L */}
          <div className="flex flex-col items-center shrink-0">
            <span className="text-xs font-mono tabular-nums font-bold text-emerald-400 mb-1">
              {headKey.toUpperCase()}
            </span>
            <div
              className={`w-7 h-7 rounded-md border flex items-center justify-center text-xs font-mono tabular-nums ${
                headDangling
                  ? 'bg-red-500/15 border-red-500/80 text-red-300'
                  : headUninitialized
                  ? 'bg-amber-500/15 border-amber-500/70 text-amber-300'
                  : 'bg-emerald-500/15 border-emerald-500/70 text-emerald-300'
              }`}
            >
              ●
            </div>
            <span className="text-[10px] text-zinc-500 font-mono mt-1">puntero</span>
          </div>

          <ArrowRight className="w-4 h-4 text-zinc-500 shrink-0" />

          {listOrder.length === 0 ? (
            headDangling ? (
              <span className="px-2.5 py-1 bg-red-950/50 border border-red-500/70 text-red-300 rounded-md text-xs font-mono tabular-nums font-semibold flex items-center gap-1.5">
                <AlertOctagon className="w-3.5 h-3.5 text-red-400" />
                Puntero colgante ({headVal}
                {headPointsToMissing ? ' inexistente' : ''})
              </span>
            ) : headUninitialized ? (
              <span className="px-2.5 py-1 bg-amber-950/30 border border-amber-500/50 text-amber-300 rounded-md text-xs font-mono">
                sin inicializar
              </span>
            ) : (
              <span className="px-2.5 py-1 bg-lab-elevated border border-white/[0.08] text-zinc-300 rounded-md text-xs font-mono font-bold">
                nil
              </span>
            )
          ) : (
            <>
              {listOrder.map((nodeId, idx) => {
                const node = heap[nodeId] || { id: nodeId };
                const ptrNames = otherPtrsByNode.get(nodeId) || [];
                const isAct = ptrNames.some((p) => p.toLowerCase() === 'act');
                const isAnt = ptrNames.some((p) => p.toLowerCase() === 'ant');
                const isNue = ptrNames.some((p) => p.toLowerCase() === 'nue');
                const isUlt = ptrNames.some((p) => p.toLowerCase() === 'ult');
                const isNodeCycle = Boolean(node.isCycle);

                let cardStyle = 'border-white/[0.12] bg-lab-surface text-zinc-100';
                if (isNodeCycle) {
                  cardStyle = 'border-red-500 bg-red-950/25 text-red-100 ring-1 ring-red-500/40';
                } else if (isNue) {
                  cardStyle =
                    'border-emerald-400/80 bg-emerald-950/20 text-emerald-100 ring-1 ring-emerald-500/30';
                } else if (isAct) {
                  cardStyle =
                    'border-blue-400/80 bg-blue-950/25 text-zinc-100 ring-1 ring-blue-500/30';
                } else if (isAnt) {
                  cardStyle =
                    'border-amber-400/70 bg-amber-950/15 text-amber-100 ring-1 ring-amber-500/20';
                } else if (isUlt) {
                  cardStyle =
                    'border-red-400/70 bg-red-950/15 text-zinc-100 ring-1 ring-red-400/25';
                }

                return (
                  <React.Fragment key={nodeId}>
                    <div className="relative shrink-0">
                      <div className="absolute -top-7 left-1/2 -translate-x-1/2 flex justify-center whitespace-nowrap">
                        <PointerBadgesRow names={ptrNames} />
                      </div>
                      <div
                        className={`min-w-[6.5rem] max-w-[14rem] h-14 rounded-lg border flex overflow-hidden shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] transition-all ${cardStyle}`}
                      >
                        <div className="flex-1 px-2.5 flex items-center justify-center font-mono tabular-nums font-bold text-xs sm:text-sm border-r border-white/[0.08] bg-lab-elevated/70 whitespace-nowrap">
                          {formatNodeValue(node, kind)}
                        </div>
                        <div className="w-10 shrink-0 flex items-center justify-center font-mono text-[10px] text-zinc-400 bg-lab-inset/90">
                          ^sig
                        </div>
                      </div>
                      <span className="block text-center text-[10px] font-mono tabular-nums text-zinc-500 mt-1">
                        {nodeId}
                      </span>
                    </div>

                    {idx < listOrder.length - 1 && (
                      <div className="flex items-center shrink-0 mb-4">
                        <div className="w-4 h-px bg-blue-500/60" />
                        <ArrowRight className="w-4 h-4 text-blue-400 -ml-1" />
                      </div>
                    )}
                  </React.Fragment>
                );
              })}

              {/* Terminator: Cycle, Dangling .sig, or nil */}
              {listCycleTarget ? (
                <div className="flex items-center shrink-0 mb-4 ml-1">
                  <div className="w-3 h-px bg-red-500/70" />
                  <span className="px-2.5 py-1 bg-red-950/60 border border-red-500 text-red-200 rounded-md text-xs font-mono tabular-nums font-bold flex items-center gap-1.5">
                    <RefreshCw className="w-3.5 h-3.5 text-red-400" />
                    Ciclo detectado → {listCycleTarget}
                  </span>
                </div>
              ) : lastSigDangling ? (
                <div className="flex items-center shrink-0 mb-4 ml-1">
                  <div className="w-3 h-px bg-red-500/70" />
                  <span className="px-2.5 py-1 bg-red-950/60 border border-red-500 text-red-200 rounded-md text-xs font-mono tabular-nums font-bold flex items-center gap-1.5">
                    <AlertOctagon className="w-3.5 h-3.5 text-red-400 shrink-0" />
                    Puntero colgante ({lastId}^.sig → {lastSig}
                    {lastSigPointsToFreed ? ', liberado' : ', inexistente'})
                  </span>
                </div>
              ) : (
                <div className="flex items-center shrink-0 mb-4 ml-1">
                  <div className="w-3 h-px bg-zinc-600" />
                  <span className="px-2 py-1 bg-lab-elevated border border-white/[0.08] text-zinc-300 rounded text-xs font-mono font-bold">
                    nil
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Pointers that are nil, uninitialized, or dangling to missing heap IDs */}
      {(nilOrUninitPointers.length > 0 || invalidPointers.length > 0) && (
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-mono tabular-nums">
          {nilOrUninitPointers.map(([name, val]) => (
            <span
              key={name}
              className="px-2.5 py-1 rounded-md bg-lab-surface border border-white/[0.08] text-zinc-300 flex items-center gap-1.5"
            >
              <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${getPointerBadgeStyle(name)}`}>
                {name}
              </span>
              <span className="text-zinc-500">=</span>
              <span className={val === undefined ? 'text-amber-300/90 italic' : 'text-zinc-300'}>
                {val === undefined ? 'sin inicializar' : 'nil'}
              </span>
            </span>
          ))}
          {invalidPointers.map(([name, val]) => (
            <span
              key={name}
              className="px-2.5 py-1 rounded-md bg-red-950/50 border border-red-500/70 text-red-200 flex items-center gap-1.5"
            >
              <AlertOctagon className="w-3.5 h-3.5 text-red-400 shrink-0" />
              <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${getPointerBadgeStyle(name)}`}>
                {name}
              </span>
              <span className="text-red-400">=</span>
              <span>Puntero colgante ({val} inexistente)</span>
            </span>
          ))}
        </div>
      )}

      {/* Auxiliary Heap / Anomalies Zone */}
      {(unlinkedHeapNodes.length > 0 ||
        orphanNodes.length > 0 ||
        danglingFreedNodes.length > 0 ||
        (hasCycle && !listCycleTarget)) && (
        <div className="pt-3 border-t border-white/[0.08] space-y-3">
          {hasCycle && !listCycleTarget && (
            <div className="flex justify-center">
              <span className="px-3 py-1 bg-red-950/60 border border-red-500 text-red-200 rounded-md text-xs font-mono font-bold flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 text-red-400" />
                Ciclo detectado en punteros .sig
              </span>
            </div>
          )}

          <div className="w-full overflow-x-auto">
            <div className="w-fit min-w-full m-auto flex flex-wrap items-start justify-center gap-4 pt-2 px-2">
              {/* Unlinked Heap Nodes (e.g. new(nue)) */}
              {unlinkedHeapNodes.map(({ node, ptrs }) => {
                const isNodeCycle = Boolean(node.isCycle);
                return (
                  <div
                    key={node.id}
                    className={`flex flex-col items-center p-3 rounded-lg border ${
                      isNodeCycle
                        ? 'bg-red-950/25 border-red-500/80'
                        : 'bg-lab-surface border-amber-500/40'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-2">
                      <PointerBadgesRow names={ptrs} />
                      {isNodeCycle ? (
                        <span className="text-[11px] font-mono font-bold text-red-300 flex items-center gap-1">
                          <RefreshCw className="w-3 h-3 text-red-400" />
                          Nodo en Heap (ciclo)
                        </span>
                      ) : (
                        <span className="text-[11px] font-mono font-semibold text-amber-300">
                          Nodo en Heap (sin enlazar)
                        </span>
                      )}
                    </div>
                    <ArrowDown
                      className={`w-3.5 h-3.5 mb-1.5 ${
                        isNodeCycle ? 'text-red-400' : 'text-amber-400'
                      }`}
                    />
                    <div
                      className={`min-w-[6.5rem] max-w-[14rem] h-14 rounded-lg border flex overflow-hidden shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] ${
                        isNodeCycle
                          ? 'border-red-500 bg-red-950/35 text-red-100 ring-1 ring-red-500/40'
                          : 'border-amber-400/80 bg-amber-950/25 text-amber-100'
                      }`}
                    >
                      <div className="flex-1 px-2.5 flex items-center justify-center font-mono tabular-nums font-bold text-xs sm:text-sm border-r border-white/[0.08] bg-lab-elevated/70 whitespace-nowrap">
                        {formatNodeValue(node, kind)}
                      </div>
                      <div
                        className={`w-10 shrink-0 flex items-center justify-center font-mono text-[10px] bg-lab-inset/90 ${
                          isNodeCycle ? 'text-red-300' : 'text-amber-300'
                        }`}
                      >
                        ^sig
                      </div>
                    </div>
                    {renderSigFooter(node, heap)}
                  </div>
                );
              })}

              {/* Orphan Nodes (Memory Leak) */}
              {orphanNodes.map(({ node, ptrs }) => {
                const isNodeCycle = Boolean(node.isCycle);
                return (
                  <div
                    key={node.id}
                    className="flex flex-col items-center p-3 rounded-lg bg-red-950/20 border border-red-500/70"
                  >
                    <div className="flex items-center gap-1.5 mb-2">
                      {isNodeCycle ? (
                        <RefreshCw className="w-3.5 h-3.5 text-red-400 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      )}
                      <span className="text-[11px] font-mono font-bold text-red-300">
                        Nodo huérfano / fuga de memoria
                        {isNodeCycle ? ' (en ciclo)' : ''}
                      </span>
                    </div>
                    {ptrs.length > 0 && (
                      <div className="mb-1.5">
                        <PointerBadgesRow names={ptrs} />
                      </div>
                    )}
                    <div
                      className={`min-w-[6.5rem] max-w-[14rem] h-14 rounded-lg border border-red-500/80 bg-red-950/30 text-red-100 flex overflow-hidden shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] ${
                        isNodeCycle ? 'ring-1 ring-red-500/40' : ''
                      }`}
                    >
                      <div className="flex-1 px-2.5 flex items-center justify-center font-mono tabular-nums font-bold text-xs sm:text-sm border-r border-red-500/30 bg-lab-elevated/60 whitespace-nowrap">
                        {formatNodeValue(node, kind)}
                      </div>
                      <div className="w-10 shrink-0 flex items-center justify-center font-mono text-[10px] text-red-300 bg-lab-inset/80">
                        ^sig
                      </div>
                    </div>
                    {renderSigFooter(node, heap)}
                  </div>
                );
              })}

              {/* Freed Nodes with Dangling Pointers */}
              {danglingFreedNodes.map(({ node, ptrs, sigRefs }) => (
                <div
                  key={node.id}
                  className="flex flex-col items-center p-3 rounded-lg bg-red-950/30 border border-red-500"
                >
                  <div className="flex items-center gap-1.5 mb-2">
                    <Trash2 className="w-3.5 h-3.5 text-red-400 shrink-0" />
                    <span className="text-[11px] font-mono font-bold text-red-300">
                      Memoria liberada / puntero colgante
                    </span>
                  </div>
                  {(ptrs.length > 0 || sigRefs.length > 0) && (
                    <div className="mb-1.5 flex flex-wrap justify-center gap-1">
                      <PointerBadgesRow names={ptrs} />
                      {sigRefs.map((refLabel) => (
                        <span
                          key={refLabel}
                          className="px-1.5 py-0.5 border text-[11px] font-mono tabular-nums font-bold rounded bg-red-500/20 text-red-200 border-red-400"
                        >
                          {refLabel}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="min-w-[6.5rem] max-w-[14rem] h-14 rounded-lg border border-dashed border-red-500 bg-red-950/40 text-red-200 flex overflow-hidden opacity-90">
                    <div className="flex-1 px-2.5 flex items-center justify-center font-mono tabular-nums font-bold text-xs sm:text-sm line-through border-r border-red-500/30 bg-lab-inset/80 whitespace-nowrap">
                      {formatNodeValue(node, kind)}
                    </div>
                    <div className="w-10 shrink-0 flex items-center justify-center font-mono text-[10px] text-red-300 line-through bg-lab-inset/90">
                      ^sig
                    </div>
                  </div>
                  <span className="text-[10px] font-mono tabular-nums text-red-300/80 mt-1.5">
                    {node.id} (dispose)
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function VectorArena({ step }) {
  const vec = step.vector;
  const variables = step.variables || {};
  const error = step.error || null;

  if (!vec) {
    return (
      <div className="py-6 text-center text-xs font-mono text-zinc-400">
        Sin datos de vector disponibles en este paso.
      </div>
    );
  }

  const values = Array.isArray(vec.values) ? vec.values : [];
  const dimF = Number.isInteger(vec.dimF) ? vec.dimF : values.length;
  const dimL = Number.isInteger(vec.dimL) ? vec.dimL : 0;
  const isRangeError = error?.code === 'RANGE_CHECK_ERROR';

  const outOfRangeVars = VECTOR_INDEX_VARS.filter(({ key }) => {
    const val = getVariableValue(variables, key);
    return typeof val === 'number' && Number.isInteger(val) && (val < 1 || val > dimF);
  });

  const okVal = getVariableValue(variables, 'ok');
  const cells = Array.from({ length: dimF }, (_, idx) => (idx < values.length ? values[idx] : null));

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="w-full overflow-x-auto pb-2">
        <div className="w-fit min-w-full m-auto flex items-end justify-center gap-1.5 p-2.5 bg-lab-surface border border-white/[0.08] rounded-lg">
          {cells.map((val, zeroIdx) => {
            const idx1 = zeroIdx + 1;
            const matchingMarkers = VECTOR_INDEX_VARS.filter(
              ({ key }) => getVariableValue(variables, key) === idx1
            );
            const isModified = vec.modifiedIndex === idx1;
            const isActive = vec.activeIndex === idx1;
            const isMedio = getVariableValue(variables, 'medio') === idx1;
            const isCellError = isRangeError && (isActive || isModified);

            let cellStyle = 'border-dashed border-white/[0.08] bg-lab-inset text-zinc-600';
            if (isCellError) {
              cellStyle = 'border-red-500 bg-red-950/40 text-red-200 ring-1 ring-red-500/40';
            } else if (isModified) {
              cellStyle =
                'border-emerald-400/80 bg-emerald-950/30 text-emerald-200 ring-1 ring-emerald-400/30';
            } else if (isActive || isMedio) {
              cellStyle =
                'border-amber-400/80 bg-amber-950/30 text-amber-200 ring-1 ring-amber-400/30';
            } else if (val !== null && val !== undefined) {
              cellStyle = 'border-white/[0.15] bg-lab-elevated text-zinc-100';
            }

            return (
              <div key={idx1} className="flex flex-col items-center shrink-0">
                <div className="min-h-[1.5rem] flex items-center justify-center gap-0.5 mb-1">
                  {matchingMarkers.map((marker) => (
                    <span
                      key={marker.key}
                      className={`text-[10px] border px-1 rounded font-mono tabular-nums font-bold ${marker.style}`}
                    >
                      {marker.label}
                    </span>
                  ))}
                </div>

                <div
                  className={`w-14 h-14 rounded-md border flex items-center justify-center font-mono tabular-nums font-bold text-base transition-all ${cellStyle}`}
                >
                  {val !== null && val !== undefined ? String(val) : '∅'}
                </div>

                <span className="text-[11px] text-zinc-400 font-mono tabular-nums mt-1">
                  [{idx1}]
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Vector dimensions and index status */}
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-mono tabular-nums">
        <span className="px-2.5 py-1 rounded-md bg-lab-surface border border-white/[0.08] text-zinc-300">
          dimL = <strong className="text-blue-400 tabular-nums">{dimL}</strong> | dimF ={' '}
          <strong className="text-zinc-100 tabular-nums">{dimF}</strong>
        </span>

        {typeof okVal === 'boolean' && (
          <span
            className={`px-2.5 py-1 rounded-md border font-semibold ${
              okVal
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                : 'bg-red-500/10 border-red-500/40 text-red-300'
            }`}
          >
            ok = {okVal ? 'true' : 'false'}
          </span>
        )}

        {isRangeError ? (
          <span className="px-2.5 py-1 rounded-md bg-red-950/60 border border-red-500 text-red-200 flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
            Fuera de rango (1..{dimF})
            {outOfRangeVars.length > 0 &&
              `: ${outOfRangeVars.map((v) => `${v.label}=${getVariableValue(variables, v.key)}`).join(', ')}`}
          </span>
        ) : (
          outOfRangeVars.length > 0 && (
            <span className="px-2.5 py-1 rounded-md bg-lab-surface border border-white/[0.1] text-zinc-300">
              Índice sin celda (1..{dimF}):{' '}
              {outOfRangeVars.map((v) => `${v.label}=${getVariableValue(variables, v.key)}`).join(', ')}
            </span>
          )
        )}
      </div>
    </div>
  );
}

function VariablesStrip({ variables }) {
  const entries = Object.entries(variables || {});
  if (entries.length === 0) {
    return null;
  }

  return (
    <div className="pt-3 border-t border-white/[0.08]">
      <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 mb-2">
        Variables y Parámetros
      </div>
      <div className="flex flex-wrap gap-2">
        {entries.map(([name, val]) => (
          <div
            key={name}
            className="px-2.5 py-1 rounded-md bg-lab-surface border border-white/[0.08] text-xs font-mono tabular-nums flex items-center gap-1.5"
          >
            <span className="text-zinc-400">{formatVariableName(name)}:</span>
            <span className={getVariableValueClass(val)}>{formatScalarValue(val)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function OutputConsole({ output }) {
  if (!Array.isArray(output) || output.length === 0) {
    return null;
  }

  return (
    <div className="bg-lab-inset border border-white/[0.08] rounded-lg overflow-hidden shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)]">
      <div className="px-3 py-1.5 bg-lab-surface border-b border-white/[0.08] flex items-center gap-2 text-[11px] font-mono font-semibold text-emerald-300">
        <Terminal className="w-3.5 h-3.5 text-emerald-400" />
        <span>Consola (writeln)</span>
      </div>
      <div className="p-3 font-mono tabular-nums text-xs text-zinc-200 space-y-1 max-h-36 overflow-y-auto">
        {output.map((line, idx) => (
          <div key={idx} className="flex items-start gap-2">
            <span className="text-emerald-500/70 select-none">&gt;</span>
            <span className="whitespace-pre-wrap break-words">{line}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ErrorBanner({ error }) {
  if (!error) {
    return null;
  }

  const typeLabel = ERROR_TYPE_LABELS[error.type] || 'Error de Simulación';

  return (
    <div className="rounded-lg border border-red-500/70 bg-red-950/40 p-3.5 flex items-start gap-3 text-red-100">
      <div className="p-1.5 rounded-md bg-red-500/15 border border-red-500/40 text-red-300 shrink-0 mt-0.5">
        <AlertTriangle className="w-4 h-4 text-amber-400" />
      </div>
      <div className="space-y-1 text-xs sm:text-sm min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono font-bold uppercase tracking-wider text-red-300 text-xs">
            {typeLabel}
          </span>
          {error.code && (
            <span className="px-2 py-0.5 rounded bg-red-500/20 border border-red-400/60 font-mono tabular-nums font-bold text-[11px] text-amber-200">
              {error.code}
            </span>
          )}
          {error.line && (
            <span className="px-2 py-0.5 rounded bg-lab-surface border border-red-500/40 font-mono tabular-nums text-[11px] text-red-200">
              Línea {error.line}
            </span>
          )}
        </div>
        <p className="text-red-100/95 leading-relaxed break-words">{error.message}</p>
      </div>
    </div>
  );
}

/**
 * Arena visual que renderiza en tiempo real un StepSnapshot de ejecución Pascal.
 * @param {{ step: Object | null, kind?: 'list' | 'corte-control' | 'vector', hasError?: boolean }} props
 */
export default function PracticeVisualArena({ step = null, kind = 'list', hasError = false }) {
  const activeError = step?.error || null;
  const isErrorState = Boolean(hasError || activeError);

  const containerClass = `rounded-lg border p-4 sm:p-6 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] lab-dot-grid transition-colors ${
    isErrorState
      ? 'border-red-500/70 bg-red-950/10'
      : 'border-white/[0.08] bg-lab-inset'
  }`;

  if (!step) {
    return (
      <div className={containerClass}>
        <div className="w-full overflow-x-auto">
          <div className="min-h-[240px] flex flex-col items-center justify-center text-center px-4 py-6">
            <div className="w-11 h-11 rounded-lg bg-lab-elevated border border-white/[0.08] flex items-center justify-center mb-3 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)]">
              <Cpu className="w-5 h-5 text-blue-400" />
            </div>
            <h4 className="text-sm font-semibold tracking-tight text-zinc-100">
              Arena Visual de Memoria en Tiempo Real
            </h4>
            <p className="text-xs text-zinc-400 mt-1.5 max-w-md leading-relaxed">
              Escribí tu solución en Pascal y presioná{' '}
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-500/15 border border-blue-500/40 text-blue-300 font-mono text-[11px] font-medium">
                <Play className="w-3 h-3" /> Ejecutar y Simular
              </span>{' '}
              para observar nodos, punteros, vectores y variables paso a paso.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const isVectorKind = kind === 'vector';

  return (
    <div className={`${containerClass} space-y-4`}>
      {isVectorKind ? (
        <VectorArena step={step} />
      ) : (
        <LinkedListArena step={step} kind={kind} />
      )}

      <VariablesStrip variables={step.variables} />
      <OutputConsole output={step.output} />
      <ErrorBanner error={activeError} />
    </div>
  );
}
