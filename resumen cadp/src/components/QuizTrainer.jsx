import React, { useReducer } from 'react';
import { QUIZ_QUESTIONS } from '../data/quizData.js';
import {
  CheckCircle2,
  XCircle,
  RotateCcw,
  ArrowLeft,
  ArrowRight,
  Tag
} from 'lucide-react';

const ALL_CATEGORY = 'Todas';
const QUIZ_CATEGORIES = [
  ALL_CATEGORY,
  ...new Set(QUIZ_QUESTIONS.map((q) => q.category))
];
const QUESTION_BY_ID = new Map(QUIZ_QUESTIONS.map((q) => [q.id, q]));

/**
 * Retorna la lista de preguntas filtradas por categoría.
 * @param {string} selectedCategory
 */
export function getFilteredQuestions(selectedCategory) {
  if (!selectedCategory || selectedCategory === ALL_CATEGORY) {
    return QUIZ_QUESTIONS;
  }
  return QUIZ_QUESTIONS.filter((q) => q.category === selectedCategory);
}

/**
 * Crea el estado inicial del entrenador V/F.
 * @param {{ initialCategory?: string, initialIndex?: number, initialUserAnswers?: Record<number, boolean>, initialStreak?: number }} [options]
 */
export function createInitialQuizState({
  initialCategory = ALL_CATEGORY,
  initialIndex = 0,
  initialUserAnswers = {},
  initialStreak = 0
} = {}) {
  const validCategory = QUIZ_CATEGORIES.includes(initialCategory)
    ? initialCategory
    : ALL_CATEGORY;
  const filtered = getFilteredQuestions(validCategory);
  const maxIndex = Math.max(0, filtered.length - 1);
  const clampedIndex = Math.max(
    0,
    Math.min(maxIndex, Number.isFinite(initialIndex) ? initialIndex : 0)
  );

  return {
    selectedCategory: validCategory,
    currentIndex: clampedIndex,
    userAnswers: { ...initialUserAnswers },
    streak: Number.isFinite(initialStreak) ? Math.max(0, initialStreak) : 0
  };
}

/**
 * Reducer puro para el filtrado, respuesta, racha, navegación y reinicio del Trainer V/F.
 */
export function quizReducer(state, action) {
  const filtered = getFilteredQuestions(state.selectedCategory);
  const maxIndex = Math.max(0, filtered.length - 1);

  switch (action.type) {
    case 'SELECT_CATEGORY': {
      if (!QUIZ_CATEGORIES.includes(action.category)) {
        return state;
      }
      return {
        ...state,
        selectedCategory: action.category,
        currentIndex: 0
      };
    }

    case 'ANSWER_QUESTION': {
      const { questionId, answer } = action;
      if (state.userAnswers[questionId] !== undefined) {
        return state;
      }
      const question = QUESTION_BY_ID.get(questionId);
      if (!question) {
        return state;
      }
      const answerBool = Boolean(answer);
      const isRight = question.isTrue === answerBool;

      return {
        ...state,
        userAnswers: {
          ...state.userAnswers,
          [questionId]: answerBool
        },
        streak: isRight ? state.streak + 1 : 0
      };
    }

    case 'NEXT_QUESTION':
      return {
        ...state,
        currentIndex: Math.min(maxIndex, state.currentIndex + 1)
      };

    case 'PREV_QUESTION':
      return {
        ...state,
        currentIndex: Math.max(0, state.currentIndex - 1)
      };

    case 'RESET_QUIZ':
      return {
        ...state,
        currentIndex: 0,
        userAnswers: {},
        streak: 0
      };

    default:
      return state;
  }
}

/**
 * Calcula métricas derivadas de progreso y puntaje para el estado actual.
 */
export function getQuizMetrics(state) {
  const filteredQuestions = getFilteredQuestions(state.selectedCategory);
  const currentQuestion = filteredQuestions[state.currentIndex] || filteredQuestions[0];
  const userAnswer = currentQuestion ? state.userAnswers[currentQuestion.id] : undefined;
  const hasAnswered = userAnswer !== undefined;
  const isCorrect = hasAnswered && currentQuestion ? userAnswer === currentQuestion.isTrue : false;

  const answeredEntries = Object.entries(state.userAnswers);
  const totalAnswered = answeredEntries.length;
  const correctCount = answeredEntries.filter(([id, ans]) => {
    const q = QUESTION_BY_ID.get(Number(id));
    return q && q.isTrue === ans;
  }).length;

  const progressPercent =
    filteredQuestions.length > 0
      ? Math.round(((state.currentIndex + 1) / filteredQuestions.length) * 100)
      : 0;

  return {
    categories: QUIZ_CATEGORIES,
    filteredQuestions,
    currentQuestion,
    userAnswer,
    hasAnswered,
    isCorrect,
    totalAnswered,
    correctCount,
    streak: state.streak,
    progressPercent
  };
}

function getChoiceButtonStyles({ optionValue, hasAnswered, isTrueAnswer, userAnswer }) {
  const base =
    'min-h-[54px] py-3.5 px-5 rounded-lg border font-sans font-semibold text-sm sm:text-base tracking-wide flex items-center justify-center gap-2.5 lab-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 focus-visible:ring-offset-2 focus-visible:ring-offset-lab-surface';

  if (!hasAnswered) {
    const hoverAccent = optionValue
      ? 'hover:border-emerald-500/40 hover:bg-emerald-500/[0.06]'
      : 'hover:border-red-500/40 hover:bg-red-500/[0.06]';
    return {
      buttonClass: `${base} bg-lab-elevated border-white/[0.1] text-zinc-100 ${hoverAccent} active:translate-y-px cursor-pointer`,
      iconClass: optionValue ? 'text-emerald-400/80' : 'text-red-400/80'
    };
  }

  const isCorrectOption = isTrueAnswer === optionValue;
  const isUserWrongChoice = userAnswer === optionValue && !isCorrectOption;

  if (isCorrectOption) {
    return {
      buttonClass: `${base} border-emerald-500/50 bg-emerald-500/10 text-emerald-200 cursor-default`,
      iconClass: 'text-emerald-400'
    };
  }

  if (isUserWrongChoice) {
    return {
      buttonClass: `${base} border-red-500/50 bg-red-500/10 text-red-200 cursor-default`,
      iconClass: 'text-red-400'
    };
  }

  return {
    buttonClass: `${base} border-white/[0.06] bg-lab-inset text-zinc-500 cursor-default`,
    iconClass: 'text-zinc-600'
  };
}

export default function QuizTrainer({
  initialCategory = ALL_CATEGORY,
  initialIndex = 0,
  initialUserAnswers = {},
  initialStreak = 0
} = {}) {
  const [state, dispatch] = useReducer(
    quizReducer,
    { initialCategory, initialIndex, initialUserAnswers, initialStreak },
    createInitialQuizState
  );

  const {
    categories,
    filteredQuestions,
    currentQuestion,
    userAnswer,
    hasAnswered,
    isCorrect,
    totalAnswered,
    correctCount,
    streak,
    progressPercent
  } = getQuizMetrics(state);

  if (!currentQuestion) {
    return null;
  }

  const isFirstQuestion = state.currentIndex === 0;
  const isLastQuestion = state.currentIndex === filteredQuestions.length - 1;

  const trueChoiceStyles = getChoiceButtonStyles({
    optionValue: true,
    hasAnswered,
    isTrueAnswer: currentQuestion.isTrue,
    userAnswer
  });

  const falseChoiceStyles = getChoiceButtonStyles({
    optionValue: false,
    hasAnswered,
    isTrueAnswer: currentQuestion.isTrue,
    userAnswer
  });

  return (
    <div className="space-y-5">
      {/* Cabecera, métricas de sesión y filtros de categoría */}
      <section className="lab-panel p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-zinc-100">
              Entrenador de Verdadero o Falso con Criterio de Cátedra
            </h2>
            <p className="text-zinc-400 text-sm mt-1.5 max-w-3xl leading-relaxed">
              En el final, poner solo &ldquo;Verdadero&rdquo; o &ldquo;Falso&rdquo; vale 0 puntos. Lo que califica el docente es la{' '}
              <strong className="font-medium text-zinc-100">justificación conceptual</strong>{' '}
              usando el vocabulario técnico exacto de la materia.
            </p>
          </div>

          {/* Métricas de sesión en tabular-nums */}
          <div className="flex items-center gap-4 bg-lab-inset border border-white/[0.08] px-4 py-2.5 rounded-lg self-start lg:self-auto shrink-0">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block">
                Aciertos
              </span>
              <span className="text-base sm:text-lg font-mono font-semibold tabular-nums text-emerald-400">
                {correctCount} / {totalAnswered}
              </span>
            </div>

            <div className="w-px h-7 bg-white/[0.08]" aria-hidden="true" />

            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block">
                Racha
              </span>
              <span
                className={`text-base sm:text-lg font-mono font-semibold tabular-nums ${
                  streak > 0 ? 'text-amber-400' : 'text-zinc-300'
                }`}
              >
                {streak}
              </span>
            </div>

            <div className="w-px h-7 bg-white/[0.08]" aria-hidden="true" />

            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block">
                Actual
              </span>
              <span className="text-base sm:text-lg font-mono font-semibold tabular-nums text-zinc-100">
                {state.currentIndex + 1} / {filteredQuestions.length}
              </span>
            </div>

            <button
              type="button"
              onClick={() => dispatch({ type: 'RESET_QUIZ' })}
              className="ml-1 p-2 rounded-md bg-lab-elevated border border-white/[0.08] text-zinc-400 hover:text-zinc-100 hover:border-white/[0.15] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 lab-transition"
              title="Reiniciar cuestionario"
              aria-label="Reiniciar cuestionario"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Filtros de categoría sobrios */}
        <div
          className="flex flex-wrap gap-2 mt-5 pt-4 border-t border-white/[0.08]"
          role="group"
          aria-label="Filtrar preguntas por categoría"
        >
          {categories.map((cat) => {
            const isSelected = state.selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={isSelected}
                onClick={() => dispatch({ type: 'SELECT_CATEGORY', category: cat })}
                className={`px-3 py-1.5 rounded-md border text-xs font-sans focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 lab-transition ${
                  isSelected
                    ? 'bg-lab-elevated border-blue-500/40 text-zinc-100 font-medium'
                    : 'bg-lab-surface border-white/[0.08] text-zinc-400 hover:text-zinc-200 hover:border-white/[0.15]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </section>

      {/* Superficie enfocada de examen */}
      <section className="lab-panel overflow-hidden">
        {/* Barra de progreso delgada */}
        <div
          className="w-full h-1.5 bg-white/[0.06]"
          role="progressbar"
          aria-label="Progreso del cuestionario"
          aria-valuemin={1}
          aria-valuemax={filteredQuestions.length}
          aria-valuenow={state.currentIndex + 1}
        >
          <div
            className="h-full bg-blue-500 transition-[width] duration-300 ease-out"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="p-5 sm:p-6 space-y-6">
          {/* Metadatos discretos de la pregunta */}
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
            <span className="px-2.5 py-1 bg-lab-inset border border-white/[0.08] text-zinc-300 rounded-md text-xs font-mono">
              {currentQuestion.category}
            </span>
            <span className="text-xs font-mono tabular-nums text-zinc-400">
              Pregunta {state.currentIndex + 1} de {filteredQuestions.length}
            </span>
          </div>

          {/* Enunciado de lectura generosa */}
          <div className="p-6 sm:p-7 bg-lab-inset border border-white/[0.08] rounded-lg">
            <p className="text-lg md:text-xl font-sans font-medium text-zinc-100 leading-relaxed">
              &ldquo;{currentQuestion.question}&rdquo;
            </p>
          </div>

          {/* Botones Verdadero / Falso */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              disabled={hasAnswered}
              aria-pressed={hasAnswered ? userAnswer === true : undefined}
              onClick={() =>
                dispatch({
                  type: 'ANSWER_QUESTION',
                  questionId: currentQuestion.id,
                  answer: true
                })
              }
              className={trueChoiceStyles.buttonClass}
            >
              <CheckCircle2
                className={`w-5 h-5 shrink-0 ${trueChoiceStyles.iconClass}`}
                aria-hidden="true"
              />
              <span>VERDADERO</span>
            </button>

            <button
              type="button"
              disabled={hasAnswered}
              aria-pressed={hasAnswered ? userAnswer === false : undefined}
              onClick={() =>
                dispatch({
                  type: 'ANSWER_QUESTION',
                  questionId: currentQuestion.id,
                  answer: false
                })
              }
              className={falseChoiceStyles.buttonClass}
            >
              <XCircle
                className={`w-5 h-5 shrink-0 ${falseChoiceStyles.iconClass}`}
                aria-hidden="true"
              />
              <span>FALSO</span>
            </button>
          </div>

          {/* Panel de justificación canónica */}
          {hasAnswered && (
            <div
              className={`bg-lab-inset border border-white/[0.08] border-l-2 rounded-lg p-5 sm:p-6 space-y-4 animate-lab-enter ${
                isCorrect ? 'border-l-emerald-500' : 'border-l-amber-500'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {isCorrect ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                      <span className="font-mono font-semibold text-xs text-emerald-400 uppercase tracking-wider">
                        Respuesta Correcta
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
                      <span className="font-mono font-semibold text-xs text-red-400 uppercase tracking-wider">
                        Respuesta Incorrecta · Es{' '}
                        <span className="text-zinc-100">
                          {currentQuestion.isTrue ? 'VERDADERO' : 'FALSO'}
                        </span>
                      </span>
                    </>
                  )}
                </div>

                {isLastQuestion ? (
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'RESET_QUIZ' })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-lab-elevated border border-white/[0.08] hover:border-white/[0.15] text-zinc-200 text-xs font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 lab-transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
                    Reiniciar sesión
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'NEXT_QUESTION' })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-500/15 border border-blue-500/40 hover:bg-blue-500/25 text-blue-300 text-xs font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 lab-transition"
                  >
                    Siguiente <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div>
                <h4 className="text-[11px] font-mono font-semibold text-zinc-400 uppercase tracking-wider mb-1.5">
                  Justificación Canónica de Cátedra UNLP
                </h4>
                <p className="text-zinc-200 font-sans text-sm sm:text-[15px] leading-relaxed">
                  {currentQuestion.justification}
                </p>
              </div>

              {currentQuestion.docenteKeywords && currentQuestion.docenteKeywords.length > 0 && (
                <div className="pt-3.5 border-t border-white/[0.08]">
                  <span className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                    Palabras Clave Obligatorias en el Examen
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {currentQuestion.docenteKeywords.map((kw) => (
                      <span
                        key={kw}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-lab-elevated border border-white/[0.08] text-zinc-100 font-mono text-xs"
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-amber-400/80 shrink-0"
                          aria-hidden="true"
                        />
                        {kw}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Navegación de preguntas */}
          <div className="flex items-center justify-between gap-3 pt-4 border-t border-white/[0.08]">
            <button
              type="button"
              disabled={isFirstQuestion}
              onClick={() => dispatch({ type: 'PREV_QUESTION' })}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-lab-elevated border border-white/[0.08] hover:border-white/[0.15] disabled:opacity-40 disabled:pointer-events-none text-zinc-200 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 lab-transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Pregunta Anterior
            </button>

            <button
              type="button"
              disabled={isLastQuestion}
              onClick={() => dispatch({ type: 'NEXT_QUESTION' })}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:pointer-events-none text-white text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 lab-transition"
            >
              Siguiente Pregunta
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
