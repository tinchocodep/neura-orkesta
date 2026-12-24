/**
 * Agenda pública: el interesado elige turno solo, deja sus datos y después contesta tres preguntas.
 * Habla con la función «reunion» del servidor, que decide qué horarios hay; acá no hay ninguna regla de horario.
 * - Las preguntas van después de reservar: si las abandona, el turno ya está tomado.
 * - Si algo falla o la agenda no está conectada, siempre queda la salida por WhatsApp.
 * - Las respuestas y los datos no se le mandan a Meta: sólo el evento «Schedule», sin nada de la persona.
 */
(function () {
  const API = 'https://fuytejvnwihghxymyayw.supabase.co/functions/v1/reunion';
  const WA = 'https://wa.me/5492622567533?text=' + encodeURIComponent('Hola! Quiero coordinar una reunión para conocer Neura.');
  // Clave pública de la verificación de persona. Vacía: no se muestra.
  const CLAVE_VERIFICACION = '0x4AAAAAAHAMwZAe5ssCS_Hy';
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const PREGUNTAS = [
    ['actividad', '¿A qué se dedica tu empresa?', ['Construcción', 'Logística', 'Inmobiliaria', 'Comercio', 'Industria', 'Servicios', 'Otro']],
    ['complica', '¿Qué te complica más hoy?', ['Saber cuánta plata hay', 'Cobrar a tiempo', 'Pagos a proveedores', 'Facturación', 'Sueldos y personal', 'Todo está en planillas']],
    ['tamano', '¿Cuántas personas trabajan?', ['1 a 5', '6 a 20', '21 a 50', 'Más de 50']],
  ];
  let verificador = null;
  const app = document.getElementById('app');
  const $ = (id) => document.getElementById(id);
  let turnos = {}, mes = '', dia = '', inicio = '', aviso = '';
  let datos = { nombre: '', empresa: '', whatsapp: '', mail: '' };
  let reunion = null, moviendo = false, paso = 0, respuestas = { actividad: null, complica: [], tamano: null };

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const may = (s) => s[0].toUpperCase() + s.slice(1);
  // Argentina es siempre UTC-3: se muestra esa hora aunque el teléfono esté en otra zona.
  const local = (iso) => new Date(Date.parse(iso) - 3 * 36e5).toISOString();
  const hora = (iso) => local(iso).slice(11, 16);
  const largo = (d) => { const x = new Date(d + 'T12:00:00Z'); return DIAS[x.getUTCDay()] + ' ' + x.getUTCDate() + ' de ' + MESES[x.getUTCMonth()]; };
  const cuando = (iso) => largo(local(iso).slice(0, 10)) + ' a las ' + hora(iso);
  const avisoHtml = () => { const a = aviso; aviso = ''; return a ? '<p class="aviso" role="alert">' + a + '</p>' : ''; };
  const pintar = (html) => { app.innerHTML = html; };
  const arriba = () => app.scrollIntoView({ block: 'start' });

  async function pedir(cuerpo) {
    try {
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(30000) });
      return await r.json();
    } catch { return { ok: false, error: 'red' }; }
  }

  /** Carga la verificación una sola vez. Si no carga (sin red o bloqueada), se puede volver a intentar. */
  const cargarVerificador = () => (verificador ||= new Promise((ok, mal) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.onload = () => (window.turnstile ? ok(window.turnstile) : mal());
    s.onerror = mal;
    document.head.append(s);
  }).catch((e) => { verificador = null; throw e; }));

  function porWhatsApp(titulo) {
    pintar('<div class="carta"><h2>' + titulo + '</h2><a class="primario boton" href="' + WA + '">Escribir por WhatsApp</a></div>');
  }

  async function cargar() {
    pintar('<div class="carta"><h2>Buscando horarios…</h2></div>');
    const r = await pedir({ accion: 'horarios' });
    if (!r.ok || !r.turnos.length) return porWhatsApp(r.ok && !r.cerrada ? 'No quedan horarios libres. Escribinos y buscamos uno.' : 'Escribinos y coordinamos el día y la hora.');
    turnos = {};
    r.turnos.forEach((t) => (turnos[local(t).slice(0, 10)] ||= []).push(t));
    if (!turnos[dia]) dia = '';
    inicio = '';
    mes = (dia || Object.keys(turnos)[0]).slice(0, 7);
    calendario();
  }

  function calendario() {
    const meses = [...new Set(Object.keys(turnos).map((d) => d.slice(0, 7)))], n = meses.indexOf(mes);
    const [a, m] = mes.split('-').map(Number), total = new Date(Date.UTC(a, m, 0)).getUTCDate();
    let celdas = '<span></span>'.repeat((new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7);
    for (let i = 1; i <= total; i++) {
      const d = mes + '-' + String(i).padStart(2, '0');
      celdas += '<button data-d="' + d + '"' + (turnos[d] ? '' : ' disabled') + (d === dia ? ' class="si" aria-pressed="true"' : '') + ' aria-label="' + largo(d) + '">' + i + '</button>';
    }
    const grupo = (t, l) => l.length ? '<p>' + t + '</p><div class="grilla">' + l.map((x) => '<button class="op' + (x === inicio ? ' si" aria-pressed="true' : '') + '" data-h="' + x + '">' + hora(x) + '</button>').join('') + '</div>' : '';
    const lista = turnos[dia] || [];
    pintar('<div class="carta">' + avisoHtml()
      + '<div class="mes"><button id="ant" aria-label="Mes anterior"' + (n > 0 ? '' : ' disabled') + '>‹</button><h2>' + may(MESES[m - 1]) + ' ' + a + '</h2><button id="sig" aria-label="Mes siguiente"' + (n < meses.length - 1 ? '' : ' disabled') + '>›</button></div>'
      + '<div class="dias">' + ['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do'].map((x) => '<i>' + x + '</i>').join('') + celdas + '</div>'
      + (dia ? '<div class="horas"><h3>' + may(largo(dia)) + '</h3>' + grupo('Mañana', lista.filter((x) => hora(x) < '13')) + grupo('Tarde', lista.filter((x) => hora(x) >= '13')) + '<p>Hora de Argentina</p></div>' : '')
      + '<button class="primario" id="seguir"' + (inicio ? '' : ' disabled') + '>' + (inicio ? (moviendo ? 'Cambiar a este horario' : 'Continuar') : dia ? 'Elegí la hora' : 'Elegí el día') + '</button>'
      + (moviendo ? '<button class="texto" id="volver">Dejar el horario que tenía</button>' : '') + '</div>');
    $('ant').onclick = () => { mes = meses[n - 1]; calendario(); };
    $('sig').onclick = () => { mes = meses[n + 1]; calendario(); };
    app.querySelectorAll('[data-d]').forEach((b) => { b.onclick = () => { dia = b.dataset.d; inicio = ''; calendario(); app.querySelector('.horas').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }; });
    app.querySelectorAll('[data-h]').forEach((b) => { b.onclick = () => { inicio = b.dataset.h; calendario(); $('seguir').scrollIntoView({ block: 'nearest' }); }; });
    $('seguir').onclick = (e) => (moviendo ? mover(e.target) : formulario({}));
    if (moviendo) $('volver').onclick = () => { moviendo = false; gestionar(); };
  }

  function formulario(errores) {
    const campo = (id, titulo, tipo, auto) => '<label>' + titulo + '<input id="' + id + '" type="' + tipo + '" autocomplete="' + auto + '" maxlength="120" value="' + esc(datos[id]) + '"' + (errores[id] ? ' class="mal" aria-invalid="true" aria-describedby="e-' + id + '"' : '') + '>'
      + (errores[id] ? '<span class="error" id="e-' + id + '">' + errores[id] + '</span>' : '') + '</label>';
    pintar('<form class="carta" novalidate>' + avisoHtml()
      + '<div class="elegido"><span>' + largo(dia) + ', ' + hora(inicio) + '</span><button type="button" class="texto" id="otro">Cambiar</button></div><h2>¿A nombre de quién la agendamos?</h2>'
      + campo('nombre', 'Nombre y apellido', 'text', 'name') + campo('empresa', 'Empresa', 'text', 'organization') + campo('whatsapp', 'WhatsApp', 'tel', 'tel') + campo('mail', 'Mail, para mandarte la invitación', 'email', 'email')
      + '<input class="trampa" id="sitio" name="sitio" tabindex="-1" autocomplete="off" aria-hidden="true">'
      + (CLAVE_VERIFICACION ? '<div id="verificacion"></div>' : '')
      + '<button class="primario" id="reservar">Reservar</button><p class="chico">Usamos tus datos sólo para coordinar esta reunión. <a href="/privacidad" target="_blank" rel="noopener">Privacidad</a></p></form>');
    // El formulario se vuelve a pintar ante cada error, y con él la verificación: el permiso sirve una sola vez.
    let captcha = '', noCarga = false;
    if (CLAVE_VERIFICACION) {
      const lugar = $('verificacion');
      const sinVerificar = () => { captcha = ''; noCarga = true; if (lugar.isConnected) lugar.innerHTML = '<p class="chico">No pudimos cargar la verificación. <a href="' + WA + '">Escribinos por WhatsApp</a> y coordinamos.</p>'; };
      cargarVerificador().then((t) => {
        if (!lugar.isConnected) return;
        t.render(lugar, {
          sitekey: CLAVE_VERIFICACION, language: 'es', theme: 'light', size: 'flexible',
          callback: (x) => { captcha = x; noCarga = false; }, 'expired-callback': () => { captcha = ''; }, 'error-callback': () => { sinVerificar(); return true; },
        });
      }).catch(sinVerificar);
    }
    const leer = () => Object.keys(datos).forEach((k) => { datos[k] = $(k).value.trim(); });
    $('otro').onclick = () => { leer(); calendario(); };
    app.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      leer();
      const x = {}, cifras = datos.whatsapp.replace(/\D/g, '').length;
      if (!datos.nombre) x.nombre = 'Escribí tu nombre.';
      if (!datos.empresa) x.empresa = 'Escribí el nombre de tu empresa.';
      if (cifras < 10 || cifras > 15) x.whatsapp = 'Escribilo con código de área.';
      if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(datos.mail)) x.mail = 'Revisá el mail: le falta algo.';
      if (Object.keys(x).length) { formulario(x); $(Object.keys(x)[0]).focus(); return; }
      if (CLAVE_VERIFICACION && !captcha) {
        if (noCarga) return porWhatsApp('No pudimos reservar desde acá. Escribinos y coordinamos.');
        app.querySelector('.aviso')?.remove();
        $('reservar').insertAdjacentHTML('beforebegin', '<p class="aviso" role="alert" style="margin:1rem 0 0">Esperá a que termine la verificación y tocá Reservar de nuevo.</p>');
        return;
      }
      const sitio = $('sitio').value;
      $('reservar').disabled = $('otro').disabled = true;
      $('reservar').textContent = 'Reservando…';
      const r = await pedir({ accion: 'reservar', inicio, sitio, captcha, ...datos });
      if (r.ok) {
        reunion = r.reunion;
        window.medir?.('Schedule');
        listo();
        arriba();
      } else if (r.error === 'ocupado') {
        aviso = 'Ese horario se acaba de ocupar. Elegí otro.';
        cargar();
      } else if (r.error === 'captcha') {
        aviso = 'No pudimos verificar que seas una persona. Probá de nuevo.';
        formulario({});
      } else if (['limite', 'sin_calendario', 'agenda_cerrada'].includes(r.error)) porWhatsApp('No pudimos reservar desde acá. Escribinos y coordinamos.');
      else { aviso = 'No pudimos confirmar la reserva. Si te llegó la invitación al mail, ya está; si no, probá de nuevo.'; formulario({}); }
    };
    if (!Object.keys(errores).length) arriba();
  }

  function encuesta() {
    if (reunion.respondio || paso > 2) return '<div class="carta enc"><h2 style="margin:0">Gracias. Llegamos a la reunión con tu caso preparado.</h2></div>';
    const [clave, titulo, opciones] = PREGUNTAS[paso], varias = clave === 'complica';
    return '<div class="carta enc"><p class="paso">Para preparar tu reunión · ' + (paso + 1) + ' de 3</p><h2>' + titulo + '</h2><div class="multi">'
      + opciones.map((o) => '<button class="op' + (varias && respuestas.complica.includes(o) ? ' si" aria-pressed="true' : '') + '" data-o="' + o + '">' + o + '</button>').join('') + '</div>'
      + (varias ? '<p class="chico">Podés elegir varias.</p><button class="primario" id="otra"' + (respuestas.complica.length ? '' : ' disabled') + '>Siguiente</button>' : '') + '</div>';
  }

  function alCalendario() {
    const f = (iso) => new Date(iso).toISOString().replace(/[-:]|\.\d+/g, '');
    return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: 'Reunión con Neura', dates: f(reunion.inicio) + '/' + f(reunion.fin), details: reunion.meet || '' });
  }

  function listo() {
    pintar('<div class="carta"><h2>Listo, ' + esc(reunion.nombre.split(' ')[0]) + '. Nos vemos el ' + cuando(reunion.inicio) + '.</h2><p class="chico" style="font-size:1rem">Te mandamos la invitación a ' + esc(reunion.mail) + '.</p>'
      + '<div class="lista">' + (reunion.meet ? '<a class="f" href="' + esc(reunion.meet) + '" target="_blank" rel="noopener">Entrar a la reunión</a>' : '')
      + '<a href="' + esc(alCalendario()) + '" target="_blank" rel="noopener">Agregar a mi calendario</a></div><button class="texto" id="cambiar" style="margin-top:.8rem">Cambiar o cancelar</button></div>' + encuesta());
    $('cambiar').onclick = gestionar;
    const avanzar = () => {
      // Cada respuesta se guarda al tocarla: si se va en la segunda, la primera ya quedó.
      const k = PREGUNTAS[paso][0];
      pedir({ accion: 'responder', codigo: reunion.codigo, [k]: respuestas[k] });
      paso++;
      listo();
    };
    app.querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => {
      const o = b.dataset.o, k = PREGUNTAS[paso][0];
      if (k !== 'complica') { respuestas[k] = o; return avanzar(); }
      respuestas.complica = respuestas.complica.includes(o) ? respuestas.complica.filter((x) => x !== o) : [...respuestas.complica, o];
      listo();
    }; });
    if ($('otra')) $('otra').onclick = avanzar;
  }

  function gestionar() {
    pintar('<div class="carta">' + avisoHtml() + '<h2>Tu reunión es el ' + cuando(reunion.inicio) + '</h2><button class="primario" id="otro">Elegir otro horario</button><div class="lista">'
      + '<a href="#" id="cancelar">Cancelar la reunión</a></div><button class="texto" id="volver" style="margin-top:.8rem">Volver</button></div>');
    $('otro').onclick = () => { moviendo = true; dia = ''; cargar(); };
    $('volver').onclick = listo;
    $('cancelar').onclick = async (e) => {
      e.preventDefault();
      pintar('<div class="carta"><h2>Cancelando…</h2></div>');
      const r = await pedir({ accion: 'cancelar', codigo: reunion.codigo });
      if (r.ok) { reunion = null; nueva('Listo, quedó cancelada.'); } else { aviso = 'No pudimos cancelarla. Probá de nuevo.'; gestionar(); }
    };
  }

  async function mover(boton) {
    boton.disabled = true;
    boton.textContent = 'Cambiando…';
    const r = await pedir({ accion: 'mover', codigo: reunion.codigo, inicio });
    if (r.ok) { reunion = r.reunion; moviendo = false; listo(); arriba(); return; }
    if (r.error === 'cerrada' || r.error === 'no_existe') { moviendo = false; return nueva('Esa reunión ya no se puede cambiar.'); }
    if (r.error === 'limite') { moviendo = false; return porWhatsApp('Ya la cambiaste varias veces. Escribinos y buscamos un horario.'); }
    if (r.error === 'sin_calendario') { moviendo = false; return porWhatsApp('No pudimos cambiarla desde acá. Escribinos y buscamos un horario.'); }
    aviso = r.error === 'ocupado' ? 'Ese horario se acaba de ocupar. Elegí otro.' : 'No pudimos cambiarla. Probá de nuevo.';
    cargar();
  }

  function nueva(titulo) {
    pintar('<div class="carta"><h2>' + titulo + '</h2><button class="primario" id="otro">Elegir otro horario</button></div>');
    $('otro').onclick = () => { reunion = null; moviendo = false; dia = ''; paso = 0; respuestas = { actividad: null, complica: [], tamano: null }; cargar(); };
  }

  (async function () {
    if (!window.codigoTurno) return cargar();
    const r = await pedir({ accion: 'ver', codigo: window.codigoTurno });
    if (!r.ok) return r.error === 'no_existe' ? cargar() : porWhatsApp('No pudimos abrir tu reunión. Escribinos y lo vemos.');
    if (r.reunion.estado !== 'reservada') return nueva(r.reunion.estado === 'pasada' ? 'Esa reunión ya pasó.' : 'Esa reunión está cancelada.');
    reunion = r.reunion;
    gestionar();
  })();
})();
