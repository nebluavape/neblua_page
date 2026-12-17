// Entrada de la página mayoristas: arranque común y las tarjetas de Compra 5+ con su stock público.
import { iniciarTienda } from '../main.js';
import { pintarCompra5, errorCompra5, conectarCompra5, refrescarStockCompra5 } from '../compra5.js';

iniciarTienda({
  conectar: conectarCompra5,
  pintar: pintarCompra5,
  listo: refrescarStockCompra5,
  alCargarPublico: refrescarStockCompra5,
  alFallar: errorCompra5,
});
