import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, 'dist');
const distIndex = path.join(distDir, 'index.html');

const app = express();
const port = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');

let buildingPromise = null;
function ensureDistBuild() {
  if (fs.existsSync(distIndex)) return Promise.resolve(true);
  if (!buildingPromise) {
    buildingPromise = import('vite')
      .then(({ build }) => build())
      .catch((err) => {
        console.error('Erro ao gerar build:', err);
      })
      .finally(() => {
        buildingPromise = null;
      });
  }
  return buildingPromise;
}

app.get('/health', (_req, res) => {
  res.status(200).json({ ok: true, built: fs.existsSync(distIndex) });
});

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

app.get('*', async (_req, res) => {
  if (!fs.existsSync(distIndex)) {
    await ensureDistBuild();
  }
  if (fs.existsSync(distIndex)) {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    return res.sendFile(distIndex);
  }
  return res.status(200).send('<!doctype html><html><head><meta http-equiv="refresh" content="2"><title>Saborô.</title></head><body>Preparando Saborô...</body></html>');
});

// Sobe o servidor imediatamente para evitar 503 na inicialização da hospedagem
app.listen(port, () => {
  console.log(`Saborô. servidor ativo na porta ${port}`);
  if (!fs.existsSync(distIndex)) {
    ensureDistBuild();
  }
});
