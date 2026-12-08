import React, { useEffect, useReducer, useRef, useState } from 'react';
import { FINALS_BANK } from '../data/finalsData';
import {
  GraduationCap,
  Calendar,
  Code2,
  Copy,
  Check,
  FileCheck,
  BookOpen,
  FileText,
  Search,
  ChevronDown,
  ChevronUp,
  X,
  Tag
} from 'lucide-react';

const EXAM_METADATA_EXTRA = {
  'final-sept-2026': {
    tags: ['Listas', 'Recorrido Circular', 'dispose()'],
    theoryPillars: [
      {
        label: 'Punteros en Vuelta Circular',
        detail: 'Al llegar a nil durante los avances, reiniciar act := l y ant := nil garantiza que eliminarNodo actualice la cabecera si cae en el primero.'
      },
      {
        label: 'Liberación Segura en Heap',
        detail: 'Cada niño eliminado debe liberarse con dispose(act) luego de reconectar ant^.sig (o l) para evitar fugas de memoria.'
      }
    ]
  },
  'final-agosto-2026': {
    tags: ['Vector Contador', 'Listas', '1..500'],
    theoryPillars: [
      {
        label: 'Acceso Directo O(1) por Subrango',
        detail: 'Usar array[1..500] of integer permite contabilizar páginas repetidas y salteadas de un libro en una sola pasada lineal.'
      },
      {
        label: 'Estructura Híbrida',
        detail: 'Vector fijo para los 10.000 libros combinando lista dinámica de páginas escaneadas (cantidad variable por errores de escaneo).'
      }
    ]
  },
  'final-mayo-2026': {
    tags: ['Listas', 'Eliminar Repetidos', 'dispose()'],
    theoryPillars: [
      {
        label: 'Desconexión y dispose Seguro',
        detail: 'Guardar el nodo en aux, reconectar ant^.sig := act^.sig, avanzar act y recién ahí invocar dispose(aux) previene RTE 204.'
      },
      {
        label: 'Cortocircuito en Condición',
        detail: 'Evaluar (ant <> nil) antes de acceder a ant^.elem.nro evita desreferenciar nil en el primer nodo del libro.'
      }
    ]
  },
  'final-marzo-2026': {
    tags: ['Listas (pri/ult)', 'Registros', 'Modularización'],
    theoryPillars: [
      {
        label: 'Eficiencia O(1) con Lista (pri y ult)',
        detail: 'Desenganchar al principio y reenganchar al final reutilizando nodos en O(1) evita corrimientos O(N) de un vector y evita new/dispose por ronda.'
      },
      {
        label: 'Invariante de Punteros (pri y ult)',
        detail: 'Al sacar la última carta y quedar m.pri = nil, se actualiza m.ult := nil; además se corta nodoCarta^.sig := nil para evitar ciclos.'
      }
    ]
  },
  'final-mayo-2025': {
    tags: ['Corte de Control', 'Listas', 'Actualización'],
    theoryPillars: [
      {
        label: 'Corte de Control Ordenado',
        detail: 'Doble bucle while sobre la lista de compras ordenada por codFab para agrupar cantidades por fabricante en una sola pasada.'
      },
      {
        label: 'Integridad en Actualización',
        detail: 'Comparar el precio nuevo contra el anterior antes de sobrescribirlo y proteger el porcentaje contra división por cero.'
      }
    ]
  },
  'final-2025-empleados': {
    tags: ['Vectores Ordenados', 'Búsqueda Dicotómica', 'dimL'],
    theoryPillars: [
      {
        label: 'Recorte Directo de dimL sin Corrimientos',
        detail: 'En un vector ordenado por DNI, eliminar todos los >= umbral solo requiere hallar el primero y fijar dimL := pos - 1.'
      },
      {
        label: 'Búsqueda Dicotómica O(log N)',
        detail: 'Localizar la frontera del umbral con búsqueda binaria minimiza comparaciones frente a un recorrido lineal.'
      }
    ]
  },
  'final-2025-facturas': {
    tags: ['Vectores', 'Compactación O(N)', 'Eficiencia'],
    theoryPillars: [
      {
        label: 'Compactación con Doble Índice O(N)',
        detail: 'Mantener un índice de lectura (i) y uno de escritura (nuevaDimL) evita corrimientos anidados O(N²) al borrar múltiples facturas.'
      },
      {
        label: 'Acumulación en Única Pasada',
        detail: 'Sumar montoTotal de las facturas eliminadas mientras se compacta resuelve el problema en tiempo estrictamente lineal.'
      }
    ]
  }
};

const DEFAULT_COLLAPSED_SECTIONS = {
  statement: false,
  solution: false,
  theory: false,
  criteria: false
};

/**
 * Filtra los finales según el tema seleccionado y el texto de búsqueda.
 */
export function getFilteredExams(state) {
  const q = (state.searchQuery || '').trim().toLowerCase();
  const theme = state.selectedTheme || 'Todos';

  return FINALS_BANK.filter((exam) => {
    const matchTheme = theme === 'Todos' || exam.theme === theme;
    if (!matchTheme) return false;
    if (!q) return true;

    const extra = EXAM_METADATA_EXTRA[exam.id];
    const matchText =
      exam.date.toLowerCase().includes(q) ||
      exam.theme.toLowerCase().includes(q) ||
      exam.overview.toLowerCase().includes(q) ||
      exam.practiceStatement.toLowerCase().includes(q) ||
      exam.practiceSolution.toLowerCase().includes(q) ||
      (exam.docenteCriteria || []).some((c) => c.toLowerCase().includes(q)) ||
      (extra?.tags || []).some((t) => t.toLowerCase().includes(q)) ||
      (extra?.theoryPillars || []).some(
        (p) => p.label.toLowerCase().includes(q) || p.detail.toLowerCase().includes(q)
      );

    return matchText;
  });
}

/**
 * Crea el estado inicial del Banco de Finales.
 */
export function createInitialFinalsState({
  initialExamId = FINALS_BANK[0].id,
  initialTheme = 'Todos',
  initialSearchQuery = '',
  initialCollapsedSections = DEFAULT_COLLAPSED_SECTIONS
} = {}) {
  const baseState = {
    selectedTheme: initialTheme,
    searchQuery: initialSearchQuery,
    selectedExamId: initialExamId,
    collapsedSections: { ...DEFAULT_COLLAPSED_SECTIONS, ...initialCollapsedSections }
  };

  const filtered = getFilteredExams(baseState);
  const hasSelected = filtered.some((e) => e.id === initialExamId);

  return {
    ...baseState,
    selectedExamId: hasSelected ? initialExamId : filtered[0]?.id || null
  };
}

/**
 * Reducer puro para selección de final, filtrado por tema, búsqueda y colapso de secciones.
 */
export function finalsReducer(state, action) {
  switch (action.type) {
    case 'SELECT_EXAM': {
      const exists = FINALS_BANK.some((e) => e.id === action.examId);
      if (!exists) return state;
      return {
        ...state,
        selectedExamId: action.examId
      };
    }

    case 'SET_THEME': {
      const nextState = {
        ...state,
        selectedTheme: action.theme || 'Todos'
      };
      const filtered = getFilteredExams(nextState);
      const stillValid = filtered.some((e) => e.id === nextState.selectedExamId);
      return {
        ...nextState,
        selectedExamId: stillValid ? nextState.selectedExamId : filtered[0]?.id || null
      };
    }

    case 'SET_SEARCH': {
      const nextState = {
        ...state,
        searchQuery: action.query ?? ''
      };
      const filtered = getFilteredExams(nextState);
      const stillValid = filtered.some((e) => e.id === nextState.selectedExamId);
      return {
        ...nextState,
        selectedExamId: stillValid ? nextState.selectedExamId : filtered[0]?.id || null
      };
    }

    case 'TOGGLE_SECTION': {
      const key = action.section;
      if (!key) return state;
      return {
        ...state,
        collapsedSections: {
          ...state.collapsedSections,
          [key]: !state.collapsedSections[key]
        }
      };
    }

    case 'RESET_FILTERS':
      return {
        ...state,
        selectedTheme: 'Todos',
        searchQuery: '',
        selectedExamId: FINALS_BANK[0].id
      };

    default:
      return state;
  }
}

export default function FinalExamsBank({
  initialExamId = FINALS_BANK[0].id,
  initialTheme = 'Todos',
  initialSearchQuery = '',
  initialCollapsedSections = DEFAULT_COLLAPSED_SECTIONS
} = {}) {
  const [state, dispatch] = useReducer(
    finalsReducer,
    { initialExamId, initialTheme, initialSearchQuery, initialCollapsedSections },
    createInitialFinalsState
  );
  const [copied, setCopied] = useState(false);
  const copyTimeoutRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current) {
        clearTimeout(copyTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (copyTimeoutRef.current) {
      clearTimeout(copyTimeoutRef.current);
      copyTimeoutRef.current = null;
    }
    setCopied(false);
  }, [state.selectedExamId]);

  const themes = ['Todos', ...new Set(FINALS_BANK.map((f) => f.theme))];
  const filteredExams = getFilteredExams(state);
  const exam =
    filteredExams.find((e) => e.id === state.selectedExamId) || filteredExams[0] || null;

  const examArchiveIndex = exam
    ? FINALS_BANK.findIndex((e) => e.id === exam.id)
    : -1;
  const extraMeta = exam ? EXAM_METADATA_EXTRA[exam.id] || { tags: [], theoryPillars: [] } : null;
  const solutionLines = exam ? exam.practiceSolution.split('\n') : [];

  const handleCopy = () => {
    if (!exam) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      Promise.resolve(navigator.clipboard.writeText(exam.practiceSolution)).catch(() => {});
    }
    if (copyTimeoutRef.current) {
      clearTimeout(copyTimeoutRef.current);
    }
    setCopied(true);
    copyTimeoutRef.current = setTimeout(() => {
      setCopied(false);
      copyTimeoutRef.current = null;
    }, 2000);
  };

  return (
    <div className="space-y-6 min-w-0 font-sans">
      {/* Header & Archive Filter Panel */}
      <section className="lab-panel p-5 sm:p-6 space-y-5 min-w-0">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 min-w-0">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-blue-400">
              <GraduationCap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Archivo Histórico de Cátedra · UNLP CADP</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-zinc-100 tracking-tight">
              Banco de Finales Resueltos con Criterio de Corrección
            </h2>
            <p className="text-zinc-400 text-sm leading-relaxed max-w-3xl font-sans">
              Modelos de examen completos con su resolución práctica modularizada, análisis teórico y las advertencias de cátedra para no perder puntos.
            </p>
          </div>

          <div className="font-mono text-xs tabular-nums px-3 py-1.5 rounded-md bg-lab-inset border border-white/[0.08] text-zinc-300 shrink-0 self-start">
            {filteredExams.length} / {FINALS_BANK.length} archivos
          </div>
        </div>

        {/* Theme Filters & Search */}
        <div className="pt-4 border-t border-white/[0.06] flex flex-col lg:flex-row lg:items-center justify-between gap-3 min-w-0">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar por tema de examen">
            {themes.map((theme) => {
              const isActive = state.selectedTheme === theme;
              return (
                <button
                  key={theme}
                  type="button"
                  onClick={() => dispatch({ type: 'SET_THEME', theme })}
                  aria-pressed={isActive}
                  className={`px-3 py-1.5 rounded-md text-xs font-mono tabular-nums lab-transition lab-focus border ${
                    isActive
                      ? 'bg-lab-elevated border-blue-500/40 text-zinc-100 font-medium'
                      : 'bg-lab-surface border-white/[0.08] text-zinc-400 hover:text-zinc-200 hover:border-white/[0.15]'
                  }`}
                >
                  {theme}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-lab-inset border border-white/[0.1] focus-within:border-blue-500/60 lab-transition lg:w-80 min-w-0">
            <Search className="w-3.5 h-3.5 text-zinc-500 shrink-0" aria-hidden="true" />
            <input
              type="text"
              aria-label="Buscar en banco de finales"
              placeholder="Buscar por fecha, tema o concepto..."
              value={state.searchQuery}
              onChange={(e) => dispatch({ type: 'SET_SEARCH', query: e.target.value })}
              className="flex-1 min-w-0 bg-transparent text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none font-sans"
            />
            {state.searchQuery && (
              <button
                type="button"
                onClick={() => dispatch({ type: 'SET_SEARCH', query: '' })}
                aria-label="Limpiar filtro"
                className="p-0.5 rounded text-zinc-400 hover:text-zinc-100 lab-focus shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Exam Archive Selector */}
        {filteredExams.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-3 border-t border-white/[0.06]" role="tablist" aria-label="Seleccionar examen final">
            {filteredExams.map((f) => {
              const globalIdx = FINALS_BANK.findIndex((item) => item.id === f.id);
              const isSelected = exam?.id === f.id;

              return (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => dispatch({ type: 'SELECT_EXAM', examId: f.id })}
                  className={`px-3.5 py-2 rounded-lg text-xs lab-transition lab-focus flex flex-wrap items-center gap-2 border ${
                    isSelected
                      ? 'bg-lab-elevated border-blue-500/50 text-zinc-100 font-medium'
                      : 'bg-lab-surface border-white/[0.08] text-zinc-400 hover:text-zinc-200 hover:border-white/[0.15]'
                  }`}
                >
                  <span className={`font-mono tabular-nums text-[11px] ${isSelected ? 'text-blue-400' : 'text-zinc-500'}`}>
                    #{String(globalIdx + 1).padStart(2, '0')}
                  </span>
                  <Calendar className="w-3.5 h-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
                  <span className="font-sans">{f.date}</span>
                  <span className="font-mono text-[10px] tabular-nums px-1.5 py-0.5 rounded bg-lab-inset border border-white/[0.08] text-zinc-300">
                    {f.theme}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Selected Exam Archive Card */}
      {!exam ? (
        <div className="lab-panel p-8 text-center space-y-3">
          <p className="text-sm text-zinc-300 font-sans">
            No se encontraron finales para los filtros actuales.
          </p>
          <button
            type="button"
            onClick={() => dispatch({ type: 'RESET_FILTERS' })}
            className="px-3.5 py-1.5 text-xs font-medium rounded-md bg-lab-elevated border border-white/[0.1] hover:border-white/[0.2] text-zinc-200 lab-transition lab-focus"
          >
            Restablecer filtros
          </button>
        </div>
      ) : (
        <article className="lab-panel overflow-hidden min-w-0">
          {/* Archive Card Metadata Header */}
          <header className="px-5 py-4 sm:px-6 border-b border-white/[0.08] bg-lab-elevated/40 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
                <span className="px-2 py-0.5 rounded bg-lab-inset border border-white/[0.1] text-blue-400 font-semibold">
                  ARCHIVO #{String(examArchiveIndex + 1).padStart(2, '0')}
                </span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-lab-inset border border-white/[0.08] text-zinc-200">
                  <Calendar className="w-3 h-3 text-zinc-400" aria-hidden="true" />
                  {exam.date}
                </span>
                <span className="px-2 py-0.5 rounded bg-lab-inset border border-white/[0.08] text-zinc-300">
                  {exam.theme}
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-500/[0.08] border border-amber-500/30 text-amber-300">
                  Ejercicio 1 · Condición Excluyente
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {extraMeta.tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-zinc-400 bg-lab-surface border border-white/[0.06] rounded px-2 py-0.5"
                  >
                    <Tag className="w-2.5 h-2.5 text-zinc-500" aria-hidden="true" />
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="px-3 py-1.5 bg-lab-elevated hover:bg-white/[0.06] text-zinc-200 border border-white/[0.1] hover:border-white/[0.18] rounded-md text-xs font-mono lab-transition lab-focus flex items-center gap-1.5"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                )}
                <span>{copied ? 'Copiado' : 'Copiar Pascal'}</span>
              </button>
            </div>
          </header>

          {/* Structured 4-Section Exam Body */}
          <div className="p-5 sm:p-6 space-y-6">
            {/* 1. Enunciado */}
            <section aria-labelledby={`statement-${exam.id}`} className="space-y-2.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h3
                  id={`statement-${exam.id}`}
                  className="font-display text-sm sm:text-base font-semibold text-zinc-100 tracking-tight flex items-center gap-2"
                >
                  <span className="font-mono text-xs tabular-nums text-blue-400">01</span>
                  <FileText className="w-4 h-4 text-zinc-400 shrink-0" aria-hidden="true" />
                  <span>Enunciado de la Parte Práctica</span>
                </h3>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'TOGGLE_SECTION', section: 'statement' })}
                  aria-expanded={!state.collapsedSections.statement}
                  aria-label="Mostrar u ocultar Enunciado de la Parte Práctica"
                  className="p-1 rounded text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04] lab-focus"
                >
                  {state.collapsedSections.statement ? (
                    <ChevronDown className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <ChevronUp className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              {!state.collapsedSections.statement && (
                <div className="bg-lab-surface border border-white/[0.08] rounded-lg p-4 sm:p-5 text-zinc-200 text-sm whitespace-pre-line leading-relaxed font-sans">
                  {exam.practiceStatement}
                </div>
              )}
            </section>

            {/* 2. Solución Pascal estilo IDE */}
            <section aria-labelledby={`solution-${exam.id}`} className="space-y-2.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h3
                  id={`solution-${exam.id}`}
                  className="font-display text-sm sm:text-base font-semibold text-zinc-100 tracking-tight flex items-center gap-2"
                >
                  <span className="font-mono text-xs tabular-nums text-emerald-400">02</span>
                  <Code2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>Solución Pascal Modelo</span>
                </h3>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'TOGGLE_SECTION', section: 'solution' })}
                  aria-expanded={!state.collapsedSections.solution}
                  aria-label="Mostrar u ocultar Solución Pascal Modelo"
                  className="p-1 rounded text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04] lab-focus"
                >
                  {state.collapsedSections.solution ? (
                    <ChevronDown className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <ChevronUp className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              {!state.collapsedSections.solution && (
                <div className="bg-lab-inset border border-white/[0.08] rounded-lg overflow-hidden min-w-0">
                  {/* IDE File Header Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-white/[0.08] bg-lab-elevated/60">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-emerald-400/80 shrink-0" aria-hidden="true" />
                      <span className="font-mono text-xs text-zinc-200 truncate">
                        {exam.id}.pas
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                        {solutionLines.length} líneas
                      </span>
                      <button
                        type="button"
                        onClick={handleCopy}
                        className="font-mono text-[11px] text-zinc-300 hover:text-zinc-100 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-lab-surface border border-white/[0.08] hover:border-white/[0.15] lab-transition lab-focus"
                      >
                        {copied ? (
                          <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3 h-3 text-zinc-400" aria-hidden="true" />
                        )}
                        <span>{copied ? 'Copiado' : 'Copiar'}</span>
                      </button>
                    </div>
                  </div>

                  {/* IDE Code Body with Gutter */}
                  <div className="overflow-x-auto max-h-[420px] p-4">
                    <div className="font-mono text-xs leading-relaxed min-w-max">
                      {solutionLines.map((line, idx) => (
                        <div key={idx} className="flex">
                          <span className="w-9 shrink-0 select-none text-right pr-4 text-zinc-600 font-mono tabular-nums">
                            {idx + 1}
                          </span>
                          <span className="text-zinc-200 whitespace-pre">{line || ' '}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* 3. Teoría / Fundamento */}
            <section aria-labelledby={`theory-${exam.id}`} className="space-y-2.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h3
                  id={`theory-${exam.id}`}
                  className="font-display text-sm sm:text-base font-semibold text-zinc-100 tracking-tight flex items-center gap-2"
                >
                  <span className="font-mono text-xs tabular-nums text-blue-400">03</span>
                  <BookOpen className="w-4 h-4 text-blue-400 shrink-0" aria-hidden="true" />
                  <span>Teoría / Fundamento</span>
                </h3>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'TOGGLE_SECTION', section: 'theory' })}
                  aria-expanded={!state.collapsedSections.theory}
                  aria-label="Mostrar u ocultar Teoría / Fundamento"
                  className="p-1 rounded text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04] lab-focus"
                >
                  {state.collapsedSections.theory ? (
                    <ChevronDown className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <ChevronUp className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              {!state.collapsedSections.theory && (
                <div className="bg-lab-surface border border-white/[0.08] rounded-lg p-4 sm:p-5 space-y-4">
                  <p className="font-sans text-sm text-zinc-200 leading-relaxed">
                    {exam.overview}
                  </p>

                  {extraMeta.theoryPillars.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-white/[0.06]">
                      {extraMeta.theoryPillars.map((pillar) => (
                        <div
                          key={pillar.label}
                          className="bg-lab-inset border border-white/[0.08] rounded-md p-3 space-y-1"
                        >
                          <div className="font-mono text-[11px] font-semibold text-blue-300 uppercase tracking-wider">
                            {pillar.label}
                          </div>
                          <p className="font-sans text-xs text-zinc-400 leading-relaxed">
                            {pillar.detail}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 4. Criterio Docente */}
            {exam.docenteCriteria && (
              <section aria-labelledby={`criteria-${exam.id}`} className="space-y-2.5 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h3
                    id={`criteria-${exam.id}`}
                    className="font-display text-sm sm:text-base font-semibold text-zinc-100 tracking-tight flex items-center gap-2"
                  >
                    <span className="font-mono text-xs tabular-nums text-amber-400">04</span>
                    <FileCheck className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                    <span>Criterio Docente</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'TOGGLE_SECTION', section: 'criteria' })}
                    aria-expanded={!state.collapsedSections.criteria}
                    aria-label="Mostrar u ocultar Criterio Docente"
                    className="p-1 rounded text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04] lab-focus"
                  >
                    {state.collapsedSections.criteria ? (
                      <ChevronDown className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <ChevronUp className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {!state.collapsedSections.criteria && (
                  <div className="border border-white/[0.08] border-l-2 border-l-amber-500/80 bg-amber-500/[0.04] rounded-r-lg p-4 sm:p-5 space-y-3">
                    <div className="flex items-center gap-2 font-mono text-xs font-semibold text-amber-300 uppercase tracking-wider">
                      <FileCheck className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                      <span>Criterios de Evaluación del Docente</span>
                    </div>
                    <ul className="space-y-2">
                      {exam.docenteCriteria.map((criterion, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 text-sm text-zinc-200 font-sans leading-relaxed"
                        >
                          <span className="font-mono text-xs tabular-nums text-amber-400/90 mt-0.5 shrink-0">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span>{criterion}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}
          </div>
        </article>
      )}
    </div>
  );
}
