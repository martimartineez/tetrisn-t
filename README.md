# Tetris

Un clásico juego de Tetris hecho con HTML, CSS y JavaScript puro.

## Cómo jugar

Abre el archivo `index.html` en cualquier navegador web (Chrome, Firefox, Edge, Safari).

```bash
# Linux
xdg-open index.html

# macOS
open index.html

# Windows
start index.html
```

## Controles

| Tecla         | Acción                      |
|---------------|-----------------------------|
| `← →`        | Mover pieza izquierda/derecha |
| `↑`           | Rotar pieza                 |
| `↓`           | Bajar pieza más rápido      |
| `Espacio`     | Caída instantánea (hard drop) |
| `C`           | Guardar pieza (hold)        |
| `P`           | Pausa / Reanudar            |
| `Enter`       | Iniciar o reiniciar juego   |

## Objetivo

Completa líneas horizontales para eliminarlas y ganar puntos. El juego termina cuando las piezas alcanzan la parte superior del tablero.

## Puntuación

| Líneas eliminadas | Puntos    |
|-------------------|-----------|
| 1                 | 100 × nivel |
| 2                 | 300 × nivel |
| 3                 | 500 × nivel |
| 4 (Tetris)        | 800 × nivel |

## Nivel

Cada 10 líneas eliminadas subes de nivel. A mayor nivel, más rápido caen las piezas.
