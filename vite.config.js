import {defineConfig} from 'vite';

// En GitHub Actions, SITIO es la dirección pública; hace falta completa para Google y las redes.
const sitio = (process.env.SITIO || 'http://localhost:4173').replace(/\/*$/, '/');

export default defineConfig({
  base: './',
  plugins: [{
    name: 'direccion-publica',
    transformIndexHtml: html => html.replaceAll('__SITIO__', sitio),
  }],
});