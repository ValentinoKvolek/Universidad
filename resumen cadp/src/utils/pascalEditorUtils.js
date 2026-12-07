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
