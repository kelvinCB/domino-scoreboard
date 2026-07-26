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
- Escáner de pintas en tiempo real con la cámara del teléfono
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
- Canvas API para visión local (sin nube, cuentas ni APIs de pago)

## Escáner de cámara

Pulsa **Escanear**, acepta el permiso y apunta la cámara trasera hacia todas las
fichas. Los círculos verdes marcan las pintas reconocidas y el total se estabiliza
con varios fotogramas. Puedes enviar ese valor al formulario de puntos de cualquier
jugador antes de guardarlo.

La cámara requiere HTTPS (o `localhost`). Todo el procesamiento sucede dentro del
navegador: ningún fotograma sale del dispositivo.

## Notas

- La app usa diálogos nativos (`prompt/confirm/alert`) en esta primera versión para agregar puntos y confirmar reinicio.
- La lógica de score principal está cubierta con tests unitarios básicos.
