'use strict';

(function () {
  const diffApi = (typeof window !== 'undefined' && window.DiffEngine) || null;

  if (!diffApi) {
    throw new Error('Diff engine failed to load. Ensure diff.js is included.');
  }

  const { diffLines, formatLineDiff, escapeHtml } = diffApi;

  const originalInput = document.getElementById('originalText');
  const revisedInput = document.getElementById('revisedText');
  const summaryNode = document.getElementById('summary');
  const diffMetaNode = document.getElementById('diffMeta');
  const diffSplitNode = document.getElementById('diffSplit');
  const additionsPanel = document.getElementById('additionsPanel');
  const deletionsPanel = document.getElementById('deletionsPanel');
  const compareButton = document.getElementById('compareButton');
  const clearButton = document.getElementById('clearButton');
  const ignoreCaseToggle = document.getElementById('ignoreCaseToggle');
  const ignoreWhitespaceToggle = document.getElementById(
    'ignoreWhitespaceToggle'
  );

  const formatLineNumber = (value) => {
    if (typeof value !== 'number' || Number.isNaN(value)) {
      return '';
    }
    return String(value);
  };

  const buildLineClass = (baseClass, extraClass) => {
    if (!extraClass) {
      return baseClass;
    }
    return `${baseClass} ${extraClass}`;
  };

  const buildCellContent = (line, html) => {
    if (line === undefined || line === null) {
      return {
        html: '&nbsp;',
        extraClass: 'line-empty',
      };
    }

    if (line === '') {
      return {
        html: '&nbsp;',
        extraClass: 'line-empty',
      };
    }

    const safeHtml = html && html.length > 0 ? html : escapeHtml(line);
    return {
      html: safeHtml,
      extraClass: '',
    };
  };

  const lineSign = (type, side, hasContent) => {
    if (!hasContent) {
      return '';
    }

    if (type === 'insert') {
      return side === 'revised' ? '+' : '';
    }
    if (type === 'delete') {
      return side === 'original' ? '-' : '';
    }
    if (type === 'replace') {
      return side === 'original' ? '-' : '+';
    }
    return '';
  };

  const getOptions = () => ({
    ignoreCase: ignoreCaseToggle.checked,
    trimWhitespace: ignoreWhitespaceToggle.checked,
  });

  const markEmptyOutputs = () => {
    diffSplitNode.classList.add('empty');
    diffSplitNode.innerHTML = '';
    diffMetaNode.textContent = '';
    additionsPanel.innerHTML = '';
    deletionsPanel.innerHTML = '';
    summaryNode.textContent = '';
  };

  const renderMeta = (result) => {
    const metaParts = [
      `Original ${result.originalLineCount} line${
        result.originalLineCount === 1 ? '' : 's'
      }`,
      `Revised ${result.revisedLineCount} line${
        result.revisedLineCount === 1 ? '' : 's'
      }`,
    ];

    const changeParts = [];
    if (result.stats.addedLines > 0) {
      changeParts.push(`+${result.stats.addedLines} added`);
    }
    if (result.stats.removedLines > 0) {
      changeParts.push(`-${result.stats.removedLines} removed`);
    }
    if (result.stats.modifiedLines > 0) {
      changeParts.push(`~${result.stats.modifiedLines} modified`);
    }

    if (changeParts.length > 0) {
      metaParts.push(changeParts.join(' • '));
    }

    metaParts.push(
      `${result.stats.changeBlocks} change block${
        result.stats.changeBlocks === 1 ? '' : 's'
      }`
    );

    diffMetaNode.textContent = metaParts.join(' • ');
  };

  const renderSplitView = (segments) => {
    if (!segments.length) {
      diffSplitNode.classList.add('empty');
      diffSplitNode.innerHTML = '';
      return;
    }

    diffSplitNode.classList.remove('empty');
    const rows = [];

    segments.forEach((segment) => {
      const maxRows = Math.max(
        segment.originalLines.length,
        segment.revisedLines.length,
        1
      );

      for (let idx = 0; idx < maxRows; idx += 1) {
        const originalLine =
          idx < segment.originalLines.length
            ? segment.originalLines[idx]
            : undefined;
        const revisedLine =
          idx < segment.revisedLines.length
            ? segment.revisedLines[idx]
            : undefined;
        const originalNumber =
          idx < segment.originalLineNumbers.length
            ? segment.originalLineNumbers[idx]
            : undefined;
        const revisedNumber =
          idx < segment.revisedLineNumbers.length
            ? segment.revisedLineNumbers[idx]
            : undefined;

        const { originalHtml, revisedHtml } = formatLineDiff(
          originalLine,
          revisedLine
        );

        const originalCell = buildCellContent(originalLine, originalHtml);
        const revisedCell = buildCellContent(revisedLine, revisedHtml);

        rows.push(
          [
            `<div class="split-row line-${segment.type}">`,
            '  <div class="split-cell">',
            `    <span class="line-number">${formatLineNumber(
              originalNumber
            )}</span>`,
            `    <span class="line-sign">${lineSign(
              segment.type,
              'original',
              originalLine !== undefined && originalLine !== null
            )}</span>`,
            `    <span class="${buildLineClass(
              'line-text',
              originalCell.extraClass
            )}">${originalCell.html}</span>`,
            '  </div>',
            '  <div class="split-cell">',
            `    <span class="line-number">${formatLineNumber(
              revisedNumber
            )}</span>`,
            `    <span class="line-sign">${lineSign(
              segment.type,
              'revised',
              revisedLine !== undefined && revisedLine !== null
            )}</span>`,
            `    <span class="${buildLineClass(
              'line-text',
              revisedCell.extraClass
            )}">${revisedCell.html}</span>`,
            '  </div>',
            '</div>',
          ].join('\n')
        );
      }
    });

    diffSplitNode.innerHTML = rows.join('\n');
  };

  const renderChangeList = (items, container, variant) => {
    if (!items.length) {
      container.innerHTML = '';
      return;
    }

    const marker = variant === 'addition' ? '+' : '-';

    const html = items
      .map((item) => {
        const content = item.content.length
          ? escapeHtml(item.content)
          : '&nbsp;';
        return [
          `<div class="change-item ${variant}">`,
          `  <span class="badge">${marker}${item.lineNumber}</span>`,
          `  <span class="code">${content}</span>`,
          '</div>',
        ].join('\n');
      })
      .join('\n');

    container.innerHTML = html;
  };

  const runDiff = () => {
    const originalText = originalInput.value;
    const revisedText = revisedInput.value;

    if (!originalText && !revisedText) {
      markEmptyOutputs();
      return;
    }

    const result = diffLines(originalText, revisedText, getOptions());

    summaryNode.textContent = result.summary;
    renderMeta(result);
    renderSplitView(result.segments);
    renderChangeList(result.additions, additionsPanel, 'addition');
    renderChangeList(result.deletions, deletionsPanel, 'deletion');
  };

  const handleClear = () => {
    originalInput.value = '';
    revisedInput.value = '';
    markEmptyOutputs();
    originalInput.focus();
  };

  compareButton.addEventListener('click', runDiff);
  clearButton.addEventListener('click', handleClear);

  [ignoreCaseToggle, ignoreWhitespaceToggle].forEach((toggle) => {
    toggle.addEventListener('change', () => {
      if (originalInput.value || revisedInput.value) {
        runDiff();
      }
    });
  });

  [originalInput, revisedInput].forEach((input) => {
    input.addEventListener('keydown', (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault();
        runDiff();
      }
    });
  });

  markEmptyOutputs();
})();
