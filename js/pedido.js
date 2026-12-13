/* ==========================================================
   pedido.js — Página de pedido de Fuentes de Vida
   - Mapa para elegir el punto de entrega (Leaflet + OpenStreetMap)
   - Validación del formulario y de los datos de pago
   - Protección contra doble envío
   ========================================================== */
(function () {
  'use strict';

  /* ---------- Opciones que llegan desde productos-servicios.html (?cisterna=27) ---------- */
  const OPCIONES = {
    '27': 'Cisterna de 27 barriles',
    '50': 'Cisterna de 50 barriles',
    '52': 'Cisterna de 52 barriles',
    '80': 'Cisterna de 80 barriles',
    'domicilio': 'Servicio a domicilio de venta de agua'
  };

  const $ = (id) => document.getElementById(id);

  const form = $('form-pedido');
  const btnPedido = $('btn-pedido');
  const estadoPedido = $('estado-pedido');
  const campoCisterna = $('cisterna');

  let enviando = false;

  /* ----------------------------------------------------------
   * INTERRUPTOR DEL PAGO EN EL SITIO WEB
   * false = apagado: solo se puede hacer el pedido por WhatsApp.
   * true  = se activa el pago con tarjeta / transferencia.
   * Antes de ponerlo en true hay que conectar la pasarela de pago
   * (ver tokenizarTarjeta) y el servidor que recibe los pedidos
   * (ver enviarPedido).
   * ---------------------------------------------------------- */
  const PAGO_EN_SITIO_ACTIVO = false;

  /* Número de WhatsApp del negocio: solo dígitos, con código de país (504 = Honduras) */
  const WHATSAPP_NUMERO = '50497173454';

  const MENSAJE_NO_DISPONIBLE = 'Por ahora el pago en el sitio web no está disponible. Realiza tu pedido por WhatsApp.';

  const btnWhatsapp = $('btn-whatsapp');
  const textoBtnPedido = btnPedido.textContent;

  /* ==========================================================
     1. SELECCIÓN QUE VIENE DE LA PÁGINA ANTERIOR
     ========================================================== */
  (function mostrarSeleccion() {
    const clave = new URLSearchParams(window.location.search).get('cisterna');
    // Solo se aceptan claves conocidas (nunca se inserta texto de la URL)
    if (clave && Object.prototype.hasOwnProperty.call(OPCIONES, clave)) {
      $('seleccion-nombre').textContent = OPCIONES[clave];
      $('seleccion-actual').hidden = false;
      campoCisterna.value = clave;
    }
  })();

  /* ==========================================================
     2. MAPA DE ENTREGA
     ========================================================== */
  const mapaEstado = $('mapa-estado');
  let mapa = null;
  let marcador = null;

  function colocarMarcador(latlng) {
    $('lat').value = latlng.lat.toFixed(6);
    $('lng').value = latlng.lng.toFixed(6);
    mapaEstado.textContent = 'Punto de entrega marcado. Puedes arrastrar el marcador para ajustarlo.';
    $('entrega-error').textContent = '';

    if (marcador) {
      marcador.setLatLng(latlng);
    } else {
      marcador = L.marker(latlng, { draggable: true }).addTo(mapa);
      marcador.on('dragend', function () {
        colocarMarcador(marcador.getLatLng());
      });
    }
  }

  /*
   * Proveedor de las imágenes del mapa (tiles).
   * OpenStreetMap exige que la página se abra desde un servidor (http://localhost
   * o un sitio con https): si se abre con doble clic (file://) no llega el
   * "Referer" y OSM bloquea los mapas con un error 403.
   * Para un sitio con muchas visitas conviene un proveedor con llave de API
   * (MapTiler, Stadia Maps, Mapbox...): solo hay que cambiar la URL y la atribución.
   */
  const MAPA_TILES_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const MAPA_ATRIBUCION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

  if (window.L) {
    $('mapa').textContent = ''; // quita el texto "Cargando mapa…"
    // Tegucigalpa como vista inicial
    mapa = L.map('mapa').setView([14.0723, -87.2068], 13);
    const capa = L.tileLayer(MAPA_TILES_URL, { maxZoom: 19, attribution: MAPA_ATRIBUCION }).addTo(mapa);

    // Si el proveedor rechaza las imágenes, se avisa en vez de mostrar un mapa roto
    let avisoTiles = false;
    capa.on('tileerror', function () {
      if (avisoTiles) return;
      avisoTiles = true;
      mapaEstado.textContent = 'No se pudieron cargar las imágenes del mapa. Abre la página desde un servidor (no con doble clic) o revisa tu conexión.';
    });

    mapa.on('click', function (e) { colocarMarcador(e.latlng); });
  } else {
    $('mapa').textContent = 'No se pudo cargar el mapa. Revisa tu conexión a internet y recarga la página.';
    $('btn-ubicacion').disabled = true;
  }

  $('btn-ubicacion').addEventListener('click', function () {
    if (!mapa) return;
    if (!navigator.geolocation) {
      mapaEstado.textContent = 'Tu navegador no permite obtener la ubicación. Toca el mapa para marcar el punto.';
      return;
    }
    mapaEstado.textContent = 'Buscando tu ubicación…';
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        const punto = L.latLng(pos.coords.latitude, pos.coords.longitude);
        mapa.setView(punto, 16);
        colocarMarcador(punto);
      },
      function () {
        mapaEstado.textContent = 'No pudimos obtener tu ubicación. Toca el mapa para marcar el punto.';
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });

  /* ==========================================================
     3. VALIDACIONES
     Cada validador devuelve '' si está bien o el mensaje de error.
     ========================================================== */
  function luhn(numero) {
    let suma = 0;
    let doble = false;
    for (let i = numero.length - 1; i >= 0; i--) {
      let n = Number(numero[i]);
      if (doble) {
        n *= 2;
        if (n > 9) n -= 9;
      }
      suma += n;
      doble = !doble;
    }
    return suma % 10 === 0;
  }

  function marcaTarjeta(digitos) {
    if (/^3[47]/.test(digitos)) return 'amex';
    if (/^4/.test(digitos)) return 'visa';
    if (/^(5[1-5]|2[2-7])/.test(digitos)) return 'mastercard';
    return 'otra';
  }

  const validadores = {
    telefono: function (v) {
      // Acepta 9717-3454, 9717 3454 o +504 9717-3454
      const d = v.replace(/[\s-]/g, '').replace(/^\+?504/, '');
      return /^[2389]\d{7}$/.test(d) ? '' : 'Escribe un teléfono de 8 dígitos (ej. 9717-3454).';
    },
    nombre: function (v) {
      return /^\S{2,}(\s+\S{2,})+$/.test(v.trim()) ? '' : 'Escribe tu nombre y apellido.';
    },
    correo: function (v) {
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? '' : 'Escribe un correo válido (ej. nombre@correo.com).';
    },
    direccion: function (v) {
      return v.trim().length >= 6 ? '' : 'Indica la dirección o una referencia para llegar.';
    },
    'tarjeta-nombre': function (v) {
      return /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ'.\- ]{3,}$/.test(v.trim()) ? '' : 'Escribe el nombre tal como aparece en la tarjeta.';
    },
    'tarjeta-numero': function (v) {
      const d = v.replace(/\D/g, '');
      if (d.length < 13 || d.length > 19) return 'El número de tarjeta debe tener entre 13 y 19 dígitos.';
      return luhn(d) ? '' : 'El número de tarjeta no es válido. Revísalo.';
    },
    'tarjeta-exp': function (v) {
      const m = /^(\d{2})\/(\d{2})$/.exec(v);
      if (!m) return 'Usa el formato MM/AA (ej. 08/28).';
      const mes = Number(m[1]);
      const anio = 2000 + Number(m[2]);
      if (mes < 1 || mes > 12) return 'El mes debe estar entre 01 y 12.';
      const ahora = new Date();
      // La tarjeta vale hasta el último día del mes indicado
      const vence = new Date(anio, mes, 1);
      if (vence <= ahora) return 'La tarjeta está vencida.';
      if (anio > ahora.getFullYear() + 20) return 'La fecha de vencimiento no es válida.';
      return '';
    },
    'tarjeta-cvv': function (v) {
      const largo = marcaTarjeta($('tarjeta-numero').value.replace(/\D/g, '')) === 'amex' ? 4 : 3;
      return new RegExp('^\\d{' + largo + '}$').test(v) ? '' : 'El código de seguridad tiene ' + largo + ' dígitos.';
    }
  };

  function mostrarError(input, mensaje) {
    const caja = $(input.id + '-error');
    if (mensaje) {
      input.setAttribute('aria-invalid', 'true');
    } else {
      input.removeAttribute('aria-invalid');
    }
    if (caja) caja.textContent = mensaje;
    return !mensaje;
  }

  function validarCampo(id) {
    const input = $(id);
    return mostrarError(input, validadores[id](input.value));
  }

  function validarComprobante() {
    const input = $('comprobante');
    const archivo = input.files && input.files[0];
    let msg = '';
    if (!archivo) {
      msg = 'Adjunta el comprobante de la transferencia.';
    } else if (!/\.(jpe?g|png|pdf)$/i.test(archivo.name) ||
               !['image/jpeg', 'image/png', 'application/pdf'].includes(archivo.type)) {
      msg = 'El archivo debe ser JPG, PNG o PDF.';
    } else if (archivo.size > 5 * 1024 * 1024) {
      msg = 'El archivo pesa más de 5 MB.';
    }
    return mostrarError(input, msg);
  }

  function validarTerminos() {
    const input = $('terminos');
    return mostrarError(input, input.checked ? '' : 'Debes aceptar los términos para continuar.');
  }

  function validarEntrega() {
    const ok = Boolean($('lat').value && $('lng').value);
    $('entrega-error').textContent = ok ? '' : 'Marca en el mapa el punto de entrega.';
    return ok;
  }

  function metodoActual() {
    return form.querySelector('input[name="metodo_pago"]:checked').value;
  }

  /* El correo es obligatorio para pagar en el sitio y opcional para WhatsApp */
  function validarCorreoOpcional() {
    const input = $('correo');
    if (input.value.trim() === '') return mostrarError(input, '');
    return validarCampo('correo');
  }

  /*
   * Valida el formulario según cómo se hará el pedido:
   *   'sitio'    -> pago en el sitio web (todo, incluido el pago)
   *   'whatsapp' -> solo entrega y datos de contacto
   * Devuelve el id del primer campo con error, o null si todo está bien.
   */
  function validarTodo(modo) {
    const esSitio = modo !== 'whatsapp';
    const resultados = [];
    resultados.push(['mapa', validarEntrega()]);
    resultados.push(['telefono', validarCampo('telefono')]);
    resultados.push(['nombre', validarCampo('nombre')]);
    resultados.push(['correo', esSitio ? validarCampo('correo') : validarCorreoOpcional()]);
    resultados.push(['direccion', validarCampo('direccion')]);

    if (esSitio) {
      if (metodoActual() === 'tarjeta') {
        ['tarjeta-nombre', 'tarjeta-numero', 'tarjeta-exp', 'tarjeta-cvv'].forEach(function (id) {
          resultados.push([id, validarCampo(id)]);
        });
      } else {
        resultados.push(['comprobante', validarComprobante()]);
      }
      resultados.push(['terminos', validarTerminos()]);
    }

    const primero = resultados.find(function (r) { return !r[1]; });
    return primero ? primero[0] : null;
  }

  function irAlError(idError) {
    estadoPedido.textContent = 'Revisa los campos marcados en rojo.';
    const destino = $(idError);
    destino.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (idError !== 'mapa') destino.focus({ preventScroll: true });
  }

  /* Validación al salir de cada campo */
  Object.keys(validadores).forEach(function (id) {
    $(id).addEventListener('blur', function () {
      if ($(id).value !== '') validarCampo(id);
    });
  });
  $('comprobante').addEventListener('change', validarComprobante);
  $('terminos').addEventListener('change', validarTerminos);

  /* ==========================================================
     4. FORMATO AUTOMÁTICO DE LOS DATOS DE LA TARJETA
     ========================================================== */
  $('tarjeta-numero').addEventListener('input', function (e) {
    const d = e.target.value.replace(/\D/g, '').slice(0, 19);
    const grupos = marcaTarjeta(d) === 'amex' ? [4, 6, 5] : [4, 4, 4, 4, 3];
    const partes = [];
    let pos = 0;
    for (let i = 0; i < grupos.length && pos < d.length; i++) {
      partes.push(d.slice(pos, pos + grupos[i]));
      pos += grupos[i];
    }
    e.target.value = partes.join(' ');
  });

  $('tarjeta-exp').addEventListener('input', function (e) {
    let d = e.target.value.replace(/\D/g, '').slice(0, 4);
    if (d.length >= 3) d = d.slice(0, 2) + '/' + d.slice(2);
    e.target.value = d;
  });

  $('tarjeta-cvv').addEventListener('input', function (e) {
    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4);
  });

  /* ==========================================================
     5. CAMBIO DE MÉTODO DE PAGO
     ========================================================== */
  function actualizarMetodo() {
    const esTarjeta = metodoActual() === 'tarjeta';
    $('panel-tarjeta').hidden = !esTarjeta;
    $('panel-transferencia').hidden = esTarjeta;
    estadoPedido.textContent = '';
  }

  form.querySelectorAll('input[name="metodo_pago"]').forEach(function (r) {
    r.addEventListener('change', actualizarMetodo);
  });
  actualizarMetodo();

  /* ==========================================================
     6. ENVÍO DEL PEDIDO
     ========================================================== */

  /*
   * PUNTO DE INTEGRACIÓN CON LA PASARELA DE PAGO
   * ---------------------------------------------
   * Los datos de la tarjeta deben ir DIRECTO a la pasarela (con su SDK o
   * sus campos alojados) y esta devuelve un "token". Ese token es lo único
   * que se manda a tu servidor. Nunca envíes ni guardes el número de la
   * tarjeta ni el CVV en tu propio servidor ni en tu base de datos.
   * Por eso los campos de tarjeta no tienen atributo "name".
   */
  async function tokenizarTarjeta(/* datosTarjeta */) {
    // TODO: reemplazar por la llamada real a la pasarela de pago.
    return 'token-de-prueba';
  }

  /*
   * Envío del pedido a tu servidor. Aquí NUNCA va el número de tarjeta.
   * TODO: reemplazar la simulación por un fetch('/api/pedidos', { method: 'POST', ... })
   */
  async function enviarPedido(datos) {
    await new Promise(function (resolve) { setTimeout(resolve, 900); });
    return datos;
  }

  function recolectarDatos() {
    return {
      cisterna: campoCisterna.value,
      entrega: { lat: $('lat').value, lng: $('lng').value },
      telefono: $('telefono').value.trim(),
      nombre: $('nombre').value.trim(),
      correo: $('correo').value.trim(),
      direccion: $('direccion').value.trim(),
      notas: $('notas').value.trim(),
      metodoPago: metodoActual()
    };
  }

  function limpiarDatosDePago() {
    ['tarjeta-nombre', 'tarjeta-numero', 'tarjeta-exp', 'tarjeta-cvv'].forEach(function (id) {
      $(id).value = '';
    });
  }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    // Aunque alguien reactive el botón desde el navegador, el pago sigue apagado
    if (!PAGO_EN_SITIO_ACTIVO) { estadoPedido.textContent = MENSAJE_NO_DISPONIBLE; return; }
    if (enviando) return; // evita doble clic / doble cobro

    // Si el campo trampa tiene algo, es un bot: se ignora en silencio
    if ($('sitio_web').value !== '') return;

    estadoPedido.textContent = '';
    const idError = validarTodo('sitio');
    if (idError) { irAlError(idError); return; }

    enviando = true;
    btnPedido.disabled = true;
    btnPedido.textContent = 'Procesando…';

    try {
      const datos = recolectarDatos();
      if (datos.metodoPago === 'tarjeta') {
        datos.tokenPago = await tokenizarTarjeta({
          nombre: $('tarjeta-nombre').value,
          numero: $('tarjeta-numero').value,
          vencimiento: $('tarjeta-exp').value,
          cvv: $('tarjeta-cvv').value
        });
      }
      await enviarPedido(datos);

      limpiarDatosDePago();
      form.hidden = true;
      const conf = $('confirmacion');
      conf.hidden = false;
      conf.focus();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      estadoPedido.textContent = 'No pudimos procesar tu pedido. Intenta de nuevo en unos minutos.';
    } finally {
      enviando = false;
      btnPedido.disabled = false;
      btnPedido.textContent = textoBtnPedido;
    }
  });

  /* ==========================================================
     7. PEDIDO POR WHATSAPP
     ========================================================== */

  /* Quita saltos de línea y símbolos que WhatsApp tomaría como formato */
  function limpiar(texto) {
    return texto.replace(/[\r\n]+/g, ' ').replace(/[*_~`]/g, '').trim();
  }

  function armarMensaje() {
    const servicio = OPCIONES[campoCisterna.value] || 'Por definir';
    const correo = limpiar($('correo').value);
    const notas = limpiar($('notas').value);

    const lineas = [
      'Hola, quiero hacer un pedido:',
      '',
      '*Servicio:* ' + servicio,
      '*Nombre:* ' + limpiar($('nombre').value),
      '*Teléfono:* ' + limpiar($('telefono').value)
    ];
    if (correo) lineas.push('*Correo:* ' + correo);
    lineas.push('*Dirección / referencia:* ' + limpiar($('direccion').value));
    lineas.push('*Ubicación en el mapa:* https://www.google.com/maps?q=' + $('lat').value + ',' + $('lng').value);
    if (notas) lineas.push('*Notas:* ' + notas);
    lineas.push('*Pago:* se coordina por WhatsApp');
    return lineas.join('\n');
  }

  btnWhatsapp.addEventListener('click', function () {
    estadoPedido.textContent = '';
    const idError = validarTodo('whatsapp');
    if (idError) { irAlError(idError); return; }

    const url = 'https://wa.me/' + WHATSAPP_NUMERO + '?text=' + encodeURIComponent(armarMensaje());
    // Se abre dentro del clic del usuario para que el navegador no lo bloquee
    window.open(url, '_blank', 'noopener');

    $('enlace-whatsapp').href = url;
    form.hidden = true;
    const conf = $('confirmacion-whatsapp');
    conf.hidden = false;
    conf.focus();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  /* ==========================================================
     8. ESTADO DEL PAGO EN EL SITIO (encendido / apagado)
     ========================================================== */
  if (PAGO_EN_SITIO_ACTIVO) {
    $('pago-sitio').disabled = false;
    $('pago-sitio').classList.remove('pago-apagado');
    $('etiqueta-sitio').hidden = true;
    $('aviso-pago-sitio').hidden = true;
    btnPedido.type = 'submit';
    btnPedido.removeAttribute('aria-disabled');
    btnPedido.classList.remove('btn-apagado');
  } else {
    // Apagado: el botón no envía nada; solo resalta el aviso que explica por qué
    const aviso = $('aviso-pago-sitio');
    btnPedido.addEventListener('click', function (e) {
      e.preventDefault();
      aviso.classList.remove('resaltar');
      void aviso.offsetWidth; // reinicia la animación si se pulsa varias veces
      aviso.classList.add('resaltar');
    });
  }
})();
