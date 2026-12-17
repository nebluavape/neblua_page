// Entrada de la página pedido: arranque común, carrito completo y checkout.
import { iniciarTienda } from '../main.js';
import { initPedido, alCargarPublicoPedido, alFallarPedido } from '../pedido.js';

iniciarTienda({ conectar: initPedido, alCargarPublico: alCargarPublicoPedido, alFallar: alFallarPedido });
