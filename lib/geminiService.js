import { GoogleGenAI, Type } from '@google/genai';
import { retrieveRelevantMemory } from './memoryEngine.js';

function getClient(overrideApiKey) {
  const apiKey = overrideApiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error(
      'GEMINI_API_KEY não configurada. Adicione sua chave na aba Bíblia & Configurações.'
    );
    err.code = 'MISSING_API_KEY';
    throw err;
  }
  return new GoogleGenAI({ apiKey });
}

function getModelName(overrideModel) {
  // gemini-2.5-* foi descontinuado (404 "no longer available to new
  // users") — o fallback fica3.5-flash, que responde com a chave atual.
  return overrideModel || process.env.GEMINI_MODEL || 'gemini-3.5-flash';
}

const STUDY_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    resumo: {
      type: Type.STRING,
      description: 'Resumo claro e objetivo do trecho lido em português.',
    },
    sobreJeova: {
      type: Type.OBJECT,
      properties: {
        reflexaoCentral: {
          type: Type.STRING,
          description: 'Síntese profunda respondendo: O que esse trecho me ensina sobre Jeová?',
        },
        qualidades: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              qualidade: { type: Type.STRING },
              explicacao: { type: Type.STRING },
              versiculo: { type: Type.STRING },
            },
            required: ['qualidade', 'explicacao'],
          },
        },
      },
      required: ['reflexaoCentral', 'qualidades'],
    },
    contexto: {
      type: Type.OBJECT,
      properties: {
        quandoEOnde: { type: Type.STRING },
        situacaoHistorica: { type: Type.STRING },
        propositoDoTrecho: { type: Type.STRING },
      },
      required: ['quandoEOnde', 'situacaoHistorica', 'propositoDoTrecho'],
    },
    personagens: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          nome: { type: Type.STRING },
          papel: { type: Type.STRING },
          atitudeOuLicao: { type: Type.STRING },
        },
        required: ['nome', 'papel', 'atitudeOuLicao'],
      },
    },
    licoes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          titulo: { type: Type.STRING },
          descricao: { type: Type.STRING },
          versiculo: { type: Type.STRING },
        },
        required: ['titulo', 'descricao'],
      },
    },
    principiosBiblicos: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          principio: { type: Type.STRING },
          comoAjustarVida: { type: Type.STRING },
          ajudaNaDecisao: { type: Type.STRING },
          versiculo: { type: Type.STRING },
          tags: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['principio', 'comoAjustarVida', 'ajudaNaDecisao'],
      },
    },
    correlacoesComMemoria: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          referenciaAnterior: { type: Type.STRING },
          conexao: { type: Type.STRING },
          sintese: { type: Type.STRING },
        },
        required: ['referenciaAnterior', 'conexao', 'sintese'],
      },
    },
  },
  required: [
    'resumo',
    'sobreJeova',
    'contexto',
    'personagens',
    'licoes',
    'principiosBiblicos',
    'correlacoesComMemoria',
  ],
};

function formatMetadataBlock(metadata) {
  if (!metadata) return '';
  const parts = [];
  if (metadata.versionName) parts.push(`Versão da Bíblia: ${metadata.versionName}`);
  if (metadata.sectionTitle) parts.push(`Seção temática: ${metadata.sectionTitle}`);
  if (metadata.markerLabel) parts.push(`Marcador cronológico/histórico: ${metadata.markerLabel}`);
  if (metadata.outline?.length) {
    parts.push(`Conteúdo/Esboço do livro:\n${metadata.outline.slice(0, 15).join(' | ')}`);
  }
  if (metadata.footnotes?.length) {
    parts.push(`Notas de rodapé do trecho:\n${metadata.footnotes.slice(0, 20).join('\n')}`);
  }
  return parts.length ? `\nMETADADOS DO TEXTO BÍBLICO:\n${parts.join('\n')}\n` : '';
}

export async function analyzePassageWithGemini({ reference, fullText, metadata, model, apiKey, userId = null }) {
  const ai = getClient(apiKey);
  const relevantMemories = await retrieveRelevantMemory(`${reference} ${fullText}`, 18, userId);

  const memoryBlock =
    relevantMemories.length > 0
      ? relevantMemories
          .map((m, i) => `${i + 1}. [${m.type} | ${m.reference}] ${m.text}`)
          .join('\n')
      : 'Ainda não há estudos anteriores na memória. Faça correlações apenas se aplicável ou deixe a lista vazia.';

  const metadataBlock = formatMetadataBlock(metadata);

  const prompt = `Você é um tutor espiritual e pesquisador bíblico dedicado, respeitoso e claro, falando em português do Brasil.
Sempre que precisar de uma fonte confiável de pesquisa bíblica, histórica, cronológica ou de referência para auxiliar na explicação, baseie-se exclusivamente no site oficial jw.org (como a Bíblia de Estudo, Estudo Perspicaz das Escrituras e publicações de jw.org).

Analise o trecho bíblico abaixo para o estudo diário.

FOCO PRINCIPAL:
1. "O que isso me ensina sobre Jeová?" — Destaque qualidades de Jeová (amor, justiça, sabedoria, poder, misericórdia, paciência, cuidado, soberania) reveladas no texto.
2. Contexto — Histórico, cultural, quem fala, para quem fala e por quê (use também os metadados abaixo).
3. Personagens — Quem aparece, seu papel e o que sua atitude (positiva ou de alerta) nos ensina.
4. Lições — Lições práticas e claras extraídas do trecho.
5. Princípios bíblicos — Princípios atemporais separados claramente, explicando como ajustar nossa vida diária e como usar o princípio na tomada de decisões.
6. Correlações com a Memória — Compare com os registros anteriores da memória do estudante (abaixo) e aponte conexões que enriquecem o entendimento.

REFERÊNCIA: ${reference}
${metadataBlock}
TEXTO BÍBLICO:
${fullText}

MEMÓRIA ACUMULADA DE ESTUDOS ANTERIORES:
${memoryBlock}
`;

  const response = await ai.models.generateContent({
    model: getModelName(model),
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: STUDY_SCHEMA,
      temperature: 0.4,
    },
  });

  const text = response.text;
  return JSON.parse(text);
}

export async function complementThoughtWithGemini({ thought, currentReference, currentText, model, apiKey, userId = null }) {
  const ai = getClient(apiKey);
  const relevantMemories = await retrieveRelevantMemory(thought, 25, userId);

  const memoryBlock =
    relevantMemories.length > 0
      ? relevantMemories
          .map((m, i) => `${i + 1}. [${m.type} | ${m.reference}] ${m.text}`)
          .join('\n')
      : 'Nenhuma memória anterior registrada ainda.';

  const prompt = `Você é um companheiro de estudo bíblico com memória contínua.
O estudante compartilhou um pensamento, dúvida ou situação de decisão:
"${thought}"

${currentReference ? `Trecho em estudo hoje (${currentReference}):\n${currentText?.slice(0, 2500) || ''}\n` : ''}

Memória acumulada do estudante (princípios, qualidades de Jeová, lições e anotações anteriores):
${memoryBlock}

Sua tarefa em português do Brasil:
1. **Complementar o pensamento** do estudante com clareza, empatia e profundidade bíblica.
2. **Correlacionar com a memória**: cite explicitamente princípios, qualidades de Jeová ou estudos anteriores da memória acima que se conectam com esse pensamento (ou textos bíblicos correlatos).
3. **Aplicação para ajuste de vida / tomada de decisão**: dê passos práticos e equilibrados baseados nos princípios bíblicos.

Formate a resposta em Markdown bem organizado.`;

  const response = await ai.models.generateContent({
    model: getModelName(model),
    contents: prompt,
    config: {
      temperature: 0.5,
    },
  });

  return response.text;
}

export async function chatWithGemini({
  message,
  history = [],
  currentPassage,
  currentStudy,
  model,
  apiKey,
  userId = null,
}) {
  const ai = getClient(apiKey);
  const relevantMemories = await retrieveRelevantMemory(
    `${message} ${currentPassage?.reference || ''}`,
    20,
    userId
  );

  const memoryBlock =
    relevantMemories.length > 0
      ? relevantMemories
          .map((m, i) => `${i + 1}. [${m.type} | ${m.reference}] ${m.text}`)
          .join('\n')
      : 'Sem registros anteriores na memória ainda.';

  const systemInstruction = `Você é um assistente de estudo bíblico diário em português do Brasil, caloroso, claro, fiel ao texto bíblico e focado em:
- "O que isso me ensina sobre Jeová?"
- Contexto histórico e personagens
- Lições práticas e princípios bíblicos para ajustar a vida e tomar decisões sábias
- Fazer correlações com a memória acumulada de estudos anteriores do usuário para complementar pensamentos.
- Sempre que precisar de uma fonte confiável de pesquisa ou explicação adicional, utilize exclusivamente referências e entendimentos alinhados ao jw.org.

${
  currentPassage
    ? `TRECHO ATUAL EM ESTUDO (${currentPassage.reference}):\n${formatMetadataBlock(currentPassage.metadata)}${currentPassage.fullText?.slice(0, 4500)}`
    : 'Nenhum trecho específico selecionado no momento (conversa geral sobre a Bíblia e memória).'
}

${
  currentStudy?.analysis
    ? `ANÁLISE DO ESTUDO ATUAL:\nResumo: ${currentStudy.analysis.resumo}\nSobre Jeová: ${currentStudy.analysis.sobreJeova?.reflexaoCentral}`
    : ''
}

MEMÓRIA RELEVANTE DE ESTUDOS ANTERIORES:
${memoryBlock}`;

  const contents = [
    ...history.map((h) => ({
      role: h.role === 'model' ? 'model' : 'user',
      parts: [{ text: h.text }],
    })),
    {
      role: 'user',
      parts: [{ text: message }],
    },
  ];

  const response = await ai.models.generateContent({
    model: getModelName(model),
    contents,
    config: {
      systemInstruction,
      temperature: 0.6,
    },
  });

  return response.text;
}
