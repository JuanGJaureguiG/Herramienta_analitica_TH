# Tablero Financiero · UNIMINUTO Sede Tolima-Huila

Tablero de control interactivo de ingresos, costos y gastos de personal y planta de personal de la Sede Tolima-Huila, construido a partir de la *Herramienta Analítica Financiera* (exportación SAP). Cifras en **millones de pesos**.

## Páginas
| Página | Contenido |
|---|---|
| Resumen general | Ingresos, costos de personal, participación costos/ingresos, margen después de personal y personal; indicadores por Centro Universitario |
| Análisis de ingresos | Resumen financiero, tabla mensual con ✓/✗, variación por mes, tendencia real vs año anterior vs presupuesto, ingresos por CU |
| Costos de personal | Mismo esquema para costos, más desglose por categoría y por CU |
| Personal por CU | Personal real vs presupuesto vs año anterior y costo mensual por persona |
| Detalle de datos | Tabla filtrable, ordenable y con búsqueda; descarga en CSV |

## Filtros
- **Superiores:** mes, año y periodo (*Acumulado a la fecha* / *Ejecución del mes*).
- **Barra lateral:** Centro Universitario, categoría de costo, comparar contra (presupuesto o año anterior) y búsqueda en el detalle.
- Los gráficos por CU y por categoría también filtran al hacer clic en una barra.

## Nota sobre los datos
En la base, cada mes trae el valor **acumulado del año (enero → mes)**. Por eso:
- *Acumulado a la fecha* muestra el valor del mes seleccionado tal cual.
- *Ejecución del mes* = acumulado del mes − acumulado del mes anterior (abril, primer mes de la base, no tiene valor mensual).
- La cantidad de personal no es acumulada.
- En la hoja `INGRESOS X SEDE`, la fila “Staff Rectoría” es el consolidado de la sede, por lo que no se trata como un CU con ingresos propios.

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
