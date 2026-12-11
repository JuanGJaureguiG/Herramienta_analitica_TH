"""Genera data.json para el Tablero Financiero STH a partir de
Herramienta_Analitica_Financiera_Tolima_Huila.xlsx.
Uso: python build_data.py [ruta_excel]
Cifras en millones de pesos. Solo datos agregados (sin identificadores personales)."""
import json, sys
from datetime import date
import pandas as pd

XLSX = sys.argv[1] if len(sys.argv) > 1 else "Herramienta_Analitica_Financiera_Tolima_Huila.xlsx"
MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio",
         "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]
CUS = ["Ibagué", "Neiva", "Garzón", "Pitalito", "Lérida", "La Dorada", "Planadas", "Staff Rectoría"]
CONSOLIDADO = "Staff Rectoría"
# Tipo de cifras en la base: "acum" = acumuladas del año (enero → mes); "mens" = mensuales.
# Es el valor inicial del selector "Cifras de la base" del tablero.
BASE_TIPO = "acum"  # en INGRESOS X SEDE esta fila es el total de la sede

def hoja(nombre):
    df = pd.read_excel(XLSX, sheet_name=nombre).dropna(how="all")
    df["Mes"] = df["Mes"].astype(str).str.strip().str.capitalize()
    if "Sede" in df:
        df["Sede"] = df["Sede"].astype(str).str.strip()
    return df

def num(v):
    return None if pd.isna(v) else round(float(v), 3)

def largo(df, claves):
    """Pasa columnas Real_AAAA / Presupuesto_AAAA a filas por año."""
    anios = sorted({int(c.split("_")[1]) for c in df.columns if c.startswith(("Real_", "Presupuesto_"))})
    out = []
    for _, r in df.iterrows():
        for a in anios:
            reg = {k: r[c] for k, c in claves.items()}
            reg["anio"] = a
            reg["real"] = num(r.get(f"Real_{a}"))
            reg["ppto"] = num(r.get(f"Presupuesto_{a}"))
            if reg["real"] is None and reg["ppto"] is None:
                continue
            out.append(reg)
    return out, anios

ing_tot, anios = largo(hoja("Ingresos Mensuales"), {"mes": "Mes"})
ing_sede = hoja("INGRESOS X SEDE")
ing_cu, _ = largo(ing_sede[ing_sede["Sede"] != CONSOLIDADO], {"mes": "Mes", "cu": "Sede"})
costos, _ = largo(hoja("COST NOM X SEDE"), {"mes": "Mes", "cu": "Sede", "cat": "Categoria"})
personal, _ = largo(hoja("CANT PERS X SEDE"), {"mes": "Mes", "cu": "Sede"})

meses = sorted({r["mes"] for r in ing_tot + costos}, key=MESES.index)
data = {
    "meta": {
        "titulo": "Tablero Financiero · Sede Tolima-Huila",
        "unidad": "Millones de pesos",
        "meses": meses,
        "anios": anios,
        "cus": [c for c in CUS if any(r["cu"] == c for r in costos)],
        "categorias": sorted({r["cat"] for r in costos}),
        "generado": date.today().isoformat(),
        "base_tipo": BASE_TIPO,
        "fuente": "Herramienta Analítica Financiera (SAP) — base preliminar",
    },
    "ingresos_total": ing_tot,
    "ingresos_cu": ing_cu,
    "costos": costos,
    "personal": personal,
}
with open("data.json", "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
print("data.json:", {k: len(v) for k, v in data.items() if isinstance(v, list)}, "meses:", meses, "años:", anios)
