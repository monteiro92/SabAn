import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, 'dist');
const distIndex = path.join(distDir, 'index.html');

// Garante o build de produção caso a hospedagem inicie sem rodar "npm run build"
if (!fs.existsSync(distIndex)) {
  const { build } = await import('vite');
  await build();
}

const app = express();
const port = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');

app.use(
  express.static(distDir, {
    setHeaders(res, filePath) {
      if (
        filePath.endsWith('sw.js') ||
        filePath.endsWith('manifest.json') ||
        filePath.endsWith('index.html')
      ) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      } else {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  })
);

app.get('*', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.sendFile(distIndex);
});

app.listen(port, '0.0.0.0', () => {
  console.log(`Saborô. servidor ativo na porta ${port}`);
});
