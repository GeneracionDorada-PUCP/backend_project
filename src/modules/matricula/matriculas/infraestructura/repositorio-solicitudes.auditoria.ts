import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { RepositorioSolicitudes } from '../dominio/repositorio-solicitudes.js';
import type { DecisionSolicitud, SolicitudMatricula } from '../dominio/solicitud-matricula.js';

/** Acciones con las que se identifican los registros en la bitácora */
export const ACCION_SOLICITUD_ENVIADA = 'MATRICULA_SOLICITUD_ENVIADA';
export const ACCION_SOLICITUD_APROBADA = 'MATRICULA_SOLICITUD_APROBADA';
export const ACCION_SOLICITUD_OBSERVADA = 'MATRICULA_SOLICITUD_OBSERVADA';

const ENTIDAD = 'matricula';
const RESULTADO_EXITO = 'EXITO';

/**
 * @description Guarda las solicitudes de matrícula y sus decisiones en `log_auditoria`, usando
 * sus columnas JSON (`datos_antes` = datos vigentes, `datos_despues` = solicitud o decisión).
 * Así cada envío y cada decisión quedan además como evidencia auditable (TR-H05).
 */
@Injectable()
export class RepositorioSolicitudesAuditoria extends RepositorioSolicitudes {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async registrarEnvio(
    solicitud: SolicitudMatricula,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    await (tx ?? this.prisma).log_auditoria.create({
      data: {
        cuenta_usuario_id: solicitud.cuentaUsuarioId,
        fecha_hora: solicitud.fechaEnvio,
        accion: ACCION_SOLICITUD_ENVIADA,
        entidad_afectada: ENTIDAD,
        entidad_id: solicitud.matriculaId,
        datos_antes: solicitud.anterior
          ? (solicitud.anterior as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        datos_despues: solicitud as unknown as Prisma.InputJsonValue,
        resultado: RESULTADO_EXITO,
      },
    });
  }

  async registrarDecision(
    decision: DecisionSolicitud,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    await (tx ?? this.prisma).log_auditoria.create({
      data: {
        cuenta_usuario_id: decision.cuentaUsuarioId,
        fecha_hora: decision.fecha,
        accion:
          decision.tipo === 'APROBADA' ? ACCION_SOLICITUD_APROBADA : ACCION_SOLICITUD_OBSERVADA,
        entidad_afectada: ENTIDAD,
        entidad_id: decision.matriculaId,
        datos_despues: decision as unknown as Prisma.InputJsonValue,
        resultado: RESULTADO_EXITO,
      },
    });
  }

  async obtenerUltimaSolicitud(matriculaId: string): Promise<SolicitudMatricula | null> {
    const registro = await this.prisma.log_auditoria.findFirst({
      where: { accion: ACCION_SOLICITUD_ENVIADA, entidad_id: matriculaId },
      orderBy: { fecha_hora: 'desc' },
      select: { datos_despues: true },
    });
    return registro ? this.aSolicitud(registro.datos_despues) : null;
  }

  async obtenerUltimasSolicitudes(
    matriculaIds: string[],
  ): Promise<Map<string, SolicitudMatricula>> {
    const resultado = new Map<string, SolicitudMatricula>();
    if (matriculaIds.length === 0) {
      return resultado;
    }

    // 1. Obtener envíos y decisiones en paralelo utilizando el índice compuesto
    const [registros, decisiones] = await Promise.all([
      this.prisma.log_auditoria.findMany({
        where: { accion: ACCION_SOLICITUD_ENVIADA, entidad_id: { in: matriculaIds } },
        orderBy: { fecha_hora: 'desc' },
        select: { entidad_id: true, datos_despues: true, fecha_hora: true },
      }),
      this.prisma.log_auditoria.findMany({
        where: {
          entidad_id: { in: matriculaIds },
          accion: { in: [ACCION_SOLICITUD_APROBADA, ACCION_SOLICITUD_OBSERVADA] },
        },
        orderBy: { fecha_hora: 'desc' },
        select: { entidad_id: true, datos_despues: true, fecha_hora: true },
      }),
    ]);

    const mapaDecisiones = new Map<string, DecisionSolicitud>();
    for (const d of decisiones) {
      if (d.entidad_id && !mapaDecisiones.has(d.entidad_id)) {
        mapaDecisiones.set(d.entidad_id, this.aDecision(d.datos_despues));
      }
    }

    // 3. Unir la solicitud con la última decisión correspondiente
    for (const registro of registros) {
      if (registro.entidad_id && !resultado.has(registro.entidad_id)) {
        const solicitud = this.aSolicitud(registro.datos_despues);
        const decision = mapaDecisiones.get(registro.entidad_id) ?? null;

        // La decisión viaja junto a la solicitud para quien deba saber si la ficha fue observada.
        const solicitudConDecision: SolicitudMatricula & { decision: DecisionSolicitud | null } = {
          ...solicitud,
          decision,
        };
        resultado.set(registro.entidad_id, solicitudConDecision);
      }
    }

    return resultado;
  }

  async obtenerUltimaDecision(matriculaId: string): Promise<DecisionSolicitud | null> {
    const registro = await this.prisma.log_auditoria.findFirst({
      where: {
        accion: { in: [ACCION_SOLICITUD_APROBADA, ACCION_SOLICITUD_OBSERVADA] },
        entidad_id: matriculaId,
      },
      orderBy: { fecha_hora: 'desc' },
      select: { datos_despues: true },
    });
    return registro ? this.aDecision(registro.datos_despues) : null;
  }

  async obtenerUltimosDatosAprobados(
    matriculaIdsDelEstudiante: string[],
  ): Promise<DecisionSolicitud | null> {
    if (matriculaIdsDelEstudiante.length === 0) {
      return null;
    }
    const registro = await this.prisma.log_auditoria.findFirst({
      where: { accion: ACCION_SOLICITUD_APROBADA, entidad_id: { in: matriculaIdsDelEstudiante } },
      orderBy: { fecha_hora: 'desc' },
      select: { datos_despues: true },
    });
    return registro ? this.aDecision(registro.datos_despues) : null;
  }

  private aSolicitud(json: Prisma.JsonValue): SolicitudMatricula {
    const solicitud = json as unknown as SolicitudMatricula;
    return { ...solicitud, fechaEnvio: new Date(solicitud.fechaEnvio) };
  }

  private aDecision(json: Prisma.JsonValue): DecisionSolicitud {
    const decision = json as unknown as DecisionSolicitud;
    return { ...decision, fecha: new Date(decision.fecha) };
  }
}
