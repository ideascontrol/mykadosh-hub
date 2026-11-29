# Calculadora de Impacto del Ausentismo Laboral · Ideas Control

Microapp pública (MVP) del Centro de herramientas empresariales.
URL: `https://www.mykadosh.com/ideascontrol/ImpactoAusentismo/`
Identificadores de captura: `APP-010` · `LAN-006` · fuente `Calculadora Impacto Ausentismo`.

Fuentes oficiales: Modelo Excel Auditado (cálculos), Especificación Funcional (flujo y reglas),
PPTX Concepto Visual V2 (diseño), PPTX Modelo Financiero-Comercial V1 (oferta), Informe de Auditoría.

## Cómo se ejecuta

Es un sitio estático: no requiere compilación ni servidor propio.

- **Local:** desde la raíz del repositorio, `python3 -m http.server 8000` y abrir `http://localhost:8000/ideascontrol/ImpactoAusentismo/`.
  (Las rutas `/ideascontrol/assets/...` y `/ideascontrol/shared/...` son absolutas: sirva la raíz del repositorio.)
- **Producción:** se publica con el resto del repositorio en GitHub Pages (`mykadosh.com`). Basta con hacer *push* a `main`.

Librerías externas (CDN, versión fija): ECharts 5.5.0 (gráficas), SheetJS 0.18.5 (lectura de Excel/CSV y exportación).

## Arquitectura

```
Diagnóstico rápido ─┐   desdeRapido()
Simulador ──────────┼─► desdeSimulacion()  ─► NORMALIZACIÓN ─► VALIDACIÓN ─► MOTOR UNIFICADO (motor.calcular)
Análisis completo ──┘   importar.validar()                                     │
                                                                               ▼
              Indicadores → Segmentos/Pareto/Calor → Escenarios → Hallazgos/Recomendaciones
                                                                               │
              Dashboard (pestañas) · Informe ejecutivo (PDF) · Excel de resultados · CTA → lead.js
```

Un solo motor: las tres modalidades producen el mismo formato normalizado
(`pob`: periodo, área, sede, turno, trabajadores, días, horas, salario · `aus`: periodo, área, sede, turno,
categoría, casos, días, afectados, horas extra y costos) y llaman a `AUS.motor.calcular(datos, filtro, escenarios)`.

## Módulos

| Archivo | Función |
| --- | --- |
| `js/motor.js` | Motor unificado: fórmulas de la hoja MOTOR, totales, segmentos, Pareto, mapa de calor, escenarios, hallazgos y recomendaciones. Funciona en navegador y en Node (pruebas). |
| `js/sim-datos.js` | Datos ficticios SIM_POBLACION / SIM_AUSENCIAS copiados sin cambios del Excel. |
| `js/importar.js` | Lectura de la plantilla (Excel u 2 CSV) y validaciones de la Especificación §7. |
| `js/app.js` | Flujo de 14 etapas, vistas, dashboard, informe, exportación y limpieza de sesión. |
| `js/lead.js` | Formulario comercial único y reutilizable (modal) para todos los CTA. |
| `js/config.js` | IDs, API, texto de autorización, oferta y precios de referencia (hipótesis editables). |
| `css/aus.css` | Estilos (paleta del concepto visual, responsive e impresión del informe). |
| `plantilla/Plantilla_Impacto_Ausentismo_IC.xlsx` | Plantilla oficial de carga (hojas y columnas del modelo). |

## Fórmulas (Modelo Excel Auditado)

Por periodo: días disponibles = Σ trabajadores × días laborales · costo salarial = Σ(trabajadores × salario) ÷ días
disponibles × días de ausencia · impacto = salarial + horas extra + reemplazos + administración · tasa = días ÷ disponibles ·
% afectados (proxy) = MIN(población, afectados) ÷ población. Totales: población promedio mensual, sumas, tasa ponderada,
% afectados promedio. Escenarios: días × % y costo × %.

### Decisiones documentadas frente a los documentos

1. **Costo por caso / por día con 0 casos o días:** el Excel devuelve 0 (IFERROR); la Especificación dice «No calcular».
   Se muestra **«No aplica»** (definición más segura).
2. **Costo por área:** ANALISIS_AREA del Excel suma solo horas extra + reemplazos + administración (sin costo salarial),
   mientras el impacto total sí lo incluye. Para no mezclar definiciones, los segmentos usan la **misma fórmula del MOTOR**
   restringida al segmento. Casos y días por área coinciden con ANALISIS_AREA.
3. **Diagnóstico rápido de varios meses:** el Excel trabaja por mes. Se agrega un campo interno `meses` (por defecto 1) para que
   el salario mensual se multiplique por los meses del periodo; la fórmula salarial no cambia.
4. **Formulario:** la Especificación menciona «nombre completo»; se usa el estándar vigente de IC (Nombre + Apellido),
   igual que PilotoTyA, a través de `assets/js/ic-formulario.js`.
5. **Salario u horas vacíos en la plantilla:** se usan los parámetros del modelo (PARAMETROS B5 = $3.000.000, B3 = 8 h) y se
   advierte al usuario.
6. **Recomendaciones:** base = hoja PLAN_ACCION (5 frentes, mismo orden de prioridad). La «señal» se calcula con hechos de los datos
   (segmentos por encima de la tasa total, categoría con más días, peso de la cobertura). No se definieron umbrales nuevos:
   el **semáforo queda pendiente** hasta que se formalicen sus reglas (Especificación §10).
8. **% de ausentismo pago** (extensión solicitada por Ideas Control, no está en el Excel): se captura en el diagnóstico rápido y en
   la configuración del análisis completo (entero de 0 a 100, por defecto 100 %). Multiplica el costo salarial estimado; con 100 %
   el resultado es idéntico al Excel. En el simulador es una variable más (0 % a 100 %, parte en 100 %).
9. **Presentación:** cantidades sin decimales y porcentajes con 2 decimales. Casos = episodios de ausencia (entero > 0 en el
   diagnóstico rápido); si los días son menores que los casos se muestra una alerta, no un bloqueo.
10. **Sugerencia de costos en el diagnóstico rápido:** valor hora = salario ÷ (días laborales del mes × horas de jornada);
    horas extra × valor hora × 1,25 (recargo del 25 %) y horas administrativas × valor hora.
7. **Costos indirectos:** el modelo no los calcula; se muestran como «No estimado».

## Captura comercial

- Mismo mecanismo que PilotoTyA y las landings: API central de microapps (Apps Script v7.7) → `crear_lead` (hoja Leads) y
  `registrar_consentimiento` (hoja Consentimientos). **No se cambió la API.**
- Contexto interno sin campos visibles: se guarda en la columna `comentario` del lead (interés, CTA, origen, modalidad, sesión,
  solicitud, fecha y aceptación).
- Correo empresarial (lista de dominios bloqueados de `ic-formulario.js`, igual a la del backend), campo trampa, autorización
  obligatoria con enlace a `/ideascontrol/Privacidad/`, versión de política 1.1.
- La confirmación solo aparece si ambos pasos responden `ok`.
- **Pendiente de Ideas Control:** registrar `APP-010` en la hoja Microapps y `LAN-006` en la hoja Landings de la Base_Maestra.

## Privacidad y sesión

- Datos agregados. No se piden nombres, cédulas ni diagnósticos.
- Los datos ingresados o cargados se procesan **solo en el navegador**, viven en memoria y no se guardan en `localStorage`,
  cookies ni servidores. El archivo no se sube a ningún lado.
- Lo único que sale del navegador son los datos de contacto del formulario comercial (Base_Maestra).
- «Finalizar y limpiar sesión» borra datos, resultados y archivo seleccionado (además, cerrar la pestaña los elimina).
- Archivos: solo .xlsx/.xls/.csv, máximo 5 MB y 5.000 filas por hoja; SheetJS no ejecuta fórmulas ni macros; textos sanitizados.

## Funcionalidades terminadas

Tres modalidades · motor unificado · simulador interactivo (intensidad y ajuste salarial) · diagnóstico rápido en 3 pasos con
validación · análisis completo con registro, condiciones, plantilla, carga Excel/CSV, validación con errores y advertencias ·
dashboard con filtros (periodo, área, sede, turno, categoría) · tendencia, área, sede, turno, categoría, Pareto, mapa de calor ·
impacto económico con origen de cada costo · escenarios editables · recomendaciones y plan de acción · informe ejecutivo de
18 secciones con PDF · exportación a Excel · CTA por modalidad · formulario comercial único · limpieza de sesión · responsive.

## Pendientes

- Prueba con datos reales anonimizados y reconciliación independiente (condición de la auditoría para producción).
- Definir divisor salarial y naturaleza del costo salarial (costo directo, de capacidad o productividad).
- Reglas del semáforo de prioridades.
- Pasarela de pago del informe completo (hoy no se procesan pagos; el precio es referencia en validación).
- Registro de APP-010 / LAN-006 en la Base_Maestra.
- Seguimiento mensual (comparativo entre periodos) como producto.

## Pruebas ejecutadas

`node test/aus/motor.test.js` y `node test/aus/importar.test.js` (fuera del repositorio) y pruebas de navegador con Playwright:

| # | Prueba | Resultado |
| --- | --- | --- |
| 1 | Diagnóstico rápido con datos válidos | OK (tasa 120 ÷ 6.600 = 1,82 %) |
| 2 | Simulación = Excel | OK: 192 casos, 468,21 días, 3,3221 %, $89.447.979, $465.875/caso, $191.042/día, 29,63 % |
| 3 | Carga de plantilla válida (Excel y CSV) | OK, reproduce el Excel |
| 4 | Columnas incorrectas | Bloquea con mensaje claro |
| 5 | Negativos y texto en números | Rechazados (fila y columna) |
| 6 | Datos incompletos | Error por fila |
| 7 | Duplicados por grano | Detectados con la fila original |
| 8 | Cero ausentismo | Tasa 0 %, impacto $0, costo/caso «No aplica» |
| 9 | Escenarios | Días × % y costo × % exactos; editables |
| 10 | Dashboard = motor | OK |
| 11 | Informe = motor; PDF | OK |
| 12 | Responsive (escritorio, tablet 820 px, móvil 390 px) | Sin desborde horizontal |
| 13 | Finalizar sesión | Datos y resultados eliminados; sin almacenamiento local |
| 14 | Formulario comercial | Obligatorios, correo personal rechazado, trampa, consentimiento, confirmación solo con éxito, contexto registrado |

La prueba 14 se ejecutó contra una API simulada; el envío real a la Base_Maestra debe confirmarse con un registro de prueba.

## Limitaciones conocidas

Prototipo apto para pruebas; no certificado para producción (dictamen de auditoría). Costos estimados; población afectada
es un proxy; escenarios no causales ni garantizados; recomendaciones sin diagnóstico médico.
