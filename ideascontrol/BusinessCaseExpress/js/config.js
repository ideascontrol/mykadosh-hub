/* =====================================================================
   Business Case Express · Inversión en Control Biométrico — CONFIGURACIÓN
   Sin credenciales: la URL del Apps Script es pública por diseño (el backend valida).
   ===================================================================== */
window.BCE_CFG = {
  version: '1.0.0',
  /* Captura comercial: misma API y Base_Maestra que las demás landings de Ideas Control */
  API_URL: 'https://script.google.com/macros/s/AKfycbwGt0M2Uk2DiwVphpiPgTutLdjUGhw2N7yvQ6nc9s2IrbxQY1qCDLrAn3-i5WXm3R1u/exec',
  MICROAPP_ID: 'APP-012',
  LANDING_ID: 'LAN-010',
  FUENTE: 'Business Case Express',
  VERSION_POLITICA: '1.1',
  POLITICA_URL: '/ideascontrol/Privacidad/',
  TEXTO_AUTORIZACION: 'Autorizo de manera previa, expresa e informada a Ideas Control Equipos y Soluciones S.A.S. para tratar mis datos personales con la finalidad de atender mi solicitud, contactarme y compartirme información sobre sus soluciones, conforme a su Política de Tratamiento de Datos Personales.',
  TIMEOUT_MS: 20000,
  /* Acciones comerciales: todas usan el MISMO formulario (lead.js) con su contexto */
  CTAS: {
    businesscase: { titulo: 'Conversemos sobre mi Business Case', interes: 'Revisión del Business Case', boton: 'Conversemos sobre mi Business Case' },
    alternativas: { titulo: 'Conocer alternativas', interes: 'Alternativas de control biométrico', boton: 'Quiero conocer alternativas' },
    especialista: { titulo: 'Revisar mi caso con un especialista', interes: 'Revisión con especialista', boton: 'Revisar mi caso' },
    contacto:     { titulo: 'Conversar con Ideas Control', interes: 'Contacto comercial', boton: 'Quiero que me contacten' }
  }
};
