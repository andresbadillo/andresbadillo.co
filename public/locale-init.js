/*
 * Fija el idioma del documento antes del primer pintado. El mismo criterio está en
 * src/i18n/locale.ts: inglés bajo /en, español en el resto.
 */
(function () {
  var locale = /^\/en(\/|$)/.test(window.location.pathname) ? "en" : "es";
  document.documentElement.lang = locale;
  document.documentElement.setAttribute("data-locale", locale);
})();
