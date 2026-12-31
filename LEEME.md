# Costa Molinos · Guía de Potrero de Garay

## Estética

La estética está basada en el tablero de Pinterest "coso para potrero", sobre todo en la página de **Plenkacore**:

- **Fondo de papel beige** con grano, textos marrón oliva y un color de acento terracota.
- **Una sola tipografía, Montserrat.** Los títulos van en mayúsculas con las letras separadas.
- **Tiras de rollo de película** (fondo oscuro con agujeritos arriba y abajo) para los títulos de sección y para "¿Tenés un emprendimiento?". Detrás se ve una foto apagada.
- **Fotos inclinadas con borde blanco**, como copias en papel, y con un filtro que les da un tono de foto vieja.
- **Listas separadas por rayitas finas**, mucho aire y esquinas casi rectas.

## Cómo funciona la página

1. **Entrada:** un collage con las fotos reales del pueblo y el nombre "Potrero de Garay" encima. Las fotos caen una por una al entrar y se mueven a distintas velocidades cuando bajás. Abajo está la pregunta "¿Sos turista y querés saber qué hay?".
2. **"¿Qué buscás?":** opciones grandes (Comida, Alojamiento, Actividades, Compras, Servicios, Ver todo y Ver mapa), más los planes armados.
3. **Recorrido por la costa:** al elegir una opción se dibuja una costa con agua. Mientras bajás, un **barquito** navega y atraca en un muelle en cada parada, donde se enciende un farolito. Van apareciendo los emprendimientos, cada uno con sus botones de WhatsApp, Cómo llegar y Compartir.
   - Para cambiar el barquito por un **punto**, en `js/datos.js` cambiá `marcador: 'barco'` por `marcador: 'punto'`.
4. **Mapa:** se abre en pantalla completa desde "Ver mapa" o desde la barra de abajo.

El botón "atrás" del celular vuelve a las opciones o cierra el mapa, sin salir de la página.

## Colores según la hora

La página tiene tres paletas y elige sola según la hora en el pueblo:

| Paleta | Cuándo | Cómo se ve |
|---|---|---|
| **Mañana** | Desde que amanece hasta las 12 | Papel más claro, con acento verde oliva |
| **Tarde** | De las 12 hasta que anochece | Papel beige con acento terracota: la de Plenkacore |
| **Noche** | Desde que anochece hasta que amanece | Oscura, color monte, con acento ocre de farol y las fotos más apagadas |

Las de día son claras para que se lean bien al sol. El amanecer y el anochecer se calculan para cada día del año, así que en invierno la noche empieza antes. Si la página queda abierta, cambia sola con una transición suave.

- **Para probarlas:** agregá `?paleta=manana`, `?paleta=atardecer` o `?paleta=noche` a la dirección.
- **Para dejar una fija:** en `js/datos.js` cambiá `paleta: 'auto'` por `'manana'`, `'atardecer'` o `'noche'`.
- **Para cambiar los colores:** están en `css/estilos.css`, arriba de todo, un bloque por paleta. El cálculo de la hora está en `js/paleta.js`.

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `index.html` | La página principal: lo que se ve al escanear el QR |
| `qr.html` | Genera los flyers para imprimir, con un QR distinto por cada punto de la costa |
| `js/datos.js` | **Negocios, categorías, puntos QR, planes y eventos.** Es el único archivo que hay que tocar para cambiar contenido |
| `css/estilos.css` | Colores y diseño. Las tres paletas están arriba de todo |
| `js/paleta.js` | Elige la paleta según la hora del amanecer y el anochecer |
| `js/app.js` | La lógica y las animaciones. No hace falta tocarlo |
| `img/` | Las fotos originales que conseguiste. No se usan directamente porque algunas pesan mucho |
| `img/web/` | Las versiones livianas que usa la página. Para cambiar una foto del collage, reemplazá el archivo con el mismo nombre |

## Probarla

- **En la compu:** abrí `index.html` con doble clic. Para verla como en el celular, apretá F12 y activá la vista de celular.
- **"Estás acá":** agregá `?desde=muelle` al final de la dirección. También funcionan `playa`, `mirador` y `plaza`.
- **Link directo a un negocio:** agregá `?lugar=parador-la-orilla`. Es lo que se manda al tocar "Compartir".

## Íconos

La página no usa emojis: usa íconos de línea dibujados dentro de `index.html` (buscá `<symbol id="i-`). Para cambiar el ícono de una categoría o de un plan, poné el nombre en el campo `icono` de `js/datos.js`. Por ejemplo: `comida`, `cama`, `velero`, `bolsa`, `llave`, `brujula`, `mapa`, `atardecer`, `helado`, `hoja`, `sol`, `ancla`.

## Fotos del collage y de las tiras

- **Collage de la entrada:** son las 6 fotos de `img/web/`. Están en `index.html`, dentro de `<div class="collage">`. La posición, el tamaño y la inclinación de cada una están en `css/estilos.css` (buscá `.foto-1`).
- **Tiras de película:** cada una elige su foto de fondo con `data-fondo="kayak"` (o `lago`, `lago-arriba`, `casitas`, `kite`). Las fotos están en `css/estilos.css` (buscá `data-fondo`).
- **`monte.jpg` es chiquita** (225 × 225 px). Por eso es la foto más chica del collage. Si conseguís una más grande, reemplazala.

## Fotos de los negocios

Agregá `foto: 'img/nombre.jpg',` dentro del bloque del negocio en `js/datos.js`. Si no tiene foto, se muestra el ícono de la categoría.

## Importante

Los **59 negocios son reales**: salen de Google Maps (diciembre 2026), con nombre, ubicación exacta, teléfono, horario, puntaje, web y foto cuando la ficha los tenía.

- **Límite del pueblo:** la guía llega hasta el puente del río San Pedro (Ruta S495). Lo que está del otro lado del río y del brazo del lago es Villa Ciudad de América y no va en la guía.
- **Fotos:** cada tarjeta tiene un carrusel de fotos chiquitas (comida, el local, por dentro…) con un cartelito, y al tocarlas se ven en grande. Están en `img/negocios/` como `<id>-1.jpg`, `<id>-2.jpg`… (560×420). Salen de Google Maps; si un dueño manda una propia, reemplazá el archivo con el mismo nombre.
- **Mirador Panorámica:** no es un mirador construido sino un punto de la costa. Su tarjeta tiene un aviso y una tira de fotos reales para que nadie se decepcione. Antes de imprimir los QR conviene confirmar con cada dueño el teléfono y el horario, porque en Google a veces están viejos.

- Si el negocio tiene celular, el botón es **WhatsApp**; si solo tiene fijo (o no se sabe), el botón es **Llamar**.
- Los que no tienen horario en Google dicen "Horario a confirmar" y "Consultá el horario".
- El botón "Sumá tu negocio" escribe al WhatsApp de quien administra la guía (`whatsappAdmin` en `js/datos.js`).
- Siguen siendo **de ejemplo**: los puntos de los flyers (`PUNTOS_QR`).
- La sección **"Esta semana en el pueblo"** está oculta: aparece sola cuando cargues eventos reales en `EVENTOS` (en `js/datos.js`).

## Publicación

La página está publicada en **Cloudflare Pages**, conectada al repositorio de GitHub `avalosciro/costa-molinos` (rama `main`).
Cada cambio que se sube a GitHub se publica solo en uno o dos minutos:

```
git add -A
git commit -m "Qué cambié"
git push
```

Los flyers con QR se arman entrando a `/qr.html` en la dirección publicada: la página completa sola la dirección correcta.
