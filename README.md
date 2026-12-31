# INKOWNER TRASCENDER

## Probar en tu computador
    python -m http.server 8000
Abre http://localhost:8000 (panel: /admin.html). No funciona con doble clic en el archivo.
Sin configurar Supabase está en **modo demostración**: todo se guarda solo en tu navegador.

## Pasar a producción
1. Crea un proyecto en Supabase y ejecuta `supabase/schema.sql` en SQL Editor.
2. Authentication: crea tu usuario, desactiva el registro de usuarios nuevos y ejecuta el `insert into private.admins` del final del script.
3. Pega la URL y la clave publicable en `js/config.js` (nunca la service_role).
4. Publica la carpeta en Netlify, Cloudflare Pages o similar (con HTTPS).
5. En el panel: WhatsApp, dirección, Instagram, artista, precios y fotos.

## Antes de entregar al cliente
- Los precios son de ejemplo.
- Publica una política de tratamiento de datos (Ley 1581 de 2012) y confirma los requisitos sanitarios y de edad de tu ciudad.
- Para más protección contra bots añade Cloudflare Turnstile; el límite actual es básico y las subidas de imágenes anónimas no tienen límite por persona.
- Con el dominio definitivo, añade `sitemap.xml`, etiqueta canonical y `og:image`.
- El anticipo se verifica a mano; no hay pasarela de pago.
- WhatsApp no permite adjuntar imágenes por enlace: en celular se usa "Compartir"; además quedan en el panel.

## Fotos de referencia
La portada y tres fotos de la galería vienen de Unsplash (Toa Heftiba, Kaixa Pham, Chang Hsien). No son trabajos del estudio: cámbialas antes de publicar.
