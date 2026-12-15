import fs from 'node:fs';
import path from 'node:path';

const DIACRITICS = {
  '´': '\u0301',
  'ˆ': '\u0302',
  '˜': '\u0303',
  '`': '\u0300',
  '¸': '\u0327',
  '¨': '\u0308',
};

const CANONICAL_BOOKS = [
  'Gênesis', 'Êxodo', 'Levítico', 'Números', 'Deuteronômio', 'Josué', 'Juízes', 'Rute',
  '1 Samuel', '2 Samuel', '1 Reis', '2 Reis', '1 Crônicas', '2 Crônicas', 'Esdras',
  'Neemias', 'Ester', 'Jó', 'Salmos', 'Provérbios', 'Eclesiastes', 'Cântico de Salomão',
  'Isaías', 'Jeremias', 'Lamentações', 'Ezequiel', 'Daniel', 'Oseias', 'Joel', 'Amós',
  'Obadias', 'Jonas', 'Miqueias', 'Naum', 'Habacuque', 'Sofonias', 'Ageu', 'Zacarias',
  'Malaquias', 'Mateus', 'Marcos', 'Lucas', 'João', 'Atos', 'Romanos', '1 Coríntios',
  '2 Coríntios', 'Gálatas', 'Efésios', 'Filipenses', 'Colossenses', '1 Tessalonicenses',
  '2 Tessalonicenses', '1 Timóteo', '2 Timóteo', 'Tito', 'Filêmon', 'Hebreus', 'Tiago',
  '1 Pedro', '2 Pedro', '1 João', '2 João', '3 João', 'Judas', 'Apocalipse',
];

function normalizeKey(str) {
  return String(str || '')
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9 ]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Cabeçalhos deste PDF são CAIXA ALTA e às vezes com letras espaçadas
// ("O B A D I A S", "3 J O Ã O"). O padrão permite espaços entre as letras,
// procura o nome em QUALQUER posição (o número da página pode vir antes:
// "333 JOSUÉ Conteúdo") e é case-sensitive para não casar com texto corrido
// ("os reis", "Josué disse…").
function buildBookPattern(upperKey) {
  let body = '';
  for (const ch of upperKey) {
    body += ch === ' ' ? '\\s+' : `${ch}\\s*`;
  }
  // Nomes NUMERADOS não podem ser precedidos por dígito: sem isso, o
  // número da página ("1471 JOÃO") casa com "1 João" numa posição mais
  // à esquerda que "João" e os capítulos do livro errado vazam
  // (João 3, 7, 8, 14, 21 foram parar em 1 João e 3 João).
  const lookbehind = /^\d/.test(upperKey) ? '(?<![A-Z\\d])' : '(?<![A-Z])';
  return new RegExp(`${lookbehind}${body}(?![A-Z])`);
}

const BOOK_PATTERNS = CANONICAL_BOOKS.map((b) => ({
  book: b,
  re: buildBookPattern(normalizeKey(b)),
}));
BOOK_PATTERNS.push(
  { book: 'Salmos', re: buildBookPattern('SALMO') },
  { book: 'Atos', re: buildBookPattern('ATOS DOS APOSTOLOS') },
  { book: 'Apocalipse', re: buildBookPattern('APOCALIPSE REVELACAO') },
  { book: 'Apocalipse', re: buildBookPattern('REVELACAO') }
);
// Nomes NUMERADOS antes dos genéricos: sem isso, "1 JOÃO" casaria com o
// padrão de "João" (que vem antes na lista) e o livro seria registrado
// como um "João" inexistente. A ordem relativa canônica é preservada
// (sort estável) e corresponde à ordem das páginas no PDF.
BOOK_PATTERNS.sort((a, b) => (/^\d/.test(b.book) ? 1 : 0) - (/^\d/.test(a.book) ? 1 : 0));

export function matchBookFromHeader(headerText) {
  const text = String(headerText || '')
    // \x01 = marcador de número de versículo (fonte negrito) inserido
    // na montagem da linha; não pode interferir no match do cabeçalho.
    .replace(/\x01/g, '')
    // Remove acentos combinantes E marcas soltas no cabeçalho
    // ("1 JOA˜ O" → "1 JOA O", que casa com o padrão de "1 JOÃO").
    .replace(/[´ˆ˜`¸¨]/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  // Escolhe a ocorrência mais à esquerda (cabeçalho de transição começa
  // pelo livro anterior: "GÁLATAS 6:14–EFÉSIOS…") e, em empate de posição,
  // o nome MAIS LONGO ("J O N A S" também casa com o prefixo "Jó").
  let best = null;
  let bestPos = Infinity;
  let bestLen = 0;
  for (const { book, re } of BOOK_PATTERNS) {
    const m = re.exec(text);
    if (!m) continue;
    if (m.index < bestPos || (m.index === bestPos && m[0].length > bestLen)) {
      best = book;
      bestPos = m.index;
      bestLen = m[0].length;
    }
  }
  return best;
}

export function reconstructColumnLines(items) {
  const clean = items
    // Altura vem da MATRIZ (transform[3]): o pdfjs dá height=0 aos
    // itens de espaço, que seriam descartados pelo filtro.
    .filter((i) => i.str && (Math.abs(i.transform[3]) || i.height) > 6.1)
    .map((i) => ({
      s: i.str.replace(/[\x00-\x1f]/g, ''),
      x: i.transform[4],
      y: i.transform[5],
      w: i.width,
      h: Math.abs(i.transform[3]) || i.height,
      f: i.fontName,
    }))
    .filter((i) => i.s.trim().length > 0 || DIACRITICS[i.s] || /\s/.test(i.s));

  const diacritics = [];
  const chars = [];
  const spaces = [];
  for (const it of clean) {
    const t = it.s.trim();
    if (DIACRITICS[t] && t.length === 1) {
      diacritics.push(it);
    } else if (t !== '') {
      chars.push(it);
    } else if (/\s/.test(it.s)) {
      // Espaçadores explícitos do PDF (largura 0.2–0.3) são o separador
      // real de palavras: sem eles, "No princípio" saía "Noprincípio",
      // pois a lacuna real de 1.7pt fica abaixo do limiar de 1.8.
      spaces.push(it);
    }
  }

  for (const d of diacritics) {
    const isCedilla = d.s.trim() === '¸';
    let best = null;
    let bestScore = 999;
    for (const c of chars) {
      const dy = d.y - c.y;
      if (isCedilla ? (dy > 2 || dy < -6) : (dy < -1 || dy > 10)) continue;
      const center = c.x + c.w / 2;
      const dx = Math.abs(center - d.x);
      if (dx < 5 && dx + Math.abs(dy) * 0.5 < bestScore) {
        best = c;
        bestScore = dx + Math.abs(dy) * 0.5;
      }
    }
    if (best) {
      let base = best.s[0] === 'ı' ? 'i' : best.s[0];
      const combined = (base + DIACRITICS[d.s.trim()]).normalize('NFC');
      best.s = combined + best.s.slice(1);
    }
  }

  // Espaços entram na montagem das linhas DEPOIS do encaixe de
  // acentos (não podem ser alvo de diacrítico). Lacunas com gap > 1.8
  // também inserem espaço — o replace final colapsa a duplicata.
  chars.push(...spaces);
  chars.sort((a, b) => b.y - a.y || a.x - b.x);

  const lines = [];
  for (const c of chars) {
    let line = lines.find((l) => Math.abs(l.y - c.y) <= 2.3);
    if (!line) {
      line = { y: c.y, maxH: c.h, items: [] };
      lines.push(line);
    }
    line.maxH = Math.max(line.maxH, c.h);
    line.items.push(c);
  }

  return lines.map((line) => {
    line.items.sort((a, b) => a.x - b.x);
    let text = '';
    let prevEnd = null;
    let firstItemH = line.items[0]?.h || 7;
    // Fonte do corpo da linha: o primeiro item que não é um número
    // puro. Números de versículo saem em NEGRITO (fonte própria);
    // cardinais do texto ("20 servos", "15 filhos") têm a fonte do
    // corpo — é o que distingue um do outro.
    const bodyFont = (
      line.items.find((it) => it.s.trim() && !/^\d+$/.test(it.s.trim())) || {}
    ).f;
    for (let idx = 0; idx < line.items.length; idx++) {
      const it = line.items[idx];
      if (it.s.trim() === '' && prevEnd !== null) {
        // Espaçador explícito do PDF: conta como quebra de palavra só
        // se os dois lados têm separação real — o kerning intra-palavra
        // ("princ|ípio") tem separação < 0.6 e não pode virar espaço.
        const next = line.items[idx + 1];
        const sep = it.x - prevEnd + (next ? next.x - (it.x + it.w) : 0);
        if (sep > 0.6) text += ' ';
        continue;
      }
      // Lacuna sem espaçador: 1.0 separa palavra (>= 1.6) de
      // intra-palavra (<= 0.4). O limiar antigo 1.8 perdia espaços
      // reais de 1.7 ("No princípio" → "Noprincípio").
      if (prevEnd !== null && it.x - prevEnd > 1.0) {
        text += ' ';
      }
      // Número em fonte DIFERENTE do corpo = número de versículo
      // (negrito) → marcador \x01 para o emitSplit dividir. Número em
      // INÍCIO de linha não recebe marcador: o vMatch já resolve.
      // Dígito que continua um número já iniciado (os algarismos vêm
      // em itens separados: "26" = "2"+"6") não recebe novo marcador —
      // senão viraria \x012\x016 e o split cortaria no lugar errado.
      if (
        prevEnd !== null &&
        bodyFont &&
        it.f !== bodyFont &&
        /^\d/.test(it.s.trim()) &&
        !/\d$/.test(text)
      ) {
        text += '\x01';
      }
      text += it.s;
      prevEnd = it.x + it.w;
    }
    const last = line.items[line.items.length - 1];
    return {
      y: line.y,
      maxH: line.maxH,
      firstH: firstItemH,
      x0: line.items[0]?.x ?? 0,
      x1: last ? last.x + last.w : 0,
      text: text.replace(/\s+/g, ' ').trim(),
    };
  });
}

export async function parsePdfBible(filePath, customVersionName = '') {
  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const data = new Uint8Array(fs.readFileSync(filePath));
  const pdf = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;
  const versionName = customVersionName || path.basename(filePath, path.extname(filePath));

  const booksMap = new Map();
  const outlinesMap = new Map();
  const footnotesMap = new Map();
  let currentBook = null;
  let currentChapter = 1;
  let currentVerse = 1;
  let inBibleText = false;

  const addOutlineLine = (book, lineText) => {
    if (!book || !lineText) return;
    const cleanText = lineText.replace(/\x01/g, '').trim();
    if (!cleanText) return;
    if (!outlinesMap.has(book)) outlinesMap.set(book, []);
    outlinesMap.get(book).push(cleanText);
  };

  const addFootnoteLine = (book, ch, lineText) => {
    if (!book || !lineText) return;
    const cleanText = lineText.replace(/\x01/g, '').trim();
    if (!cleanText) return;
    if (!footnotesMap.has(book)) footnotesMap.set(book, new Map());
    const chMap = footnotesMap.get(book);
    if (!chMap.has(ch)) chMap.set(ch, []);
    chMap.get(ch).push(cleanText);
  };

  const addTextToVerse = (book, ch, vs, txtIn) => {
    if (!book || !txtIn) return;
    // \x01 = marcador de número de versículo (negrito) — removido aqui;
    // o trim evita espaço sobrando quando o marcador é o split point.
    const txt = txtIn.replace(/\x01/g, '').trim();
    if (!txt) return;
    if (!booksMap.has(book)) booksMap.set(book, new Map());
    const chMap = booksMap.get(book);
    if (!chMap.has(ch)) chMap.set(ch, new Map());
    const vMap = chMap.get(ch);
    const prev = vMap.get(vs) || '';
    if (prev.endsWith('-')) {
      vMap.set(vs, prev.slice(0, -1) + txt);
    } else {
      vMap.set(vs, prev ? `${prev} ${txt}` : txt);
    }
  };

  const DEBUG_PAGES = new Set(
    (process.env.DEBUG_PAGES || '').split(',').filter(Boolean)
  );

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();

    // Cabeçalho = linha mais alta da faixa superior (y >= 445). Linhas dessa
    // faixa que ficam ABAIXO do cabeçalho pertencem ao corpo (a primeira
    // linha de texto pode começar em y=446 e antes era descartada).
    const bandLines = reconstructColumnLines(tc.items.filter((i) => i.transform[5] >= 445));
    const headLine = bandLines[0] || null;
    const headerStr = headLine ? headLine.text : '';
    const detectedBook = headLine ? matchBookFromHeader(headerStr) : null;
    const dbg = DEBUG_PAGES.has(String(p));

    if (detectedBook) {
      inBibleText = true;
      if (detectedBook !== currentBook) {
        if (dbg) console.error(`[dbg] p${p} TROCA página: ${currentBook} -> ${detectedBook} | head="${headerStr}"`);
        currentBook = detectedBook;
        currentChapter = 1;
        currentVerse = 1;
      }
    }
    if (dbg) console.error(`[dbg] p${p} inicio com book=${currentBook} ch=${currentChapter} v=${currentVerse} | head="${headerStr}"`);

    if (!inBibleText) continue;

    // Stop if we reach Appendix / Glossário after Apocalipse
    if (currentBook === 'Apocalipse' && /AP[ÊE]NDICE|GLOSS[ÁA]RIO|TABELA/i.test(headerStr)) {
      break;
    }

    const bodyTop = headLine ? headLine.y - 2.3 : 445;
    const bodyItems = tc.items.filter((i) => {
      const y = i.transform[5];
      return y > 28 && y < bodyTop;
    });
    const leftLines = reconstructColumnLines(bodyItems.filter((i) => i.transform[4] < 155));
    const rightLines = reconstructColumnLines(bodyItems.filter((i) => i.transform[4] >= 155));

    // FRONTEIRA de livro: o título grande de OUTRO livro (altura >= 14,
    // não é número) marca a virada no meio da página. Esse título pode
    // ser partido pela calha das colunas ("J O S" | "U E") — e o
    // fragmento casava com outro livro (Jó), colocando o rabo do livro
    // anterior no versículo 1 do novo. Por isso a detecção usa a linha
    // de LARGURA TOTAL: tudo ACIMA do título é do livro anterior;
    // tudo ABAIXO é do novo (sumário e texto).
    // Títulos de livros NUMERADOS não trazem o dígito no próprio texto
    // ("P E D R O", "T I M O T E O", "S A M U E L"): ele está na
    // linha-legenda ACIMA do título ("A PRIMEIRA CARTA DE",
    // "A SEGUNDA CARTA A", "O PRIMEIRO DE"). Sem o dígito o título não
    // casa (ou casa com o livro SEM número: "J O A O" -> "João") e a
    // virada não acontece — o texto do novo livro ia para o anterior e
    // o capítulo 1 colapsava na página seguinte (2 Timóteo, 2 João,
    // 1 Pedro, Tiago 5, João 1:1).
    const allBodyLines = reconstructColumnLines(bodyItems);
    // Legenda com o ordinal: linha estreita e centralizada logo ACIMA
    // do título (<= 30pt), começando com "O/A + PRIMEIRO(–A)/
    // SEGUNDO(–A)/TERCEIRO(–A)". As linhas de verso/rodapé do livro
    // anterior ficam a 38pt+ do título.
    const findCaption = (titleLine) => {
      let best = null;
      let bestGap = 31;
      for (const l of [...bandLines, ...allBodyLines]) {
        if (l.maxH >= 14) continue;
        const gap = l.y - titleLine.y;
        if (gap <= 0 || gap > 30 || gap >= bestGap) continue;
        if (l.x0 <= 100 || l.x1 >= 230) continue;
        if (!/^(O|A)\s+(PRIMEIR[OA]|SEGUND[OA]|TERCEIR[OA])\b/i.test(l.text)) continue;
        best = l;
        bestGap = gap;
      }
      return best;
    };
    let boundary = null;
    let titleBlockLines = [];
    for (const line of allBodyLines) {
      if (line.maxH < 14 || /^\d/.test(line.text)) continue;
      const caption = findCaption(line);
      let titleBook = null;
      if (caption) {
        const digit = /PRIMEIR/i.test(caption.text) ? '1'
          : /SEGUND/i.test(caption.text) ? '2' : '3';
        titleBook = matchBookFromHeader(`${digit} ${line.text}`);
        if (dbg) console.error(`[dbg] p${p} LEGENDA y=${Math.round(caption.y)} "${caption.text}" + "${line.text}" -> ${titleBook}`);
      }
      if (!titleBook) titleBook = matchBookFromHeader(line.text);
      if (titleBook && titleBook !== currentBook) {
        // Lado do título: se atravessa a calha (x=155) ele corta as
        // duas colunas; se fica só numa coluna, a outra coluna inteira
        // cai antes ou depois dele conforme a ordem de leitura (coluna
        // esquerda primeiro, depois a direita).
        const side = line.x1 < 155 ? 'L' : line.x0 >= 155 ? 'R' : 'X';
        // Bloco do título: a legenda (e linhas centralizadas logo
        // acima) pertencem ao NOVO livro — são metadado dele, nunca o
        // rabo do livro anterior. Ficam fora do processamento de verso.
        titleBlockLines = allBodyLines.filter(
          (l) => l.maxH < 14 && l.y > line.y && l.y - line.y <= 30 &&
            l.x0 > 100 && l.x1 < 230
        );
        boundary = { y: line.y, book: titleBook, side };
        if (dbg) console.error(`[dbg] p${p} FRONTEIRA y=${Math.round(line.y)} lado=${side}: ${currentBook} -> ${titleBook} | "${line.text}"`);
        break;
      }
    }

    const processColumn = (linesInput, colName) => {
      // Reordena as linhas da coluna: em capítulos com drop cap de duas
      // linhas, o texto do versículo 1 (e marcadores como "[ alef e ]")
      // fica ACIMA da linha do número, pois a base do drop cap se alinha à
      // segunda linha do bloco. Sem reordenar, o v1 era anexado ao capítulo
      // anterior e o novo capítulo nascia sem versículo 1 (Jó 6, Salmos 25,
      // Efésios 1...).
      const lines = [];
      for (const line of linesInput) {
        const isDrop =
          line.maxH >= 14 && /^\d{1,3}\b/.test(line.text) && !/\(\d+/.test(line.text);
        if (isDrop) {
          // A PRIMEIRA linha do capítulo fica ACIMA do número do drop
          // cap (a base do número se alinha à segunda linha do bloco).
          // Sem puxá-la, ela era anexada ao versículo final do capítulo
          // anterior e o versículo 1 nascia truncado ou ausente (Jó
          // 6/9/16/19/21/23/26/35/36, Salmos 25, João 6:1, João 7:1,
          // 2 Crônicas 4, Zacarias 5). Só a linha a até 10pt acima é
          // puxada: a última linha do capítulo anterior está a 14pt+.
          const prev = lines[lines.length - 1];
          let pulled = null;
          if (prev && prev.y > line.y && prev.y - line.y <= 10 && prev.maxH >= 6.9) {
            pulled = lines.pop();
          }
          lines.push(pulled ? { ...line, pulled } : line);
        } else {
          lines.push(line);
        }
      }

      // Emite texto separando números de versículo no meio da linha
      // ("...acabou. 3 E Deus disse..."). Divide SÓ onde o montador
      // marcou \x01 (número em negrito, fonte diferente do corpo):
      // cardinais ("e 20 servos", "seus 15 filhos") têm a fonte do
      // texto e não viram versículo — em 2 Samuel 19 o "20" de
      // "e 20 servos" pulou a janela 17→20 e os versículos reais
      // 18/19 foram rejeitados. Números em início de linha são
      // tratados pelo vMatch acima (colunas são processadas
      // separadas, então início de coluna é início de linha). O
      // lookahead não exige letra: versículos podem abrir com
      // parênteses ("23 (Mais tarde...").
      const emitSplit = (text) => {
        const parts = text.split(/\x01(?=\d{1,3}\s+)/);
        if (parts.length > 1) {
          for (const part of parts) {
            const m2 = part.match(/^(\d{1,3})\s+(.+)$/);
            if (m2 && Number(m2[1]) >= currentVerse && Number(m2[1]) <= currentVerse + 3) {
              currentVerse = Number(m2[1]);
              addTextToVerse(currentBook, currentChapter, currentVerse, m2[2]);
            } else {
              addTextToVerse(currentBook, currentChapter, currentVerse, part);
            }
          }
        } else {
          addTextToVerse(currentBook, currentChapter, currentVerse, text);
        }
      };

      for (const line of lines) {
        const t = line.text;
        if (!t) continue;
        // Texto sem os marcadores \x01 (números de versículo em
        // negrito) — para as regras de detecção; o emitSplit usa o t
        // com marcador para poder dividir.
        const t0 = t.replace(/\x01/g, '');
        if (dbg) {
          console.error(
            `[dbg] p${p} ${colName} y=${Math.round(line.y)} h=${line.maxH.toFixed(1)} -> ${currentBook} ${currentChapter}:${currentVerse} :: "${t.slice(0, 70)}"`
          );
        }

        // 1) Número grande de capítulo (drop cap) — ANTES de qualquer regra
        //    de sumário, para não engolir capítulos que começam no meio da
        //    página (ex.: Deuteronômio 34 numa página de transição).
        const bigChMatch = line.maxH >= 14 && !/\(\d+/.test(t0) ? t.match(/^(\d{1,3})\b(.*)$/) : null;
        if (bigChMatch) {
          currentChapter = Number(bigChMatch[1]);
          currentVerse = 1;
          // Linha 1 do capítulo (puxada de cima do número): o texto dela
          // vem ANTES do resto da linha (hífen "co-/bre"), mas o
          // capítulo já foi definido aqui. Se ela começar com número de
          // versículo, o capítulo não começa no v. 1 — o NWT omite
          // Jo 7:53–8:11, então João 8 começa no v. 12.
          if (line.pulled) {
            const pm = line.pulled.text.match(/^(\d{1,3})\s+(.+)$/);
            if (pm && Number(pm[1]) >= 1 && Number(pm[1]) <= 176) {
              currentVerse = Number(pm[1]);
              addTextToVerse(currentBook, currentChapter, currentVerse, pm[2]);
            } else {
              addTextToVerse(currentBook, currentChapter, currentVerse, line.pulled.text);
            }
          }
          const rest = bigChMatch[2].trim();
          if (rest) emitSplit(rest);
          continue;
        }

        // 2) Notas de rodapé: fonte pequena (<= 6.6) ou padrão "N:M Ou ..."
        if (
          line.maxH <= 6.6 ||
          /^\d+:\d+\s+(Ou|Lit\.|Isto é|Veja|Provavelmente|Heb\.|Gr\.)/i.test(t0)
        ) {
          addFootnoteLine(currentBook, currentChapter, t0);
          continue;
        }

        // 3) Título do livro em letras grandes (página de título ou início
        //    do sumário) → metadado, nunca texto de versículo. A troca de
        //    livro NÃO acontece aqui: o título pode vir partido pela calha
        //    ("J O S" | "U E") e o fragmento casava com outro livro (Jó),
        //    colocando o texto do livro anterior no versículo 1 do novo.
        //    A virada é feita pela FRONTEIRA de largura total detectada
        //    antes do processamento da página.
        if (line.maxH >= 14 && !/^\d/.test(t0)) {
          addOutlineLine(currentBook, t0);
          continue;
        }

        // 4) Linha-título do sumário ("Conteúdo do livro")
        if (/^CONTE[ÚU]DO DO LIVRO$/i.test(t0)) {
          addOutlineLine(currentBook, t);
          continue;
        }

        // 5) Entradas do sumário têm fonte 6.7 (versículo é 7.0, rodapé
        //    6.5 já pego acima). Valem em QUALQUER página: nem todo
        //    sumário tem "Conteúdo" no cabeçalho (ex.: página de transição
        //    Gálatas→Efésios), e ali as entradas viravam versículos.
        if (line.maxH < 6.9) {
          addOutlineLine(currentBook, t0);
          continue;
        }

        // 6) Marcadores hebreus do saltério ("[ alef e ]", h=8.6) → metadado.
        if (/^\[[^\]]*\]$/.test(t0)) {
          addOutlineLine(currentBook, t0);
          continue;
        }

        // Verse number at start of line: "2 A terra..."
        const vMatch = t.match(/^(\d{1,3})\s+(.+)$/);
        if (vMatch && Number(vMatch[1]) <= 176) {
          const num = Number(vMatch[1]);
          if (num >= currentVerse && num <= currentVerse + 3) {
            currentVerse = num;
            addTextToVerse(currentBook, currentChapter, currentVerse, vMatch[2]);
            continue;
          }
        }

        // Números de versículo no meio da linha
        emitSplit(t);
      }
    };

    if (boundary) {
      // Ordem de leitura: tudo ANTES do título pertence ao livro
      // antigo; tudo DEPOIS, ao novo. Coluna esquerda é lida antes da
      // direita, e o título pode cortar as duas (lado X) ou ficar numa
      // coluna só (L/R) — nesse caso a outra coluna inteira cai de um
      // único lado da virada.
      const { y: ty, book: tb, side } = boundary;
      const blockYs = new Set(titleBlockLines.map((l) => l.y));
      const inBlock = (l) => blockYs.has(l.y) && l.x0 > 100 && l.x1 < 230;
      const above = (l) => l.y > ty && !inBlock(l);
      const below = (l) => l.y <= ty;
      // Legenda do bloco do título → metadado do NOVO livro.
      for (const l of titleBlockLines) addOutlineLine(tb, l.text);
      const virar = () => {
        if (dbg) console.error(`[dbg] p${p} TROCA fronteira(${side}): ${currentBook} -> ${tb}`);
        currentBook = tb;
        currentChapter = 1;
        currentVerse = 1;
      };
      if (side === 'R') {
        processColumn(leftLines, 'E');
        processColumn(rightLines.filter(above), 'D');
        virar();
        processColumn(rightLines.filter(below), 'D');
      } else if (side === 'L') {
        processColumn(leftLines.filter(above), 'E');
        virar();
        processColumn(leftLines.filter(below), 'E');
        processColumn(rightLines, 'D');
      } else {
        processColumn(leftLines.filter(above), 'E');
        processColumn(rightLines.filter(above), 'D');
        virar();
        processColumn(leftLines.filter(below), 'E');
        processColumn(rightLines.filter(below), 'D');
      }
    } else {
      processColumn(leftLines, 'E');
      processColumn(rightLines, 'D');
    }
  }

  const books = [];
  let totalChapters = 0;
  let totalVerses = 0;
  let idx = 0;

  for (const [bookName, chMap] of booksMap.entries()) {
    const fnBookMap = footnotesMap.get(bookName) || new Map();
    const chapters = Array.from(chMap.keys())
      .sort((a, b) => a - b)
      .map((chNum) => {
        const vMap = chMap.get(chNum);
        const verses = Array.from(vMap.keys())
          .sort((a, b) => a - b)
          .map((vNum) => ({ verse: vNum, text: vMap.get(vNum).trim() }));
        totalVerses += verses.length;
        return {
          chapter: chNum,
          verses,
          footnotes: fnBookMap.get(chNum) || [],
        };
      });
    totalChapters += chapters.length;
    books.push({
      index: idx++,
      name: bookName,
      abbrev: bookName.slice(0, 3).toLowerCase(),
      outline: outlinesMap.get(bookName) || [],
      chapters,
    });
  }

  return {
    versionName,
    sourceFile: path.basename(filePath),
    importedAt: new Date().toISOString(),
    books,
    totalBooks: books.length,
    totalChapters,
    totalVerses,
  };
}
