# Tablero Financiero · UNIMINUTO Sede Tolima-Huila

Tablero de control interactivo de ingresos, costos y gastos de personal y planta de personal de la Sede Tolima-Huila, construido a partir de la *Herramienta Analítica Financiera* (exportación SAP). Cifras en **millones de pesos**.

## Páginas
| Página | Contenido |
|---|---|
| Resumen general | Ingresos, costos de personal, participación costos/ingresos, margen después de personal y personal; indicadores por Centro Universitario |
| Análisis de ingresos | Resumen financiero, tabla mensual con ✓/✗, variación por mes, tendencia real vs año anterior vs presupuesto, ingresos por CU |
| Costos de personal | Mismo esquema para costos, más desglose por categoría y por CU |
| Personal por CU | Personal real vs presupuesto vs año anterior y costo mensual por persona |
| Comparativo 2025 vs 2026 | Mismo periodo en ambos años: ingresos, costos, margen, costos/ingresos y personal; por mes, por CU y por categoría |
| Detalle de datos | Tabla filtrable, ordenable y con búsqueda; descarga en CSV |

## Filtros
- **Meses:** con la vista *Suma de meses* se pueden marcar varios meses para agruparlos (Abr + May, May–Ago, etc.). Con *Acumulado del año* se elige el mes de corte.
- **Año** y **Comparar contra:** presupuesto o año anterior (2025).
- **Barra lateral:** Centro Universitario, categoría de costo, tipo de cifras de la base y búsqueda en el detalle.
- Los gráficos por CU y por categoría también filtran al hacer clic en una barra.

## Nota sobre los datos
- El selector **Cifras de la base** indica cómo vienen los valores del Excel:
  - *Acumuladas* (valor inicial): cada mes trae el acumulado enero → mes. El valor de un mes = acumulado del mes − acumulado del mes anterior; abril, primer mes de la base, no tiene valor mensual.
  - *Mensuales*: cada mes trae solo lo de ese mes y se suma directamente.
- El valor inicial se define en `build_data.py` (`BASE_TIPO`).
- La cantidad de personal no se suma: al agrupar meses se promedia.
- En `INGRESOS X SEDE`, la fila “Staff Rectoría” es el consolidado de la sede, por lo que no se trata como un CU con ingresos propios.

## Archivos
| Archivo | Función |
|---|---|
| `index.html` | Estructura de la página |
| `styles.css` | Estilos |
| `app.js` | Lógica, filtros y gráficos (Chart.js 4.4.1) |
| `data.json` | Datos agregados (sin identificadores personales) |
| `build_data.py` | Regenera `data.json` desde el Excel |

## Actualizar los datos
```bash
pip install pandas openpyxl
python build_data.py Herramienta_Analitica_Financiera_Tolima_Huila.xlsx
```
Luego suba el nuevo `data.json` al repositorio (*Add file → Upload files*), reemplazando el anterior.
