const INDENT_UNIT = '  ';
const LEADING_INDENT_RE = /^(?: {1,2}|\t)/;

/**
 * Normalizes and clamps a selection range to valid string bounds.
 *
 * @param {number} selectionStart
 * @param {number} selectionEnd
 * @param {number} length
 * @returns {{ start: number, end: number }}
 */
function normalizeSelection(selectionStart, selectionEnd, length) {
  const rawStart = Number.isFinite(selectionStart) ? Math.trunc(selectionStart) : 0;
  const rawEnd = Number.isFinite(selectionEnd) ? Math.trunc(selectionEnd) : rawStart;
  const clampedStart = Math.max(0, Math.min(length, rawStart));
  const clampedEnd = Math.max(0, Math.min(length, rawEnd));

  return {
    start: Math.min(clampedStart, clampedEnd),
    end: Math.max(clampedStart, clampedEnd)
  };
}

/**
 * Computes the character range [blockStart, blockEnd] of the lines covered by [start, end],
 * excluding a trailing line when end sits immediately after a newline in a non-collapsed selection.
 *
 * @param {string} source
 * @param {number} start
 * @param {number} end
 * @returns {{ blockStart: number, blockEnd: number }}
 */
function getCoveredLineBlock(source, start, end) {
  const blockStart = start === 0 ? 0 : source.lastIndexOf('\n', start - 1) + 1;
  const effectiveEnd = end > start && source[end - 1] === '\n' ? end - 1 : end;
  const nextNewline = source.indexOf('\n', effectiveEnd);
  const blockEnd = nextNewline === -1 ? source.length : nextNewline;

  return { blockStart, blockEnd };
}

/**
 * Applies multi-line outdentation (up to 2 spaces or 1 tab per line) and adjusts selection
 * boundaries without crossing line breaks.
 *
 * @param {string} source
 * @param {number} start
 * @param {number} end
 * @returns {{ nextCode: string, nextStart: number, nextEnd: number }}
 */
function applyOutdent(source, start, end) {
  const { blockStart, blockEnd } = getCoveredLineBlock(source, start, end);
  const lines = source.slice(blockStart, blockEnd).split('\n');

  let oldOffset = blockStart;
  let newOffset = blockStart;
  let totalRemoved = 0;
  let nextStart = start;
  let nextEnd = end;
  let startMapped = false;
  let endMapped = false;

  const updatedLines = lines.map((line) => {
    const lineOldStart = oldOffset;
    const lineOldEnd = lineOldStart + line.length;
    const match = line.match(LEADING_INDENT_RE);
    const removed = match ? match[0].length : 0;
    const updatedLine = removed > 0 ? line.slice(removed) : line;

    if (!startMapped && start >= lineOldStart && start <= lineOldEnd) {
      nextStart = newOffset + Math.max(0, start - lineOldStart - removed);
      startMapped = true;
    }

    if (!endMapped && end >= lineOldStart && end <= lineOldEnd) {
      nextEnd = newOffset + Math.max(0, end - lineOldStart - removed);
      endMapped = true;
    }

    totalRemoved += removed;
    oldOffset = lineOldEnd + 1;
    newOffset += updatedLine.length + 1;

    return updatedLine;
  });

  if (!endMapped && end > blockEnd) {
    nextEnd = end - totalRemoved;
  }

  const nextBlock = updatedLines.join('\n');
  const nextCode = source.slice(0, blockStart) + nextBlock + source.slice(blockEnd);

  return { nextCode, nextStart, nextEnd };
}

/**
 * Pure helper to indent or outdent Pascal code using 2-space indentation.
 *
 * @param {string} code
 * @param {number} selectionStart
 * @param {number} selectionEnd
 * @param {boolean} [isShift=false]
 * @returns {{ nextCode: string, nextStart: number, nextEnd: number }}
 */
export function applyTabIndent(code, selectionStart, selectionEnd, isShift = false) {
  const source = typeof code === 'string' ? code : String(code ?? '');
  const { start, end } = normalizeSelection(selectionStart, selectionEnd, source.length);

  if (isShift) {
    return applyOutdent(source, start, end);
  }

  if (start === end) {
    const nextCode = source.slice(0, start) + INDENT_UNIT + source.slice(end);
    const nextCursor = start + INDENT_UNIT.length;
    return {
      nextCode,
      nextStart: nextCursor,
      nextEnd: nextCursor
    };
  }

  const { blockStart, blockEnd } = getCoveredLineBlock(source, start, end);
  const nextBlock = source
    .slice(blockStart, blockEnd)
    .split('\n')
    .map((line) => INDENT_UNIT + line)
    .join('\n');

  const nextCode = source.slice(0, blockStart) + nextBlock + source.slice(blockEnd);

  return {
    nextCode,
    nextStart: blockStart,
    nextEnd: blockStart + nextBlock.length
  };
}

export const MAX_EDITOR_HISTORY = 100;

/**
 * Normalizes the maximum number of entries retained in editor history.
 *
 * @param {number} [maxEntries]
 * @returns {number}
 */
function normalizeMaxEntries(maxEntries) {
  if (Number.isFinite(maxEntries) && Math.trunc(maxEntries) >= 1) {
    return Math.trunc(maxEntries);
  }
  return MAX_EDITOR_HISTORY;
}

/**
 * Normalizes a snapshot object or raw code/selection arguments into `{ code, selectionStart, selectionEnd }`.
 *
 * @param {string|{ code: string, selectionStart?: number, selectionEnd?: number }} snapshotOrCode
 * @param {number} [selectionStart=0]
 * @param {number} [selectionEnd]
 * @returns {{ code: string, selectionStart: number, selectionEnd: number }}
 */
function normalizeSnapshot(snapshotOrCode, selectionStart = 0, selectionEnd) {
  const isObject = snapshotOrCode !== null && typeof snapshotOrCode === 'object';
  const rawCode = isObject ? snapshotOrCode.code : snapshotOrCode;
  const code = typeof rawCode === 'string' ? rawCode : String(rawCode ?? '');

  const rawStart = isObject ? snapshotOrCode.selectionStart : selectionStart;
  const rawEnd = isObject ? snapshotOrCode.selectionEnd : selectionEnd;

  const parsedStart = Number.isFinite(rawStart) ? Math.trunc(rawStart) : 0;
  const parsedEnd = Number.isFinite(rawEnd) ? Math.trunc(rawEnd) : parsedStart;

  return {
    code,
    selectionStart: Math.max(0, Math.min(code.length, parsedStart)),
    selectionEnd: Math.max(0, Math.min(code.length, parsedEnd))
  };
}

/**
 * Returns a fresh `{ code, selectionStart, selectionEnd }` copy of a snapshot.
 *
 * @param {{ code: string, selectionStart: number, selectionEnd: number }} snapshot
 * @returns {{ code: string, selectionStart: number, selectionEnd: number }}
 */
function cloneSnapshot(snapshot) {
  return {
    code: snapshot.code,
    selectionStart: snapshot.selectionStart,
    selectionEnd: snapshot.selectionEnd
  };
}

/**
 * Creates a pure, immutable editor history stack, optionally seeded with an initial snapshot or code.
 *
 * @param {string|{ code: string, selectionStart?: number, selectionEnd?: number }|null} [initialSnapshot]
 * @param {number|{ maxEntries?: number }} [selectionStartOrOptions]
 * @param {number} [selectionEnd]
 * @param {number} [maxEntries]
 * @returns {{ entries: Array<{ code: string, selectionStart: number, selectionEnd: number }>, index: number, maxEntries: number }}
 */
export function createEditorHistory(
  initialSnapshot,
  selectionStartOrOptions,
  selectionEnd,
  maxEntries
) {
  const isSnapshotObject = initialSnapshot !== null && typeof initialSnapshot === 'object';
  const hasInitial = initialSnapshot !== undefined && initialSnapshot !== null;
  const isOptionsObject =
    typeof selectionStartOrOptions === 'object' && selectionStartOrOptions !== null;

  let resolvedLimit = maxEntries;
  if (isOptionsObject) {
    resolvedLimit = selectionStartOrOptions.maxEntries;
  } else if ((!hasInitial || isSnapshotObject) && selectionStartOrOptions !== undefined) {
    resolvedLimit = selectionStartOrOptions;
  }

  const limit = normalizeMaxEntries(resolvedLimit);
  if (!hasInitial) {
    return {
      entries: [],
      index: -1,
      maxEntries: limit
    };
  }

  const normalized = isSnapshotObject
    ? normalizeSnapshot(initialSnapshot)
    : normalizeSnapshot(
        initialSnapshot,
        typeof selectionStartOrOptions === 'number' ? selectionStartOrOptions : 0,
        selectionEnd
      );

  return {
    entries: [normalized],
    index: 0,
    maxEntries: limit
  };
}

/**
 * Pushes a new snapshot onto the history stack, discarding any pending redo branch
 * and evicting the oldest entries when exceeding the configured capacity.
 *
 * @param {{ entries: Array<{ code: string, selectionStart: number, selectionEnd: number }>, index: number, maxEntries?: number }|null|undefined} history
 * @param {string|{ code: string, selectionStart?: number, selectionEnd?: number }} snapshot
 * @param {number} [maxEntries]
 * @returns {{ entries: Array<{ code: string, selectionStart: number, selectionEnd: number }>, index: number, maxEntries: number }}
 */
export function pushHistorySnapshot(history, snapshot, maxEntries) {
  const limit =
    Number.isInteger(maxEntries) && maxEntries >= 1
      ? maxEntries
      : normalizeMaxEntries(history?.maxEntries);
  const existingEntries = Array.isArray(history?.entries) ? history.entries : [];
  const currentIndex = Number.isInteger(history?.index) ? history.index : -1;
  const activeSliceEnd = Math.max(0, Math.min(existingEntries.length, currentIndex + 1));

  const nextEntries = existingEntries.slice(0, activeSliceEnd).map(cloneSnapshot);
  nextEntries.push(normalizeSnapshot(snapshot));

  const trimmedEntries =
    nextEntries.length > limit
      ? nextEntries.slice(nextEntries.length - limit)
      : nextEntries;

  return {
    entries: trimmedEntries,
    index: trimmedEntries.length - 1,
    maxEntries: limit
  };
}

/**
 * Reports whether an undo step is available in the given history stack.
 *
 * @param {{ entries: Array<unknown>, index: number }|null|undefined} history
 * @returns {boolean}
 */
export function canUndoHistory(history) {
  return Boolean(
    history &&
      Array.isArray(history.entries) &&
      Number.isInteger(history.index) &&
      history.index > 0 &&
      history.index < history.entries.length
  );
}

/**
 * Reports whether a redo step is available in the given history stack.
 *
 * @param {{ entries: Array<unknown>, index: number }|null|undefined} history
 * @returns {boolean}
 */
export function canRedoHistory(history) {
  return Boolean(
    history &&
      Array.isArray(history.entries) &&
      Number.isInteger(history.index) &&
      history.index >= 0 &&
      history.index < history.entries.length - 1
  );
}

/**
 * Moves the history cursor by one step (`-1` for undo, `+1` for redo) without mutating input.
 *
 * @param {{ entries: Array<{ code: string, selectionStart: number, selectionEnd: number }>, index: number, maxEntries?: number }|null|undefined} history
 * @param {-1|1} delta
 * @returns {{ history: { entries: Array<{ code: string, selectionStart: number, selectionEnd: number }>, index: number, maxEntries: number }, snapshot: { code: string, selectionStart: number, selectionEnd: number } }|null}
 */
function stepHistory(history, delta) {
  const canStep = delta < 0 ? canUndoHistory(history) : canRedoHistory(history);
  if (!canStep) {
    return null;
  }

  const nextIndex = history.index + delta;
  const nextEntries = history.entries.map(cloneSnapshot);
  const snapshot = cloneSnapshot(nextEntries[nextIndex]);

  return {
    history: {
      entries: nextEntries,
      index: nextIndex,
      maxEntries: normalizeMaxEntries(history.maxEntries)
    },
    snapshot
  };
}

/**
 * Steps backward one snapshot in history without mutating the input history.
 * Returns `{ history, snapshot }` or `null` when at the oldest snapshot.
 *
 * @param {{ entries: Array<{ code: string, selectionStart: number, selectionEnd: number }>, index: number, maxEntries?: number }|null|undefined} history
 * @returns {{ history: { entries: Array<{ code: string, selectionStart: number, selectionEnd: number }>, index: number, maxEntries: number }, snapshot: { code: string, selectionStart: number, selectionEnd: number } }|null}
 */
export function undoHistory(history) {
  return stepHistory(history, -1);
}

/**
 * Steps forward one snapshot in history without mutating the input history.
 * Returns `{ history, snapshot }` or `null` when at the newest snapshot.
 *
 * @param {{ entries: Array<{ code: string, selectionStart: number, selectionEnd: number }>, index: number, maxEntries?: number }|null|undefined} history
 * @returns {{ history: { entries: Array<{ code: string, selectionStart: number, selectionEnd: number }>, index: number, maxEntries: number }, snapshot: { code: string, selectionStart: number, selectionEnd: number } }|null}
 */
export function redoHistory(history) {
  return stepHistory(history, 1);
}
