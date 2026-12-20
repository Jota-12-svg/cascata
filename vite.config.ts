import { defineConfig } from 'vitest/config';

// O jogo é publicado em https://jota-12-svg.github.io/cascata/, por isso o build é servido sob /cascata/.
export default defineConfig({
  base: '/cascata/',
  build: {
    target: 'es2020',
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // threads: o pool padrão (forks) derruba o terminal do agente no Windows; no CI dá no mesmo.
    pool: 'threads',
  },
});
