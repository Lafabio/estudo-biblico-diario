// Testa quais modelos Gemini respondem com a chave do ambiente.
import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';

const apiKey = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim();
if (!apiKey) { console.log('sem chave'); process.exit(1); }
const ai = new GoogleGenAI({ apiKey });

const candidatos = [
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-3.5-flash',
  'gemini-3.0-flash',
  'gemini-2.0-flash',
];

for (const m of candidatos) {
  try {
    const r = await ai.models.generateContent({ model: m, contents: 'responda apenas: ok' });
    console.log('OK  ', m, '->', JSON.stringify(r.text?.slice(0, 30)));
  } catch (e) {
    const msg = String(e.message || e).slice(0, 140).replace(/\n/g, ' ');
    console.log('FALHA', m, '->', msg);
  }
}
