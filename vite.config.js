import {readFileSync} from 'node:fs';
import {defineConfig} from 'vite';
import {ejemplosHTML} from './scripts/ejemplos.js';

// Códigos públicos de cada servicio. Vacío = no se añade nada a la web.
const GOOGLE_SEARCH_CONSOLE = ''; // contenido de la etiqueta google-site-verification
const CLOUDFLARE_ANALYTICS = '23ed681bd56949e6863947d700f28ac2'; // token público de Cloudflare Web Analytics (sin cookies)

// En GitHub Actions, SITIO es la dirección pública; hace falta completa para Google y las redes.
const sitio = (process.env.SITIO || 'http://localhost:4173').replace(/\/*$/, '/');

export default defineConfig({
  base: './',
  plugins: [{
    name: 'direccion-publica',
    transformIndexHtml: html => ({
      html: html.replaceAll('__SITIO__', sitio).replace('__EJEMPLOS__', ejemplosHTML),
      tags: [
        GOOGLE_SEARCH_CONSOLE && {
          tag: 'meta', injectTo: 'head',
          attrs: {name: 'google-site-verification', content: GOOGLE_SEARCH_CONSOLE},
        },
        CLOUDFLARE_ANALYTICS && process.env.SITIO && {
          tag: 'script', injectTo: 'body',
          attrs: {
            type: 'module', src: 'https://static.cloudflareinsights.com/beacon.min.js',
            'data-cf-beacon': JSON.stringify({token: CLOUDFLARE_ANALYTICS}),
          },
        },
      ].filter(Boolean),
    }),
    generateBundle() {
      const {fecha} = JSON.parse(readFileSync(new URL('./src/datos.json', import.meta.url), 'utf8'));
      this.emitFile({
        type: 'asset', fileName: 'sitemap.xml',
        source: '<?xml version="1.0" encoding="UTF-8"?>\n' +
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
          `  <url><loc>${sitio}</loc><lastmod>${fecha}</lastmod></url>\n</urlset>\n`,
      });
    },
  }],
});