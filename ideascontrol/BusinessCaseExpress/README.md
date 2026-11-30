# Business Case Express · Inversión en Control Biométrico · Ideas Control

Microapp pública, gratuita y sin registro del Centro de herramientas empresariales.
URL: `https://www.mykadosh.com/ideascontrol/BusinessCaseExpress/`
Identificadores de captura: `APP-012` · `LAN-010` · fuente `Business Case Express`.

## Cómo se ejecuta

Sitio estático (GitHub Pages). Local: desde la raíz del repositorio `python3 -m http.server 8000` y abrir
`http://localhost:8000/ideascontrol/BusinessCaseExpress/` (las rutas `/ideascontrol/assets/...` son absolutas).
Librería externa: ECharts 5.5.0 (CDN, versión fija).

## Flujo

Presentación → 1 Conoce tu empresa → 2 Costos y oportunidades → 3 Inversión → 4 Escenarios → 5 Tu Business Case →
Business Case de una página (PDF). Dos modalidades sobre **el mismo motor**:

- **Explorar una simulación:** datos ficticios marcados «SIMULACIÓN — DATOS FICTICIOS — NO CORRESPONDEN A UNA EMPRESA REAL»,
  variables principales editables con controles deslizantes y todos los pasos modificables.
- **Construir mi Business Case:** asistente de 5 pasos con validación, progreso, «Atrás», datos conservados y pasos clicables.

## Módulos

| Archivo | Función |
| --- | --- |
| `js/motor.js` | Normalización, validación, fórmulas, escenarios, conclusión y recomendaciones. Funciona en navegador y Node. |
| `js/app.js` | Vistas, asistente, resultados, gráfica, Business Case de una página y limpieza de sesión. |
| `js/lead.js` | Formulario comercial único (estándar `ic-formulario.js`) para todos los CTA. |
| `js/config.js` | IDs, API, texto de autorización y CTA. |
| `css/bce.css` | Estilos (base de la Calculadora de Impacto del Ausentismo + específicos; impresión en una página carta). |

## Fórmulas

| Concepto | Fórmula |
| --- | --- |
| Costo mensual de gestión | horas mensuales de gestión × costo promedio por hora (las horas son el total de todas las personas) |
| Costo actual total | costo de gestión + herramientas actuales + otros costos del proceso |
| Inversión inicial | dispositivos × costo unitario + instalación + configuración + implementación + otros |
| Costo recurrente | software + mantenimiento + otros mensuales |
| Capacidad recuperada | costo de gestión × % de tiempo recuperable del escenario |
| Ahorro de caja | capacidad recuperada × % de conversión a ahorro + herramienta actual (solo si se marca que se reemplaza) |
| Beneficio neto mensual | ahorro de caja − costo recurrente |
| Recuperación | inversión ÷ beneficio neto (solo si el neto es > 0; «Inmediata» si la inversión es 0) |
| ROI 12 / 24 meses | (beneficio neto × meses − inversión) ÷ inversión (no aplica si la inversión es 0) |
| Acumulado | beneficio neto × mes − inversión (gráfica de 24 meses; línea punteada = valorando toda la capacidad, no es caja) |

**Capacidad no es ahorro:** el tiempo liberado se muestra como «valor potencial de capacidad administrativa recuperada».
Solo entra al beneficio de caja la parte que el usuario convierte explícitamente (% de conversión, por defecto 0 %).

## Supuestos (editables)

- Tiempo recuperable por defecto: conservador 20 %, esperado 40 %, mayor potencial 60 %. Simulación: 30 / 50 / 70 %, conversión 60 %.
  Se etiquetan «SUPUESTOS DE SIMULACIÓN»: no son benchmarks de mercado.
- Valores ilustrativos de inversión (paso 3) = los de la simulación, marcados como ficticios; no son precios de Ideas Control.
- Conclusión automática (textos del prompt): favorable si el escenario elegido se recupera en ≤ 12 meses; «explorar» si se
  recupera en ≤ 24 meses o el escenario de mayor potencial lo hace; si no, no favorable.
  **Decisión documentada:** el prompt no fijó estos umbrales; 12 y 24 meses coinciden con los horizontes de ROI del propio prompt
  y se pueden ajustar en `motor.js` (`conclusion`).
- Recomendaciones: textos del prompt §14, activadas solo con datos del usuario: sedes > 1; sistema actual Reloj/Software/Mixto o
  herramienta con costo; beneficio neto ≤ 0 («bajo»); recuperación ≤ 12 meses («favorable»).
  **Decisiones documentadas (ajustables):** «mucho tiempo» = costo mensual de gestión ≥ costo recurrente de la nueva solución
  (el prompt no fijó umbral); y una recomendación adicional cuando la conversión a ahorro es 0 %, que aplica la regla §10
  (capacidad ≠ ahorro). Su texto no viene del prompt: se puede retirar en `motor.js` (`recomendaciones`).

## Validaciones

Trabajadores entero > 0 · sedes entero > 0 (vacío = 1) · sistema obligatorio · personas > 0 con decimales · horas > 0 y no mayores
que personas × 744 h · costo por hora > 0 · demás valores ≥ 0 · dispositivos entero · porcentajes 0–100 y
conservador ≤ esperado ≤ mayor potencial · inversión total 0 → advertencia que no bloquea.

## Captura comercial

Mismo mecanismo que las demás landings: API central (`crear_lead` + `registrar_consentimiento`, política 1.1). **No se cambió la API.**
El comentario del lead incluye interés, CTA, origen, modalidad, trabajadores, escenario, resultado estimado (inversión, neto,
recuperación, ROI 12), conclusión, sesión, solicitud y fecha. El resto del análisis no se envía.
**Pendiente de Ideas Control:** registrar `APP-012` (Microapps) y `LAN-010` (Landings) en la Base_Maestra.

## Privacidad

Sin datos personales ni biométricos de trabajadores. Todo se procesa en memoria del navegador (sin `localStorage`, cookies ni
servidores). «Finalizar y limpiar mi análisis» borra datos y resultados.

## Pruebas ejecutadas (Playwright + Node, fuera del repositorio) — 48/48 OK

| # | Prueba | Resultado |
| --- | --- | --- |
| A | Simulación | KPIs = motor: inversión $7.400.000, neto $672.000/mes, 11,0 meses, ROI 12 8,97 %; deslizadores recalculan; restablecer |
| B | Datos propios y validaciones | Obligatorios, enteros, negativos, texto, horas imposibles, persona 0,5/1,5, sedes vacía |
| C | Resultado desfavorable | Conversión 0 % → neto −$300.000, «No se estima», conclusión no favorable y mensaje del prompt |
| D | Escenarios | Orden y rango validados; potencial + conversión 100 %: 7.400.000 ÷ 420.000 = 17,6 meses |
| E | Business Case de una página | 8 secciones, nombre y fecha; PDF de 1 página carta |
| F | Casos límite | Inversión 0, beneficio 0, recurrente > beneficio, ROI negativo, 0 dispositivos, valores extremos |
| G | Responsive | Escritorio 1360, tablet 820 y móvil 390 px sin desborde horizontal |
| H | Formulario | Obligatorios, correo personal rechazado, autorización, sin confirmación si falla, IDs y contexto correctos (API simulada) |
| I | Limpieza | Datos y resultados eliminados; sin almacenamiento local |

El envío real a la Base_Maestra debe confirmarse con un registro de prueba.

## Limitaciones

Estimación simplificada: sin impuestos, depreciación, financiación ni valor del dinero en el tiempo. Beneficios operativos no
monetizados. No es una cotización ni garantiza ahorros, retornos o periodos de recuperación.
