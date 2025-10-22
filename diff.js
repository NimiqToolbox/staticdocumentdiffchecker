'use strict';

(function (global, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    global.DiffEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  const defaultOptions = {
    ignoreCase: false,
    trimWhitespace: true,
  };

  const normalizeLineEndings = (text) =>
    text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  const escapeHtml = (text = '') =>
    text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const prepareLines = (text, options) => {
    const normalized = normalizeLineEndings(text);
    const rawLines = normalized.split('\n');

    return rawLines.map((line) => {
      const trimmed = options.trimWhitespace ? line.trim() : line;
      const comparable = options.ignoreCase ? trimmed.toLowerCase() : trimmed;

      return {
        raw: line,
        cmp: comparable,
      };
    });
  };

  const buildLcsTable = (a, b, accessor) => {
    const m = a.length;
    const n = b.length;
    const table = Array.from({ length: m + 1 }, () =>
      new Array(n + 1).fill(0)
    );

    for (let i = m - 1; i >= 0; i -= 1) {
      for (let j = n - 1; j >= 0; j -= 1) {
        if (accessor(a[i]) === accessor(b[j])) {
          table[i][j] = table[i + 1][j + 1] + 1;
        } else {
          table[i][j] = Math.max(table[i + 1][j], table[i][j + 1]);
        }
      }
    }

    return table;
  };

  const normalizeOperations = (ops) => {
    const segments = [];
    let index = 0;

    while (index < ops.length) {
      const current = ops[index];

      if (current.type === 'equal') {
        const originalLines = [];
        const revisedLines = [];

        while (index < ops.length && ops[index].type === 'equal') {
          originalLines.push(ops[index].original.raw);
          revisedLines.push(ops[index].revised.raw);
          index += 1;
        }

        segments.push({
          type: 'equal',
          originalLines,
          revisedLines,
        });
      } else if (current.type === 'delete') {
        const originalLines = [];

        while (index < ops.length && ops[index].type === 'delete') {
          originalLines.push(ops[index].original.raw);
          index += 1;
        }

        if (index < ops.length && ops[index].type === 'insert') {
          const revisedLines = [];

          while (index < ops.length && ops[index].type === 'insert') {
            revisedLines.push(ops[index].revised.raw);
            index += 1;
          }

          segments.push({
            type: 'replace',
            originalLines,
            revisedLines,
          });
        } else {
          segments.push({
            type: 'delete',
            originalLines,
            revisedLines: [],
          });
        }
      } else if (current.type === 'insert') {
        const revisedLines = [];

        while (index < ops.length && ops[index].type === 'insert') {
          revisedLines.push(ops[index].revised.raw);
          index += 1;
        }

        segments.push({
          type: 'insert',
          originalLines: [],
          revisedLines,
        });
      }
    }

    return segments;
  };

  const diffLines = (originalText, revisedText, opts = {}) => {
    const options = {
      ...defaultOptions,
      ...opts,
    };

    const originalLines = prepareLines(originalText, options);
    const revisedLines = prepareLines(revisedText, options);
    const table = buildLcsTable(originalLines, revisedLines, (line) => line.cmp);

    const operations = [];
    let i = 0;
    let j = 0;

    while (i < originalLines.length && j < revisedLines.length) {
      if (originalLines[i].cmp === revisedLines[j].cmp) {
        operations.push({
          type: 'equal',
          original: originalLines[i],
          revised: revisedLines[j],
        });
        i += 1;
        j += 1;
      } else if (table[i + 1][j] >= table[i][j + 1]) {
        operations.push({
          type: 'delete',
          original: originalLines[i],
          revised: revisedLines[j],
        });
        i += 1;
      } else {
        operations.push({
          type: 'insert',
          original: originalLines[i],
          revised: revisedLines[j],
        });
        j += 1;
      }
    }

    while (i < originalLines.length) {
      operations.push({
        type: 'delete',
        original: originalLines[i],
        revised: { raw: '', cmp: '' },
      });
      i += 1;
    }

    while (j < revisedLines.length) {
      operations.push({
        type: 'insert',
        original: { raw: '', cmp: '' },
        revised: revisedLines[j],
      });
      j += 1;
    }

    const rawSegments = normalizeOperations(operations);
    const detailedSegments = [];
    const additions = [];
    const deletions = [];
    const stats = {
      addedLines: 0,
      removedLines: 0,
      modifiedLines: 0,
      equalLines: 0,
      changeBlocks: 0,
    };

    let originalLineCursor = 1;
    let revisedLineCursor = 1;

    rawSegments.forEach((segment) => {
      const type = segment.type;
      const originalLineNumbers = [];
      const revisedLineNumbers = [];

      if (type === 'equal') {
        const count = segment.originalLines.length;
        for (let idx = 0; idx < count; idx += 1) {
          originalLineNumbers.push(originalLineCursor);
          revisedLineNumbers.push(revisedLineCursor);
          originalLineCursor += 1;
          revisedLineCursor += 1;
        }
        stats.equalLines += count;
      } else if (type === 'delete') {
        segment.originalLines.forEach((line) => {
          originalLineNumbers.push(originalLineCursor);
          deletions.push({
            lineNumber: originalLineCursor,
            content: line,
          });
          originalLineCursor += 1;
        });
        stats.removedLines += segment.originalLines.length;
        stats.changeBlocks += 1;
      } else if (type === 'insert') {
        segment.revisedLines.forEach((line) => {
          revisedLineNumbers.push(revisedLineCursor);
          additions.push({
            lineNumber: revisedLineCursor,
            content: line,
          });
          revisedLineCursor += 1;
        });
        stats.addedLines += segment.revisedLines.length;
        stats.changeBlocks += 1;
      } else if (type === 'replace') {
        segment.originalLines.forEach((line) => {
          originalLineNumbers.push(originalLineCursor);
          deletions.push({
            lineNumber: originalLineCursor,
            content: line,
          });
          originalLineCursor += 1;
        });
        segment.revisedLines.forEach((line) => {
          revisedLineNumbers.push(revisedLineCursor);
          additions.push({
            lineNumber: revisedLineCursor,
            content: line,
          });
          revisedLineCursor += 1;
        });
        stats.removedLines += segment.originalLines.length;
        stats.addedLines += segment.revisedLines.length;
        stats.modifiedLines += Math.max(
          segment.originalLines.length,
          segment.revisedLines.length
        );
        stats.changeBlocks += 1;
      }

      detailedSegments.push({
        type,
        originalLines: segment.originalLines.slice(),
        revisedLines: segment.revisedLines.slice(),
        originalLineNumbers,
        revisedLineNumbers,
      });
    });

    const summary = formatSummary(stats);

    return {
      segments: detailedSegments,
      additions,
      deletions,
      stats,
      summary,
      originalLineCount: originalLineCursor - 1,
      revisedLineCount: revisedLineCursor - 1,
    };
  };

  const diffChars = (originalLine, revisedLine) => {
    const originalChars = originalLine.split('');
    const revisedChars = revisedLine.split('');
    const table = buildLcsTable(originalChars, revisedChars, (char) => char);
    const operations = [];
    let i = 0;
    let j = 0;

    while (i < originalChars.length && j < revisedChars.length) {
      if (originalChars[i] === revisedChars[j]) {
        operations.push({ type: 'equal', value: originalChars[i] });
        i += 1;
        j += 1;
      } else if (table[i + 1][j] >= table[i][j + 1]) {
        operations.push({ type: 'delete', value: originalChars[i] });
        i += 1;
      } else {
        operations.push({ type: 'insert', value: revisedChars[j] });
        j += 1;
      }
    }

    while (i < originalChars.length) {
      operations.push({ type: 'delete', value: originalChars[i] });
      i += 1;
    }

    while (j < revisedChars.length) {
      operations.push({ type: 'insert', value: revisedChars[j] });
      j += 1;
    }

    return operations;
  };

  const formatLineDiff = (originalLine, revisedLine) => {
    const original = typeof originalLine === 'string' ? originalLine : '';
    const revised = typeof revisedLine === 'string' ? revisedLine : '';

    if (original === '' && revised === '') {
      return {
        originalHtml: '',
        revisedHtml: '',
      };
    }

    if (original === revised) {
      const escaped = escapeHtml(original);
      return {
        originalHtml: escaped,
        revisedHtml: escaped,
      };
    }

    const charOps = diffChars(original, revised);
    let originalHtml = '';
    let revisedHtml = '';

    charOps.forEach((op) => {
      if (op.type === 'equal') {
        const escaped = escapeHtml(op.value);
        originalHtml += escaped;
        revisedHtml += escaped;
      } else if (op.type === 'delete') {
        originalHtml += `<span class="char-delete">${escapeHtml(op.value)}</span>`;
      } else if (op.type === 'insert') {
        revisedHtml += `<span class="char-insert">${escapeHtml(op.value)}</span>`;
      }
    });

    return {
      originalHtml,
      revisedHtml,
    };
  };

  const formatSummary = (stats) => {
    if (stats.changeBlocks === 0) {
      return 'No differences found. Documents are identical.';
    }

    const parts = [];

    if (stats.addedLines > 0) {
      parts.push(
        `${stats.addedLines} addition${stats.addedLines === 1 ? '' : 's'}`
      );
    }
    if (stats.removedLines > 0) {
      parts.push(
        `${stats.removedLines} deletion${stats.removedLines === 1 ? '' : 's'}`
      );
    }
    if (stats.modifiedLines > 0) {
      parts.push(
        `${stats.modifiedLines} modification${stats.modifiedLines === 1 ? '' : 's'}`
      );
    }

    const changeBlocks = `${stats.changeBlocks} change block${
      stats.changeBlocks === 1 ? '' : 's'
    }`;

    return `Detected ${parts.join(', ')} across ${changeBlocks}.`;
  };

  return {
    diffLines,
    formatLineDiff,
    escapeHtml,
  };
});
