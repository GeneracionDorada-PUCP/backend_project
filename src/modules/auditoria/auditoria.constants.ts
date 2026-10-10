/** Clave bajo la que `@Auditar()` guarda sus metadatos en el handler. */
export const AUDITAR_KEY = 'auditoria:auditar';

/** Formato de un UUID, usado para aceptar solo identificadores válidos en la columna `entidad_id`. */
export const PATRON_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Prefijo con el que Node representa una IPv4 dentro de una dirección IPv6. */
export const PREFIJO_IPV4_EN_IPV6 = '::ffff:';
