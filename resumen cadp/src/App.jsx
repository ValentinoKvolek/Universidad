import React, { useState } from 'react';
import {
  Code2,
  Cpu,
  Bug,
  Calculator,
  Award,
  BookOpen,
  GraduationCap
} from 'lucide-react';

import AlgorithmLab from './components/AlgorithmLab';
import MemorySimulator from './components/MemorySimulator';
import TraceDebugger from './components/TraceDebugger';
import UdtMemoryCalculator from './components/UdtMemoryCalculator';
import QuizTrainer from './components/QuizTrainer';
import CanonicalSummary from './components/CanonicalSummary';
import FinalExamsBank from './components/FinalExamsBank';

export const TABS = [
  { id: 'algo', name: 'Algoritmos', icon: Code2 },
  { id: 'memory', name: 'Stack vs Heap', icon: Cpu },
  { id: 'trace', name: 'Trazas', icon: Bug },
  { id: 'calc', name: 'Calculadora UDT', icon: Calculator },
  { id: 'quiz', name: 'Trainer V/F', icon: Award },
  { id: 'summary', name: 'Resumen Teórico', icon: BookOpen },
  { id: 'finals', name: 'Banco de Finales', icon: GraduationCap }
];

export default function App({ initialTab = 'algo' } = {}) {
  const resolvedInitialTab = TABS.some((tab) => tab.id === initialTab) ? initialTab : 'algo';
  const [activeTab, setActiveTab] = useState(resolvedInitialTab);

  return (
    <div className="min-h-screen bg-lab-canvas lab-dot-grid text-zinc-100 flex flex-col font-sans overflow-x-clip selection:bg-blue-500/30 selection:text-zinc-100">
      {/* Top Header & Integrated Navigation */}
      <header className="sticky top-0 z-40 bg-lab-canvas/85 backdrop-blur-xl border-b border-white/[0.08]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            {/* Logo & Title */}
            <div className="flex items-center gap-3">
              <div
                aria-hidden="true"
                className="w-9 h-9 shrink-0 rounded-xl bg-lab-surface border border-white/[0.12] shadow-lab-highlight flex items-center justify-center text-blue-400 font-mono font-bold text-base"
              >
                Ψ
              </div>
              <div>
                <h1 className="font-display font-semibold text-zinc-100 text-base tracking-tight leading-tight">
                  CADP Final Master
                </h1>
                <p className="text-[11px] text-zinc-500">
                  Conceptos de Algoritmos, Datos y Programación • UNLP
                </p>
              </div>
            </div>

            {/* Navigation Tabs - Responsive Grid/Bar (No Horizontal Scrollbar) */}
            <nav
              aria-label="Módulos de estudio"
              className="grid grid-cols-2 sm:grid-cols-4 lg:flex lg:items-center gap-1 p-1 bg-lab-surface rounded-xl border border-white/[0.08] min-w-0"
            >
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;

                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`min-w-0 px-3 py-1.5 rounded-lg text-xs font-medium lab-transition flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                      isActive
                        ? 'bg-lab-elevated text-zinc-100 border border-white/[0.12] shadow-lab-highlight'
                        : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03] border border-transparent'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActive ? 'text-blue-400' : 'text-zinc-500'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{tab.name}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div key={activeTab} className="animate-lab-enter">
          {activeTab === 'algo' && <AlgorithmLab />}
          {activeTab === 'memory' && <MemorySimulator />}
          {activeTab === 'trace' && <TraceDebugger />}
          {activeTab === 'calc' && <UdtMemoryCalculator />}
          {activeTab === 'quiz' && <QuizTrainer />}
          {activeTab === 'summary' && <CanonicalSummary />}
          {activeTab === 'finals' && <FinalExamsBank />}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/[0.08] bg-lab-canvas/90 py-5 text-xs text-zinc-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-center sm:text-left">
            Plataforma interactiva para el Examen Final de{' '}
            <strong className="font-medium text-zinc-300">CADP (UNLP)</strong>.
          </p>
          <div className="flex items-center gap-3 text-zinc-400">
            <a
              href="https://github.com/ValentinoKvolek"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-lab-surface border border-white/[0.08] hover:border-white/[0.15] text-zinc-300 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-colors font-medium text-xs group"
            >
              <svg
                className="w-4 h-4 fill-current text-zinc-400 group-hover:text-zinc-100 transition-colors"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  clipRule="evenodd"
                  d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                />
              </svg>
              <span>ValentinoKvolek</span>
            </a>
            <span className="hidden sm:inline text-zinc-700" aria-hidden="true">
              •
            </span>
            <span className="hidden sm:inline text-[11px] font-mono text-zinc-500">
              Algoritmos • Memoria • UDT
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
