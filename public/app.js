const state = {
  bibleMeta: null,
  plan: null,
  currentPassage: null,
  currentStudy: null,
  memory: null,
  activeFilter: 'all',
  isCustomPassage: false,
};

// Elements
const els = {
  bibleVersionBadge: document.getElementById('bibleVersionBadge'),
  apiKeyStatus: document.getElementById('apiKeyStatus'),
  apiKeyStatusText: document.getElementById('apiKeyStatusText'),
  passageTitle: document.getElementById('passageTitle'),
  passageText: document.getElementById('passageText'),
  passageMetadataContent: document.getElementById('passageMetadataContent'),
  selectBook: document.getElementById('selectBook'),
  inputStartChapter: document.getElementById('inputStartChapter'),
  inputEndChapter: document.getElementById('inputEndChapter'),
  planProgressFill: document.getElementById('planProgressFill'),
  planProgressText: document.getElementById('planProgressText'),
  btnAdvancePlan: document.getElementById('btnAdvancePlan'),
  btnLoadCustomPassage: document.getElementById('btnLoadCustomPassage'),
  btnBackToDaily: document.getElementById('btnBackToDaily'),
  btnPastePassage: document.getElementById('btnPastePassage'),
  scheduleSummaryText: document.getElementById('scheduleSummaryText'),
  scheduleSectionFilter: document.getElementById('scheduleSectionFilter'),
  scheduleOnlyPending: document.getElementById('scheduleOnlyPending'),
  scheduleContainer: document.getElementById('scheduleContainer'),
  btnAnalyze: document.getElementById('btnAnalyze'),
  analysisEmpty: document.getElementById('analysisEmpty'),
  analysisLoading: document.getElementById('analysisLoading'),
  analysisContent: document.getElementById('analysisContent'),
  chatMessages: document.getElementById('chatMessages'),
  chatForm: document.getElementById('chatForm'),
  chatInput: document.getElementById('chatInput'),
  btnSendChat: document.getElementById('btnSendChat'),
  btnSaveThoughtFromChat: document.getElementById('btnSaveThoughtFromChat'),
  complementInput: document.getElementById('complementInput'),
  btnComplementThought: document.getElementById('btnComplementThought'),
  btnSaveNoteOnly: document.getElementById('btnSaveNoteOnly'),
  complementResult: document.getElementById('complementResult'),
  memorySearchInput: document.getElementById('memorySearchInput'),
  btnSearchMemory: document.getElementById('btnSearchMemory'),
  memoryStatsBar: document.getElementById('memoryStatsBar'),
  memoryList: document.getElementById('memoryList'),
  historyList: document.getElementById('historyList'),
  uploadBibleForm: document.getElementById('uploadBibleForm'),
  bibleVersionNameInput: document.getElementById('bibleVersionNameInput'),
  bibleFileInput: document.getElementById('bibleFileInput'),
  bibliaFolderList: document.getElementById('bibliaFolderList'),
  btnScanBiblia: document.getElementById('btnScanBiblia'),
  chaptersPerDayInput: document.getElementById('chaptersPerDayInput'),
  btnSavePlanConfig: document.getElementById('btnSavePlanConfig'),
  geminiApiKeyInput: document.getElementById('geminiApiKeyInput'),
  geminiModelSelect: document.getElementById('geminiModelSelect'),
  btnSaveSettings: document.getElementById('btnSaveSettings'),
  settingsFeedback: document.getElementById('settingsFeedback'),
  toast: document.getElementById('toast'),
  authOverlay: document.getElementById('authOverlay'),
  authName: document.getElementById('authName'),
  authPin: document.getElementById('authPin'),
  authError: document.getElementById('authError'),
  btnAuthLogin: document.getElementById('btnAuthLogin'),
  btnAuthRegister: document.getElementById('btnAuthRegister'),
  btnLogout: document.getElementById('btnLogout'),
  userPill: document.getElementById('userPill'),
  userName: document.getElementById('userName'),
};

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => els.toast.classList.add('hidden'), 3500);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function api(url, options = {}) {
  const savedKey = localStorage.getItem('gemini_api_key') || '';
  const headers = new Headers(options.headers || {});
  if (savedKey) {
    headers.set('x-gemini-api-key', savedKey);
  }
  const sessionToken = localStorage.getItem('session_token');
  if (sessionToken) {
    headers.set('x-session-token', sessionToken);
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      showAuthOverlay();
    }
    throw new Error(data.error || `Erro HTTP ${res.status}`);
  }
  return data;
}

// Tabs navigation
document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');

    if (btn.dataset.tab === 'schedule') loadTwoYearSchedule();
    if (btn.dataset.tab === 'memory') loadMemory();
    if (btn.dataset.tab === 'history') loadHistory();
  });
});

async function loadState() {
  const data = await api('/api/state');
  state.bibleMeta = data.bibleMeta;
  state.plan = data.plan;

  // Header status
  els.bibleVersionBadge.textContent = `${data.bibleMeta.versionName} • ${data.bibleMeta.totalBooks} livros • ${data.bibleMeta.totalVerses} versículos`;
  if (data.hasApiKey) {
    els.apiKeyStatus.className = 'status-pill ok';
    els.apiKeyStatusText.textContent = `Gemini conectado (${data.geminiModel})`;
  } else {
    els.apiKeyStatus.className = 'status-pill warn';
    els.apiKeyStatusText.textContent = 'Configure sua GEMINI_API_KEY';
  }

  // Book selector
  els.selectBook.innerHTML = data.bibleMeta.books
    .map((b) => `<option value="${escapeHtml(b.name)}">${escapeHtml(b.name)} (${b.chaptersCount})</option>`)
    .join('');

  // Settings
  els.chaptersPerDayInput.value = data.plan.chaptersPerDay || 2;
  els.geminiModelSelect.value = data.geminiModel || 'gemini-3.5-flash';
  els.bibliaFolderList.innerHTML = data.bibliaFiles.length
    ? data.bibliaFiles.map((f) => `<div class="tag">📄 ${escapeHtml(f)}</div>`).join('')
    : '<p class="muted">Nenhum arquivo encontrado na pasta <code>biblia/</code>.</p>';

  if (!state.isCustomPassage) {
    renderPassage(data.dailyPassage, data.existingStudy);
  }
  updateProgressBar(data.dailyPassage, data.plan);
}

function updateProgressBar(passage, plan) {
  if (!passage) return;
  const completed = plan?.completedPassages?.length || 0;
  const pct = passage.totalChapters
    ? Math.min(100, Math.round((passage.startIndex / passage.totalChapters) * 100))
    : 0;
  els.planProgressFill.style.width = `${pct}%`;
  els.planProgressText.textContent = `Progresso do plano: ${pct}% (${completed} trechos concluídos)`;
}

function renderPassage(passage, study) {
  state.currentPassage = passage;
  state.currentStudy = study;

  if (!passage) {
    els.passageTitle.textContent = 'Nenhum trecho';
    els.passageText.innerHTML = '<p class="muted">Importe uma Bíblia na aba Configurações.</p>';
    return;
  }

  els.passageTitle.textContent = passage.reference;

  // Render metadata & jw.org help
  const meta = passage.metadata || {};
  const metaParts = [];
  if (meta.sectionTitle) {
    metaParts.push(`<div><strong>Categoria:</strong> ${escapeHtml(meta.sectionTitle)}</div>`);
  }
  if (meta.markerLabel) {
    metaParts.push(`<div><strong>Linha do tempo:</strong> ${escapeHtml(meta.markerLabel)}</div>`);
  }
  if (meta.footnotes?.length) {
    metaParts.push(
      `<div><strong>Notas de rodapé (${meta.footnotes.length}):</strong><ul>${meta.footnotes
        .slice(0, 12)
        .map((f) => `<li>${escapeHtml(f)}</li>`)
        .join('')}</ul></div>`
    );
  }
  if (meta.outline?.length) {
    metaParts.push(
      `<div><strong>Conteúdo do livro:</strong><p class="muted">${escapeHtml(
        meta.outline.slice(0, 8).join(' • ')
      )}</p></div>`
    );
  }
  metaParts.push(
    `<div style="margin-top:8px;"><a href="${escapeHtml(
      meta.jwOrgUrl || 'https://www.jw.org/pt/biblioteca/biblia/biblia-de-estudo/livros/'
    )}" target="_blank" rel="noopener" class="btn btn-outline btn-xs">🔗 Pesquisar este livro no jw.org</a></div>`
  );
  els.passageMetadataContent.innerHTML = metaParts.join('');

  els.passageText.innerHTML = passage.chapters
    .map(
      (ch) => `
      <div class="bible-chapter-title">${escapeHtml(ch.bookName)} ${ch.chapter}</div>
      ${ch.verses
        .map(
          (v) =>
            `<p class="verse-line"><span class="verse-num">${v.verse}</span>${escapeHtml(v.text)}</p>`
        )
        .join('')}
    `
    )
    .join('');

  renderStudy(study);
  loadChatForCurrentPassage();
}

function renderStudy(study) {
  if (!study || !study.analysis) {
    els.analysisEmpty.classList.remove('hidden');
    els.analysisContent.classList.add('hidden');
    els.analysisContent.innerHTML = '';
    return;
  }

  const a = study.analysis;
  els.analysisEmpty.classList.add('hidden');
  els.analysisContent.classList.remove('hidden');

  const qualidadesHtml = (a.sobreJeova?.qualidades || [])
    .map(
      (q) => `
      <div class="quality-card">
        <strong>✨ ${escapeHtml(q.qualidade)}</strong> ${q.versiculo ? `<span class="tag">${escapeHtml(q.versiculo)}</span>` : ''}
        <p>${escapeHtml(q.explicacao)}</p>
      </div>`
    )
    .join('');

  const personagensHtml = (a.personagens || [])
    .map(
      (p) => `
      <div class="character-card">
        <strong>${escapeHtml(p.nome)}</strong> — <span class="muted">${escapeHtml(p.papel)}</span>
        <p>${escapeHtml(p.atitudeOuLicao)}</p>
      </div>`
    )
    .join('');

  const licoesHtml = (a.licoes || [])
    .map(
      (l) => `
      <div class="lesson-card">
        <strong>${escapeHtml(l.titulo)}</strong> ${l.versiculo ? `<span class="tag">${escapeHtml(l.versiculo)}</span>` : ''}
        <p>${escapeHtml(l.descricao)}</p>
      </div>`
    )
    .join('');

  const principiosHtml = (a.principiosBiblicos || [])
    .map(
      (pr) => `
      <div class="principle-card">
        <strong>🧭 ${escapeHtml(pr.principio)}</strong> ${pr.versiculo ? `<span class="tag">${escapeHtml(pr.versiculo)}</span>` : ''}
        <p><strong>Ajuste na vida:</strong> ${escapeHtml(pr.comoAjustarVida)}</p>
        <p><strong>Na tomada de decisões:</strong> ${escapeHtml(pr.ajudaNaDecisao)}</p>
        <div>${(pr.tags || []).map((t) => `<span class="tag">#${escapeHtml(t)}</span>`).join('')}</div>
      </div>`
    )
    .join('');

  const correlacoesHtml = (a.correlacoesComMemoria || []).length
    ? a.correlacoesComMemoria
        .map(
          (c) => `
        <div class="correlation-card">
          <strong>🔗 Conexão com ${escapeHtml(c.referenciaAnterior)}</strong>
          <p>${escapeHtml(c.conexao)}</p>
          <p class="muted"><em>Síntese:</em> ${escapeHtml(c.sintese)}</p>
        </div>`
        )
        .join('')
    : '<p class="muted">À medida que você estudar mais trechos, o Gemini fará correlações automáticas com sua memória.</p>';

  els.analysisContent.innerHTML = `
    <div class="study-section jehovah-hero">
      <h3 class="study-section-title">💛 O que isso me ensina sobre Jeová?</h3>
      <p>${escapeHtml(a.sobreJeova?.reflexaoCentral || '')}</p>
      ${qualidadesHtml}
    </div>

    <div class="study-section">
      <h3 class="study-section-title">📝 Resumo do Trecho</h3>
      <p>${escapeHtml(a.resumo || '')}</p>
    </div>

    <div class="study-section">
      <h3 class="study-section-title">🏛️ Contexto</h3>
      <p><strong>Quando e onde:</strong> ${escapeHtml(a.contexto?.quandoEOnde || '')}</p>
      <p><strong>Situação histórica:</strong> ${escapeHtml(a.contexto?.situacaoHistorica || '')}</p>
      <p><strong>Propósito:</strong> ${escapeHtml(a.contexto?.propositoDoTrecho || '')}</p>
    </div>

    <div class="study-section">
      <h3 class="study-section-title">👥 Personagens</h3>
      ${personagensHtml || '<p class="muted">Nenhum personagem específico destacado.</p>'}
    </div>

    <div class="study-section">
      <h3 class="study-section-title">💡 Lições Práticas</h3>
      ${licoesHtml}
    </div>

    <div class="study-section">
      <h3 class="study-section-title">🧭 Princípios Bíblicos (Vida & Decisões)</h3>
      ${principiosHtml}
    </div>

    <div class="study-section">
      <h3 class="study-section-title">🧠 Correlações com a Memória</h3>
      ${correlacoesHtml}
    </div>
  `;
}

// Analyze with Gemini
els.btnAnalyze.addEventListener('click', async () => {
  if (!state.currentPassage) return;
  els.analysisEmpty.classList.add('hidden');
  els.analysisContent.classList.add('hidden');
  els.analysisLoading.classList.remove('hidden');
  els.btnAnalyze.disabled = true;

  try {
    const res = await api('/api/study/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        passageId: state.currentPassage.id,
        reference: state.currentPassage.reference,
        fullText: state.currentPassage.fullText,
        metadata: state.currentPassage.metadata,
      }),
    });
    state.currentStudy = res.study;
    renderStudy(res.study);
    showToast('Estudo extraído e salvo na memória!');
  } catch (err) {
    showToast(err.message);
    els.analysisEmpty.classList.remove('hidden');
  } finally {
    els.analysisLoading.classList.add('hidden');
    els.btnAnalyze.disabled = false;
  }
});

// Advance plan
els.btnAdvancePlan.addEventListener('click', async () => {
  try {
    state.isCustomPassage = false;
    const res = await api('/api/plan/advance', { method: 'POST' });
    renderPassage(res.dailyPassage, res.existingStudy);
    updateProgressBar(res.dailyPassage, res.plan);
    showToast('Trecho concluído! Próxima leitura diária carregada.');
  } catch (err) {
    showToast(err.message);
  }
});

// Custom passage
els.btnLoadCustomPassage.addEventListener('click', async () => {
  try {
    const res = await api('/api/passage/select', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bookName: els.selectBook.value,
        startChapter: Number(els.inputStartChapter.value),
        endChapter: Number(els.inputEndChapter.value),
      }),
    });
    state.isCustomPassage = true;
    renderPassage(res.passage, res.existingStudy);
  } catch (err) {
    showToast(err.message);
  }
});

els.btnBackToDaily.addEventListener('click', async () => {
  state.isCustomPassage = false;
  await loadState();
});

els.btnPastePassage.addEventListener('click', async () => {
  const reference = prompt('Qual a referência do trecho? (Ex: Salmos 23 ou Mateus 5-7)');
  if (!reference || !reference.trim()) return;
  const text = prompt('Cole aqui o texto bíblico do trecho:');
  if (!text || !text.trim()) return;
  try {
    const res = await api('/api/passage/manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reference: reference.trim(), text: text.trim() }),
    });
    state.isCustomPassage = true;
    renderPassage(res.passage, res.existingStudy);
    showToast('Trecho colado! Agora você pode analisar com o Gemini.');
  } catch (err) {
    showToast(err.message);
  }
});

// Two-Year Schedule
let cachedSchedule = null;

async function loadTwoYearSchedule() {
  const data = await api('/api/schedule/two-year');
  cachedSchedule = data;
  els.scheduleSummaryText.textContent = `${data.completedCount} de ${data.totalDays} dias concluídos (ritmo suave de 1 a 2 capítulos/dia para 2 anos).`;

  if (els.scheduleSectionFilter.options.length <= 1) {
    data.sections.forEach((s) => {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = s.title;
      els.scheduleSectionFilter.appendChild(opt);
    });
  }
  renderTwoYearSchedule();
}

function renderTwoYearSchedule() {
  if (!cachedSchedule) return;
  const secFilter = els.scheduleSectionFilter.value;
  const onlyPending = els.scheduleOnlyPending.checked;

  const sectionsToShow = cachedSchedule.sections.filter(
    (s) => secFilter === 'all' || s.id === secFilter
  );

  els.scheduleContainer.innerHTML = sectionsToShow
    .map((sec) => {
      const rows = cachedSchedule.days.filter(
        (d) => d.sectionId === sec.id && (!onlyPending || !d.done)
      );
      if (rows.length === 0) return '';
      return `
        <div class="schedule-section-card">
          <div class="schedule-section-header" style="background:${sec.color}">
            ${escapeHtml(sec.title)}
          </div>
          <div class="schedule-rows">
            ${rows
              .map(
                (d) => `
              <div class="schedule-row ${d.done ? 'done' : ''}">
                <input type="text" class="schedule-date-input" placeholder="Data" value="${escapeHtml(d.date)}" data-day-date="${d.day}" />
                <span><strong>${escapeHtml(d.label)}</strong></span>
                <span>${
                  d.marker === 'israel'
                    ? '<span class="marker-red" title="História de Israel">♦</span>'
                    : d.marker === 'christian'
                    ? '<span class="marker-blue" title="Congregação Cristã">●</span>'
                    : ''
                }</span>
                <input type="checkbox" class="schedule-check" ${d.done ? 'checked' : ''} data-day-check="${d.day}" />
                <button class="btn btn-outline btn-xs" data-study-book="${escapeHtml(d.bookName)}" data-study-start="${d.startChapter}" data-study-end="${d.endChapter}">Ler</button>
              </div>`
              )
              .join('')}
          </div>
        </div>`;
    })
    .join('');

  els.scheduleContainer.querySelectorAll('[data-day-check]').forEach((chk) => {
    chk.addEventListener('change', async () => {
      const day = Number(chk.dataset.dayCheck);
      await api('/api/schedule/two-year/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ day, done: chk.checked }),
      });
      await loadTwoYearSchedule();
    });
  });

  els.scheduleContainer.querySelectorAll('[data-day-date]').forEach((inp) => {
    inp.addEventListener('change', async () => {
      const day = Number(inp.dataset.dayDate);
      await api('/api/schedule/two-year/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ day, date: inp.value }),
      });
    });
  });

  els.scheduleContainer.querySelectorAll('[data-study-book]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const res = await api('/api/passage/select', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            bookName: btn.dataset.studyBook,
            startChapter: Number(btn.dataset.studyStart),
            endChapter: Number(btn.dataset.studyEnd),
          }),
        });
        state.isCustomPassage = true;
        renderPassage(res.passage, res.existingStudy);
        document.querySelector('.tab[data-tab="study"]').click();
      } catch (err) {
        showToast(err.message);
      }
    });
  });
}

els.scheduleSectionFilter.addEventListener('change', renderTwoYearSchedule);
els.scheduleOnlyPending.addEventListener('change', renderTwoYearSchedule);

// Chat
async function loadChatForCurrentPassage() {
  const studyId = state.currentPassage?.id || 'general';
  try {
    const res = await api(`/api/chat/${encodeURIComponent(studyId)}`);
    renderChatMessages(res.messages || []);
  } catch {
    renderChatMessages([]);
  }
}

function renderChatMessages(messages) {
  if (messages.length === 0) {
    els.chatMessages.innerHTML =
      '<div class="muted" style="text-align:center;margin:auto;padding:20px;">Converse com o Gemini sobre o trecho de hoje, tire dúvidas ou peça ajuda para aplicar um princípio em uma decisão.</div>';
    return;
  }

  els.chatMessages.innerHTML = messages
    .map(
      (m, idx) => `
      <div class="msg ${m.role === 'model' ? 'model' : 'user'}">
        <div>${escapeHtml(m.text)}</div>
        ${
          m.role === 'model'
            ? `<div class="msg-actions"><button class="msg-save-btn" data-msg-idx="${idx}">💾 Salvar na Memória</button></div>`
            : ''
        }
      </div>`
    )
    .join('');

  els.chatMessages.querySelectorAll('.msg-save-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.msgIdx);
      const msg = messages[idx];
      if (!msg) return;
      await api('/api/memory/note', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reference: state.currentPassage?.reference || 'Chat',
          thought: msg.text,
          category: 'chat-insight',
        }),
      });
      showToast('Insight salvo na sua memória!');
    });
  });

  els.chatMessages.scrollTop = els.chatMessages.scrollHeight;
}

async function sendChatMessage(text) {
  if (!text.trim()) return;
  const studyId = state.currentPassage?.id || 'general';
  els.btnSendChat.disabled = true;
  els.chatInput.value = '';

  // Optimistic user bubble
  const tempDiv = document.createElement('div');
  tempDiv.className = 'msg user';
  tempDiv.textContent = text;
  els.chatMessages.appendChild(tempDiv);
  els.chatMessages.scrollTop = els.chatMessages.scrollHeight;

  try {
    const res = await api('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studyId,
        message: text,
        currentPassage: state.currentPassage,
      }),
    });
    renderChatMessages(res.messages);
  } catch (err) {
    showToast(err.message);
  } finally {
    els.btnSendChat.disabled = false;
  }
}

els.chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  sendChatMessage(els.chatInput.value);
});

els.chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendChatMessage(els.chatInput.value);
  }
});

document.querySelectorAll('.chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    sendChatMessage(chip.dataset.prompt);
  });
});

els.btnSaveThoughtFromChat.addEventListener('click', async () => {
  const thought = prompt('Escreva um pensamento, princípio ou anotação para guardar na memória:');
  if (!thought || !thought.trim()) return;
  try {
    await api('/api/memory/note', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reference: state.currentPassage?.reference || 'Geral',
        thought: thought.trim(),
      }),
    });
    showToast('Anotação salva na memória!');
  } catch (err) {
    showToast(err.message);
  }
});

// Memory tab
async function loadMemory(query = '') {
  const url = query ? `/api/memory?q=${encodeURIComponent(query)}` : '/api/memory';
  const data = await api(url);
  state.memory = data.memory;

  const m = data.memory;
  els.memoryStatsBar.innerHTML = `
    <span class="stat-badge">💛 Sobre Jeová: <strong>${m.jehovahQualities.length}</strong></span>
    <span class="stat-badge">🧭 Princípios: <strong>${m.principles.length}</strong></span>
    <span class="stat-badge">💡 Lições: <strong>${m.lessons.length}</strong></span>
    <span class="stat-badge">🔗 Correlações: <strong>${m.correlations.length}</strong></span>
    <span class="stat-badge">📝 Anotações: <strong>${m.userNotes.length}</strong></span>
  `;

  if (query && data.relevant) {
    els.memoryList.innerHTML = data.relevant.length
      ? data.relevant
          .map(
            (item) => `
          <div class="memory-item">
            <span class="tag">${escapeHtml(item.type)}</span>
            <span class="tag">${escapeHtml(item.reference)}</span>
            <p>${escapeHtml(item.text)}</p>
          </div>`
          )
          .join('')
      : '<p class="muted">Nenhum registro encontrado para essa busca.</p>';
    return;
  }

  renderMemoryList();
}

function renderMemoryList() {
  const m = state.memory;
  if (!m) return;

  const items = [];
  if (state.activeFilter === 'all' || state.activeFilter === 'jehovah') {
    m.jehovahQualities.forEach((x) =>
      items.push({
        badge: '💛 Sobre Jeová',
        ref: x.reference,
        title: x.qualidade,
        body: x.explicacao,
      })
    );
  }
  if (state.activeFilter === 'all' || state.activeFilter === 'principles') {
    m.principles.forEach((x) =>
      items.push({
        badge: '🧭 Princípio Bíblico',
        ref: x.reference,
        title: x.principio,
        body: `Ajuste de vida: ${x.comoAjustarVida} | Decisão: ${x.ajudaNaDecisao}`,
      })
    );
  }
  if (state.activeFilter === 'all' || state.activeFilter === 'lessons') {
    m.lessons.forEach((x) =>
      items.push({
        badge: '💡 Lição',
        ref: x.reference,
        title: x.titulo,
        body: x.descricao,
      })
    );
  }
  if (state.activeFilter === 'all' || state.activeFilter === 'notes') {
    m.userNotes.forEach((x) =>
      items.push({
        badge: '📝 Anotação Pessoal',
        ref: x.reference,
        title: x.category || 'Pensamento',
        body: x.thought,
      })
    );
  }

  els.memoryList.innerHTML = items.length
    ? items
        .map(
          (i) => `
        <div class="memory-item">
          <span class="tag">${escapeHtml(i.badge)}</span>
          <span class="tag">${escapeHtml(i.ref)}</span>
          <h4>${escapeHtml(i.title)}</h4>
          <p>${escapeHtml(i.body)}</p>
        </div>`
        )
        .join('')
    : '<p class="muted">Sua memória ainda está vazia. Analise seu primeiro trecho diário!</p>';
}

document.querySelectorAll('.filter-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.activeFilter = btn.dataset.filter;
    renderMemoryList();
  });
});

els.btnSearchMemory.addEventListener('click', () => {
  loadMemory(els.memorySearchInput.value.trim());
});

els.btnComplementThought.addEventListener('click', async () => {
  const thought = els.complementInput.value.trim();
  if (!thought) return showToast('Digite um pensamento ou situação primeiro.');
  els.btnComplementThought.disabled = true;
  els.complementResult.classList.remove('hidden');
  els.complementResult.textContent = 'Buscando correlações na sua memória com Gemini...';

  try {
    const res = await api('/api/memory/complement', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        thought,
        currentReference: state.currentPassage?.reference,
        currentText: state.currentPassage?.fullText,
      }),
    });
    els.complementResult.textContent = res.reply;
  } catch (err) {
    els.complementResult.textContent = `Erro: ${err.message}`;
  } finally {
    els.btnComplementThought.disabled = false;
  }
});

els.btnSaveNoteOnly.addEventListener('click', async () => {
  const thought = els.complementInput.value.trim();
  if (!thought) return showToast('Digite uma anotação primeiro.');
  try {
    await api('/api/memory/note', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reference: state.currentPassage?.reference || 'Geral',
        thought,
      }),
    });
    els.complementInput.value = '';
    showToast('Anotação salva na memória!');
    loadMemory();
  } catch (err) {
    showToast(err.message);
  }
});

// History tab
async function loadHistory() {
  const data = await api('/api/studies');
  if (!data.studies.length) {
    els.historyList.innerHTML =
      '<p class="muted">Nenhum estudo salvo ainda. Analise um trecho na aba Leitura & Estudo.</p>';
    return;
  }
  els.historyList.innerHTML = data.studies
    .map(
      (s) => `
      <div class="history-item">
        <div>
          <strong>${escapeHtml(s.reference)}</strong>
          <p class="muted">${escapeHtml(s.analysis?.sobreJeova?.reflexaoCentral || s.analysis?.resumo || '')}</p>
        </div>
        <span class="tag">${new Date(s.createdAt).toLocaleDateString('pt-BR')}</span>
      </div>`
    )
    .join('');
}

// Settings & Bible upload
els.uploadBibleForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const file = els.bibleFileInput.files[0];
  if (!file) return;
  const formData = new FormData();
  formData.append('file', file);
  formData.append('versionName', els.bibleVersionNameInput.value.trim());

  try {
    const res = await api('/api/bible/upload', {
      method: 'POST',
      body: formData,
    });
    showToast(res.message);
    state.isCustomPassage = false;
    await loadState();
  } catch (err) {
    showToast(err.message);
  }
});

els.btnScanBiblia.addEventListener('click', async () => {
  try {
    const res = await api('/api/bible/scan', { method: 'POST' });
    showToast(res.message);
    state.isCustomPassage = false;
    await loadState();
  } catch (err) {
    showToast(err.message);
  }
});

els.btnSavePlanConfig.addEventListener('click', async () => {
  try {
    await api('/api/plan/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chaptersPerDay: Number(els.chaptersPerDayInput.value),
      }),
    });
    showToast('Ritmo de leitura atualizado!');
    await loadState();
  } catch (err) {
    showToast(err.message);
  }
});

els.btnSaveSettings.addEventListener('click', async () => {
  try {
    const enteredKey = els.geminiApiKeyInput.value.trim();
    if (enteredKey) {
      localStorage.setItem('gemini_api_key', enteredKey);
    }
    const res = await api('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        apiKey: enteredKey,
        geminiModel: els.geminiModelSelect.value,
      }),
    });
    els.geminiApiKeyInput.value = '';
    els.settingsFeedback.textContent = res.hasApiKey
      ? 'Configurações salvas! Gemini pronto para uso.'
      : 'Modelo salvo. Adicione sua GEMINI_API_KEY para ativar a IA.';
    await loadState();
  } catch (err) {
    showToast(err.message);
  }
});

// ---------- Auth (nome + PIN) ----------

function showAuthOverlay() {
  els.authOverlay.classList.remove('hidden');
}

function hideAuthOverlay() {
  els.authOverlay.classList.add('hidden');
  els.authError.classList.add('hidden');
  els.authError.textContent = '';
}

function setUserUi(user) {
  els.userName.textContent = user ? user.name : '';
  els.userPill.classList.toggle('hidden', !user);
}

async function doAuth(mode) {
  const name = els.authName.value.trim();
  const pin = els.authPin.value;
  els.authError.classList.add('hidden');
  els.authError.textContent = '';
  try {
    const data = await api(`/api/auth/${mode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, pin }),
    });
    localStorage.setItem('session_token', data.token);
    setUserUi(data.user);
    hideAuthOverlay();
    els.authPin.value = '';
    await loadState();
    showToast(
      mode === 'register'
        ? `Conta criada. Bem-vindo(a), ${data.user.name}!`
        : `Bem-vindo(a), ${data.user.name}!`
    );
  } catch (err) {
    els.authError.textContent = err.message;
    els.authError.classList.remove('hidden');
  }
}

els.btnAuthLogin.addEventListener('click', () => doAuth('login'));
els.btnAuthRegister.addEventListener('click', () => doAuth('register'));

els.authName.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') els.authPin.focus();
});
els.authPin.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') doAuth('login');
});

els.btnLogout.addEventListener('click', async () => {
  try {
    await api('/api/auth/logout', { method: 'POST' });
  } catch {
    // Sessão já inválida — segue para o login
  }
  localStorage.removeItem('session_token');
  setUserUi(null);
  showAuthOverlay();
  showToast('Você saiu da sua conta.');
});

async function boot() {
  const token = localStorage.getItem('session_token');
  if (token) {
    try {
      const me = await api('/api/auth/me');
      setUserUi(me.user);
      await loadState();
      return;
    } catch {
      localStorage.removeItem('session_token');
    }
  }
  setUserUi(null);
  showAuthOverlay();
}

boot().catch((err) => showToast(err.message));
