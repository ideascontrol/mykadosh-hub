/* =====================================================================
   IDEAS CONTROL · Inicio de sesión con Microsoft (MSAL)
   shared/js/auth.js — requiere msal-browser cargado antes.
   Uso: await IC.auth.iniciar({ clientId, tenantId, redirectPath, scopes })
   ===================================================================== */
window.IC = window.IC || {};
IC.auth = (function () {
  let app = null, cuenta = null, cfg = null;

  async function iniciar(config) {
    cfg = config;
    const redirectUri = location.origin + cfg.redirectPath;   // funciona con y sin www
    app = new msal.PublicClientApplication({
      auth: { clientId: cfg.clientId, authority: 'https://login.microsoftonline.com/' + cfg.tenantId, redirectUri, postLogoutRedirectUri: redirectUri },
      cache: { cacheLocation: 'localStorage' }
    });
    await app.initialize();
    const r = await app.handleRedirectPromise();
    if (r && r.account) app.setActiveAccount(r.account);
    cuenta = app.getActiveAccount() || app.getAllAccounts()[0] || null;
    if (cuenta) app.setActiveAccount(cuenta);
    return cuenta;
  }

  function entrar() {
    sessionStorage.setItem('ic_volver_a', location.hash || '');
    return app.loginRedirect({ scopes: cfg.scopes, prompt: 'select_account' });
  }

  function salir() { return app.logoutRedirect({ account: cuenta }); }

  async function token() {
    try {
      return (await app.acquireTokenSilent({ scopes: cfg.scopes, account: cuenta })).accessToken;
    } catch (e) {
      if (e instanceof msal.InteractionRequiredAuthError) await app.acquireTokenRedirect({ scopes: cfg.scopes, account: cuenta });
      throw e;
    }
  }

  // Token para otro recurso (p. ej. la API REST de SharePoint para administrar permisos). Si hace falta consentimiento, redirige.
  async function tokenPara(scopes) {
    try {
      return (await app.acquireTokenSilent({ scopes, account: cuenta })).accessToken;
    } catch (e) {
      if (e instanceof msal.InteractionRequiredAuthError) { try { sessionStorage.setItem('ic_volver_url', location.href); } catch (x) { /* sin almacenamiento */ } await app.acquireTokenRedirect({ scopes, account: cuenta }); }
      throw e;
    }
  }

  // Token sin salir de la página: si falta el consentimiento, NO redirige; lanza un error con sinConsentimiento = true.
  // Para funciones automáticas (p. ej. Outlook después de guardar) que no deben llevar a la persona a la pantalla de Microsoft.
  async function tokenSilencioso(scopes) {
    try { return (await app.acquireTokenSilent({ scopes, account: cuenta })).accessToken; }
    catch (e) {
      if (e instanceof msal.InteractionRequiredAuthError) { const er = new Error('Falta el consentimiento de Microsoft para: ' + scopes.join(', ')); er.sinConsentimiento = true; er.original = e; throw er; }
      throw e;
    }
  }

  function volverA() { const h = sessionStorage.getItem('ic_volver_a'); sessionStorage.removeItem('ic_volver_a'); return h; }

  return { iniciar, entrar, salir, token, tokenPara, tokenSilencioso, volverA, cuenta: () => cuenta };
})();
