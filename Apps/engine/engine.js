// ============================
// STATE
// ============================
let records = [];
let mediaStore = {};
let currentMediaTarget = null;
let activeDropdown = null;
let rootDirHandle = null;

// ============================
// INIT
// ============================
function init() {
  renderAll();
  updateStats();
  bindKeyboard();
  tryRestoreFromIndexedDB();
}

async function tryRestoreFromIndexedDB() {
  const handle = await getStoredHandle();
  if (!handle) { showPickFolderBanner(); return; }
  try {
    const perm = await handle.queryPermission({ mode: 'readwrite' });
    if (perm === 'granted') {
      rootDirHandle = handle;
      updateFolderName();
      hideFolderBanner();
      await loadFromDisk();
      return;
    }
  } catch(e) {}
  showReconnectBanner(handle);
}

async function getStoredHandle() {
  return new Promise(res => {
    const req = indexedDB.open('manut_fs', 1);
    req.onupgradeneeded = e => e.target.result.createObjectStore('handles');
    req.onsuccess = e => {
      const db = e.target.result;
      const tx = db.transaction('handles', 'readonly');
      const get = tx.objectStore('handles').get('root');
      get.onsuccess = () => res(get.result || null);
      get.onerror = () => res(null);
    };
    req.onerror = () => res(null);
  });
}

// ============================
// FOLDER BANNERS
// ============================
function showPickFolderBanner() {
  if (document.getElementById('folder-banner')) return;
  const banner = document.createElement('div');
  banner.id = 'folder-banner';
  banner.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99998;background:#0a1f1a;border-bottom:1px solid #00c9a7;color:#00c9a7;font-family:IBM Plex Sans,sans-serif;font-size:12px;padding:8px 16px;display:flex;align-items:center;gap:12px;';
  const svgIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>';
  const txt = document.createElement('span');
  txt.innerHTML = svgIcon + ' Selecione a <strong>pasta de dados</strong> onde o app vai salvar registros e mídias.';
  const btn = document.createElement('button');
  btn.textContent = '📁 Escolher Pasta';
  btn.style.cssText = 'background:#00c9a7;border:none;color:#000;border-radius:4px;padding:4px 14px;cursor:pointer;font-size:12px;font-weight:600;font-family:inherit;';
  btn.onclick = pickRootFolder;
  const hint = document.createElement('span');
  hint.style.cssText = 'color:#555f73;font-size:11px;';
  hint.textContent = 'Você só precisa fazer isso uma vez.';
  banner.appendChild(txt);
  banner.appendChild(btn);
  banner.appendChild(hint);
  document.body.insertBefore(banner, document.body.firstChild);
}

function showReconnectBanner(handle) {
  const existing = document.getElementById('folder-banner');
  if (existing) existing.remove();
  const banner = document.createElement('div');
  banner.id = 'folder-banner';
  banner.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99998;background:#0a1f1a;border-bottom:1px solid #00c9a7;color:#00c9a7;font-family:IBM Plex Sans,sans-serif;font-size:12px;padding:8px 16px;display:flex;align-items:center;gap:12px;';
  const svgIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>';
  const span = document.createElement('span');
  span.innerHTML = svgIcon + ' Pasta anterior: <strong>' + handle.name + '</strong>. Clique para reconectar.';
  const btnRecon = document.createElement('button');
  btnRecon.textContent = '🔄 Reconectar Pasta';
  btnRecon.style.cssText = 'background:#00c9a7;border:none;color:#000;border-radius:4px;padding:4px 14px;cursor:pointer;font-size:12px;font-weight:600;font-family:inherit;';
  const btnOther = document.createElement('button');
  btnOther.textContent = '📁 Escolher outra';
  btnOther.style.cssText = 'background:transparent;border:1px solid #00c9a7;color:#00c9a7;border-radius:4px;padding:4px 12px;cursor:pointer;font-size:11px;font-family:inherit;';
  btnOther.onclick = pickRootFolder;
  banner.appendChild(span);
  banner.appendChild(btnRecon);
  banner.appendChild(btnOther);
  document.body.insertBefore(banner, document.body.firstChild);
  btnRecon.addEventListener('click', async () => {
    try {
      const perm = await handle.requestPermission({ mode: 'readwrite' });
      if (perm === 'granted') {
        rootDirHandle = handle;
        await saveRootHandle(handle);
        updateFolderName();
        hideFolderBanner();
        await loadFromDisk();
      } else {
        showToast('Permissão negada. Escolha a pasta manualmente.', 'error');
        showPickFolderBanner();
      }
    } catch(e) {
      showToast('Erro: ' + e.message, 'error');
    }
  });
}

function hideFolderBanner() {
  const b = document.getElementById('folder-banner');
  if (b) b.remove();
}

function updateFolderName() {
  const el = document.getElementById('folder-name');
  if (el && rootDirHandle) el.textContent = '📁 ' + rootDirHandle.name;
}

// ============================
// FILE SYSTEM ACCESS API
// ============================
async function pickRootFolder() {
  if (!('showDirectoryPicker' in window)) {
    showToast('Seu navegador não suporta File System Access. Use Chrome ou Edge.', 'error');
    return;
  }
  try {
    rootDirHandle = await window.showDirectoryPicker({ mode: 'readwrite', startIn: 'documents' });
    await saveRootHandle(rootDirHandle);
    hideFolderBanner();
    updateFolderName();
    await loadFromDisk();
    showToast('Pasta conectada: ' + rootDirHandle.name, 'success');
  } catch(e) {
    if (e.name !== 'AbortError') showToast('Erro ao selecionar pasta: ' + e.message, 'error');
  }
}

async function saveRootHandle(handle) {
  return new Promise((res, rej) => {
    const req = indexedDB.open('manut_fs', 1);
    req.onupgradeneeded = e => e.target.result.createObjectStore('handles');
    req.onsuccess = e => {
      const db = e.target.result;
      const tx = db.transaction('handles', 'readwrite');
      tx.objectStore('handles').put(handle, 'root');
      tx.oncomplete = () => res();
      tx.onerror = () => rej();
    };
    req.onerror = () => rej();
  });
}

async function getOrCreateDir(parentHandle, name) {
  return await parentHandle.getDirectoryHandle(name, { create: true });
}

async function writeFile(dirHandle, filename, content) {
  const fh = await dirHandle.getFileHandle(filename, { create: true });
  const w = await fh.createWritable();
  await w.write(content);
  await w.close();
}

async function readFileText(dirHandle, filename) {
  try {
    const fh = await dirHandle.getFileHandle(filename);
    const file = await fh.getFile();
    return await file.text();
  } catch(e) { return null; }
}

function fileToDataUrl(file) {
  return new Promise((res, rej) => {
    const reader = new FileReader();
    reader.onload = e => res(e.target.result);
    reader.onerror = rej;
    reader.readAsDataURL(file);
  });
}

function dataUrlToBlob(dataUrl) {
  const [header, data] = dataUrl.split(',');
  const mime = header.match(/:(.*?);/)[1];
  const binary = atob(data);
  const arr = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) arr[i] = binary.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

function orderDirName(rec) {
  const safe = (rec.nome || 'SemNome').replace(/[^a-zA-Z0-9\u00C0-\u00FF _-]/g, '').slice(0, 30).trim() || 'SemNome';
  return 'Ordem_' + String(rec.num).padStart(4, '0') + '_' + safe;
}

// ============================
// LOAD FROM DISK
// ============================
async function loadFromDisk() {
  if (!rootDirHandle) return;
  try {
    const txt = await readFileText(rootDirHandle, 'registros.json');
    if (txt) {
      records = JSON.parse(txt);
      // Garante compatibilidade com registros antigos sem o campo 'cliente'
      records.forEach(function(r) { if (r.cliente === undefined) r.cliente = ''; });
    } else {
      records = [];
    }
    mediaStore = {};
    for (const rec of records) {
      mediaStore[rec.id] = [];
      try {
        const dirName = orderDirName(rec);
        const orderDir = await rootDirHandle.getDirectoryHandle(dirName).catch(() => null);
        if (!orderDir) continue;
        for await (const [name, fh] of orderDir) {
          if (fh.kind !== 'file') continue;
          if (name === 'info.json') continue;
          const file = await fh.getFile();
          const dataUrl = await fileToDataUrl(file);
          mediaStore[rec.id].push({ name: file.name, type: file.type, dataUrl, _saved: true });
        }
      } catch(e) {}
    }
    renderAll();
    updateStats();
    const now = new Date();
    document.getElementById('last-save').textContent = 'carregado às ' + now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    showToast('Dados carregados: ' + records.length + ' ordem(ns)', 'success');
    await generateXLSX();
  } catch(e) {
    showToast('Erro ao carregar: ' + e.message, 'error');
  }
}

// ============================
// SAVE TO DISK
// ============================
async function saveData() {
  if (!rootDirHandle) {
    showToast('Selecione uma pasta primeiro!', 'error');
    showPickFolderBanner();
    return;
  }
  try {
    await writeFile(rootDirHandle, 'registros.json', JSON.stringify(records, null, 2));
    for (const rec of records) {
      const dirName = orderDirName(rec);
      const orderDir = await getOrCreateDir(rootDirHandle, dirName);
      await writeFile(orderDir, 'info.json', JSON.stringify(rec, null, 2));
      const medias = mediaStore[rec.id] || [];
      for (const m of medias) {
        if (!m._saved) {
          const blob = dataUrlToBlob(m.dataUrl);
          const fh = await orderDir.getFileHandle(m.name, { create: true });
          const w = await fh.createWritable();
          await w.write(blob);
          await w.close();
          m._saved = true;
        }
      }
    }
    const now = new Date();
    document.getElementById('last-save').textContent = 'salvo às ' + now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    showToast('Salvo em: ' + rootDirHandle.name, 'success');
    await generateXLSX();
  } catch(e) {
    showToast('Erro ao salvar: ' + e.message, 'error');
  }
}

// ============================
// GERAR PLANILHA XLSX (SharePoint)
// ============================
async function generateXLSX() {
  if (!rootDirHandle || typeof XLSX === 'undefined') return;
  try {
    const wb = XLSX.utils.book_new();

    // ── Cabeçalhos ──────────────────────────────────────
    const headers = ['Nº', 'Data', 'Tipo', 'Cliente', 'Nome da Máquina', 'N/S 1', 'N/S 2', 'Defeito', 'Solução', 'Status', 'Qtd. Mídias'];

    // ── Linhas de dados ──────────────────────────────────
    const rows = records.map(function(r) {
      const dateParts = (r.date || '').split('-');
      const dateFormatted = dateParts.length === 3
        ? dateParts[2] + '/' + dateParts[1] + '/' + dateParts[0]
        : (r.date || '');
      const midiasQtd = (mediaStore[r.id] || []).length;
      return [
        r.num,
        dateFormatted,
        r.tipo     || '',
        r.cliente  || '',
        r.nome     || '',
        r.ns1      || '',
        r.ns2      || '',
        r.defeito  || '',
        r.solucao  || '',
        r.status   || '',
        midiasQtd
      ];
    });

    const wsData = [headers].concat(rows);
    const ws = XLSX.utils.aoa_to_sheet(wsData);

    // ── Larguras das colunas ─────────────────────────────
    ws['!cols'] = [
      { wch: 6  },  // Nº
      { wch: 12 },  // Data
      { wch: 14 },  // Tipo
      { wch: 22 },  // Cliente
      { wch: 26 },  // Nome da Máquina
      { wch: 18 },  // N/S 1
      { wch: 18 },  // N/S 2
      { wch: 36 },  // Defeito
      { wch: 36 },  // Solução
      { wch: 18 },  // Status
      { wch: 12 }   // Mídias
    ];

    // ── Estilo cabeçalho ─────────────────────────────────
    const headerStyle = {
      font:      { bold: true, color: { rgb: 'FFFFFF' }, sz: 11 },
      fill:      { fgColor: { rgb: '00A388' } },
      alignment: { horizontal: 'center', vertical: 'center', wrapText: false },
      border: {
        bottom: { style: 'medium', color: { rgb: '007A66' } },
        right:  { style: 'thin',   color: { rgb: '007A66' } }
      }
    };

    headers.forEach(function(_, ci) {
      const cellRef = XLSX.utils.encode_cell({ r: 0, c: ci });
      if (ws[cellRef]) ws[cellRef].s = headerStyle;
    });

    // ── Estilos das linhas de dados ──────────────────────
    rows.forEach(function(row, ri) {
      const status = row[9] || '';
      let statusColor = 'FFA502'; // padrão amarelo (em andamento)
      if (status === 'CONCLUÍDO')           statusColor = '00A388';
      else if (status === 'NÃO CONCLUÍDO')  statusColor = 'FF4757';
      else if (status === 'AG. PEÇA')       statusColor = '9B7FFF';

      const isEven = ri % 2 === 0;
      const rowBg  = isEven ? 'F5F7FA' : 'FFFFFF';

      row.forEach(function(_, ci) {
        const cellRef = XLSX.utils.encode_cell({ r: ri + 1, c: ci });
        if (!ws[cellRef]) ws[cellRef] = { v: '', t: 's' };

        const isStatusCol = ci === 9;
        ws[cellRef].s = {
          font:      { sz: 10, color: isStatusCol ? { rgb: 'FFFFFF' } : { rgb: '1A1E27' } },
          fill:      { fgColor: { rgb: isStatusCol ? statusColor : rowBg } },
          alignment: { vertical: 'center', horizontal: ci === 0 ? 'center' : 'left', wrapText: false },
          border: {
            bottom: { style: 'thin', color: { rgb: 'D0D4DB' } },
            right:  { style: 'thin', color: { rgb: 'D0D4DB' } }
          }
        };
      });
    });

    // ── Auto-filtro ──────────────────────────────────────
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: headers.length - 1 } }) };

    // ── Linha de totais ──────────────────────────────────
    const totalRow = rows.length + 1;
    const summaryData = [
      ['', 'Total de ordens:', records.length, '', '', '', '', '', '', '', ''],
      ['', 'Em andamento:',    records.filter(r => r.status === 'EM ANDAMENTO').length,   '', '', '', '', '', '', '', ''],
      ['', 'Concluídos:',      records.filter(r => r.status === 'CONCLUÍDO').length,      '', '', '', '', '', '', '', ''],
      ['', 'Não concluídos:',  records.filter(r => r.status === 'NÃO CONCLUÍDO').length,  '', '', '', '', '', '', '', ''],
      ['', 'Ag. peça:',        records.filter(r => r.status === 'AG. PEÇA').length,       '', '', '', '', '', '', '', '']
    ];
    XLSX.utils.sheet_add_aoa(ws, summaryData, { origin: { r: totalRow + 1, c: 0 } });

    // ── Metadados da aba ─────────────────────────────────
    const now = new Date();
    const updated = now.toLocaleString('pt-BR');
    XLSX.utils.sheet_add_aoa(ws, [['Atualizado em: ' + updated]], { origin: { r: totalRow + 7, c: 0 } });

    XLSX.utils.book_append_sheet(wb, ws, 'Ordens de Serviço');

    // ── Gravar o arquivo na pasta ────────────────────────
    const xlsxBuf = XLSX.write(wb, { bookType: 'xlsx', type: 'array', cellStyles: true });
    const blob = new Blob([xlsxBuf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const arrayBuf = await blob.arrayBuffer();
    await writeFile(rootDirHandle, 'relatorio_manutencao.xlsx', arrayBuf);

    const xlsxEl = document.getElementById('xlsx-status');
    if (xlsxEl) {
      const t = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      xlsxEl.textContent = '📊 planilha atualizada às ' + t;
      xlsxEl.style.color = 'var(--success)';
    }

  } catch(e) {
    console.warn('Erro ao gerar XLSX:', e);
    const xlsxEl = document.getElementById('xlsx-status');
    if (xlsxEl) { xlsxEl.textContent = '📊 erro ao gerar planilha'; xlsxEl.style.color = 'var(--danger)'; }
  }
}

// ============================
// RECORDS
// ============================
function newRecord() {
  const maxNum = records.length > 0 ? Math.max(...records.map(r => r.num)) : 0;
  const today = new Date().toISOString().split('T')[0];
  const id = 'r_' + Date.now();
  const rec = {
    id: id,
    num: maxNum + 1,
    date: today,
    tipo: 'ENTRADA',
    nome: '',
    ns1: '',
    ns2: '',
    cliente: '',
    defeito: '',
    solucao: '',
    status: 'EM ANDAMENTO'
  };
  records.push(rec);
  mediaStore[id] = [];
  renderAll();
  updateStats();
  // Salva automaticamente ao criar novo registro
  saveData();
  setTimeout(function() {
    const row = document.querySelector('tr[data-id="' + id + '"] .inp-nome');
    if (row) row.focus();
  }, 50);
  showToast('Registro #' + rec.num + ' criado e salvo!', 'success');
}

async function deleteSelected() {
  const checks = document.querySelectorAll('.row-check:checked');
  if (checks.length === 0) { showToast('Nenhuma linha selecionada', 'error'); return; }
  if (!confirm('Excluir ' + checks.length + ' registro(s)? As pastas e mídias no disco também serão removidas.')) return;
  const ids = Array.from(checks).map(c => c.dataset.id);
  if (rootDirHandle) {
    for (const id of ids) {
      const rec = records.find(r => r.id === id);
      if (!rec) continue;
      try {
        await rootDirHandle.removeEntry(orderDirName(rec), { recursive: true });
      } catch(e) {}
    }
  }
  records = records.filter(r => !ids.includes(r.id));
  ids.forEach(id => delete mediaStore[id]);
  if (rootDirHandle) {
    try {
      await writeFile(rootDirHandle, 'registros.json', JSON.stringify(records, null, 2));
      await generateXLSX();
    } catch(e) {}
  }
  renderAll();
  updateStats();
  showToast(ids.length + ' registro(s) excluído(s)', 'success');
}

// ============================
// RENDER
// ============================
function renderAll() {
  const term = (document.getElementById('search').value || '').toLowerCase();
  const fTipo = document.getElementById('filter-tipo').value;
  const fStatus = document.getElementById('filter-status').value;

  const filtered = records.filter(function(r) {
    const matchTerm = !term ||
      (r.nome || '').toLowerCase().includes(term) ||
      (r.cliente || '').toLowerCase().includes(term) ||
      (r.ns1 || '').toLowerCase().includes(term) ||
      (r.ns2 || '').toLowerCase().includes(term) ||
      (r.defeito || '').toLowerCase().includes(term) ||
      (r.solucao || '').toLowerCase().includes(term) ||
      String(r.num).includes(term);
    const matchTipo = !fTipo || r.tipo === fTipo;
    const matchStatus = !fStatus || r.status === fStatus;
    return matchTerm && matchTipo && matchStatus;
  });

  const tbody = document.getElementById('tbody');
  const empty = document.getElementById('empty-state');

  if (filtered.length === 0) {
    tbody.innerHTML = '';
    empty.style.display = 'flex';
  } else {
    empty.style.display = 'none';
    tbody.innerHTML = filtered.map(renderRow).join('');
  }
  updateStats();
}

function renderRow(r) {
  const media = mediaStore[r.id] || [];
  const hasMedia = media.length > 0;
  // Só mostra o botão de reincidência na ordem mais recente (maior num) do grupo
  const ns1Matches = r.ns1 ? records.filter(x => x.id !== r.id && (x.ns1 === r.ns1 || x.ns2 === r.ns1)) : [];
  const ns1IsLatest = ns1Matches.length > 0 && r.num === Math.max(r.num, ...ns1Matches.map(x => x.num));
  const ns2Matches = r.ns2 ? records.filter(x => x.id !== r.id && (x.ns1 === r.ns2 || x.ns2 === r.ns2)) : [];
  const ns2IsLatest = ns2Matches.length > 0 && r.num === Math.max(r.num, ...ns2Matches.map(x => x.num));
  const tipoClass = r.tipo === 'ENTRADA' ? 'tipo-entrada' : 'tipo-avaliacao';
  const statusClass = r.status === 'EM ANDAMENTO' ? 'status-andamento'
    : r.status === 'CONCLUÍDO' ? 'status-concluido'
    : r.status === 'AGUARDANDO PEÇA' ? 'status-aguardando'
    : 'status-nao';

  return '<tr data-id="' + r.id + '">'
    + '<td class="td-check"><input type="checkbox" class="row-check" data-id="' + r.id + '" onchange="onRowCheck(this)"></td>'
    + '<td><span class="row-num">' + String(r.num).padStart(4, '0') + '</span></td>'
    + '<td><input type="date" class="cell-input inp-date" value="' + (r.date || '') + '" data-id="' + r.id + '" data-field="date" onchange="updateField(this)" style="width:100%"></td>'
    + '<td><span class="tipo-badge ' + tipoClass + '" data-id="' + r.id + '" onclick="openDropdown(event,\'tipo\',this)">' + r.tipo + '</span></td>'
    + '<td><input type="text" class="cell-input" value="' + esc(r.cliente || '') + '" maxlength="80" data-id="' + r.id + '" data-field="cliente" oninput="updateField(this)" placeholder="Nome do cliente..."></td>'
    + '<td><input type="text" class="cell-input inp-nome" value="' + esc(r.nome) + '" maxlength="60" data-id="' + r.id + '" data-field="nome" oninput="updateField(this)" placeholder="Nome da máquina..."></td>'
    + '<td><div class="ns-wrap"><input type="text" class="cell-input" value="' + esc(r.ns1) + '" maxlength="30" data-id="' + r.id + '" data-field="ns1" oninput="updateField(this)" placeholder="Nº Série 1">'
    + (ns1IsLatest ? '<span class="ns-match-btn" title="' + ns1Matches.length + ' reincidência(s)" onclick="showNSHistory(event,\'ns1\',\'' + r.id + '\')">↗</span>' : '')
    + '</div></td>'
    + '<td><div class="ns-wrap"><input type="text" class="cell-input" value="' + esc(r.ns2) + '" maxlength="30" data-id="' + r.id + '" data-field="ns2" oninput="updateField(this)" placeholder="Nº Série 2">'
    + (ns2IsLatest ? '<span class="ns-match-btn" title="' + ns2Matches.length + ' reincidência(s)" onclick="showNSHistory(event,\'ns2\',\'' + r.id + '\')">↗</span>' : '')
    + '</div></td>'
    + '<td><input type="text" class="cell-input" value="' + esc(r.defeito) + '" maxlength="100" data-id="' + r.id + '" data-field="defeito" oninput="updateField(this)" placeholder="Descreva o defeito..."></td>'
    + '<td><input type="text" class="cell-input" value="' + esc(r.solucao) + '" maxlength="100" data-id="' + r.id + '" data-field="solucao" oninput="updateField(this)" placeholder="Descreva a solução..."></td>'
    + '<td><span class="status-badge ' + statusClass + '" data-id="' + r.id + '" onclick="openDropdown(event,\'status\',this)">' + r.status + '</span></td>'
    + '<td style="text-align:center"><div class="media-btn' + (hasMedia ? ' has-media' : '') + '" title="' + (hasMedia ? media.length + ' arquivo(s)' : 'Adicionar mídia') + '" onclick="openMediaManager(\'' + r.id + '\')">'
    + (hasMedia
      ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>'
      : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>')
    + '</div></td>'
    + '</tr>';
}

// ============================
// FIELD UPDATE
// ============================
// Campos obrigatórios para salvar
const REQUIRED_FIELDS = ['date', 'nome', 'ns1', 'defeito', 'status'];

function updateField(input) {
  const id = input.dataset.id;
  const field = input.dataset.field;
  const rec = records.find(r => r.id === id);
  if (!rec) return;
  rec[field] = input.value;
  // Remove indicador de erro se campo foi preenchido
  if (input.value.trim()) {
    input.style.background = '';
    input.style.outline = '';
  }
  if (field === 'ns1' || field === 'ns2') {
    clearTimeout(input._nsTimer);
    input._nsTimer = setTimeout(function() { updateNSMatchBtn(id, field); }, 500);
  }
}

function validateRecord(rec) {
  const errors = [];
  if (!rec.date) errors.push('Data');
  if (!(rec.nome || '').trim()) errors.push('Nome da Máquina');
  if (!(rec.ns1 || '').trim()) errors.push('N/S 1');
  if (!(rec.defeito || '').trim()) errors.push('Defeito');
  if (!rec.status) errors.push('Status');
  if (rec.status === 'CONCLUÍDO' && !(rec.solucao || '').trim()) {
    errors.push('Solução (obrigatória para status CONCLUÍDO)');
  }
  return errors;
}

function highlightErrors(id) {
  const rec = records.find(r => r.id === id);
  if (!rec) return;
  const row = document.querySelector('tr[data-id="' + id + '"]');
  if (!row) return;
  const fieldMap = { date: '.inp-date', nome: '.inp-nome' };
  // Reset all inputs in row first
  row.querySelectorAll('.cell-input').forEach(i => { i.style.background = ''; });
  const errors = validateRecord(rec);
  // Highlight empty required text fields
  ['nome', 'ns1', 'defeito', 'solucao'].forEach(function(f) {
    if (errors.some(e => e.toLowerCase().includes(f === 'solucao' ? 'solução' : f === 'nome' ? 'nome' : f))) {
      const inp = row.querySelector('[data-field="' + f + '"]');
      if (inp) inp.style.background = 'rgba(255,71,87,0.10)';
    }
  });
}

function updateNSMatchBtn(id, field) {
  const rec = records.find(r => r.id === id);
  if (!rec) return;
  const val = rec[field];
  const matches = val ? records.filter(x => x.id !== id && (x.ns1 === val || x.ns2 === val)) : [];
  const row = document.querySelector('tr[data-id="' + id + '"]');
  if (!row) return;
  const tdIdx = field === 'ns1' ? 5 : 6;
  const td = row.querySelectorAll('td')[tdIdx];
  if (!td) return;
  const wrap = td.querySelector('.ns-wrap');
  if (!wrap) return;
  const oldBtn = wrap.querySelector('.ns-match-btn');
  if (oldBtn) oldBtn.remove();
  if (matches.length > 0) {
    const btn = document.createElement('span');
    btn.className = 'ns-match-btn';
    btn.title = matches.length + ' correspondencia(s)';
    btn.textContent = '\u2197';
    btn.onclick = function(e) { showNSHistory(e, field, id); };
    wrap.appendChild(btn);
  }
}

// ============================
// DROPDOWNS
// ============================
function openDropdown(e, type, el) {
  e.stopPropagation();
  closeDropdowns();
  const id = el.dataset.id;
  const rect = el.getBoundingClientRect();
  const menu = document.createElement('div');
  menu.className = 'popup-menu';
  menu.style.top = (rect.bottom + 4) + 'px';
  menu.style.left = rect.left + 'px';
  if (type === 'tipo') {
    menu.innerHTML = '<div class="popup-item" onclick="setField(\'' + id + '\',\'tipo\',\'ENTRADA\'); closeDropdowns()"><span class="tipo-badge tipo-entrada">ENTRADA</span></div>'
      + '<div class="popup-item" onclick="setField(\'' + id + '\',\'tipo\',\'AVALIAÇÃO\'); closeDropdowns()"><span class="tipo-badge tipo-avaliacao">AVALIAÇÃO</span></div>';
  } else {
    menu.innerHTML = '<div class="popup-item" onclick="setField(\'' + id + '\',\'status\',\'EM ANDAMENTO\'); closeDropdowns()"><span class="status-badge status-andamento">EM ANDAMENTO</span></div>'
      + '<div class="popup-item" onclick="setField(\'' + id + '\',\'status\',\'CONCLUÍDO\'); closeDropdowns()"><span class="status-badge status-concluido">CONCLUÍDO</span></div>'
      + '<div class="popup-item" onclick="setField(\'' + id + '\',\'status\',\'NÃO CONCLUÍDO\'); closeDropdowns()"><span class="status-badge status-nao">NÃO CONCLUÍDO</span></div>'
      + '<div class="popup-item" onclick="setField(\'' + id + '\',\'status\',\'AGUARDANDO PEÇA\'); closeDropdowns()"><span class="status-badge status-aguardando">AGUARDANDO PEÇA</span></div>';
  }
  document.body.appendChild(menu);
  activeDropdown = menu;
}

function closeDropdowns() {
  if (activeDropdown) { activeDropdown.remove(); activeDropdown = null; }
}

document.addEventListener('click', closeDropdowns);

function setField(id, field, value) {
  const rec = records.find(r => r.id === id);
  if (!rec) return;
  // Regra: CONCLUÍDO exige Solução preenchida
  if (field === 'status' && value === 'CONCLUÍDO' && !(rec.solucao || '').trim()) {
    showToast('Preencha o campo SOLUÇÃO antes de marcar como CONCLUÍDO.', 'error');
    // Destaca o campo Solução na linha
    const row = document.querySelector('tr[data-id="' + id + '"]');
    if (row) {
      const solInp = row.querySelector('[data-field="solucao"]');
      if (solInp) {
        solInp.style.background = 'rgba(255,71,87,0.15)';
        solInp.focus();
      }
    }
    return;
  }
  rec[field] = value;
  renderAll();
  // Auto-salva ao mudar status
  if (field === 'status') saveData();
}

// ============================
// SELECT ALL
// ============================
function toggleSelectAll(checked) {
  document.querySelectorAll('.row-check').forEach(c => c.checked = checked);
  document.querySelectorAll('tbody tr').forEach(tr => tr.classList.toggle('selected', checked));
}

function onRowCheck(cb) {
  const tr = cb.closest('tr');
  tr.classList.toggle('selected', cb.checked);
  const all = document.querySelectorAll('.row-check');
  const checked = document.querySelectorAll('.row-check:checked');
  const sa = document.getElementById('select-all');
  sa.indeterminate = checked.length > 0 && checked.length < all.length;
  sa.checked = checked.length === all.length && all.length > 0;
}

// ============================
// FILTER
// ============================
function filterTable() {
  renderAll();
}

// ============================
// STATS
// ============================
function updateStats() {
  document.getElementById('stat-and').textContent = records.filter(r => r.status === 'EM ANDAMENTO').length;
  document.getElementById('stat-con').textContent = records.filter(r => r.status === 'CONCLUÍDO').length;
  document.getElementById('stat-nao').textContent = records.filter(r => r.status === 'NÃO CONCLUÍDO').length;
  const aguEl = document.getElementById('stat-agu');
  if (aguEl) aguEl.textContent = records.filter(r => r.status === 'AGUARDANDO PEÇA').length;
  document.getElementById('stat-total').textContent = records.length;
}

// ============================
// NS HISTORY MODAL
// ============================
function showNSHistory(e, field, id) {
  e.stopPropagation();
  const rec = records.find(r => r.id === id);
  if (!rec) return;
  const nsVal = rec[field];
  const matches = records.filter(x => x.id !== id && (x.ns1 === nsVal || x.ns2 === nsVal));
  const items = matches.map(function(m) {
    return '<div class="history-item">'
      + '<div class="h-date">Ordem #' + String(m.num).padStart(4, '0') + ' &middot; ' + formatDate(m.date) + '</div>'
      + '<div class="h-field">Máquina: <span class="h-val">' + esc(m.nome || '—') + '</span></div>'
      + '<div class="h-field">Defeito: <span class="h-val">' + esc(m.defeito || '—') + '</span></div>'
      + '<div class="h-field">Solução: <span class="h-val">' + esc(m.solucao || '—') + '</span></div>'
      + '<div class="h-field">Status: <span class="h-val">' + m.status + '</span></div>'
      + '</div>';
  }).join('');
  openModal('Histórico — N/S: ' + nsVal,
    '<div class="modal-body">' + (items || '<p style="color:var(--text3)">Nenhum histórico encontrado.</p>') + '</div>'
    + '<div class="modal-actions"><button class="btn" onclick="closeModal()">Fechar</button></div>');
}

// ============================
// MEDIA MANAGER
// ============================
function openMediaManager(id) {
  currentMediaTarget = id;
  const rec = records.find(r => r.id === id);
  const media = mediaStore[id] || [];
  const thumbs = media.map(function(m, i) {
    if (m.type && m.type.startsWith('image/')) {
      return '<img class="media-thumb" src="' + m.dataUrl + '" title="' + esc(m.name) + '" onclick="viewMedia(' + i + ',\'' + id + '\')">';
    }
    return '<div class="media-thumb-vid" onclick="viewMedia(' + i + ',\'' + id + '\')">'
      + '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><polygon points="5 3 19 12 5 21 5 3"/></svg>'
      + '<span style="font-size:9px;color:var(--text3)">' + esc((m.name || '').slice(0, 12)) + '</span></div>';
  }).join('');

  openModal('Mídias — ' + esc(rec ? (rec.nome || 'Ordem #' + rec.num) : id),
    '<div class="modal-body">' + (media.length > 0 ? '<div class="media-grid">' + thumbs + '</div>' : '<p style="color:var(--text3);font-size:12px">Nenhuma mídia adicionada.</p>') + '</div>'
    + '<div class="modal-actions">'
    + '<button class="btn" onclick="triggerMediaUpload()"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Adicionar Mídia</button>'
    + (media.length > 0 ? '<button class="btn danger" onclick="clearMedia(\'' + id + '\')">Limpar Todas</button>' : '')
    + '<button class="btn" onclick="closeModal()">Fechar</button>'
    + '</div>');
}

function triggerMediaUpload() {
  document.getElementById('media-import').click();
}

function handleMediaUpload(e) {
  const files = Array.from(e.target.files);
  if (!currentMediaTarget) return;
  if (!mediaStore[currentMediaTarget]) mediaStore[currentMediaTarget] = [];
  let processed = 0;
  let added = 0;
  if (files.length === 0) return;
  files.forEach(function(file) {
    if (file.size > 20 * 1024 * 1024) {
      showToast(file.name + ': excede 20MB', 'error');
      processed++;
      if (processed === files.length) finish();
      return;
    }
    const reader = new FileReader();
    reader.onload = function(ev) {
      mediaStore[currentMediaTarget].push({ name: file.name, type: file.type, dataUrl: ev.target.result, _saved: false });
      added++;
      processed++;
      if (processed === files.length) finish();
    };
    reader.readAsDataURL(file);
  });
  function finish() {
    closeModal();
    renderAll();
    openMediaManager(currentMediaTarget);
    if (added > 0) {
      showToast(added + ' arquivo(s) adicionado(s). Salvando...', 'success');
      saveData();
    }
  }
  e.target.value = '';
}

function viewMedia(idx, id) {
  const media = (mediaStore[id] || [])[idx];
  if (!media) return;
  const wrap = document.getElementById('viewer-content');
  if (media.type && media.type.startsWith('image/')) {
    wrap.innerHTML = '<img src="' + media.dataUrl + '" alt="' + esc(media.name) + '">';
  } else {
    wrap.innerHTML = '<video src="' + media.dataUrl + '" controls autoplay style="max-width:90vw;max-height:80vh"></video>';
  }
  document.getElementById('viewer-overlay').classList.add('open');
}

function closeViewer() {
  document.getElementById('viewer-overlay').classList.remove('open');
  document.getElementById('viewer-content').innerHTML = '';
}

function clearMedia(id) {
  if (!confirm('Remover todas as mídias desta ordem?')) return;
  mediaStore[id] = [];
  closeModal();
  renderAll();
  saveData();
  showToast('Mídias removidas', 'success');
}

// ============================
// MODAL
// ============================
let modalEl = null;

function openModal(title, body) {
  closeModal();
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = '<div class="modal"><h3><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg> ' + title + '</h3>' + body + '</div>';
  overlay.addEventListener('click', function(e) { if (e.target === overlay) closeModal(); });
  document.body.appendChild(overlay);
  modalEl = overlay;
}

function closeModal() {
  if (modalEl) { modalEl.remove(); modalEl = null; }
}

// ============================
// EXPORT BACKUP (CSV)
// ============================
function exportBackup() {
  const headers = ['Nº', 'Data', 'Tipo', 'Nome', 'N/S 1', 'N/S 2', 'Cliente', 'Defeito', 'Solução', 'Status'];
  const rows = records.map(function(r) {
    return [r.num, r.date, r.tipo, r.nome, r.ns1, r.ns2, r.cliente, r.defeito, r.solucao, r.status]
      .map(function(v) { return '"' + String(v || '').replace(/"/g, '""') + '"'; });
  });
  const csv = [headers.map(function(h) { return '"' + h + '"'; }).join(',')]
    .concat(rows.map(function(r) { return r.join(','); })).join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'manutencao_backup_' + new Date().toISOString().slice(0, 10) + '.csv';
  a.click();
  URL.revokeObjectURL(url);
  showToast('Backup exportado com sucesso!', 'success');
}

// ============================
// IMPORT CSV
// ============================
function importExcel(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(ev) {
    try {
      const lines = ev.target.result.split(/\r?\n/).filter(l => l.trim());
      let imported = 0;
      for (let i = 1; i < lines.length; i++) {
        const cols = parseCSVLine(lines[i]);
        if (cols.length < 2) continue;
        const maxNum = records.length ? Math.max(...records.map(r => r.num)) : 0;
        const id = 'r_' + Date.now() + '_' + i;
        records.push({
          id: id,
          num: maxNum + i,
          date: cols[1] || new Date().toISOString().split('T')[0],
          tipo: cols[2] || 'ENTRADA',
          nome: (cols[3] || '').slice(0, 60),
          ns1: (cols[4] || '').slice(0, 30),
          ns2: (cols[5] || '').slice(0, 30),
          cliente: (cols[6] || '').slice(0, 80),
          defeito: (cols[7] || '').slice(0, 100),
          solucao: (cols[8] || '').slice(0, 100),
          status: cols[9] || 'EM ANDAMENTO'
        });
        mediaStore[id] = [];
        imported++;
      }
      renderAll();
      showToast(imported + ' registro(s) importado(s)', 'success');
    } catch(err) {
      showToast('Erro ao importar arquivo', 'error');
    }
  };
  reader.readAsText(file, 'UTF-8');
  e.target.value = '';
}

function parseCSVLine(line) {
  const result = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
      else inQ = !inQ;
    } else if (c === ',' && !inQ) {
      result.push(cur); cur = '';
    } else cur += c;
  }
  result.push(cur);
  return result;
}

async function pasteData() {
  try {
    const text = await navigator.clipboard.readText();
    if (!text.trim()) { showToast('Área de transferência vazia', 'error'); return; }
    const lines = text.split('\n').filter(l => l.trim());
    let imported = 0;
    lines.forEach(function(line, i) {
      const cols = line.split('\t');
      const maxNum = records.length ? Math.max(...records.map(r => r.num)) : 0;
      const id = 'r_paste_' + Date.now() + '_' + i;
      records.push({
        id: id, num: maxNum + i + 1,
        date: new Date().toISOString().split('T')[0],
        tipo: 'ENTRADA',
        nome: (cols[0] || '').trim().slice(0, 60),
        ns1: (cols[1] || '').trim().slice(0, 30),
        ns2: (cols[2] || '').trim().slice(0, 30),
        cliente: (cols[3] || '').trim().slice(0, 80),
        defeito: (cols[4] || '').trim().slice(0, 100),
        solucao: (cols[5] || '').trim().slice(0, 100),
        status: 'EM ANDAMENTO'
      });
      mediaStore[id] = [];
      imported++;
    });
    renderAll();
    showToast(imported + ' linha(s) colada(s)', 'success');
  } catch(e) {
    showToast('Sem permissão para acessar área de transferência', 'error');
  }
}

// ============================
// KEYBOARD SHORTCUTS
// ============================
function bindKeyboard() {
  document.addEventListener('keydown', function(e) {
    const ctrl = e.ctrlKey || e.metaKey;
    if (e.key === 'Tab' && e.target.tagName === 'INPUT') {
      e.preventDefault();
      focusNextCell(e.target, e.shiftKey);
      return;
    }
    if (e.key === 'Escape') { closeDropdowns(); closeModal(); closeViewer(); return; }
    if (e.key === 'Delete' && e.target.tagName !== 'INPUT') {
      if (document.querySelectorAll('.row-check:checked').length) deleteSelected();
      return;
    }
    if (!ctrl) return;
    switch (e.key.toLowerCase()) {
      case 'n': e.preventDefault(); e.stopImmediatePropagation(); newRecord(); break;
      case 's': e.preventDefault(); e.stopImmediatePropagation(); saveData(); break;
      case 'i': e.preventDefault(); e.stopImmediatePropagation(); document.getElementById('file-import').click(); break;
      case 'b': e.preventDefault(); e.stopImmediatePropagation(); exportBackup(); break;
    }
  }, true);
}

function focusNextCell(current, reverse) {
  const inputs = Array.from(document.querySelectorAll('tbody .cell-input'));
  const idx = inputs.indexOf(current);
  const next = inputs[reverse ? idx - 1 : idx + 1];
  if (next) next.focus();
}

// ============================
// APP MODE DETECTION
// ============================
function detectAppMode() {
  const isAppMode = window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true
    || (window.outerWidth - window.innerWidth < 30);
  if (!isAppMode) {
    const existing = document.getElementById('app-mode-banner');
    if (existing) return;
    const banner = document.createElement('div');
    banner.id = 'app-mode-banner';
    banner.style.cssText = 'position:fixed;bottom:60px;right:16px;z-index:99997;background:#2a1a00;border:1px solid #ff8c00;border-radius:8px;color:#ffa502;font-family:IBM Plex Sans,sans-serif;font-size:11px;padding:10px 14px;max-width:320px;line-height:1.5;';
    banner.innerHTML = '⚠️ <strong>Dica:</strong> Use o arquivo <strong>ABRIR_MANUTENCAO.bat</strong> para abrir o app no modo correto. Os atalhos Ctrl+N, Ctrl+S etc. funcionarão 100%.'
      + ' <button onclick="document.getElementById(\'app-mode-banner\').remove()" style="display:block;margin-top:6px;background:transparent;border:1px solid #ff8c00;color:#ffa502;border-radius:4px;padding:2px 10px;cursor:pointer;font-size:11px;font-family:inherit;">✕ Fechar</button>';
    document.body.appendChild(banner);
  }
}

// ============================
// UTILS
// ============================
function esc(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function formatDate(d) {
  if (!d) return '—';
  const parts = d.split('-');
  return parts[2] + '/' + parts[1] + '/' + parts[0];
}

function showToast(msg, type) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'show ' + (type || '');
  clearTimeout(t._t);
  t._t = setTimeout(function() { t.className = ''; }, 2800);
}

// ============================
// TEMA CLARO / ESCURO
// ============================
function toggleTheme() {
  const isLight = document.body.classList.toggle('light');
  localStorage.setItem('manut_theme', isLight ? 'light' : 'dark');
  document.getElementById('theme-label').textContent  = isLight ? 'TEMA ESCURO' : 'TEMA CLARO';
  document.getElementById('theme-icon-dark').style.display  = isLight ? 'none'  : '';
  document.getElementById('theme-icon-light').style.display = isLight ? ''      : 'none';
}

function applyStoredTheme() {
  if (localStorage.getItem('manut_theme') === 'light') {
    document.body.classList.add('light');
    document.getElementById('theme-label').textContent  = 'TEMA ESCURO';
    document.getElementById('theme-icon-dark').style.display  = 'none';
    document.getElementById('theme-icon-light').style.display = '';
  }
}

// ============================
// START
// ============================
applyStoredTheme();
init();
detectAppMode();