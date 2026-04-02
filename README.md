# Domino Scoreboard

Web app para anotar puntos de dominó con una UI inspirada en la captura compartida.

## Features

- Hasta **4 jugadores**
- Editar nombres de jugadores
- Agregar puntos por jugador
- Eliminar una ronda específica
- Reiniciar el tablero completo
- Configurar puntos meta
- Indicador visual de líder (incluye empates)
- Diseño tipo glass/dark mobile-first

## Scripts

```bash
npm install
npm run dev
npm run lint
npm run test
npm run build
```

## Stack

- React
- Vite
- lucide-react
- Vitest

## Notas

- La app usa diálogos nativos (`prompt/confirm/alert`) en esta primera versión para agregar puntos y confirmar reinicio.
- La lógica de score principal está cubierta con tests unitarios básicos.
