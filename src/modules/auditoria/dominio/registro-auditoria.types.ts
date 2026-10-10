/**
 * @description Resultado de la operación que se audita. Los intentos rechazados se registran
 * igual que los exitosos (TR-H05).
 */
export enum ResultadoAuditoria {
  EXITO = 'EXITO',
  RECHAZADO = 'RECHAZADO',
  ERROR = 'ERROR',
}

/**
 * @description Datos de un evento de la bitácora de auditoría. `datosAntes` y `datosDespues`
 * guardan el estado de la entidad antes y después del cambio; nunca deben incluir contraseñas,
 * tokens ni otros secretos.
 */
export interface DatosRegistroAuditoria {
  cuentaUsuarioId: string | null;
  ip: string | null;
  accion: string;
  entidadAfectada: string | null;
  entidadId: string | null;
  datosAntes?: Record<string, unknown> | null;
  datosDespues?: Record<string, unknown> | null;
  resultado: ResultadoAuditoria;
}
