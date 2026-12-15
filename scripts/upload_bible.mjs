import fetch from 'node-fetch';
import fs from 'node:fs';
import path from 'node:path';

const formData = new FormData();
const filePath = path.join('D:', 'estudo biblico', 'biblia', 'nwt_T.pdf');
formData.append('file', fs.createReadStream(filePath), 'nwt_T.pdf');
formData.append('versionName', 'Tradução do Novo Mundo');

async function main() {
  const res = await fetch('http://localhost:3000/api/bible/upload', {
    method: 'POST',
    body: formData,
  });
  const data = await res.json();
  console.log('Status:', res.ok ? 'OK' : 'ERROR', res.status);
  console.log('Message:', data.message || data.error);
  console.log('Books:', data.totalBooks);
  console.log('Chapters:', data.totalChapters);
  console.log('Verses:', data.totalVerses);
}

main().catch(e => console.error('Erro:', e));
