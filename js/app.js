import * as db from './db.js';
import { CATEGORIAS, DETALLES, ZONAS, esc, cop, iso, wa, conIndicativo, estimar, arte } from './core.js';
const $ = (s, c = document) => c.querySelector(s), $$ = (s, c = document) => [...c.querySelectorAll(s)];

if (db.DEMO) document.body.insertAdjacentHTML('afterbegin','<div class="demo">MODO DEMOSTRACIÓN · los envíos no llegan al estudio</div>');
$('#anio').textContent = new Date().getFullYear();
$('#menu').onclick = e => e.target.setAttribute('aria-expanded', $('nav').classList.toggle('abierto'));
$$('nav a').forEach(a => a.onclick = () => $('nav').classList.remove('abierto'));
const opciones = (n, l) => $(`#f-cot [name=${n}]`).innerHTML = l.map(x => `<option>${esc(x)}</option>`).join('');
opciones('zona', ZONAS); opciones('estilo', CATEGORIAS); opciones('detalle', DETALLES);
const manana = new Date(); manana.setDate(manana.getDate()+1);
$$('input[type=date]').forEach(i => i.min = iso(manana));

let precios, sitio;
try { ({ precios, sitio } = await db.ajustes()); }
catch { document.body.insertAdjacentHTML('afterbegin','<div class="demo">No pudimos conectar. Recarga la página.</div>'); throw new Error('sin conexión'); }

$$('[data-s]').forEach(e => e.textContent = sitio[e.dataset.s]);
$('#hero-img').src = sitio.hero_url || arte(11, 'Imagen de muestra');
$('#artista-foto').src = sitio.artista_foto || arte(4, 'Foto del artista');
$('#anticipo').textContent = `Anticipo para reservar: ${cop(precios.anticipo)}. ${sitio.anticipo_info}`;
$('#mapa').href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(sitio.direccion);
if (sitio.instagram) $('#ig').href = 'https://instagram.com/' + encodeURIComponent(sitio.instagram.replace('@',''));
if (sitio.whatsapp) $('#flotante').href = wa(sitio.whatsapp, 'Hola INKOWNER, quiero información sobre un tatuaje.');
else $('#flotante').onclick = () => alert('Falta configurar el número de WhatsApp en el panel.');

/* Galería */
let fotos = [], visibles = [], actual = 0;
function pintar(cat) {
  visibles = cat === 'Todos' ? fotos : fotos.filter(f => f.categoria === cat);
  $('#galeria').innerHTML = visibles.map((f,i) => `<button data-i="${i}"><img loading="lazy" src="${esc(f.imagen_url)}" alt="Tatuaje ${esc(f.categoria)}: ${esc(f.titulo)}"><span>${esc(f.titulo)}</span></button>`).join('') || '<p>Aún no hay trabajos en esta categoría.</p>';
  $$('#filtros button').forEach(b => b.classList.toggle('activo', b.textContent === cat));
}
const ver = i => { actual = (i + visibles.length) % visibles.length; const f = visibles[actual];
  $('#visor img').src = f.imagen_url; $('#visor img').alt = f.titulo; $('#visor p').textContent = `${f.titulo} · ${f.categoria}`; };
$('#filtros').innerHTML = ['Todos', ...CATEGORIAS].map(c => `<button>${c}</button>`).join('');
$('#filtros').onclick = e => e.target.tagName === 'BUTTON' && pintar(e.target.textContent);
$('#galeria').onclick = e => { const b = e.target.closest('button'); if (b) { ver(+b.dataset.i); $('#visor').showModal(); } };
$('#visor').onclick = e => { const v = e.target.dataset.v; if (v === 'cerrar' || e.target === $('#visor')) $('#visor').close(); else if (v) ver(actual + +v); };
$('#visor').onkeydown = e => { if (e.key === 'ArrowRight') ver(actual+1); if (e.key === 'ArrowLeft') ver(actual-1); };
db.galeria().then(f => { fotos = f; pintar('Todos'); }).catch(() => $('#galeria').textContent = 'No se pudo cargar la galería.');

/* Envío común */
function enviar(form, accion) {
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form)), out = $('.resultado', form), btn = $('button.btn', form);
    if (d.web) return; delete d.web;
    if (d.whatsapp !== undefined) {
      d.whatsapp = conIndicativo(d.whatsapp);
      if (d.whatsapp.length < 10 || d.whatsapp.length > 15) { out.textContent = 'Revisa el número de WhatsApp.'; return; }
    }
    btn.disabled = true; out.textContent = 'Enviando…';
    try { await accion(d, out); } catch (err) { out.textContent = '⚠ ' + err.message; }
    btn.disabled = false;
  });
}

/* Cotizador */
const fc = $('#f-cot');
const calcular = () => {
  const r = estimar(Object.fromEntries(new FormData(fc)), precios);
  $('#estimado').innerHTML = r ? `Estimación preliminar: <b>${cop(r.min)} – ${cop(r.max)}</b><small>Aprox. ${r.sesiones} sesión(es). No es el precio definitivo.</small>` : 'Indica el tamaño para ver la estimación.';
  return r;
};
fc.addEventListener('input', calcular);
enviar(fc, async (d, out) => {
  const archivos = [...$('#refs').files];
  if (archivos.length > 4 || archivos.some(f => f.size > 5*1048576 || !/image\/(jpeg|png|webp)/.test(f.type)))
    throw new Error('Máximo 4 imágenes JPG, PNG o WEBP de 5 MB.');
  const r = estimar(d, precios);
  const datos = { ...d, edad:+d.edad, ancho:+d.ancho, alto:+d.alto, email:d.email || null,
    presupuesto: d.presupuesto ? +d.presupuesto : null, fecha_tentativa: d.fecha_tentativa || null,
    estimado_min:r.min, estimado_max:r.max };
  await db.crearCotizacion(datos, archivos);
  const texto = `*Solicitud de cotización · INKOWNER*\nNombre: ${d.nombre}\nEdad: ${d.edad}\nWhatsApp: ${d.whatsapp}\nCorreo: ${d.email || '—'}\nZona: ${d.zona}\nTamaño: ${d.ancho} × ${d.alto} cm\nEstilo: ${d.estilo}\nColor: ${d.color}\nDetalle: ${d.detalle}\nPresupuesto: ${d.presupuesto ? cop(+d.presupuesto) : '—'}\nFecha tentativa: ${d.fecha_tentativa || '—'}\nIdea: ${d.descripcion}\nEstimación preliminar: ${cop(r.min)} – ${cop(r.max)}\nReferencias: ${archivos.length} imagen(es)`;
  out.innerHTML = `<p>✔ Solicitud registrada.</p>${sitio.whatsapp ? `<a class="btn solido" target="_blank" rel="noopener" href="${esc(wa(sitio.whatsapp, texto))}">Enviar por WhatsApp</a>` : '<p>Falta configurar el WhatsApp del estudio.</p>'}`;
  if (archivos.length && navigator.canShare?.({ files: archivos })) {
    const b = Object.assign(document.createElement('button'), { type:'button', className:'btn', textContent:'Compartir datos e imágenes' });
    b.onclick = () => navigator.share({ files: archivos, text: texto }).catch(()=>{});
    out.append(b);
  } else if (archivos.length) out.insertAdjacentHTML('beforeend','<p>Adjunta también las imágenes en el chat de WhatsApp.</p>');
  fc.reset(); calcular();
});

/* Citas */
async function horarios(form) {
  const fecha = form.fecha.value, caja = $('.horas', form);
  if (!fecha) return caja.textContent = 'Elige una fecha.';
  try {
    const o = await db.ocupados(fecha, fecha);
    const libre = fecha >= iso(manana) && sitio.dias.includes(new Date(fecha+'T12:00').getDay()) && !o.dias.includes(fecha);
    const h = libre ? sitio.horas.filter(x => !o.horas.includes(`${fecha} ${x}`)) : [];
    caja.innerHTML = h.map(x => `<label><input type="radio" name="hora" value="${esc(x)}" required><span>${esc(x)}</span></label>`).join('') || 'No hay horarios ese día. Prueba otra fecha.';
  } catch { caja.textContent = 'No se pudo consultar la disponibilidad.'; }
}
const fr = $('#f-res'), fg = $('#f-ges');
[fr, fg].forEach(f => f.fecha.addEventListener('change', () => horarios(f)));
enviar(fr, async (d, out) => {
  if (!d.hora) throw new Error('Elige un horario.');
  const codigo = await db.crearReserva({ ...d, edad:+d.edad });
  const texto = `Hola, solicité una cita (${codigo}) el ${d.fecha} a las ${d.hora}. Nombre: ${d.nombre}. Quiero pagar el anticipo.`;
  out.innerHTML = `<p>✔ Solicitud recibida. Tu código es <b>${esc(codigo)}</b>: guárdalo para cancelar o reprogramar. La cita queda <b>pendiente</b> hasta confirmar el anticipo.</p>${sitio.whatsapp ? `<a class="btn solido" target="_blank" rel="noopener" href="${esc(wa(sitio.whatsapp, texto))}">Coordinar anticipo</a>` : ''}`;
  fr.reset(); horarios(fr);
});
fg.accion.onchange = () => { const c = fg.accion.value === 'cancelar'; $$('.rep', fg).forEach(e => { e.hidden = c; }); fg.fecha.disabled = c; if (c) $('.horas', fg).textContent = ''; };
enviar(fg, async (d, out) => {
  if (d.accion === 'reprogramar' && !d.hora) throw new Error('Elige el nuevo horario.');
  d.codigo = d.codigo.trim().toUpperCase();
  await db.gestionarReserva(d);
  out.textContent = d.accion === 'cancelar' ? '✔ Cita cancelada.' : '✔ Cita reprogramada. Queda pendiente de confirmación.';
});
enviar($('#f-msg'), async (d, out) => { await db.crearMensaje(d); $('#f-msg').reset(); out.textContent = '✔ Mensaje enviado.'; });
