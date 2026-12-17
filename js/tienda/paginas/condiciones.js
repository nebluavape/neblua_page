// Entrada de la página condiciones: arranque común y datos del vendedor (Ajustes) publicados por site-config.
import { iniciarTienda } from '../main.js';

iniciarTienda();

const ETIQUETAS = [
  ['nombre', 'Nombre o razón social'],
  ['identificacion', 'NIT o cédula'],
  ['direccion', 'Dirección comercial'],
  ['correo', 'Correo para peticiones, quejas y reclamos'],
];

async function pintarVendedor() {
  const lista = document.getElementById('vendedorDatos');
  if (!lista) return;
  try {
    const r = await fetch('/.netlify/functions/site-config', { cache: 'no-store' });
    if (!r.ok) return;
    const vendedor = (await r.json())?.vendedor || {};
    const filas = ETIQUETAS.filter(([clave]) => typeof vendedor[clave] === 'string' && vendedor[clave].trim());
    if (!filas.length) return;
    lista.replaceChildren();
    for (const [clave, etiqueta] of filas) {
      const dt = document.createElement('dt');
      dt.textContent = etiqueta;
      const dd = document.createElement('dd');
      dd.textContent = vendedor[clave].trim();
      lista.append(dt, dd);
    }
  } catch {
    // Se queda el aviso de datos pendientes.
  }
}

pintarVendedor();
