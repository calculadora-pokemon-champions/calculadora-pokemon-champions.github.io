# Calculadora de daño para Pokémon Champions

Web estática en español que calcula el daño de cada movimiento en Pokémon Champions: porcentaje de PS (mínimo y máximo) y probabilidad de KO.

## Uso

Requiere Node 22.12 o posterior y, para actualizar los datos, Git.

```
npm install
npm run dev         # servidor de desarrollo
npm test            # tests
npm run build       # genera dist/
npm run actualizar  # vuelve a descargar motor y nombres, y pasa los tests
```

`npm run actualizar` clona la rama master de `smogon/damage-calc`, compila su carpeta `calc`, descarga los CSV de PokeAPI y regenera `motor/`, `src/datos.json` y `public/licencias.txt`. Si algo falla, restaura el motor y los datos anteriores. Después basta con hacer commit y push: GitHub Actions pasa los tests y publica la web.

## Estructura

- `motor/`: motor de Smogon compilado. No se edita a mano.
- `src/logica.js`: reglas, cálculo, frases, buscador y enlaces, sin interfaz.
- `src/main.js`, `src/combo.js`, `src/estilos.css`: interfaz.
- `tests/obligatorios.test.js`: los cuatro casos que deben cumplirse para publicar.

## Decisiones

- Los nombres sin traducción oficial en PokeAPI se quedan en inglés.
- Se excluyen del motor las creaciones de la comunidad (Paleo Wave, Shadow Strike, Persistent, Rebound, Mountaineer), Polar Flare y la forma ficticia `Aegislash-Both`.
- Intimidación, Absorbe Fuego y otras habilidades que dependen de la situación se activan con una casilla.

## Créditos

- Cálculo: [smogon/damage-calc](https://github.com/smogon/damage-calc), licencia MIT (`motor/LICENSE`).
- Nombres: [PokeAPI](https://github.com/PokeAPI/pokeapi).

Web de fans no oficial, sin relación con Nintendo, Game Freak ni The Pokémon Company.