(() => {
  const fileInput = document.getElementById('file-input');
  const dropZone = document.getElementById('drop-zone');
  const browseButton = document.getElementById('browse-button');
  const uploadError = document.getElementById('upload-error');
  const dataPanel = document.getElementById('data-panel');
  const fileName = document.getElementById('data-title');
  const fileMeta = document.getElementById('data-meta');
  const recordCount = document.getElementById('record-count');
  const searchInput = document.getElementById('search-input');
  const tableHead = document.getElementById('table-head');
  const tableBody = document.getElementById('table-body');
  const emptyState = document.getElementById('empty-state');
  const pageSummary = document.getElementById('page-summary');
  const pageIndicator = document.getElementById('page-indicator');
  const previousPage = document.getElementById('previous-page');
  const nextPage = document.getElementById('next-page');
  const pageSize = 25;

  let headers = [];
  let rows = [];
  let page = 1;
  let sortColumn = -1;
  let sortDirection = 1;

  browseButton.addEventListener('click', () => fileInput.click());
  document.getElementById('change-file-button').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    if (fileInput.files.length) loadFile(fileInput.files[0]);
  });
  searchInput.addEventListener('input', () => {
    page = 1;
    renderTable();
  });
  previousPage.addEventListener('click', () => {
    page -= 1;
    renderTable();
  });
  nextPage.addEventListener('click', () => {
    page += 1;
    renderTable();
  });

  dropZone.addEventListener('dragover', (event) => {
    event.preventDefault();
    dropZone.classList.add('is-dragging');
  });
  dropZone.addEventListener('dragleave', (event) => {
    if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove('is-dragging');
  });
  dropZone.addEventListener('drop', (event) => {
    event.preventDefault();
    dropZone.classList.remove('is-dragging');
    if (event.dataTransfer.files.length) loadFile(event.dataTransfer.files[0]);
  });
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (!dataPanel.hidden) searchInput.focus();
    }
  });

  async function loadFile(file) {
    uploadError.hidden = true;
    dataPanel.hidden = true;
    dropZone.hidden = false;
    const extension = file.name.split('.').pop().toLowerCase();
    if (!['csv', 'tsv', 'txt'].includes(extension)) {
      showError('Please choose a CSV, TSV, or TXT file.');
      fileInput.value = '';
      return;
    }

    try {
      const content = (await file.text()).replace(/^\uFEFF/, '');
      const delimiter = extension === 'tsv' ? '\t' : detectDelimiter(content);
      const parsedRows = parseDelimited(content, delimiter);
      if (!parsedRows.length || parsedRows[0].every((cell) => cell.trim() === '')) {
        throw new Error('This file is empty or does not contain a header row.');
      }

      const columnCount = parsedRows.reduce((count, row) => Math.max(count, row.length), 0);
      headers = Array.from({ length: columnCount }, (_, index) => parsedRows[0][index]?.trim() || `Column ${index + 1}`);
      rows = parsedRows.slice(1).map((row) =>
        Array.from({ length: headers.length }, (_, index) => row[index] ?? '')
      );
      page = 1;
      sortColumn = -1;
      sortDirection = 1;
      searchInput.value = '';
      fileName.textContent = file.name;
      fileMeta.textContent = `${formatBytes(file.size)} · ${delimiter === '\t' ? 'Tab-separated' : 'Comma/semicolon-separated'}`;
      dataPanel.hidden = false;
      dropZone.hidden = true;
      renderTable();
    } catch (error) {
      showError(error instanceof Error ? error.message : 'The file could not be read. Please check its format and try again.');
    } finally {
      fileInput.value = '';
    }
  }

  function detectDelimiter(text) {
    const counts = { ',': 0, '\t': 0, ';': 0 };
    let inQuotes = false;
    for (let index = 0; index < text.length; index += 1) {
      const character = text[index];
      if (character === '"') {
        if (inQuotes && text[index + 1] === '"') index += 1;
        else inQuotes = !inQuotes;
      } else if (!inQuotes && Object.hasOwn(counts, character)) {
        counts[character] += 1;
      } else if (!inQuotes && (character === '\n' || character === '\r')) {
        break;
      }
    }
    return Object.entries(counts).reduce((best, current) => current[1] > best[1] ? current : best, [',', 0])[0];
  }

  function parseDelimited(text, delimiter) {
    const parsed = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let index = 0; index < text.length; index += 1) {
      const character = text[index];
      if (character === '"') {
        if (inQuotes && text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else if (inQuotes) {
          inQuotes = false;
        } else if (field.length === 0) {
          inQuotes = true;
        } else {
          field += character;
        }
      } else if (character === delimiter && !inQuotes) {
        row.push(field);
        field = '';
      } else if ((character === '\n' || character === '\r') && !inQuotes) {
        row.push(field);
        if (row.some((cell) => cell.trim() !== '')) parsed.push(row);
        row = [];
        field = '';
        if (character === '\r' && text[index + 1] === '\n') index += 1;
      } else {
        field += character;
      }
    }

    if (inQuotes) throw new Error('A quoted value is not closed. Check the file and try again.');
    row.push(field);
    if (row.some((cell) => cell.trim() !== '')) parsed.push(row);
    return parsed;
  }

  function renderTable() {
    const query = searchInput.value.trim().toLocaleLowerCase();
    let filteredRows = rows.map((cells, index) => ({ cells, index }));
    if (query) {
      filteredRows = filteredRows.filter(({ cells }) => cells.some((cell) => cell.toLocaleLowerCase().includes(query)));
    }
    if (sortColumn >= 0) {
      filteredRows.sort((left, right) => {
        const a = left.cells[sortColumn].trim();
        const b = right.cells[sortColumn].trim();
        const aNumber = Number(a);
        const bNumber = Number(b);
        const bothNumeric = a !== '' && b !== '' && Number.isFinite(aNumber) && Number.isFinite(bNumber);
        const comparison = bothNumeric ? aNumber - bNumber : a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
        return comparison * sortDirection || left.index - right.index;
      });
    }

    const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize));
    page = Math.min(page, pageCount);
    const visibleRows = filteredRows.slice((page - 1) * pageSize, page * pageSize);
    recordCount.textContent = `${filteredRows.length.toLocaleString()} of ${rows.length.toLocaleString()} rows`;
    pageSummary.textContent = filteredRows.length
      ? `Showing ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, filteredRows.length)} of ${filteredRows.length.toLocaleString()} rows`
      : 'No rows to display';
    pageIndicator.textContent = `${page} / ${pageCount}`;
    previousPage.disabled = page <= 1;
    nextPage.disabled = page >= pageCount;
    emptyState.hidden = filteredRows.length > 0;
    emptyState.textContent = rows.length && query
      ? 'No rows match your search. Try another term.'
      : 'This file has no data rows to display.';
    tableBody.hidden = filteredRows.length === 0;

    const headerRow = document.createElement('tr');
    headers.forEach((header, index) => {
      const th = document.createElement('th');
      th.scope = 'col';
      th.setAttribute('aria-sort', sortColumn === index ? (sortDirection === 1 ? 'ascending' : 'descending') : 'none');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'sort-button';
      button.setAttribute('aria-label', `Sort by ${header}`);
      const label = document.createElement('span');
      label.textContent = header;
      const indicator = document.createElement('span');
      indicator.className = 'sort-indicator';
      indicator.setAttribute('aria-hidden', 'true');
      indicator.textContent = sortColumn === index ? (sortDirection === 1 ? '↑' : '↓') : '↕';
      button.append(label, indicator);
      button.addEventListener('click', () => {
        if (sortColumn === index) sortDirection *= -1;
        else {
          sortColumn = index;
          sortDirection = 1;
        }
        renderTable();
      });
      th.append(button);
      headerRow.append(th);
    });
    tableHead.replaceChildren(headerRow);

    const bodyFragment = document.createDocumentFragment();
    visibleRows.forEach(({ cells }) => {
      const tr = document.createElement('tr');
      cells.forEach((cell) => {
        const td = document.createElement('td');
        td.textContent = cell;
        td.title = cell;
        tr.append(td);
      });
      bodyFragment.append(tr);
    });
    tableBody.replaceChildren(bodyFragment);
  }

  function showError(message) {
    uploadError.textContent = message;
    uploadError.hidden = false;
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    const units = ['KB', 'MB', 'GB'];
    let size = bytes / 1024;
    let unit = 0;
    while (size >= 1024 && unit < units.length - 1) {
      size /= 1024;
      unit += 1;
    }
    return `${size.toFixed(size < 10 ? 1 : 0)} ${units[unit]}`;
  }
})();
