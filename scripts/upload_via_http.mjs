import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const filePath = path.resolve('D:', 'estudo biblico', 'biblia', 'nwt_T.pdf');
const fileName = path.basename(filePath);
const fileContent = fs.readFileSync(filePath);

const boundary = '---boundary123456789';

const body = `
--${boundary}
Content-Disposition: form-data; name="file"; filename="file.pdf"
Content-Type: application/pdf

${fileContent.toString('base64')}
--${boundary}
Content-Disposition: form-data; name="versionName"

Tradução do Novo Mundo
--${boundary}--

`.trim();

const options = {
  hostname: 'localhost',
  port: 3000,
  path: '/api/bible/upload',
  method: 'POST',
  headers: {
    'Content-Type': `multipart/form-data; boundary=${boundary}`,
    'Content-Length': Buffer.byteLength(body),
  },
};

const req = http.request(options, (res) => {
  let data = '';
  res.on('data', (chunk) => { data += chunk; });
  res.on('end', () => {
    console.log('Status:', res.statusCode);
    console.log('Response:', data);
  });
});

req.on('error', (e) => { console.error('Erro:', e.message); });
req.write(body);
req.end();
