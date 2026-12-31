import { CONFIG } from './config.js';
import { PRECIOS, SITIO, CATEGORIAS, arte, iso } from './core.js';

export const DEMO = !CONFIG.SUPABASE_URL;
const sb = DEMO ? null : (await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm'))
  .createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
const ok = ({data, error}) => { if (error) throw new Error(error.message); return data; };

/* ---------- almacenamiento de demostración ---------- */
const leer = (k, d) => { try { return JSON.parse(localStorage.getItem('ink_'+k)) ?? d; } catch { return d; } };
const poner = (k, v) => { try { localStorage.setItem('ink_'+k, JSON.stringify(v)); } catch { throw new Error('El navegador no permite guardar más datos en la demostración.'); } };
const uid = () => Math.random().toString(36).slice(2,10).toUpperCase();
const agregar = (t, f) => poner(t, [{ id: uid(), creado: new Date().toISOString(), ...f }, ...leer(t, [])]);
const muestras = () => CATEGORIAS.flatMap((c,i) => [0,1].map(j => ({ id:`m${i}${j}`, titulo:`${c} ${j+1}`, categoria:c, imagen_url: arte(i*7+j*3+1) })));
// Fotos de Unsplash (licencia Unsplash). NO son trabajos del estudio: reemplazar antes de publicar.
const REFERENCIAS = [
  { id:'mr0', titulo:'Referencia · Toa Heftiba / Unsplash', categoria:'Diseños personalizados', imagen_url:'https://images.unsplash.com/photo-1544026229-4382bd6346f8?fm=jpg&q=70&w=900&auto=format&fit=crop' },
  { id:'mr1', titulo:'Referencia · Kaixa Pham / Unsplash', categoria:'Diseños personalizados', imagen_url:'https://images.unsplash.com/photo-1684748426526-5ac2f23574cb?fm=jpg&q=70&w=900&auto=format&fit=crop' },
  { id:'mr2', titulo:'Referencia · Chang Hsien / Unsplash', categoria:'Diseños personalizados', imagen_url:'https://images.unsplash.com/photo-1509965478903-f26fb372b4e3?fm=jpg&q=70&w=900&auto=format&fit=crop' },
];
const activa = r => r.estado !== 'cancelada' && r.estado !== 'rechazada';

function reducir(file, max = 900) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = Object.assign(document.createElement('canvas'), { width: img.width*k, height: img.height*k });
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src); res(c.toDataURL('image/jpeg', .8));
    };
    img.onerror = () => rej(new Error('No se pudo leer la imagen.'));
    img.src = URL.createObjectURL(file);
  });
}
function validarSlot(fecha, hora, sitio, excepto) {
  const dia = new Date(fecha+'T12:00').getDay();
  if (fecha <= iso(new Date()) || !sitio.dias.includes(dia) || !sitio.horas.includes(hora) || leer('bloqueos',[]).includes(fecha))
    throw new Error('Esa fecha u hora no está disponible.');
  if (leer('reservas',[]).some(r => r.id !== excepto && activa(r) && r.fecha === fecha && r.hora === hora))
    throw new Error('Ese horario acaba de ser reservado. Elige otro.');
}
const ext = f => ({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[f.type]);

/* ---------- API común ---------- */
export async function ajustes() {
  const d = DEMO ? leer('ajustes', {}) : ok(await sb.from('ajustes').select('precios,sitio').eq('id',1).single());
  return { precios: { ...PRECIOS, ...d.precios }, sitio: { ...SITIO, ...d.sitio } };
}
export async function guardarAjustes(a) {
  if (DEMO) return poner('ajustes', a);
  ok(await sb.from('ajustes').update(a).eq('id',1).select().single());
}
export async function galeria() {
  if (DEMO) return [...leer('galeria', []), ...REFERENCIAS, ...muestras()];
  return ok(await sb.from('galeria').select('*').order('creado',{ascending:false}));
}
export async function subirFoto(file) { // solo admin
  if (DEMO) return reducir(file);
  const ruta = `${crypto.randomUUID()}.${ext(file)}`;
  ok(await sb.storage.from('galeria').upload(ruta, file));
  return sb.storage.from('galeria').getPublicUrl(ruta).data.publicUrl;
}
export async function crearFoto(f) {
  if (DEMO) return agregar('galeria', f);
  ok(await sb.from('galeria').insert(f));
}
export async function crearCotizacion(d, archivos) {
  const referencias = [];
  for (const f of archivos) {
    if (DEMO) { referencias.push(await reducir(f, 500)); continue; }
    const ruta = `publico/${crypto.randomUUID()}.${ext(f)}`;
    ok(await sb.storage.from('referencias').upload(ruta, f));
    referencias.push(ruta);
  }
  if (DEMO) return agregar('cotizaciones', { ...d, referencias, estado:'nueva' });
  ok(await sb.from('cotizaciones').insert({ ...d, referencias }));
}
export async function crearMensaje(d) {
  if (DEMO) return agregar('mensajes', { ...d, estado:'nuevo' });
  ok(await sb.from('mensajes').insert(d));
}
export async function ocupados(desde, hasta) {
  if (DEMO) return {
    horas: leer('reservas',[]).filter(activa).map(r => `${r.fecha} ${r.hora}`),
    dias: leer('bloqueos', []) };
  return ok(await sb.rpc('disponibilidad', { desde, hasta }));
}
export async function crearReserva(d) {
  if (DEMO) {
    const { precios, sitio } = await ajustes();
    validarSlot(d.fecha, d.hora, sitio);
    const codigo = uid();
    agregar('reservas', { ...d, codigo, estado:'pendiente', anticipo: precios.anticipo, anticipo_pagado:false });
    return codigo;
  }
  return ok(await sb.rpc('crear_reserva', { p_nombre:d.nombre, p_whatsapp:d.whatsapp, p_fecha:d.fecha, p_hora:d.hora, p_edad:d.edad, p_nota:d.nota }));
}
export async function gestionarReserva({ codigo, whatsapp, accion, fecha, hora }) {
  if (DEMO) {
    const lista = leer('reservas', []);
    const r = lista.find(x => x.codigo === codigo && x.whatsapp === whatsapp && activa(x));
    if (!r) throw new Error('No encontramos una cita activa con esos datos.');
    if (accion === 'cancelar') r.estado = 'cancelada';
    else { validarSlot(fecha, hora, (await ajustes()).sitio, r.id); Object.assign(r, { fecha, hora, estado:'pendiente' }); }
    return poner('reservas', lista);
  }
  ok(await sb.rpc('gestionar_reserva', { p_codigo:codigo, p_whatsapp:whatsapp, p_accion:accion, p_fecha:fecha || null, p_hora:hora || null }));
}

/* ---------- panel ---------- */
export async function sesion() {
  if (DEMO) return leer('sesion', false);
  if (!ok(await sb.auth.getSession()).session) return false;
  return ok(await sb.rpc('soy_admin'));
}
export async function entrar(email, password) {
  if (DEMO) return poner('sesion', true);
  ok(await sb.auth.signInWithPassword({ email, password }));
  if (!(await sesion())) { await sb.auth.signOut(); throw new Error('Esta cuenta no tiene permisos de administrador.'); }
}
export async function salir() { if (DEMO) return poner('sesion', false); await sb.auth.signOut(); }
export async function listar(tabla) {
  if (DEMO) return tabla === 'bloqueos' ? leer(tabla,[]).map(fecha => ({id:fecha, fecha})) : leer(tabla, []);
  const orden = tabla === 'bloqueos' ? 'fecha' : 'creado';
  const filas = ok(await sb.from(tabla).select('*').order(orden,{ascending:false}).limit(500));
  return tabla === 'bloqueos' ? filas.map(f => ({ id:f.fecha, ...f })) : filas;
}
export async function actualizar(tabla, id, cambios) {
  if (DEMO) return poner(tabla, leer(tabla,[]).map(x => x.id === id ? { ...x, ...cambios } : x));
  ok(await sb.from(tabla).update(cambios).eq('id', id).select().single());
}
export async function borrar(tabla, id) {
  if (DEMO) return poner(tabla, leer(tabla,[]).filter(x => (x.id ?? x) !== id));
  ok(await sb.from(tabla).delete().eq(tabla === 'bloqueos' ? 'fecha' : 'id', id));
}
export async function bloquear(fecha) {
  if (DEMO) return poner('bloqueos', [...new Set([...leer('bloqueos',[]), fecha])]);
  ok(await sb.from('bloqueos').upsert({ fecha }));
}
export async function urlReferencia(ruta) {
  if (DEMO) return ruta;
  return ok(await sb.storage.from('referencias').createSignedUrl(ruta, 3600)).signedUrl;
}
