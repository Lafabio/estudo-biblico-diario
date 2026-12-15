import { getMemory, saveMemory } from './storage.js';

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2);
}

/**
 * Adds or updates memory entries extracted from a daily study.
 */
export async function indexStudyIntoMemory(study, userId = null) {
  const memory = await getMemory(userId);
  const studyId = study.id;
  const ref = study.reference;
  const date = study.createdAt || new Date().toISOString();

  // Remove previous entries from this same studyId to avoid duplicates on re-analysis
  const notFromStudy = (item) => item.studyId !== studyId;
  memory.jehovahQualities = memory.jehovahQualities.filter(notFromStudy);
  memory.principles = memory.principles.filter(notFromStudy);
  memory.lessons = memory.lessons.filter(notFromStudy);
  memory.characters = memory.characters.filter(notFromStudy);
  memory.correlations = memory.correlations.filter(notFromStudy);

  const a = study.analysis || {};

  if (Array.isArray(a.sobreJeova?.qualidades)) {
    for (const q of a.sobreJeova.qualidades) {
      memory.jehovahQualities.push({
        id: `jq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        studyId,
        reference: ref,
        date,
        qualidade: q.qualidade,
        explicacao: q.explicacao,
        versiculo: q.versiculo || '',
      });
    }
  }

  if (Array.isArray(a.principiosBiblicos)) {
    for (const p of a.principiosBiblicos) {
      memory.principles.push({
        id: `pr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        studyId,
        reference: ref,
        date,
        principio: p.principio,
        comoAjustarVida: p.comoAjustarVida,
        ajudaNaDecisao: p.ajudaNaDecisao,
        versiculo: p.versiculo || '',
        tags: Array.isArray(p.tags) ? p.tags : [],
      });
    }
  }

  if (Array.isArray(a.licoes)) {
    for (const l of a.licoes) {
      memory.lessons.push({
        id: `ls-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        studyId,
        reference: ref,
        date,
        titulo: l.titulo,
        descricao: l.descricao,
        versiculo: l.versiculo || '',
      });
    }
  }

  if (Array.isArray(a.personagens)) {
    for (const ch of a.personagens) {
      memory.characters.push({
        id: `ch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        studyId,
        reference: ref,
        date,
        nome: ch.nome,
        papel: ch.papel,
        atitudeOuLicao: ch.atitudeOuLicao,
      });
    }
  }

  if (Array.isArray(a.correlacoesComMemoria)) {
    for (const c of a.correlacoesComMemoria) {
      memory.correlations.push({
        id: `cr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        studyId,
        reference: ref,
        date,
        referenciaAnterior: c.referenciaAnterior,
        conexao: c.conexao,
        sintese: c.sintese,
      });
    }
  }

  await saveMemory(memory, userId);
  return memory;
}

export async function addUserNoteToMemory({ reference, thought, category = 'pensamento', tags = [] }, userId = null) {
  const memory = await getMemory(userId);
  const note = {
    id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    reference: reference || 'Geral',
    thought,
    category,
    tags,
    date: new Date().toISOString(),
  };
  memory.userNotes.unshift(note);
  await saveMemory(memory, userId);
  return note;
}

/**
 * Finds the most relevant memories for a given query or passage text.
 */
export async function retrieveRelevantMemory(queryText = '', limit = 15, userId = null) {
  const memory = await getMemory(userId);
  const queryTokens = new Set(tokenize(queryText));

  const allItems = [
    ...memory.jehovahQualities.map((x) => ({
      type: 'Sobre Jeová',
      reference: x.reference,
      text: `${x.qualidade}: ${x.explicacao} (${x.versiculo})`,
      date: x.date,
    })),
    ...memory.principles.map((x) => ({
      type: 'Princípio Bíblico',
      reference: x.reference,
      text: `${x.principio} | Ajuste de vida: ${x.comoAjustarVida} | Decisão: ${x.ajudaNaDecisao} [${(x.tags || []).join(', ')}]`,
      date: x.date,
    })),
    ...memory.lessons.map((x) => ({
      type: 'Lição',
      reference: x.reference,
      text: `${x.titulo}: ${x.descricao}`,
      date: x.date,
    })),
    ...memory.userNotes.map((x) => ({
      type: 'Anotação Pessoal',
      reference: x.reference,
      text: x.thought,
      date: x.date,
    })),
  ];

  if (allItems.length === 0) return [];

  if (queryTokens.size === 0) {
    return allItems.slice(-limit).reverse();
  }

  const scored = allItems.map((item) => {
    const itemTokens = tokenize(`${item.reference} ${item.text}`);
    let score = 0;
    for (const t of itemTokens) {
      if (queryTokens.has(t)) score += 1;
    }
    return { ...item, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}
