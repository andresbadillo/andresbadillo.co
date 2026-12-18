# Fuentes del PDF (6.1)

Las mismas del sitio (`src/assets/fonts`, DESIGN.md), para que el PDF se vea como la web:

| Archivo | Origen | Peso |
| --- | --- | --- |
| `Inter-Regular.ttf` | `Inter-Variable.woff2` (Inter 4.001) | 400 |
| `Inter-SemiBold.ttf` | `Inter-Variable.woff2` | 600 |
| `JetBrainsMono-SemiBold.ttf` | `JetBrainsMono-Variable.woff2` | 600 |

fpdf2 necesita TTF estáticas, así que cada archivo es una instancia de la fuente variable
(`fontTools.varLib.instancer`) recortada a ASCII, Latin-1 y `−×—–…•“”‘’€` (`fontTools.subset`,
con `kern`, `liga`, `calt` y `tnum`). Si se agrega un carácter, hay que regenerarlas y sumar el
carácter a `CARACTERES` en `pdf.py`.

Licencia: las dos familias se distribuyen con la SIL Open Font License 1.1
(Inter: The Inter Project Authors, <https://github.com/rsms/inter>; JetBrains Mono: The JetBrains
Mono Project Authors, <https://github.com/JetBrains/JetBrainsMono>). La OFL permite modificarlas,
recortarlas e incrustarlas en documentos.
