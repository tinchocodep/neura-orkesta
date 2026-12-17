/**
 * Píxel de Meta: mide qué hace en la web quien llega desde un anuncio.
 *
 * Tres eventos: PageView (entró), Contact (tocó WhatsApp o el mail) y Lead (el formulario se guardó;
 * ese lo manda Neuralite.tsx con medir('Lead')).
 *
 * Qué no se puede romper:
 * - A Meta no le llega nada de lo que se escribe en el formulario. Por eso autoConfig va en false: prendido,
 *   el píxel lee solo los botones y los datos de la página. La política de privacidad lo promete.
 * - Sólo mide en el dominio publicado: las pruebas y las vistas previas no ensucian los números.
 * - Si el píxel no carga (bloqueador, sin conexión), la web sigue igual.
 */
(function () {
  var PIXEL = '1855007982289441';
  var DOMINIOS = ['neuraorkesta.com', 'www.neuraorkesta.com'];

  window.medir = function () {};
  if (!/^\d+$/.test(PIXEL) || DOMINIOS.indexOf(location.hostname) === -1) return;

  // Cola de Meta: guarda los eventos hasta que baja fbevents.js.
  var fbq = (window.fbq = function () {
    if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments);
    else fbq.queue.push(arguments);
  });
  window._fbq = window._fbq || fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = '2.0';
  fbq.queue = [];
  // Los enlaces internos (#contacto) no son otra visita.
  fbq.disablePushState = true;

  var guion = document.createElement('script');
  guion.async = true;
  guion.src = 'https://connect.facebook.net/en_US/fbevents.js';
  document.head.appendChild(guion);

  fbq('set', 'autoConfig', false, PIXEL);
  fbq('init', PIXEL);
  fbq('track', 'PageView');

  window.medir = function (evento, datos) {
    fbq('track', evento, datos);
  };

  document.addEventListener('click', function (e) {
    var enlace = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!enlace) return;
    if (enlace.href.indexOf('https://wa.me/') === 0) window.medir('Contact', { content_name: 'WhatsApp' });
    else if (enlace.protocol === 'mailto:') window.medir('Contact', { content_name: 'Mail' });
  }, true);
})();
