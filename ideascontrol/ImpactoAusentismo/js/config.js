/* =====================================================================
   Calculadora de Impacto del Ausentismo — CONFIGURACIÓN
   Sin credenciales: la URL del Apps Script es pública por diseño (el backend valida).
   Precios y textos comerciales = HIPÓTESIS de la Especificación V3 / PPTX financiero;
   se editan aquí sin tocar el motor de cálculos.
   ===================================================================== */
window.AUS_CFG = {
  version: '1.0.0',

  /* Captura comercial: misma API y Base_Maestra que las demás landings de Ideas Control */
  API_URL: 'https://script.google.com/macros/s/AKfycbwGt0M2Uk2DiwVphpiPgTutLdjUGhw2N7yvQ6nc9s2IrbxQY1qCDLrAn3-i5WXm3R1u/exec',
  MICROAPP_ID: 'APP-010',       // registrar en la hoja Microapps de la Base_Maestra
  LANDING_ID: 'LAN-006',        // registrar en la hoja Landings de la Base_Maestra
  FUENTE: 'Calculadora Impacto Ausentismo',
  VERSION_POLITICA: '1.1',
  POLITICA_URL: '/ideascontrol/Privacidad/',
  TEXTO_AUTORIZACION: 'Autorizo de manera previa, expresa e informada a Ideas Control Equipos y Soluciones S.A.S. para tratar mis datos personales con la finalidad de atender mi solicitud, contactarme y compartirme información sobre sus soluciones, conforme a su Política de Tratamiento de Datos Personales.',
  TIMEOUT_MS: 20000,
  WHATSAPP: '573213184853',

  /* Análisis completo: pide registro (etapa 4) antes de descargar la plantilla */
  REGISTRO_ANALISIS_COMPLETO: true,

  /* Oferta comercial (hipótesis en validación — no son precios definitivos) */
  MOSTRAR_PRECIOS: true,
  OFERTA: [
    { id: 'free', etiqueta: 'Gratis', nombre: 'Diagnóstico rápido', precio: '$0', alcance: 'Formulario corto e indicadores básicos.' },
    { id: 'report', etiqueta: 'Informe', nombre: 'Informe completo', precio: '$299.000 COP', alcance: 'Informe ejecutivo, segmentación disponible, costos, escenarios y recomendaciones.' },
    { id: 'premium', etiqueta: 'Acompañado', nombre: 'Diagnóstico acompañado', precio: '$600.000 – $1.200.000 COP', alcance: 'Sesión, interpretación, validación, priorización y plan.' },
    { id: 'continuity', etiqueta: 'Seguimiento', nombre: 'Seguimiento mensual', precio: '$300.000 – $800.000 COP/mes', alcance: 'KPI, acciones, comparativo y seguimiento.' },
    { id: 'ic', etiqueta: 'Solución IC', nombre: 'Demostración TimeVision', precio: 'Cotización', alcance: 'Demostración o propuesta tecnológica de Ideas Control.' }
  ],

  /* Acciones comerciales: todas usan el MISMO formulario (lead.js) con su contexto */
  CTAS: {
    informe:    { titulo: 'Solicitar el informe completo', interes: 'Informe completo', boton: 'Solicitar informe completo' },
    acompanado: { titulo: 'Solicitar diagnóstico acompañado', interes: 'Diagnóstico acompañado', boton: 'Solicitar diagnóstico acompañado' },
    demo:       { titulo: 'Agendar demostración de TimeVision', interes: 'Demostración TimeVision', boton: 'Agendar demostración' },
    asesoria:   { titulo: 'Solicitar asesoría', interes: 'Asesoría', boton: 'Solicitar asesoría' },
    contacto:   { titulo: 'Contactar a Ideas Control', interes: 'Contacto comercial', boton: 'Quiero que me contacten' },
    completo:   { titulo: 'Registro para el análisis completo', interes: 'Informe completo', boton: 'Registrarme y continuar' }
  }
};
