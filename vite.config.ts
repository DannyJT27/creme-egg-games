import { defineConfig, loadEnv, type ViteDevServer, type PreviewServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import fs from 'node:fs/promises';
import path from 'node:path';
// @ts-ignore - the Discord plugin is intentionally outside tsconfig.node.json's file list
import { discordBotPlugin } from './src/helpers/discord/discord-plugin.ts';

function sanitizeSaveName(rawName: string): string {
  const baseName = path.basename(rawName || 'autosave', '.json');
  return baseName.replace(/[^a-zA-Z0-9_-]/g, '_') || 'autosave';
}

function attachSaveMiddleware(server: ViteDevServer | PreviewServer) {
  const savesDir = path.resolve(process.cwd(), 'saves');

  server.middlewares.use('/__save', async (req, res) => {
    if (req.method !== 'POST') {
      res.statusCode = 405;
      res.end('Method Not Allowed');
      return;
    }

    try {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(Buffer.from(chunk));
      }

      const { fileName, data } = JSON.parse(Buffer.concat(chunks).toString('utf-8'));
      const safeName = sanitizeSaveName(String(fileName || 'autosave'));

      await fs.mkdir(savesDir, { recursive: true });
      await fs.writeFile(
        path.join(savesDir, `${safeName}.json`),
        JSON.stringify(data, null, 2),
        'utf-8'
      );

      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: true, file: `${safeName}.json` }));
    } catch (err) {
      res.statusCode = 500;
      res.end(JSON.stringify({ ok: false, error: String(err) }));
    }
  });

  server.middlewares.use('/__load', async (req, res) => {
    if (req.method !== 'GET') {
      res.statusCode = 405;
      res.end('Method Not Allowed');
      return;
    }

    try {
      const url = new URL(req.url || '', 'http://localhost');
      const safeName = sanitizeSaveName(url.searchParams.get('fileName') || 'autosave');

      const rawJson = await fs.readFile(path.join(savesDir, `${safeName}.json`), 'utf-8');

      res.setHeader('Content-Type', 'application/json');
      res.end(rawJson);
    } catch (err) {
      res.statusCode = 404;
      res.end(JSON.stringify({ ok: false, error: String(err) }));
    }
  });
}

function localSavePlugin() {
  return {
    name: 'local-save-plugin',
    configureServer: attachSaveMiddleware,
    configurePreviewServer: attachSaveMiddleware,
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [
      svelte(),
      discordBotPlugin({
        token: env.DISCORD_BOT_TOKEN,
        guildId: env.DISCORD_GUILD_ID,
      }),
      localSavePlugin(),
    ],
  };
});