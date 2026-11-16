import type { GrupoEsquemas } from './agrupar-esquemas.js';

/** Apertura del script, hasta el punto donde se insertan los grupos. */
const INICIO_SCRIPT = `(function () {
  var GRUPOS = `;

/** Resto del script: aplica los grupos a la sección Schemas y la vuelve a aplicar si se redibuja. */
const FIN_SCRIPT = `;
  var ESTILO_ENCABEZADO =
    'cursor:pointer;padding:12px 4px;margin:14px 0 4px;font-weight:600;font-size:15px;' +
    'border-bottom:1px solid rgba(128,128,128,.5);user-select:none;';

  function agrupar() {
    var contenedor = document.querySelector('section.models .no-margin');
    if (!contenedor || contenedor.getAttribute('data-agrupado')) return;

    var porNombre = {};
    Array.prototype.forEach.call(contenedor.children, function (elemento) {
      var nombre = elemento.getAttribute && elemento.getAttribute('data-name');
      if (nombre) porNombre[nombre] = elemento;
    });

    GRUPOS.forEach(function (grupo) {
      var elementos = grupo.esquemas
        .map(function (nombre) { return porNombre[nombre]; })
        .filter(Boolean);
      if (!elementos.length) return;

      var encabezado = document.createElement('div');
      encabezado.className = 'grupo-esquemas';
      encabezado.style.cssText = ESTILO_ENCABEZADO;
      var pintar = function (abierto) {
        encabezado.textContent = (abierto ? '\\u25BE ' : '\\u25B8 ') + grupo.nombre + '  (' + elementos.length + ')';
      };
      pintar(false);
      contenedor.insertBefore(encabezado, elementos[0]);
      elementos.forEach(function (elemento) { elemento.style.display = 'none'; });

      encabezado.onclick = function () {
        var abierto = elementos[0].style.display !== 'none';
        elementos.forEach(function (elemento) { elemento.style.display = abierto ? 'none' : ''; });
        pintar(!abierto);
      };
    });

    contenedor.setAttribute('data-agrupado', '1');
  }

  new MutationObserver(agrupar).observe(document.body, { childList: true, subtree: true });
  agrupar();
})();`;

/**
 * Genera el script que Swagger UI ejecuta en la página para mostrar la sección Schemas en grupos
 * plegables, uno por etiqueta de endpoints. Swagger UI no ofrece esta función de forma nativa.
 *
 * El script no mueve los nodos que controla Swagger UI: inserta un encabezado antes del primer
 * esquema de cada grupo y muestra u oculta los esquemas del grupo. Vuelve a aplicarse cada vez que
 * la sección se dibuja de nuevo.
 */
export function crearScriptAgrupacion(grupos: readonly GrupoEsquemas[]): string {
  const datos = JSON.stringify(grupos).replace(/</g, '\\u003c');

  return `${INICIO_SCRIPT}${datos}${FIN_SCRIPT}`;
}
