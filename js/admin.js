import * as db from './db.js';
import { CATEGORIAS, DETALLES, esc, cop, wa, estimar } from './core.js';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const TABS = ['Cotizaciones','Reservas','Clientes','Mensajes','Galería','Precios','Sitio'];
const ESTADOS = { cotizaciones:['nueva','en revisión','cotizada','aceptada','cerrada','rechazada'], reservas:['pendiente','confirmada','completada','cancelada','rechazada'], mensajes:['nuevo','respondido','archivado'] };
let tab = TABS[0], cfg;

if (db.DEMO) {
  $('#login').innerHTML = '<p class="ancha nota">Modo demostración: sin contraseña, datos solo en este navegador.</p><button class="btn solido ancha">Entrar a la demostración</button><p class="resultado ancha"></p>';
}
$('#login').onsubmit = async e => { e.preventDefault(); try { await db.entrar(e.target.email?.value, e.target.password?.value); await inicio(); } catch (x) { $('#login .resultado').textContent = x.message; } };
$('#salir').onclick = async () => { await db.salir(); location.reload(); };
$('#tabs').innerHTML = TABS.map(t => `<button>${t}</button>`).join('');
$('#tabs').onclick = e => { if (e.target.tagName === 'BUTTON') { tab = e.target.textContent; aviso(''); pintar(); } };
const aviso = t => $('#aviso').textContent = t;
const intentar = fn => async (...a) => { try { await fn(...a); aviso('✔ Guardado'); await pintar(); } catch (x) { aviso('⚠ ' + x.message); } };

async function inicio() {
  if (!(await db.sesion())) { $('#login').hidden = false; return; }
  $('#login').hidden = true; $('#app').hidden = false; $('#salir').hidden = false; await pintar();
}
const estado = (t, f) => `<select data-estado="${t}" data-id="${esc(f.id)}">${ESTADOS[t].map(s => `<option ${s===f.estado?'selected':''}>${s}</option>`).join('')}</select>`;
const chat = (n, t='Hola, te escribimos de INKOWNER TRASCENDER.') => `<a class="btn" target="_blank" rel="noopener" href="${esc(wa(n,t))}">WhatsApp</a>`;
const fecha = s => new Date(s).toLocaleString('es-CO');
const lista = (a, fn) => a.map(x => `<article>${fn(x)}</article>`).join('') || '<p>Sin registros.</p>';

async function pintar() {
  $$('#tabs button').forEach(b => b.classList.toggle('activo', b.textContent === tab));
  cfg = await db.ajustes(); const { precios: p, sitio: s } = cfg; const v = $('#vista');
  if (tab === 'Cotizaciones') {
    const d = await db.listar('cotizaciones');
    const html = await Promise.all(d.map(async c => {
      const refs = await Promise.all((c.referencias || []).map(r => db.urlReferencia(r).catch(() => '')));
      const e = estimar(c, p);
      return `<article><h3>${esc(c.nombre)} <small>${fecha(c.creado)}</small></h3>
      <p>${esc(c.edad)} años · ${esc(c.whatsapp)} · ${esc(c.email || 'sin correo')}</p>
      <p>${esc(c.estilo)} · ${esc(c.zona)} · ${esc(c.ancho)}×${esc(c.alto)} cm · ${esc(c.color)} · detalle ${esc(c.detalle)}</p>
      <p>${esc(c.descripcion)}</p><p>Presupuesto: ${c.presupuesto ? cop(c.presupuesto) : '—'} · Fecha: ${esc(c.fecha_tentativa || '—')}</p>
      <p><b>Calculadora (precios actuales):</b> ${e ? `${cop(e.min)} – ${cop(e.max)}, ${e.sesiones} sesión(es)` : '—'}</p>
      <div class="miniaturas">${refs.filter(Boolean).map(u => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Referencia"></a>`).join('')}</div>
      <textarea data-notas="${esc(c.id)}" placeholder="Notas y cotización final">${esc(c.notas)}</textarea>
      <div class="acciones">${estado('cotizaciones', c)} ${chat(c.whatsapp)}</div></article>`;
    }));
    v.innerHTML = html.join('') || '<p>Sin registros.</p>';
  } else if (tab === 'Reservas') {
    const [r, b] = await Promise.all([db.listar('reservas'), db.listar('bloqueos')]);
    v.innerHTML = `<form id="f-bloq"><label>Bloquear un día<input type="date" name="fecha" required></label><button class="btn">Bloquear</button></form>
    <p>${b.map(x => `<button data-borrar="bloqueos" data-id="${esc(x.id)}">${esc(x.fecha)} ✕</button>`).join(' ')}</p>` +
    lista(r.sort((a,c) => (c.fecha+c.hora).localeCompare(a.fecha+a.hora)), x => `<h3>${esc(x.fecha)} · ${esc(x.hora)} — ${esc(x.nombre)}</h3><p>Código ${esc(x.codigo)} · ${esc(x.whatsapp)} · ${esc(x.nota)}</p>
      <label class="check"><input type="checkbox" data-pago="${esc(x.id)}" ${x.anticipo_pagado?'checked':''}> Anticipo ${cop(x.anticipo)} recibido</label>
      <div class="acciones">${estado('reservas', x)} ${chat(x.whatsapp, `Hola ${x.nombre}, sobre tu cita ${x.codigo} del ${x.fecha} a las ${x.hora}: está ${x.estado}.`)}</div>`);
  } else if (tab === 'Clientes') {
    const todos = [...await db.listar('cotizaciones'), ...await db.listar('reservas')];
    const m = new Map();
    for (const x of todos) { const c = m.get(x.whatsapp) || { nombre:x.nombre, whatsapp:x.whatsapp, cot:0, res:0 }; x.codigo ? c.res++ : c.cot++; m.set(x.whatsapp, c); }
    v.innerHTML = lista([...m.values()], c => `<h3>${esc(c.nombre)}</h3><p>${esc(c.whatsapp)} · ${c.cot} cotización(es) · ${c.res} cita(s)</p>${chat(c.whatsapp)}`);
  } else if (tab === 'Mensajes') {
    v.innerHTML = lista(await db.listar('mensajes'), m => `<h3>${esc(m.nombre)} <small>${fecha(m.creado)}</small></h3><p>${esc(m.contacto)}</p><p>${esc(m.mensaje)}</p>${estado('mensajes', m)}`);
  } else if (tab === 'Galería') {
    const g = (await db.galeria()).filter(f => !String(f.id).startsWith('m'));
    v.innerHTML = `<form id="f-foto"><label>Título<input name="titulo" required></label><label>Categoría<select name="categoria">${CATEGORIAS.map(c=>`<option>${c}</option>`).join('')}</select></label><label class="ancha">Foto<input type="file" name="foto" accept="image/jpeg,image/png,image/webp" required></label><button class="btn solido ancha">Publicar</button></form>
    <div class="galeria">${g.map(f => `<div><img src="${esc(f.imagen_url)}" alt=""><p>${esc(f.titulo)} · ${esc(f.categoria)}</p><button data-borrar="galeria" data-id="${esc(f.id)}">Quitar</button></div>`).join('')}</div>`;
  } else if (tab === 'Precios') {
    const num = (n, l, val, step='any') => `<label>${l}<input type="number" min="0" step="${step}" name="${n}" value="${esc(val)}" required></label>`;
    v.innerHTML = `<form id="f-precios">${num('minimo','Mínimo por sesión',p.minimo)}${num('sesion_adicional','Sesión adicional',p.sesion_adicional)}${num('anticipo','Anticipo',p.anticipo)}${num('cm2_por_sesion','cm² por sesión',p.cm2_por_sesion)}${num('margen','Margen del rango (%)',p.margen)}${num('color','Multiplicador color',p.color)}
    <h3 class="ancha">Tarifas por tamaño</h3>${p.tamanos.map((t,i) => num('h'+i,`Tramo ${i+1}: hasta cm²`,t.hasta)+num('p'+i,'Precio',t.precio)).join('')}
    <h3 class="ancha">Multiplicador por complejidad</h3>${DETALLES.map(d => num('d_'+d,d,p.detalle[d])).join('')}
    <h3 class="ancha">Multiplicador por estilo</h3>${CATEGORIAS.map(c => num('e_'+c,c,p.estilo[c])).join('')}
    <button class="btn solido ancha">Guardar precios</button></form>`;
  } else {
    const campo = (n,l,largo) => `<label class="ancha">${l}${largo ? `<textarea name="${n}" rows="3">${esc(s[n])}</textarea>` : `<input name="${n}" value="${esc(s[n])}">`}</label>`;
    v.innerHTML = `<form id="f-sitio">${campo('whatsapp','WhatsApp (con 57)')}${campo('instagram','Usuario de Instagram')}${campo('direccion','Dirección')}${campo('horario','Horario (texto)')}
    ${campo('horas','Horas reservables, separadas por coma')}${campo('dias','Días que atiende (0=domingo … 6=sábado)')}
    ${campo('artista_nombre','Nombre del artista')}${campo('trayectoria','Trayectoria y experiencia',1)}${campo('filosofia','Filosofía',1)}${campo('especialidades','Especialidades')}${campo('anticipo_info','Instrucciones del anticipo',1)}
    <label class="ancha">Imagen de portada<input type="file" name="f_hero" accept="image/*"></label><label class="ancha">Foto del artista<input type="file" name="f_artista" accept="image/*"></label>
    <button class="btn solido ancha">Guardar</button></form>`;
  }
}

$('#vista').addEventListener('change', intentar(async e => {
  const t = e.target;
  if (t.dataset.estado) await db.actualizar(t.dataset.estado, t.dataset.id, { estado:t.value });
  else if (t.dataset.notas) await db.actualizar('cotizaciones', t.dataset.notas, { notas:t.value });
  else if (t.dataset.pago) await db.actualizar('reservas', t.dataset.pago, { anticipo_pagado:t.checked });
}));
// los cambios dentro de formularios no deben repintar
$('#vista').addEventListener('change', e => { if (e.target.closest('form')) e.stopImmediatePropagation(); }, true);
$('#vista').addEventListener('click', async e => {
  const b = e.target.closest('[data-borrar]');
  if (b && confirm('¿Quitar este elemento?')) await intentar(() => db.borrar(b.dataset.borrar, b.dataset.id))();
});
$('#vista').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, d = Object.fromEntries(new FormData(f));
  await intentar(async () => {
    if (f.id === 'f-bloq') await db.bloquear(d.fecha);
    if (f.id === 'f-foto') await db.crearFoto({ titulo:d.titulo, categoria:d.categoria, imagen_url: await db.subirFoto(d.foto) });
    if (f.id === 'f-precios') {
      const p = structuredClone(cfg.precios);
      for (const k of ['minimo','sesion_adicional','anticipo','cm2_por_sesion','margen','color']) p[k] = +d[k];
      p.tamanos = p.tamanos.map((_,i) => ({ hasta:+d['h'+i], precio:+d['p'+i] }));
      DETALLES.forEach(x => p.detalle[x] = +d['d_'+x]); CATEGORIAS.forEach(x => p.estilo[x] = +d['e_'+x]);
      if (!p.cm2_por_sesion) throw new Error('cm² por sesión debe ser mayor que 0.');
      await db.guardarAjustes({ precios:p, sitio:cfg.sitio });
    }
    if (f.id === 'f-sitio') {
      const { f_hero, f_artista, ...resto } = d;
      const sitio = { ...cfg.sitio, ...resto,
        horas: d.horas.split(',').map(x=>x.trim()).filter(Boolean),
        dias: d.dias.split(',').map(x=>x.trim()).filter(Boolean).map(Number) };
      if (f_hero.size) sitio.hero_url = await db.subirFoto(f_hero);
      if (f_artista.size) sitio.artista_foto = await db.subirFoto(f_artista);
      await db.guardarAjustes({ precios:cfg.precios, sitio });
    }
  })();
});
inicio().catch(x => { document.querySelector('main').insertAdjacentHTML('afterbegin', `<p>⚠ ${esc(x.message)}</p>`); });
