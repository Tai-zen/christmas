import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'fs';
const bundle = async (embed) => {
const r = await build({ define: { EMBED: String(embed) }, entryPoints: ['src/main.ts'], bundle: true, minify: true, format: 'iife', write: false, target: 'es2020' });
const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
return readFileSync('src/page.html', 'utf8') + `<script>${js}</script>\n`;
};
mkdirSync('dist', { recursive: true });
copyFileSync('everybody-loves-christmas-song-official-video-ft-dbanj-falz-and-everybody-loves-jenifa-crew-128-ytshorts.savetube.me.mp3', 'dist/music.mp3');
writeFileSync('dist/christmas-card.html', await bundle(false));
// Standalone copy for self-hosting: add the document skeleton the artifact viewer would supply.
writeFileSync('dist/index.html', `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>body{margin:0}[hidden]{display:none!important}</style></head><body>${await bundle(true)}</body></html>`);
