export const CATEGORIAS = ['Blackwork','Realismo','Hiperrealismo','Lettering','Gótico','Japonés','Neo tradicional','Diseños personalizados'];
export const DETALLES = ['Bajo','Medio','Alto','Extremo'];
export const ZONAS = ['Antebrazo','Brazo','Hombro','Mano','Pecho','Espalda','Costillas','Abdomen','Cuello','Muslo','Pierna','Pie','Otra'];

// Valores de EJEMPLO (COP). Se cambian en Panel > Precios.
export const PRECIOS = {
  minimo: 150000, sesion_adicional: 250000, cm2_por_sesion: 150, margen: 25, color: 1.25, anticipo: 50000,
  tamanos: [{hasta:25,precio:150000},{hasta:100,precio:300000},{hasta:250,precio:600000},{hasta:500,precio:1100000},{hasta:1000,precio:1800000}],
  detalle: {Bajo:1,Medio:1.2,Alto:1.45,Extremo:1.8},
  estilo: {'Blackwork':1,'Realismo':1.3,'Hiperrealismo':1.6,'Lettering':0.9,'Gótico':1.15,'Japonés':1.3,'Neo tradicional':1.2,'Diseños personalizados':1.2}
};
export const SITIO = {
  whatsapp:'', instagram:'', direccion:'[Dirección del estudio]', hero_url:'https://images.unsplash.com/photo-1544026229-4382bd6346f8?fm=jpg&q=70&w=1200&auto=format&fit=crop', artista_foto:'',
  horario:'Lunes a sábado, 10:00 a. m. – 7:00 p. m.',
  dias:[1,2,3,4,5,6], horas:['10:00','12:00','14:00','16:00'],
  artista_nombre:'[Nombre del tatuador]',
  trayectoria:'[Cuenta aquí cómo empezaste y cuántos años de experiencia tienes.]',
  filosofia:'[Tu forma de entender el tatuaje.]',
  especialidades:'Blackwork, Gótico, Lettering',
  anticipo_info:'Te enviaremos por WhatsApp los datos para pagar el anticipo. La cita queda confirmada cuando el estudio lo verifique.'
};

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const cop = n => new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0}).format(n);
export const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export const wa = (num, txt) => `https://wa.me/${String(num).replace(/\D/g,'')}?text=${encodeURIComponent(txt)}`;
export const conIndicativo = n => { const d = String(n).replace(/\D/g,''); return d.length === 10 ? '57' + d : d; };

export function estimar({ancho, alto, estilo, color, detalle}, p) {
  const area = Number(ancho) * Number(alto);
  if (!(area > 0)) return null;
  const tramos = [...p.tamanos].sort((a,b)=>a.hasta-b.hasta);
  const ultimo = tramos.at(-1);
  const tramo = tramos.find(t => area <= t.hasta) ?? ultimo;
  const extra = area > ultimo.hasta ? area / ultimo.hasta : 1;
  let base = tramo.precio * extra * (p.estilo[estilo] ?? 1) * (p.detalle[detalle] ?? 1) * (color === 'A color' ? p.color : 1);
  const sesiones = Math.max(1, Math.ceil(area / p.cm2_por_sesion));
  base = Math.max(p.minimo, base, p.minimo + (sesiones - 1) * p.sesion_adicional);
  const r = n => Math.round(n / 10000) * 10000;
  return { min: r(base), max: r(base * (1 + p.margen / 100)), sesiones };
}

// Arte provisional original (se reemplaza subiendo fotos reales)
export function arte(semilla, etiqueta = 'Muestra') {
  const n = 6 + semilla % 7; let g = '';
  for (let i = 0; i < n * 2; i++) {
    const a = i * 180 / n;
    g += `<g transform="rotate(${a} 200 200)"><path d="M200 ${40+semilla%5*9} Q${222+semilla%4*8} 120 200 200 Q${178-semilla%4*8} 120 200 ${40+semilla%5*9}"/><circle cx="200" cy="${58+semilla%3*14}" r="${3+semilla%4}"/></g>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#111113"/><g fill="none" stroke="#c9ccd1" stroke-width="1.4">${g}<circle cx="200" cy="200" r="175"/><circle cx="200" cy="200" r="${40+semilla%6*9}"/></g><text x="200" y="392" fill="#777" font-size="12" text-anchor="middle" font-family="sans-serif">${esc(etiqueta)}</text></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}
