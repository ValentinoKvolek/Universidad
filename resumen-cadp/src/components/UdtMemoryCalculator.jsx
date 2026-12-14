import React, { useMemo, useState } from 'react';
import katex from 'katex';
import {
  UDT_RULES,
  MEMORY_CALCULATOR_DEFAULT_TYPES,
  REAL_EXAM_MEMORY_PROBLEMS
} from '../data/udtData';
import {
  Calculator,
  Clock,
  HardDrive,
  RotateCcw,
  Sparkles,
  AlertTriangle,
  Terminal
} from 'lucide-react';
import UdtMemoryPractice from './UdtMemoryPractice.jsx';

export const UDT_MODES = {
  CALCULATOR: 'calculadora',
  PRACTICE: 'practicar'
};

const DEFAULT_CUSTOM_TYPES = {
  char: 1,
  integer: 6,
  real: 10,
  boolean: 1,
  puntero: 4,
  string: 256
};

const TYPE_KEY_BY_LABEL = {
  Char: 'char',
  Integer: 'integer',
  Real: 'real',
  Boolean: 'boolean',
  'Puntero (^T)': 'puntero',
  String: 'string'
};

export function calculateUDT(loopType, nVal, condCost, bodyCost) {
  const N = Number(nVal) || 0;
  const C = Number(condCost) || 1;
  const B = Number(bodyCost) || 0;

  if (loopType === 'for') {
    const overhead = 3 * N + 2;
    const bodyTotal = N * B;
    return {
      formulaText: `(3 \\times ${N} + 2) + ${N} \\times (${B})`,
      overhead,
      bodyTotal,
      total: overhead + bodyTotal,
      explanation: `Overhead del FOR = 3(${N}) + 2 = ${overhead} UDT. Cuerpo = ${N} * ${B} = ${bodyTotal} UDT.`
    };
  } else if (loopType === 'while') {
    const condTotal = C * (N + 1);
    const bodyTotal = N * B;
    return {
      formulaText: `${C} \\times (${N} + 1) + ${N} \\times (${B})`,
      overhead: condTotal,
      bodyTotal,
      total: condTotal + bodyTotal,
      explanation: `Condición evaluada (${N} + 1) veces = ${condTotal} UDT. Cuerpo = ${N} * ${B} = ${bodyTotal} UDT.`
    };
  } else {
    const condTotal = C * N;
    const bodyTotal = N * B;
    return {
      formulaText: `${N} \\times (${B}) + ${C} \\times ${N}`,
      overhead: condTotal,
      bodyTotal,
      total: condTotal + bodyTotal,
      explanation: `Cuerpo ejecutado ${N} veces = ${bodyTotal} UDT. Condición evaluada ${N} veces = ${condTotal} UDT.`
    };
  }
}

export function calculateMemoryFromTypes(types) {
  const charB = Math.max(0, Number(types?.char) || 0);
  const intB = Math.max(0, Number(types?.integer) || 0);
  const realB = Math.max(0, Number(types?.real) || 0);
  const boolB = Math.max(0, Number(types?.boolean) || 0);
  const ptrB = Math.max(0, Number(types?.puntero) || 0);
  const strB = Math.max(0, Number(types?.string) || 0);

  const recordInfoBytes = strB + intB + ptrB;
  const vectorBytes = 16 * ptrB;
  const scalarsBytes = 2 * intB;
  const totalStaticBytes = vectorBytes + scalarsBytes + recordInfoBytes;
  const dynamicAllocatedBytes = 11 * recordInfoBytes;
  const dynamicFreedBestCaseBytes = 6 * recordInfoBytes;
  const dynamicRemainingBytes = dynamicAllocatedBytes - dynamicFreedBestCaseBytes;

  return {
    charB,
    intB,
    realB,
    boolB,
    ptrB,
    strB,
    recordInfoBytes,
    vectorBytes,
    scalarsBytes,
    totalStaticBytes,
    dynamicAllocatedBytes,
    dynamicFreedBestCaseBytes,
    dynamicRemainingBytes
  };
}

function formatBytes(value) {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function formatRuleExample(example) {
  return example
    .replace(/\\qquad/g, '  ·  ')
    .replace(/\\quad/g, '  ')
    .replace(/\\ge/g, '≥')
    .replace(/\\text\{([^}]*)\}/g, '$1');
}

function getRuleTag(name) {
  if (name.includes('FOR')) return 'FOR';
  if (name.includes('WHILE')) return 'WHILE';
  if (name.includes('REPEAT')) return 'REPEAT';
  if (name.includes('IF')) return 'IF/ELSE';
  if (name.includes('Condición')) return 'COND';
  return 'ASIG';
}

function KatexFormula({ latex, className = '' }) {
  const html = useMemo(
    () =>
      katex.renderToString(latex, {
        throwOnError: false,
        displayMode: false,
        strict: false
      }),
    [latex]
  );

  return (
    <span
      className={`inline-block text-zinc-100 ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

const INPUT_CLASSES =
  'w-full px-3 py-2 bg-lab-inset border border-white/[0.1] rounded-md text-sm font-mono tabular-nums text-zinc-100 focus:outline-none focus:border-blue-500/60 focus:ring-2 focus:ring-blue-500/30 transition-colors';

export default function UdtMemoryCalculator({
  initialMode = UDT_MODES.CALCULATOR,
  initialTab = 'udt',
  initialLoopType = 'for',
  initialN = 10,
  initialCondCost = 1,
  initialBodyCost = 5
} = {}) {
  const [mode, setMode] = useState(
    initialMode === UDT_MODES.PRACTICE ? UDT_MODES.PRACTICE : UDT_MODES.CALCULATOR
  );
  const [activeTab, setActiveTab] = useState(initialTab);

  // UDT Interactive Sandbox state
  const [loopType, setLoopType] = useState(initialLoopType);
  const [nVal, setNVal] = useState(initialN);
  const [condCost, setCondCost] = useState(initialCondCost);
  const [bodyCost, setBodyCost] = useState(initialBodyCost);

  // Custom Memory Sandbox state
  const [customTypes, setCustomTypes] = useState(DEFAULT_CUSTOM_TYPES);

  const udtResult = calculateUDT(loopType, nVal, condCost, bodyCost);
  const examProblem = REAL_EXAM_MEMORY_PROBLEMS[0];
  const liveMemory = calculateMemoryFromTypes(customTypes);

  const handleTypeChange = (key, rawValue) => {
    setCustomTypes((prev) => ({
      ...prev,
      [key]: rawValue === '' ? '' : Math.max(0, Number(rawValue) || 0)
    }));
  };

  return (
    <div className="space-y-6">
      {/* Header & Mode Selector */}
      <div className="lab-panel p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-lab-inset border border-white/[0.08] text-amber-400">
                <Calculator className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                Instrumento de Cálculo · Cátedra UNLP
              </span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-zinc-100 tracking-tight">
              Calculadora &amp; Desglosador de UDT y Memoria (Bytes)
            </h2>
            <p className="text-zinc-400 text-sm max-w-3xl">
              En el final te piden obligatoriamente mostrar el{' '}
              <strong className="text-amber-300 font-medium">desglose paso a paso</strong> de la
              memoria estática, la memoria dinámica y el tiempo de ejecución en UDT usando las
              fórmulas oficiales de la cátedra UNLP.
            </p>
          </div>

          <div
            role="group"
            aria-label="Modo de la calculadora UDT"
            className="grid grid-cols-2 sm:inline-flex p-1 bg-lab-inset border border-white/[0.08] rounded-xl gap-1 w-full sm:w-auto shrink-0 self-start lg:self-center"
          >
            <button
              type="button"
              onClick={() => setMode(UDT_MODES.CALCULATOR)}
              aria-pressed={mode === UDT_MODES.CALCULATOR}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium lab-transition flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                mode === UDT_MODES.CALCULATOR
                  ? 'bg-lab-elevated border border-blue-500/40 text-zinc-100'
                  : 'border border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]'
              }`}
            >
              <Calculator
                className={`w-3.5 h-3.5 shrink-0 ${
                  mode === UDT_MODES.CALCULATOR ? 'text-blue-400' : 'text-zinc-500'
                }`}
                aria-hidden="true"
              />
              <span>Calculadora &amp; Fórmulas</span>
            </button>

            <button
              type="button"
              onClick={() => setMode(UDT_MODES.PRACTICE)}
              aria-pressed={mode === UDT_MODES.PRACTICE}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium lab-transition flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                mode === UDT_MODES.PRACTICE
                  ? 'bg-lab-elevated border border-blue-500/40 text-zinc-100'
                  : 'border border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]'
              }`}
            >
              <Terminal
                className={`w-3.5 h-3.5 shrink-0 ${
                  mode === UDT_MODES.PRACTICE ? 'text-blue-400' : 'text-zinc-500'
                }`}
                aria-hidden="true"
              />
              <span>Practicar Memoria y UT</span>
            </button>
          </div>
        </div>

        {mode === UDT_MODES.CALCULATOR && (
          <div className="mt-4 pt-4 border-t border-white/[0.08]">
            <div
              role="group"
              aria-label="Selector de calculadora"
              className="inline-flex flex-wrap sm:flex-nowrap gap-1 p-1 bg-lab-inset border border-white/[0.08] rounded-lg"
            >
              <button
                type="button"
                onClick={() => setActiveTab('udt')}
                aria-pressed={activeTab === 'udt'}
                className={`px-3.5 py-2 rounded-md text-xs font-medium lab-transition flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                  activeTab === 'udt'
                    ? 'lab-elevated bg-lab-elevated text-zinc-100 border border-white/[0.12]'
                    : 'border border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]'
                }`}
              >
                <Clock
                  className={`w-3.5 h-3.5 shrink-0 ${
                    activeTab === 'udt' ? 'text-amber-400' : 'text-zinc-500'
                  }`}
                  aria-hidden="true"
                />
                <span>Fórmulas UDT (Tiempo)</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('memory')}
                aria-pressed={activeTab === 'memory'}
                className={`px-3.5 py-2 rounded-md text-xs font-medium lab-transition flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                  activeTab === 'memory'
                    ? 'lab-elevated bg-lab-elevated text-zinc-100 border border-white/[0.12]'
                    : 'border border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]'
                }`}
              >
                <HardDrive
                  className={`w-3.5 h-3.5 shrink-0 ${
                    activeTab === 'memory' ? 'text-blue-400' : 'text-zinc-500'
                  }`}
                  aria-hidden="true"
                />
                <span>Memoria Estática y Dinámica</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {mode === UDT_MODES.PRACTICE ? (
        <UdtMemoryPractice />
      ) : activeTab === 'udt' ? (
        <div className="space-y-6">
          {/* Official KaTeX Formula Reference Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {UDT_RULES.map((rule, idx) => (
              <div key={rule.name} className="lab-panel p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h4 className="text-xs font-mono font-semibold text-amber-400 uppercase tracking-wider">
                      {rule.name}
                    </h4>
                    <span className="px-2 py-0.5 rounded bg-lab-inset border border-white/[0.08] font-mono tabular-nums text-[10px] text-zinc-400 shrink-0">
                      0{idx + 1} · {getRuleTag(rule.name)}
                    </span>
                  </div>

                  <div className="bg-lab-inset border border-white/[0.08] rounded-md px-3 py-3.5 mb-3 text-center overflow-x-auto">
                    <KatexFormula
                      latex={rule.formula}
                      className="text-sm text-zinc-100 whitespace-nowrap"
                    />
                  </div>

                  <p className="text-xs text-zinc-300 leading-relaxed">{rule.explanation}</p>
                </div>

                {rule.example && (
                  <div className="mt-3 pt-3 border-t border-white/[0.06] font-mono text-[11px] text-zinc-400 overflow-x-auto">
                    <span className="text-zinc-500 mr-1.5">Ej:</span>
                    <code className="text-amber-300/90 whitespace-nowrap">
                      {formatRuleExample(rule.example)}
                    </code>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Interactive Loop Calculator Widget */}
          <div className="lab-panel p-5 sm:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-white/[0.08]">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                <h3 className="font-display font-semibold text-lg text-zinc-100 tracking-tight">
                  Simulador de Cálculo de UDT para Bucles
                </h3>
              </div>
              <span className="text-xs font-mono text-zinc-400">
                Aplica la fórmula matemática oficial
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Form inputs (6 cols) */}
              <div className="lg:col-span-6 space-y-4">
                <div>
                  <span className="text-xs font-mono text-zinc-400 block mb-2">
                    Tipo de Estructura de Control
                  </span>
                  <div
                    role="group"
                    aria-label="Tipo de estructura de control"
                    className="grid grid-cols-3 gap-1 p-1 bg-lab-inset border border-white/[0.08] rounded-lg"
                  >
                    {['for', 'while', 'repeat'].map((t) => {
                      const active = loopType === t;
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setLoopType(t)}
                          aria-pressed={active}
                          className={`py-2 rounded-md text-xs font-mono font-semibold uppercase tracking-wider lab-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                            active
                              ? 'lab-elevated bg-lab-elevated text-zinc-100 border border-white/[0.12]'
                              : 'border border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]'
                          }`}
                        >
                          {t}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="udt-iterations-n"
                      className="text-xs font-mono text-zinc-400 block mb-1.5"
                    >
                      Iteraciones (N)
                    </label>
                    <input
                      id="udt-iterations-n"
                      type="number"
                      min="0"
                      max="1000"
                      value={nVal}
                      onChange={(e) => setNVal(e.target.value)}
                      className={INPUT_CLASSES}
                    />
                  </div>

                  {loopType !== 'for' && (
                    <div>
                      <label
                        htmlFor="udt-cond-cost"
                        className="text-xs font-mono text-zinc-400 block mb-1.5"
                      >
                        Costo Condición (C)
                      </label>
                      <input
                        id="udt-cond-cost"
                        type="number"
                        min="1"
                        max="20"
                        value={condCost}
                        onChange={(e) => setCondCost(e.target.value)}
                        className={INPUT_CLASSES}
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="udt-body-cost"
                      className="text-xs font-mono text-zinc-400 block mb-1.5"
                    >
                      Costo del Cuerpo (UDT)
                    </label>
                    <input
                      id="udt-body-cost"
                      type="number"
                      min="0"
                      max="100"
                      value={bodyCost}
                      onChange={(e) => setBodyCost(e.target.value)}
                      className={INPUT_CLASSES}
                    />
                  </div>
                </div>
              </div>

              {/* Output Result Card (6 cols) */}
              <div className="lg:col-span-6 bg-lab-inset border border-white/[0.08] rounded-lg p-5 sm:p-6 flex flex-col justify-between space-y-4">
                <div className="text-center space-y-2">
                  <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-amber-400">
                    Total de Unidades de Tiempo (UDT)
                  </span>
                  <div className="text-4xl sm:text-5xl font-bold text-zinc-100 font-mono tabular-nums tracking-tight">
                    {udtResult.total}{' '}
                    <span className="text-lg sm:text-xl text-amber-400 font-normal">UDT</span>
                  </div>
                </div>

                <div className="bg-lab-surface border border-white/[0.08] rounded-md px-3 py-2.5 text-center overflow-x-auto">
                  <KatexFormula
                    latex={udtResult.formulaText}
                    className="text-sm text-zinc-100 whitespace-nowrap"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-lab-surface border border-white/[0.08] rounded-md p-2">
                    <div className="text-[10px] font-mono uppercase text-zinc-500">
                      {loopType === 'for' ? 'Overhead' : 'Condición'}
                    </div>
                    <div className="text-sm font-mono tabular-nums font-semibold text-blue-300 mt-0.5">
                      {udtResult.overhead}
                    </div>
                  </div>
                  <div className="bg-lab-surface border border-white/[0.08] rounded-md p-2">
                    <div className="text-[10px] font-mono uppercase text-zinc-500">Cuerpo</div>
                    <div className="text-sm font-mono tabular-nums font-semibold text-emerald-300 mt-0.5">
                      {udtResult.bodyTotal}
                    </div>
                  </div>
                  <div className="bg-lab-surface border border-white/[0.08] rounded-md p-2">
                    <div className="text-[10px] font-mono uppercase text-zinc-500">Total</div>
                    <div className="text-sm font-mono tabular-nums font-semibold text-amber-300 mt-0.5">
                      {udtResult.total}
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-lab-surface border border-white/[0.08] rounded-md font-mono tabular-nums text-xs text-zinc-300">
                  {udtResult.explanation}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Exam Problem Walkthrough */}
          <div className="lab-panel p-5 sm:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
              <div>
                <h3 className="font-display font-semibold text-lg text-zinc-100 tracking-tight">
                  {examProblem.title}
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Caso real tomado en mesa presencial con tabla de tipos arbitraria dada por la
                  cátedra.
                </p>
              </div>
              <span className="self-start sm:self-center px-2.5 py-1 bg-amber-500/10 text-amber-300 border border-amber-500/25 rounded-md text-xs font-mono font-semibold shrink-0">
                Resolución Oficial
              </span>
            </div>

            {/* KPI Summary Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-lab-inset border border-blue-500/25 rounded-lg p-3.5 flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-blue-300">
                    Memoria Estática (Stack)
                  </div>
                  <div className="text-xs text-zinc-400 mt-0.5">Variables globales / registros</div>
                </div>
                <div className="text-xl font-mono tabular-nums font-bold text-blue-300">
                  342 B
                </div>
              </div>

              <div className="bg-lab-inset border border-emerald-500/25 rounded-lg p-3.5 flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-300">
                    Dinámica Pedida (Heap)
                  </div>
                  <div className="text-xs text-zinc-400 mt-0.5">11 × new(v[i])</div>
                </div>
                <div className="text-xl font-mono tabular-nums font-bold text-emerald-300">
                  2.926 B
                </div>
              </div>

              <div className="bg-lab-inset border border-amber-500/25 rounded-lg p-3.5 flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-amber-300">
                    Dinámica Final (sin crash)
                  </div>
                  <div className="text-xs text-zinc-400 mt-0.5">2.926 B − 1.596 B</div>
                </div>
                <div className="text-xl font-mono tabular-nums font-bold text-amber-300">
                  1.330 B
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Type table & Pascal source (5 cols) */}
              <div className="lg:col-span-5 bg-lab-inset border border-white/[0.08] rounded-lg p-4 font-mono text-xs text-zinc-300 leading-relaxed flex flex-col gap-4">
                <div>
                  <div className="text-amber-400 font-semibold text-xs uppercase tracking-wider mb-2.5 pb-2 border-b border-white/[0.08]">
                    Tabla de Tamaños del Examen
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
                    {Object.entries(examProblem.typeTable).map(([typeName, bytes]) => (
                      <div
                        key={typeName}
                        className="flex items-center justify-between py-1 border-b border-white/[0.06]"
                      >
                        <span className="text-zinc-400">{typeName}</span>
                        <span className="font-mono tabular-nums font-semibold text-zinc-100">
                          {bytes} B
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <pre className="text-xs text-zinc-300 leading-relaxed">{examProblem.code}</pre>
                </div>
              </div>

              {/* Step-by-Step Tables (7 cols) */}
              <div className="lg:col-span-7 space-y-4">
                {/* Static memory breakdown table (Blue) */}
                <div className="bg-lab-inset border border-blue-500/25 rounded-lg overflow-hidden">
                  <div className="px-4 py-3 bg-blue-500/[0.07] border-b border-blue-500/20 flex items-center justify-between gap-2">
                    <h4 className="text-xs font-mono font-semibold text-blue-300 uppercase tracking-wider">
                      1. Desglose de Memoria Estática (Stack)
                    </h4>
                    <span className="text-sm font-mono tabular-nums font-bold text-zinc-100">
                      342 Bytes
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="border-b border-white/[0.08] text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                        <tr>
                          <th className="py-2.5 px-4 font-medium">Variable / Estructura</th>
                          <th className="py-2.5 px-4 font-medium">Cálculo</th>
                          <th className="py-2.5 px-4 font-medium text-right">Bytes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06] text-xs">
                        {examProblem.estaticaExplanation.map((item) => {
                          const isTotal = item.item.startsWith('TOTAL');
                          return (
                            <tr
                              key={item.item}
                              className={isTotal ? 'bg-blue-500/[0.08] font-semibold' : ''}
                            >
                              <td className="py-2.5 px-4 text-zinc-200">{item.item}</td>
                              <td className="py-2.5 px-4 font-mono tabular-nums text-zinc-400">
                                {item.calc}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap text-blue-300 font-semibold">
                                {formatBytes(item.result)} B
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Dynamic memory breakdown table (Emerald / Amber) */}
                <div className="bg-lab-inset border border-emerald-500/25 rounded-lg overflow-hidden">
                  <div className="px-4 py-3 bg-emerald-500/[0.07] border-b border-emerald-500/20 flex items-center justify-between gap-2">
                    <h4 className="text-xs font-mono font-semibold text-emerald-300 uppercase tracking-wider">
                      2. Desglose de Memoria Dinámica (Heap)
                    </h4>
                    <span className="text-sm font-mono tabular-nums font-bold text-zinc-100">
                      2.926 B pedidos
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="border-b border-white/[0.08] text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                        <tr>
                          <th className="py-2.5 px-4 font-medium">Operación / Bloque</th>
                          <th className="py-2.5 px-4 font-medium">Detalle / Impacto</th>
                          <th className="py-2.5 px-4 font-medium text-right">Bytes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06] text-xs">
                        {examProblem.dinamicaExplanation.map((item) => {
                          const hasWarning = Boolean(item.note);
                          const isFinal = item.item.startsWith('Memoria Dinámica Final');
                          return (
                            <tr
                              key={item.item}
                              className={
                                hasWarning
                                  ? 'bg-amber-500/[0.04]'
                                  : isFinal
                                    ? 'bg-emerald-500/[0.08] font-semibold'
                                    : ''
                              }
                            >
                              <td className="py-2.5 px-4 align-top">
                                <span
                                  className={`font-mono font-semibold inline-flex items-center gap-1.5 ${
                                    hasWarning ? 'text-amber-300' : 'text-emerald-300'
                                  }`}
                                >
                                  {hasWarning && (
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  )}
                                  {item.item}
                                </span>
                              </td>
                              <td className="py-2.5 px-4 text-zinc-300 leading-relaxed">
                                {item.calc || item.note}
                              </td>
                              <td
                                className={`py-2.5 px-4 text-right align-top font-mono tabular-nums whitespace-nowrap font-semibold ${
                                  hasWarning ? 'text-amber-300' : 'text-emerald-300'
                                }`}
                              >
                                {typeof item.result === 'number'
                                  ? `${formatBytes(item.result)} B`
                                  : 'Fuga / RTE'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* UDT Breakdown of Exam Problem */}
                <div className="bg-lab-inset border border-white/[0.08] rounded-lg overflow-hidden">
                  <div className="px-4 py-3 bg-lab-elevated border-b border-white/[0.08] flex items-center justify-between gap-2">
                    <h4 className="text-xs font-mono font-semibold text-amber-300 uppercase tracking-wider">
                      3. Desglose de Tiempo UDT del Examen
                    </h4>
                    <span className="text-sm font-mono tabular-nums font-bold text-zinc-100">
                      160 UDT
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="border-b border-white/[0.08] text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                        <tr>
                          <th className="py-2.5 px-4 font-medium">Bloque</th>
                          <th className="py-2.5 px-4 font-medium">Overhead / Cuerpo</th>
                          <th className="py-2.5 px-4 font-medium text-right">UDT</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06] text-xs">
                        {examProblem.udtBreakdown.map((row) => {
                          const isTotal = row.block.startsWith('TOTAL');
                          return (
                            <tr
                              key={row.block}
                              className={isTotal ? 'bg-amber-500/[0.06] font-semibold' : ''}
                            >
                              <td className="py-2.5 px-4 text-zinc-200">{row.block}</td>
                              <td className="py-2.5 px-4 font-mono tabular-nums text-zinc-400">
                                {row.calcOverhead
                                  ? `${row.calcOverhead} · ${row.bodyUDT}`
                                  : 'Suma de ciclos'}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap text-amber-300 font-semibold">
                                {row.total}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Type Size Sandbox */}
          <div className="lab-panel p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
              <div>
                <h3 className="font-display font-semibold text-base sm:text-lg text-zinc-100 tracking-tight">
                  Simulador de Tabla de Tipos de Cátedra
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Modificá los tamaños en bytes (por ej. mesa Dic 2023 o Pascal estándar) para
                  recalcular el ejercicio al instante.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomTypes(DEFAULT_CUSTOM_TYPES)}
                className="self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-lab-inset border border-white/[0.08] hover:border-white/[0.15] text-xs font-mono text-zinc-300 hover:text-zinc-100 lab-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
              >
                <RotateCcw className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                <span>Restaurar Feb 2024</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {MEMORY_CALCULATOR_DEFAULT_TYPES.map((typeItem) => {
                const stateKey = TYPE_KEY_BY_LABEL[typeItem.typeName];
                const inputId = `mem-type-${stateKey}`;
                return (
                  <div key={typeItem.typeName} className="space-y-1.5">
                    <label
                      htmlFor={inputId}
                      className="text-xs font-mono text-zinc-400 block truncate"
                      title={typeItem.note || typeItem.typeName}
                    >
                      {typeItem.typeName}
                    </label>
                    <input
                      id={inputId}
                      type="number"
                      min="1"
                      max="1024"
                      value={customTypes[stateKey]}
                      onChange={(e) => handleTypeChange(stateKey, e.target.value)}
                      className={INPUT_CLASSES}
                    />
                  </div>
                );
              })}
            </div>

            <div className="bg-lab-inset border border-white/[0.08] rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="border-b border-white/[0.08] text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Métrica recalculada</th>
                      <th className="py-2.5 px-4 font-medium">Fórmula aplicada</th>
                      <th className="py-2.5 px-4 font-medium text-right">Resultado (Bytes)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] text-xs">
                    <tr>
                      <td className="py-2.5 px-4 text-zinc-200">Registro info (string + int + ptr)</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-zinc-400">
                        {liveMemory.strB} + {liveMemory.intB} + {liveMemory.ptrB}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-blue-300 font-semibold">
                        {formatBytes(liveMemory.recordInfoBytes)} B
                      </td>
                    </tr>
                    <tr className="bg-blue-500/[0.06]">
                      <td className="py-2.5 px-4 text-zinc-100 font-semibold">
                        Total Memoria Estática (v + i, j + e)
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-zinc-400">
                        {liveMemory.vectorBytes} + {liveMemory.scalarsBytes} +{' '}
                        {liveMemory.recordInfoBytes}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-blue-300 font-bold">
                        {formatBytes(liveMemory.totalStaticBytes)} B
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-4 text-zinc-200">
                        Dinámica Pedida (11 × sizeof(info))
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-zinc-400">
                        11 × {liveMemory.recordInfoBytes}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-300 font-semibold">
                        {formatBytes(liveMemory.dynamicAllocatedBytes)} B
                      </td>
                    </tr>
                    <tr className="bg-emerald-500/[0.06]">
                      <td className="py-2.5 px-4 text-zinc-100 font-semibold">
                        Dinámica Final sin crash (11 − 6 nodos)
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-zinc-400">
                        {formatBytes(liveMemory.dynamicAllocatedBytes)} −{' '}
                        {formatBytes(liveMemory.dynamicFreedBestCaseBytes)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-300 font-bold">
                        {formatBytes(liveMemory.dynamicRemainingBytes)} B
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
