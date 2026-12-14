editor.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.isComposing || e.keyCode === 229) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        clearTimeout(outsideTimer);
        commit(false);
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        if (e.altKey) {
          if (isVertical) {
            const sel = window.getSelection();
            const range = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
            if (range && !range.collapsed) range.deleteContents();

            const allCols = Array.from(editor.querySelectorAll('.vs-v-col'));
            let targetColIdx = allCols.length - 1;
            let splitCharOffset = null;

            if (range && allCols.length > 0) {
              // 1. 找出游標目前落在哪一欄 (.vs-v-col)
              let foundIdx = allCols.findIndex(col => col === range.startContainer || col.contains(range.startContainer));
              if (foundIdx === -1 && range.startContainer === editor) {
                foundIdx = Math.min(allCols.length - 1, Math.max(0, range.startOffset - 1));
              }
              if (foundIdx !== -1) {
                targetColIdx = foundIdx;
                // 2. 計算從該欄開頭到游標位置共有幾個字元
                const preRange = document.createRange();
                preRange.selectNodeContents(allCols[targetColIdx]);
                preRange.setEnd(range.startContainer, range.startOffset);
                splitCharOffset = Array.from(preRange.toString().replace(/\r?\n/g, '')).length;
              }
            }

            // 3. 直接用字串切片將游標前後拆成兩欄，並原地插入在下一欄（左側）
            const lineTexts = allCols.map(c => (c.textContent || '').replace(/\r?\n/g, ''));
            if (lineTexts.length === 0) lineTexts.push('');

            const currentLineChars = Array.from(lineTexts[targetColIdx] || '');
            const cutPos = splitCharOffset !== null ? splitCharOffset : currentLineChars.length;
            const beforeStr = currentLineChars.slice(0, cutPos).join('');
            const afterStr = currentLineChars.slice(cutPos).join('');

            lineTexts.splice(targetColIdx, 1, beforeStr, afterStr);
            populateEditorLines(lineTexts.join('\n'), lockedScreenRect.scale);

            // 4. 將游標精準定位到拆分出來的新欄（targetColIdx + 1）最開頭
            const updatedCols = Array.from(editor.querySelectorAll('.vs-v-col'));
            const nextCol = updatedCols[targetColIdx + 1];
            if (nextCol && sel) {
              const nextRange = document.createRange();
              const firstCharDiv = nextCol.firstChild;
              if (firstCharDiv && firstCharDiv.firstChild && firstCharDiv.firstChild.nodeType === 3) {
                nextRange.setStart(firstCharDiv.firstChild, 0);
              } else {
                nextRange.setStart(nextCol, 0);
              }
              nextRange.collapse(true);
              sel.removeAllRanges();
              sel.addRange(nextRange);
            }

            editor.dispatchEvent(new Event('input'));
          } else {
            document.execCommand('insertText', false, '\n');
          }
        } else {
          clearTimeout(outsideTimer);
          commit(true);
        }
      }
    });
