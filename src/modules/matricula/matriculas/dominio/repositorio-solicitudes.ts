import type { Prisma } from '@prisma/client';
import type { DecisionSolicitud, SolicitudMatricula } from './solicitud-matricula.js';

/**
 * @description Puerto donde se guardan las solicitudes de matrícula enviadas por la familia y
 * las decisiones del administrador. Es una clase abstracta para usarla como token de inyección.
 *
 * La BD actual no tiene una tabla para la ficha propuesta ni para el contacto de emergencia, así
 * que la implementación vigente los guarda en la bitácora de auditoría (`log_auditoria`, columnas
 * JSON). Si más adelante se agrega una tabla `solicitud_matricula`, solo cambia el adaptador.
 */
export abstract class RepositorioSolicitudes {
  /**
   * Guarda una solicitud enviada por la familia
   *
   * @param solicitud solicitud completa
   * @param tx transacción en curso, para que la solicitud quede junto con la matrícula
   */
  abstract registrarEnvio(
    solicitud: SolicitudMatricula,
    tx?: Prisma.TransactionClient,
  ): Promise<void>;

  /**
   * Guarda la decisión del administrador (aprobación u observación)
   */
  abstract registrarDecision(
    decision: DecisionSolicitud,
    tx?: Prisma.TransactionClient,
  ): Promise<void>;

  /**
   * Última solicitud enviada para una matrícula, o null si no hay ninguna
   */
  abstract obtenerUltimaSolicitud(matriculaId: string): Promise<SolicitudMatricula | null>;

  /**
   * Última solicitud enviada de cada matrícula indicada
   */
  abstract obtenerUltimasSolicitudes(
    matriculaIds: string[],
  ): Promise<Map<string, SolicitudMatricula>>;

  /**
   * Última decisión registrada para una matrícula, o null si no hay ninguna
   */
  abstract obtenerUltimaDecision(matriculaId: string): Promise<DecisionSolicitud | null>;

  /**
   * Datos aprobados más recientes del estudiante (en cualquier año). Sirven para precargar la
   * ficha, en especial el contacto de emergencia, que no tiene columna propia en la BD.
   */
  abstract obtenerUltimosDatosAprobados(
    matriculaIdsDelEstudiante: string[],
  ): Promise<DecisionSolicitud | null>;
}
