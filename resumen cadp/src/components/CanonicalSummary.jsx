import React, { useEffect, useReducer, useRef } from 'react';
import { THEORY_MODULES } from '../data/theoryData';
import {
  BookOpen,
  Search,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  ShieldAlert,
  Info,
  Code2,
  X
} from 'lucide-react';

const DEFAULT_EXPANDED_MODULES = {
  'm2-modularizacion': true,
  'm5-punteros-y-memoria': true
};

const CALLOUT_STYLES = {
  red: {
    border: 'border-l-red-500/80',
    badgeText: 'text-red-300',
    icon: ShieldAlert,
    label: 'Riesgo Crítico'
  },
  amber: {
    border: 'border-l-amber-500/80',
    badgeText: 'text-amber-300',
    icon: AlertTriangle,
    label: 'Criterio de Cátedra'
  },
  blue: {
    border: 'border-l-blue-500/80',
    badgeText: 'text-blue-300',
    icon: Info,
    label: 'Concepto Canónico'
  }
};

const PASCAL_SNIPPETS = {
  'Estructuras de Control de Iteración': `for i := 1 to N do ...;          { 0 o más veces (determinada) }
while (cond) do ...;              { 0 o más veces (control antes) }
repeat ... until (cond);          { >= 1 vez (control después) }`,
  'Procedimientos vs Funciones en Pascal': `procedure procesar(x: integer; var res: integer);
function calcularTotal(n: integer): real; { retorna tipo simple }`,
  'Pasaje por Valor vs Pasaje por Referencia': `procedure ejemplo(val: integer; var ref: integer);
begin
  val := 0;   { No altera la variable original }
  ref := 10;  { Modifica directamente al invocador }
end;`,
  'Aliasing (Colisión de Identificadores)': `var globalX: integer;
procedure colision(var param: integer);
begin
  param := 5;      { Modifica también a globalX }
  globalX := 10;   { Sobreescribe a param simultáneamente }
end;`,
  'Tipos Definidos por el Usuario (TDDU) y Subrango': `type
  rangoDia = 1..31;
  rangoMes = 1..12;`,
  'Operaciones Válidas e Inválidas sobre Registros (Record)': `regA := regB;        { VÁLIDO: mismo tipo de registro }
read(regA.campo);    { VÁLIDO: campo simple }
{ if regA = regB     -> INVÁLIDO: no compara en bloque }
{ write(regA);       -> INVÁLIDO: E/S campo por campo }`,
  'Dimensión Física (dimF) vs Dimensión Lógica (dimL)': `const dimF = 100;
type vector = array[1..dimF] of integer;
{ Invariante obligatorio: 0 <= dimL <= dimF }`,
  'La Variable Puntero vs el Dato Apuntado': `type ptr = ^integer;
var p: ptr;  { p vive en Stack (4 bytes); p^ vive en Heap }`,
  'Primitivas new(), dispose() y el valor nil': `new(p);      { Reserva espacio en Heap y asigna dirección a p }
p^ := 42;    { Accede al dato dinámico apuntado }
dispose(p);  { Libera memoria en Heap }
p := nil;    { Evita puntero colgante }`,
  'Fuga de Memoria (Memory Leak) vs Puntero Colgante (Dangling Pointer)': `{ Memory Leak: }     new(p); p := nil;  { bloque perdido sin dispose }
{ Dangling Pointer: } dispose(p); x := p^; { acceso tras liberar }`,
  'Operaciones Primitivas': `{ Agregar adelante O(1): }  nue^.sig := l; l := nue;
{ Insertar ordenado O(N): } ant^.sig := nue; nue^.sig := act;`,
  'Eliminación y Preservación de Enlaces': `if (act = l) then l := l^.sig
else ant^.sig := act^.sig;
dispose(act);`,
  'Unidad de Tiempo (UDT) y Fórmulas de Bucles': `For    = (3N + 2) + N * (cuerpo)
While  = C * (N + 1) + N * (cuerpo)
Repeat = C * N + N * (cuerpo)`
};

function getKeyPointPresentation(kp) {
  const text = `${kp.concept} ${kp.definition}`.toLowerCase();
  let tone = 'blue';

  if (
    text.includes('peligro') ||
    text.includes('fuga') ||
    text.includes('colgante') ||
    text.includes('inválidas') ||
    text.includes('run-time error')
  ) {
    tone = 'red';
  } else if (
    text.includes('aliasing') ||
    text.includes('obligatoriamente') ||
    text.includes('desventaja') ||
    text.includes('cuidado') ||
    text.includes('clasificación de errores') ||
    text.includes('ventajas')
  ) {
    tone = 'amber';
  }

  return {
    tone,
    style: CALLOUT_STYLES[tone],
    snippet: PASCAL_SNIPPETS[kp.concept] || null
  };
}

function formatModuleNumber(index) {
  return String(index + 1).padStart(2, '0');
}

function stripModulePrefix(title) {
  return title.replace(/^\d+\.\s*/, '');
}

/**
 * Crea el estado inicial del Resumen Teórico Canónico.
 */
export function createInitialSummaryState({
  initialSearchQuery = '',
  initialExpandedModules = DEFAULT_EXPANDED_MODULES,
  initialActiveModuleId = THEORY_MODULES[0].id
} = {}) {
  const validActive = THEORY_MODULES.some((m) => m.id === initialActiveModuleId)
    ? initialActiveModuleId
    : THEORY_MODULES[0].id;

  return {
    searchQuery: initialSearchQuery,
    expandedModules: { ...initialExpandedModules },
    activeModuleId: validActive
  };
}

/**
 * Reducer puro para búsqueda, selección de módulo y expansión/colapso.
 */
export function summaryReducer(state, action) {
  switch (action.type) {
    case 'SET_SEARCH':
      return {
        ...state,
        searchQuery: action.query ?? ''
      };

    case 'SELECT_MODULE': {
      const exists = THEORY_MODULES.some((m) => m.id === action.moduleId);
      if (!exists) return state;
      const isVisibleInCurrentSearch = getFilteredTheoryModules(state).some(
        (m) => m.id === action.moduleId
      );
      return {
        ...state,
        searchQuery: isVisibleInCurrentSearch ? state.searchQuery : '',
        activeModuleId: action.moduleId,
        expandedModules: {
          ...state.expandedModules,
          [action.moduleId]: true
        }
      };
    }

    case 'TOGGLE_MODULE': {
      const nextExpanded = !state.expandedModules[action.moduleId];
      return {
        ...state,
        activeModuleId: nextExpanded ? action.moduleId : state.activeModuleId,
        expandedModules: {
          ...state.expandedModules,
          [action.moduleId]: nextExpanded
        }
      };
    }

    case 'EXPAND_ALL': {
      const all = {};
      THEORY_MODULES.forEach((m) => {
        all[m.id] = true;
      });
      return {
        ...state,
        expandedModules: all
      };
    }

    case 'COLLAPSE_ALL':
      return {
        ...state,
        expandedModules: {}
      };

    default:
      return state;
  }
}

/**
 * Filtra los módulos teóricos según el texto de búsqueda actual.
 */
export function getFilteredTheoryModules(state) {
  const q = (state.searchQuery || '').trim().toLowerCase();
  if (!q) return THEORY_MODULES;

  return THEORY_MODULES.filter((m) => {
    const matchTitle = m.title.toLowerCase().includes(q);
    const matchSummary = m.summary.toLowerCase().includes(q);
    const matchBadge = m.badge.toLowerCase().includes(q);
    const matchPoints = m.keyPoints.some(
      (kp) => kp.concept.toLowerCase().includes(q) || kp.definition.toLowerCase().includes(q)
    );
    return matchTitle || matchSummary || matchBadge || matchPoints;
  });
}

export default function CanonicalSummary({
  initialSearchQuery = '',
  initialExpandedModules = DEFAULT_EXPANDED_MODULES,
  initialActiveModuleId = THEORY_MODULES[0].id
} = {}) {
  const [state, dispatch] = useReducer(
    summaryReducer,
    { initialSearchQuery, initialExpandedModules, initialActiveModuleId },
    createInitialSummaryState
  );

  const filteredModules = getFilteredTheoryModules(state);
  const totalConcepts = THEORY_MODULES.reduce((acc, mod) => acc + mod.keyPoints.length, 0);
  const matchingConcepts = filteredModules.reduce((acc, mod) => acc + mod.keyPoints.length, 0);
  const isSearching = state.searchQuery.trim().length > 0;

  const pendingScrollIdRef = useRef(null);

  useEffect(() => {
    const pendingId = pendingScrollIdRef.current;
    if (!pendingId || typeof document === 'undefined') return;
    pendingScrollIdRef.current = null;
    const target = document.getElementById(pendingId);
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [state.activeModuleId, state.searchQuery]);

  const handleSelectSidebarModule = (moduleId) => {
    if (typeof document !== 'undefined') {
      const target = document.getElementById(moduleId);
      if (target && typeof target.scrollIntoView === 'function') {
        pendingScrollIdRef.current = null;
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        pendingScrollIdRef.current = moduleId;
      }
    }
    dispatch({ type: 'SELECT_MODULE', moduleId });
  };

  return (
    <div className="space-y-6 min-w-0 font-sans">
      {/* Header & Search Panel */}
      <section className="lab-panel p-5 sm:p-6 space-y-5 min-w-0">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 min-w-0">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-blue-400">
              <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Documentación Técnica · UNLP CADP</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-zinc-100 tracking-tight">
              Súper Resumen Teórico Canónico (Los 8 Módulos de CADP)
            </h2>
            <p className="text-zinc-400 text-sm leading-relaxed max-w-3xl font-sans">
              Toda la teoría de la materia sintetizada con el vocabulario técnico exacto exigido en las mesas de final de la Facultad de Informática de la UNLP.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => dispatch({ type: 'EXPAND_ALL' })}
              className="px-3 py-1.5 text-xs font-medium rounded-md bg-lab-elevated hover:bg-white/[0.06] text-zinc-200 border border-white/[0.08] hover:border-white/[0.15] lab-transition lab-focus"
            >
              Expandir Todos
            </button>
            <button
              type="button"
              onClick={() => dispatch({ type: 'COLLAPSE_ALL' })}
              className="px-3 py-1.5 text-xs font-medium rounded-md bg-lab-elevated hover:bg-white/[0.06] text-zinc-300 border border-white/[0.08] hover:border-white/[0.15] lab-transition lab-focus"
            >
              Colapsar Todos
            </button>
          </div>
        </div>

        {/* Prominent Hairline Search Bar */}
        <div className="pt-4 border-t border-white/[0.06]">
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 px-3.5 py-2.5 rounded-lg bg-lab-inset border border-white/[0.1] focus-within:border-blue-500/60 lab-transition">
            <Search className="w-4 h-4 text-zinc-500 shrink-0" aria-hidden="true" />
            <input
              type="text"
              aria-label="Buscar concepto o tema teórico"
              placeholder="Buscar concepto o tema (ej. aliasing, dispose, subrango, udt, memoria estática)..."
              value={state.searchQuery}
              onChange={(e) => dispatch({ type: 'SET_SEARCH', query: e.target.value })}
              className="flex-1 min-w-0 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none font-sans"
            />
            {isSearching && (
              <button
                type="button"
                onClick={() => dispatch({ type: 'SET_SEARCH', query: '' })}
                aria-label="Limpiar búsqueda"
                className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] lab-transition lab-focus shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            <div className="font-mono text-xs tabular-nums text-zinc-400 sm:border-l sm:border-white/[0.08] sm:pl-3 shrink-0">
              <span>{filteredModules.length} / {THEORY_MODULES.length} módulos</span>
              <span className="text-zinc-600 mx-1.5">·</span>
              <span>{matchingConcepts}/{totalConcepts} conceptos</span>
            </div>
          </div>
        </div>
      </section>

      {/* Docs Shell: 8-Module Navigation + Technical Reading Column */}
      <div className="grid grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)] gap-6 items-start min-w-0">
        {/* Sidebar Navigation for the 8 Modules */}
        <aside
          aria-label="Navegación de los 8 módulos"
          className="lab-panel p-3 lg:sticky lg:top-20 min-w-0"
        >
          <div className="flex items-center justify-between px-2.5 py-2 mb-1 border-b border-white/[0.06]">
            <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
              Módulos de Cátedra
            </span>
            <span className="font-mono text-[11px] tabular-nums text-zinc-500">
              {String(THEORY_MODULES.length).padStart(2, '0')}
            </span>
          </div>

          <nav className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1 mt-2">
            {THEORY_MODULES.map((mod, idx) => {
              const modNum = formatModuleNumber(idx);
              const isActive = state.activeModuleId === mod.id;
              const isInFilter = filteredModules.some((fm) => fm.id === mod.id);

              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => handleSelectSidebarModule(mod.id)}
                  aria-current={isActive ? 'location' : undefined}
                  className={`w-full min-w-0 text-left px-3 py-2 rounded-md border-l-2 lab-transition lab-focus flex items-start gap-2.5 ${
                    isActive
                      ? 'bg-lab-elevated border-blue-500 text-zinc-100'
                      : 'border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]'
                  } ${!isInFilter && isSearching ? 'opacity-45' : ''}`}
                >
                  <span
                    className={`font-mono text-xs tabular-nums shrink-0 mt-0.5 ${
                      isActive ? 'text-blue-400 font-semibold' : 'text-zinc-500'
                    }`}
                  >
                    {modNum}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium leading-snug break-words">
                      {stripModulePrefix(mod.title)}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <span className="font-mono text-[10px] text-zinc-500 truncate">
                        {mod.badge}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-zinc-600 shrink-0">
                        {mod.keyPoints.length}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Technical Content */}
        <div className="min-w-0 space-y-5">
          {filteredModules.length === 0 ? (
            <div className="lab-panel p-8 text-center space-y-3">
              <p className="text-sm text-zinc-300 font-sans">
                No se encontraron conceptos para &ldquo;{state.searchQuery}&rdquo;. Probá con términos como &ldquo;punteros&rdquo;, &ldquo;parámetros&rdquo; o &ldquo;dimL&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => dispatch({ type: 'SET_SEARCH', query: '' })}
                className="px-3.5 py-1.5 text-xs font-medium rounded-md bg-lab-elevated border border-white/[0.1] hover:border-white/[0.2] text-zinc-200 lab-transition lab-focus"
              >
                Restablecer búsqueda
              </button>
            </div>
          ) : (
            filteredModules.map((module) => {
              const moduleIndex = THEORY_MODULES.findIndex((m) => m.id === module.id);
              const modNum = formatModuleNumber(moduleIndex);
              const isExpanded = Boolean(state.expandedModules[module.id]) || isSearching;
              const isActive = state.activeModuleId === module.id;

              return (
                <article
                  key={module.id}
                  id={module.id}
                  className={`lab-panel overflow-hidden scroll-mt-24 min-w-0 ${
                    isActive ? 'border-white/[0.14]' : ''
                  }`}
                >
                  {/* Module Header Toggle */}
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'TOGGLE_MODULE', moduleId: module.id })}
                    aria-expanded={isExpanded}
                    className="w-full px-5 py-4 sm:px-6 sm:py-5 text-left flex items-start justify-between gap-4 hover:bg-white/[0.02] lab-transition lab-focus"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <span className="font-mono text-xs tabular-nums px-2 py-1 rounded bg-lab-inset border border-white/[0.08] text-blue-400 shrink-0 mt-0.5">
                        {modNum}
                      </span>
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h3 className="font-display text-base sm:text-lg font-semibold text-zinc-100 tracking-tight">
                            {module.title}
                          </h3>
                          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-lab-elevated border border-white/[0.08] text-zinc-300">
                            {module.badge}
                          </span>
                        </div>
                        <p className="text-sm text-zinc-400 leading-relaxed font-sans">
                          {module.summary}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0 pt-0.5 text-zinc-400">
                      <span className="hidden sm:inline font-mono text-[11px] tabular-nums text-zinc-500">
                        {module.keyPoints.length} pts
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-4 h-4" aria-hidden="true" />
                      )}
                    </div>
                  </button>

                  {/* Module Key Points */}
                  {isExpanded && (
                    <div className="px-5 pb-6 pt-5 sm:px-6 border-t border-white/[0.06] bg-lab-canvas/40 space-y-4">
                      {module.keyPoints.map((kp, idx) => {
                        const { style, snippet } = getKeyPointPresentation(kp);
                        const CalloutIcon = style.icon;

                        return (
                          <div
                            key={kp.concept}
                            className={`bg-lab-surface border border-white/[0.08] border-l-2 ${style.border} rounded-lg p-4 sm:p-5 space-y-3 min-w-0`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h4 className="font-display text-sm sm:text-[15px] font-semibold text-zinc-100 tracking-tight flex items-center gap-2">
                                <span className="font-mono text-xs tabular-nums text-zinc-500">
                                  {modNum}.{idx + 1}
                                </span>
                                <span>{kp.concept}</span>
                              </h4>
                              <span
                                className={`inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider ${style.badgeText}`}
                              >
                                <CalloutIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
                                {style.label}
                              </span>
                            </div>

                            <p className="font-sans text-sm text-zinc-300 leading-relaxed">
                              {kp.definition}
                            </p>

                            {snippet && (
                              <div className="bg-lab-inset border border-white/[0.08] rounded-md overflow-hidden min-w-0">
                                <div className="flex items-center justify-between px-3 py-1.5 border-b border-white/[0.06] bg-lab-elevated/50">
                                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                                    <Code2 className="w-3 h-3 text-blue-400" aria-hidden="true" />
                                    Sintaxis / Referencia Pascal
                                  </span>
                                  <span className="font-mono text-[10px] text-zinc-500">
                                    Pascal · CADP
                                  </span>
                                </div>
                                <pre className="p-3.5 font-mono text-xs text-zinc-200 overflow-x-auto leading-relaxed">
                                  <code>{snippet}</code>
                                </pre>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
