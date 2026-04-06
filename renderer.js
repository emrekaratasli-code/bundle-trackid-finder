(function() {
  const state = {
    direction: 'bundle-to-track',
    singleResult: null,
    bulkResults: [],
    bulkDuration: 0,
    bulkSourceType: 'Yapıştırma',
    uploadedFile: null,
    fileData: null,
    sortColumn: 'rowNum',
    sortDirection: 'asc',
    searchQuery: ''
  };

  const elements = {
    navItems: document.querySelectorAll('.nav-item'),
    sections: document.querySelectorAll('.section'),
    directionBtns: document.querySelectorAll('.direction-btn'),
    singleInput: document.getElementById('single-input'),
    singleClearBtn: document.getElementById('single-clear'),
    singleSearchBtn: document.getElementById('single-search-btn'),
    singleResult: document.getElementById('single-result'),
    singleError: document.getElementById('single-error'),
    inputLabel: document.getElementById('input-label'),
    resultBadge: document.getElementById('result-badge'),
    resultValue: document.getElementById('result-value'),
    resultAppName: document.getElementById('result-app-name'),
    resultIdLabel: document.getElementById('result-id-label'),
    resultIdValue: document.getElementById('result-id-value'),
    resultSeller: document.getElementById('result-seller'),
    resultVersion: document.getElementById('result-version'),
    copyResultBtn: document.getElementById('copy-result-btn'),
    openStoreBtn: document.getElementById('open-store-btn'),
    errorMessage: document.getElementById('error-message'),
    bulkPaste: document.getElementById('bulk-paste'),
    pasteCount: document.getElementById('paste-count'),
    uploadZone: document.getElementById('upload-zone'),
    fileInput: document.getElementById('file-input'),
    fileInfo: document.getElementById('file-info'),
    fileName: document.getElementById('file-name'),
    fileRows: document.getElementById('file-rows'),
    fileRemove: document.getElementById('file-remove'),
    bulkSearchBtn: document.getElementById('bulk-search-btn'),
    resultsBody: document.getElementById('results-body'),
    resultsCount: document.getElementById('results-count'),
    resultsSearch: document.getElementById('results-search'),
    statTotal: document.getElementById('stat-total'),
    statFound: document.getElementById('stat-found'),
    statMissing: document.getElementById('stat-missing'),
    statError: document.getElementById('stat-error'),
    exportBtn: document.getElementById('export-btn'),
    exportMenu: document.getElementById('export-menu'),
    copyTableBtn: document.getElementById('copy-table-btn'),
    templateBtn: document.getElementById('template-btn'),
    templateMenu: document.getElementById('template-menu'),
    toastContainer: document.getElementById('toast-container'),
    sheetModal: document.getElementById('sheet-modal'),
    sheetSelect: document.getElementById('sheet-select'),
    columnSelect: document.getElementById('column-select'),
    previewTable: document.getElementById('preview-table'),
    confirmSheetBtn: document.getElementById('confirm-sheet-btn'),
    cancelSheetBtn: document.getElementById('cancel-sheet-btn')
  };

  function init() {
    bindEvents();
    updateSingleInputUI();
  }

  function bindEvents() {
    elements.navItems.forEach(item => {
      item.addEventListener('click', () => switchSection(item.dataset.section));
    });

    elements.directionBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.dataset.section) {
          setDirection(btn.dataset.direction);
        } else {
          setDirection(btn.dataset.direction);
        }
      });
    });

    elements.singleInput.addEventListener('input', handleSingleInputChange);
    elements.singleInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') performSingleSearch();
    });
    elements.singleClearBtn.addEventListener('click', clearSingleInput);
    elements.singleSearchBtn.addEventListener('click', performSingleSearch);
    elements.copyResultBtn.addEventListener('click', copySingleResult);
    elements.openStoreBtn.addEventListener('click', openSingleStore);

    elements.bulkPaste.addEventListener('input', updatePasteCount);
    elements.uploadZone.addEventListener('click', () => elements.fileInput.click());
    elements.uploadZone.addEventListener('dragover', handleDragOver);
    elements.uploadZone.addEventListener('dragleave', handleDragLeave);
    elements.uploadZone.addEventListener('drop', handleDrop);
    elements.fileInput.addEventListener('change', handleFileSelect);
    elements.fileRemove.addEventListener('click', removeUploadedFile);
    elements.bulkSearchBtn.addEventListener('click', performBulkSearch);
    elements.resultsSearch.addEventListener('input', handleResultsSearch);

    document.querySelectorAll('.results-table th.sortable').forEach(th => {
      th.addEventListener('click', () => handleSort(th.dataset.sort));
    });

    elements.exportBtn.addEventListener('click', toggleExportMenu);
    document.querySelectorAll('.dropdown-item[data-format]').forEach(item => {
      item.addEventListener('click', () => handleExport(item.dataset.format));
    });

    elements.copyTableBtn.addEventListener('click', copyTableToClipboard);
    elements.templateBtn.addEventListener('click', toggleTemplateMenu);
    document.querySelectorAll('.template-item').forEach(item => {
      item.addEventListener('click', () => downloadTemplate(item.dataset.type));
    });

    elements.sheetSelect.addEventListener('change', handleSheetChange);
    elements.confirmSheetBtn.addEventListener('click', confirmSheetSelection);
    elements.cancelSheetBtn.addEventListener('click', closeSheetModal);

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.export-dropdown')) {
        elements.exportMenu.classList.remove('open');
      }
      if (!e.target.closest('.template-dropdown')) {
        elements.templateMenu.classList.remove('open');
      }
    });
  }

  function switchSection(section) {
    elements.navItems.forEach(item => {
      item.classList.toggle('active', item.dataset.section === section);
    });
    elements.sections.forEach(sec => {
      sec.classList.toggle('active', sec.id === `${section}-section`);
    });
  }

  function setDirection(direction) {
    state.direction = direction;
    elements.directionBtns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.direction === direction);
    });
    updateSingleInputUI();
    clearSingleInput();
    clearBulkResults();
  }

  function updateSingleInputUI() {
    const isBundleToTrack = state.direction === 'bundle-to-track';
    elements.inputLabel.textContent = isBundleToTrack ? 'Bundle ID' : 'Track ID';
    elements.singleInput.placeholder = isBundleToTrack ? 'com.example.app' : '1234567890';
  }

  function handleSingleInputChange() {
    const hasValue = elements.singleInput.value.trim().length > 0;
    elements.singleClearBtn.classList.toggle('visible', hasValue);
  }

  function clearSingleInput() {
    elements.singleInput.value = '';
    elements.singleClearBtn.classList.remove('visible');
    elements.singleResult.classList.add('hidden');
    elements.singleError.classList.add('hidden');
    state.singleResult = null;
  }

  async function performSingleSearch() {
    const value = elements.singleInput.value.trim();
    if (!value) return;

    elements.singleResult.classList.add('hidden');
    elements.singleError.classList.add('hidden');
    elements.singleSearchBtn.disabled = true;

    try {
      let result;
      if (state.direction === 'bundle-to-track') {
        result = await window.trackFinder.lookupTrackId({ bundleId: value });
      } else {
        result = await window.trackFinder.lookupBundleId({ trackId: value });
      }

      if (result && result.status === 'found') {
        state.singleResult = result;
        showSingleResult(result);
      } else {
        const errorMsg = result?.error || (state.direction === 'bundle-to-track' ? 'Bundle ID' : 'Track ID') + ' bulunamadı';
        showSingleError(errorMsg, result?.status || 'not_found');
      }
    } catch (error) {
      showSingleError(error.message || 'Bir hata oluştu', 'error');
    } finally {
      elements.singleSearchBtn.disabled = false;
    }
  }

  function showSingleResult(result) {
    const isBundleToTrack = state.direction === 'bundle-to-track';
    elements.resultBadge.textContent = isBundleToTrack ? 'Track ID' : 'Bundle ID';
    elements.resultValue.textContent = isBundleToTrack ? result.trackId : result.bundleId;
    elements.resultAppName.textContent = result.appName || '-';
    elements.resultIdLabel.textContent = isBundleToTrack ? 'Bundle ID' : 'Track ID';
    elements.resultIdValue.textContent = isBundleToTrack ? result.bundleId : result.trackId;
    elements.resultSeller.textContent = result.sellerName || '-';
    elements.resultVersion.textContent = result.version || '-';
    
    if (result.trackViewUrl) {
      elements.openStoreBtn.href = result.trackViewUrl;
      elements.openStoreBtn.style.display = 'inline-flex';
    } else {
      elements.openStoreBtn.style.display = 'none';
    }

    elements.singleResult.classList.remove('hidden');
    elements.singleError.classList.add('hidden');
  }

  function showSingleError(message, status) {
    elements.errorMessage.textContent = message;
    const errorTitle = elements.singleError.querySelector('h3');
    if (status === 'invalid_format') {
      errorTitle.textContent = 'Geçersiz Format';
    } else if (status === 'empty_value') {
      errorTitle.textContent = 'Boş Değer';
    } else if (status === 'error') {
      errorTitle.textContent = 'İşleme Hatası';
    } else {
      errorTitle.textContent = 'Bulunamadı';
    }
    elements.singleError.classList.remove('hidden');
    elements.singleResult.classList.add('hidden');
  }

  async function copySingleResult() {
    if (!state.singleResult) return;
    const value = state.direction === 'bundle-to-track' 
      ? state.singleResult.trackId 
      : state.singleResult.bundleId;
    
    try {
      await window.trackFinder.copyText(value);
      showToast('Panoya kopyalandı', 'success');
    } catch (error) {
      showToast('Kopyalama başarısız', 'error');
    }
  }

  async function openSingleStore() {
    if (!state.singleResult?.trackViewUrl) return;
    await window.trackFinder.openExternal(state.singleResult.trackViewUrl);
  }

  function updatePasteCount() {
    const lines = elements.bulkPaste.value.split(/\r?\n/).filter(line => line.trim());
    elements.pasteCount.textContent = `${lines.length} satır`;
  }

  function handleDragOver(e) {
    e.preventDefault();
    elements.uploadZone.classList.add('dragover');
  }

  function handleDragLeave(e) {
    e.preventDefault();
    elements.uploadZone.classList.remove('dragover');
  }

  function handleDrop(e) {
    e.preventDefault();
    elements.uploadZone.classList.remove('dragover');
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  }

  function handleFileSelect(e) {
    const file = e.target.files[0];
    if (file) processFile(file);
  }

  async function processFile(file) {
    const validTypes = ['.xlsx', '.xls', '.csv'];
    const ext = '.' + file.name.split('.').pop().toLowerCase();
    
    if (!validTypes.includes(ext)) {
      showToast('Geçersiz dosya formatı', 'error');
      return;
    }

    try {
      const result = await window.trackFinder.pickExcelFile();
      
      if (!result) {
        return;
      }

      if (result.multiSheet) {
        state.fileData = result;
        showSheetModal(result.sheets);
        return;
      }

      if (result.items && result.items.length > 0) {
        state.uploadedFile = result;
        state.fileData = result;
        state.bulkSourceType = result.items[0]?.sourceType === 'csv' ? 'CSV' : 'Excel';
        elements.fileName.textContent = file.name;
        elements.fileRows.textContent = `${result.items.length} satır tespit edildi`;
        elements.fileInfo.classList.remove('hidden');
        elements.uploadZone.classList.add('hidden');
        showToast(`${result.items.length} kayıt yüklendi`, 'success');
      } else {
        showToast('Dosyada kayıt bulunamadı', 'warning');
      }
    } catch (error) {
      showToast('Dosya işlenemedi: ' + (error.message || ''), 'error');
    }
  }

  function showSheetModal(sheets) {
    elements.sheetSelect.innerHTML = sheets.map(s => 
      `<option value="${s}">${s}</option>`
    ).join('');
    
    handleSheetChange();
    elements.sheetModal.classList.add('open');
  }

  async function handleSheetChange() {
    const sheetName = elements.sheetSelect.value;
    const filePath = state.fileData.filePath;
    
    try {
      const preview = await window.trackFinder.getExcelPreview({ filePath, sheetName });
      
      elements.columnSelect.innerHTML = preview.headers.map((h, i) => 
        `<option value="${i}">${h || `Kolon ${i + 1}`}</option>`
      ).join('');
      
      renderPreview(preview);
    } catch (error) {
      showToast('Önizleme alınamadı', 'error');
    }
  }

  function renderPreview(preview) {
    const headers = preview.headers;
    const rows = preview.rows;
    
    elements.previewTable.innerHTML = `
      <thead>
        <tr>${headers.map(h => `<th>${h || '-'}</th>`).join('')}</tr>
      </thead>
      <tbody>
        ${rows.map(row => `
          <tr>${row.map(cell => `<td>${cell || '-'}</td>`).join('')}</tr>
        `).join('')}
      </tbody>
    `;
  }

  async function confirmSheetSelection() {
    const sheetName = elements.sheetSelect.value;
    const columnIndex = parseInt(elements.columnSelect.value);
    const filePath = state.fileData.filePath;
    
    try {
      const result = await window.trackFinder.selectExcelSheet({ 
        filePath, 
        sheetName, 
        columnIndex 
      });
      
      if (result.items && result.items.length > 0) {
        state.uploadedFile = result;
        state.fileData = result;
        state.bulkSourceType = 'Excel';
        
        const fileName = elements.fileInput.files[0]?.name || state.fileData.fileName;
        elements.fileName.textContent = fileName;
        elements.fileRows.textContent = `${result.items.length} satır tespit edildi`;
        elements.fileInfo.classList.remove('hidden');
        elements.uploadZone.classList.add('hidden');
        
        showToast(`${result.items.length} kayıt yüklendi`, 'success');
      } else {
        showToast('Dosyada kayıt bulunamadı', 'warning');
      }
      
      closeSheetModal();
    } catch (error) {
      showToast('İşlem başarısız: ' + error.message, 'error');
    }
  }

  function closeSheetModal() {
    elements.sheetModal.classList.remove('open');
  }

  function removeUploadedFile() {
    state.uploadedFile = null;
    state.fileData = null;
    elements.fileInput.value = '';
    elements.fileInfo.classList.add('hidden');
    elements.uploadZone.classList.remove('hidden');
  }

  function getBulkInputItems() {
    const pastedLines = elements.bulkPaste.value
      .split(/\r?\n/)
      .map((line, idx) => ({ rowNumber: idx + 1, value: line.trim() }))
      .filter(item => item.value);

    if (pastedLines.length > 0) {
      state.bulkSourceType = 'Yapıştırma';
      return pastedLines;
    }

    if (state.uploadedFile?.items) {
      state.bulkSourceType = state.uploadedFile.sourceType === 'csv' ? 'CSV' : 'Excel';
      return state.uploadedFile.items;
    }

    return [];
  }

  async function performBulkSearch() {
    const items = getBulkInputItems();
    if (items.length === 0) {
      showToast('Sorgulanacak kayıt yok', 'warning');
      return;
    }

    elements.bulkSearchBtn.disabled = true;
    elements.bulkSearchBtn.innerHTML = `
      <svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="12" cy="12" r="10"/>
        <path d="M12 6v6l4 2"/>
      </svg>
      <span>İşleniyor...</span>
    `;

    try {
      let response;
      if (state.direction === 'bundle-to-track') {
        response = await window.trackFinder.lookupBatchTrackId({
          bundleIds: items,
          direction: state.direction
        });
      } else {
        response = await window.trackFinder.lookupBatchBundleId({
          trackIds: items,
          direction: state.direction
        });
      }
      
      state.bulkResults = response.results || [];
      state.bulkDuration = response.duration || 0;
      
      renderBulkResults();
      updateStats();
      showToast(`${state.bulkResults.length} kayıt sorgulandı (${state.bulkDuration}ms)`, 'success');
    } catch (error) {
      showToast('Toplu sorgulama başarısız', 'error');
    } finally {
      elements.bulkSearchBtn.disabled = false;
      elements.bulkSearchBtn.innerHTML = `
        <svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="11" cy="11" r="8"/>
          <path d="M21 21l-4.35-4.35"/>
        </svg>
        <span>Toplu Sorgula</span>
      `;
    }
  }

  function clearBulkResults() {
    state.bulkResults = [];
    state.bulkDuration = 0;
    state.uploadedFile = null;
    state.fileData = null;
    elements.bulkPaste.value = '';
    elements.fileInput.value = '';
    elements.fileInfo.classList.add('hidden');
    elements.uploadZone.classList.remove('hidden');
    updatePasteCount();
    renderBulkResults();
    updateStats();
  }

  function getFilteredResults() {
    let results = [...state.bulkResults];

    if (state.searchQuery) {
      const query = state.searchQuery.toLowerCase();
      results = results.filter(r => 
        (r.appName || '').toLowerCase().includes(query) ||
        (r.bundleId || '').toLowerCase().includes(query) ||
        (r.trackId || '').toLowerCase().includes(query) ||
        (r.error || '').toLowerCase().includes(query)
      );
    }

    results.sort((a, b) => {
      let valA = a[state.sortColumn];
      let valB = b[state.sortColumn];
      
      if (valA === undefined || valA === null) valA = '';
      if (valB === undefined || valB === null) valB = '';
      
      if (typeof valA === 'string') {
        valA = valA.toLowerCase();
        valB = valB.toLowerCase();
      }
      
      if (valA < valB) return state.sortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return state.sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    return results;
  }

  function getStatusLabel(status) {
    const labels = {
      'found': 'Bulundu',
      'not_found': 'Bulunamadı',
      'invalid_format': 'Geçersiz Format',
      'empty_value': 'Boş Değer',
      'error': 'İşleme Hatası'
    };
    return labels[status] || status;
  }

  function renderBulkResults() {
    const results = getFilteredResults();
    
    if (results.length === 0 && state.bulkResults.length === 0) {
      elements.resultsBody.innerHTML = `
        <tr class="empty-row">
          <td colspan="5">
            <div class="empty-state">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                <rect x="3" y="3" width="18" height="18" rx="2"/>
                <path d="M3 9h18M9 21V9"/>
              </svg>
              <p>Henüz sorgulama yapılmadı</p>
            </div>
          </td>
        </tr>
      `;
      elements.resultsCount.textContent = '0 sonuç';
      elements.exportBtn.disabled = true;
      elements.copyTableBtn.disabled = true;
      return;
    }

    const hasResults = state.bulkResults.length > 0;
    elements.exportBtn.disabled = !hasResults;
    elements.copyTableBtn.disabled = !hasResults;
    elements.resultsCount.textContent = `${results.length} / ${state.bulkResults.length} sonuç`;

    elements.resultsBody.innerHTML = results.map(row => {
      const statusClass = row.status === 'found' ? 'found' : 
                         row.status === 'error' ? 'error' : 
                         row.status === 'invalid_format' ? 'invalid' :
                         row.status === 'empty_value' ? 'empty' : 'not_found';
      const statusLabel = getStatusLabel(row.status);
      
      return `
        <tr>
          <td>${row.rowNumber || '-'}</td>
          <td>${row.appName || '-'}</td>
          <td>${row.bundleId || '-'}</td>
          <td>${row.trackId || '-'}</td>
          <td><span class="status-badge ${statusClass}">${statusLabel}</span></td>
        </tr>
      `;
    }).join('');
  }

  function updateStats() {
    const total = state.bulkResults.length;
    const found = state.bulkResults.filter(r => r.status === 'found').length;
    const notFound = state.bulkResults.filter(r => r.status === 'not_found').length;
    const error = state.bulkResults.filter(r => r.status === 'error' || r.status === 'invalid_format' || r.status === 'empty_value').length;

    elements.statTotal.textContent = total;
    elements.statFound.textContent = found;
    elements.statMissing.textContent = notFound;
    elements.statError.textContent = error;
  }

  function handleResultsSearch() {
    state.searchQuery = elements.resultsSearch.value;
    renderBulkResults();
  }

  function handleSort(column) {
    if (state.sortColumn === column) {
      state.sortDirection = state.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      state.sortColumn = column;
      state.sortDirection = 'asc';
    }

    document.querySelectorAll('.results-table th.sortable').forEach(th => {
      th.classList.remove('sorted', 'desc');
      if (th.dataset.sort === column) {
        th.classList.add('sorted');
        if (state.sortDirection === 'desc') th.classList.add('desc');
      }
    });

    renderBulkResults();
  }

  function toggleExportMenu() {
    if (elements.exportBtn.disabled) return;
    elements.exportMenu.classList.toggle('open');
  }

  function toggleTemplateMenu() {
    elements.templateMenu.classList.toggle('open');
  }

  async function handleExport(format) {
    elements.exportMenu.classList.remove('open');
    
    if (state.bulkResults.length === 0) {
      showToast('Dışa aktarılacak veri yok', 'warning');
      return;
    }

    const data = prepareExportData(state.bulkResults);

    try {
      const result = await window.trackFinder.exportToFile({
        format: format,
        data: data,
        direction: state.direction,
        sourceType: state.bulkSourceType,
        duration: state.bulkDuration
      });

      if (result) {
        showToast('Dışa aktarma başarılı', 'success');
      }
    } catch (error) {
      showToast('Dışa aktarma başarısız: ' + (error.message || ''), 'error');
    }
  }

  async function copyTableToClipboard() {
    if (state.bulkResults.length === 0) {
      showToast('Kopyalanacak veri yok', 'warning');
      return;
    }

    const data = prepareExportData(getFilteredResults());

    try {
      await window.trackFinder.copyToClipboard({ data });
      showToast('Tablo panoya kopyalandı', 'success');
    } catch (error) {
      showToast('Kopyalama başarısız', 'error');
    }
  }

  function prepareExportData(results) {
    return results.map(r => ({
      'Uygulama İsmi': r.appName || '',
      'Bundle ID': r.bundleId || '',
      'Track ID': r.trackId || '',
      'Durum': getStatusLabel(r.status),
      'Hata Mesajı': r.error || '',
      'Kaynak Satır': r.rowNumber || ''
    }));
  }

  async function downloadTemplate(type) {
    elements.templateMenu.classList.remove('open');
    
    try {
      const result = await window.trackFinder.downloadTemplate({ type });
      if (result) {
        showToast('Şablon indirildi', 'success');
      }
    } catch (error) {
      showToast('Şablon indirilemedi', 'error');
    }
  }

  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    const iconSvg = type === 'success' 
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><polyline points="22,4 12,14.01 9,11.01"/></svg>'
      : type === 'error'
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M15 9l-6 6M9 9l6 6"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>';

    toast.innerHTML = iconSvg + `<span>${message}</span>`;
    elements.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(100%)';
      setTimeout(() => toast.remove(), 200);
    }, 3000);
  }

  init();
})();
