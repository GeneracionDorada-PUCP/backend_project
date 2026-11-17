import { Injectable } from '@nestjs/common';
import { estado_anio_escolar } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import {
  determinarEstadoProceso,
  EstadoProcesoMatricula,
} from '../../matriculas/dominio/estado-proceso.js';
import { resumirCuentaHijo } from '../dominio/resumen-apoderado.js';
import { ResumenApoderadoEntity, ResumenHijoEntity } from '../dominio/resumen-apoderado.entity.js';
import { EstadoCuentaService } from './estado-cuenta.service.js';
import { PortalApoderadoService, VinculoRepresentado } from './portal-apoderado.service.js';

/**
 * @author Equipo Administración
 * @date 2026-11-16
 * @description Panel principal del apoderado (AD-H07): tras la matrícula muestra un resumen
 * consolidado de cada hijo vinculado a la cuenta, ligado automáticamente al periodo lectivo
 * activo (grado, sección, tutor, estado de matrícula y pagos pendientes o vencidos).
 */
@Injectable()
export class ResumenApoderadoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly portal: PortalApoderadoService,
    private readonly estadoCuenta: EstadoCuentaService,
  ) {}

  /**
   * Resumen de todos los hijos del apoderado en el periodo activo
   *
   * @param cuentaUsuarioId cuenta del apoderado
   */
  async obtener(cuentaUsuarioId: string): Promise<ResumenApoderadoEntity> {
    const [representados, activo, siguiente] = await Promise.all([
      this.portal.listarRepresentados(cuentaUsuarioId),
      this.prisma.anio_escolar.findFirst({
        where: { activo: estado_anio_escolar.ACTIVO },
        orderBy: { anio: 'desc' },
        select: { id: true, anio: true },
      }),
      this.prisma.anio_escolar.findFirst({
        where: { activo: estado_anio_escolar.POR_ABRIR },
        orderBy: { anio: 'asc' },
        select: { id: true, anio: true },
      }),
    ]);

    const hijos: ResumenHijoEntity[] = [];
    for (const representado of representados) {
      hijos.push(
        await this.resumirHijo(cuentaUsuarioId, representado, activo?.id, siguiente ?? null),
      );
    }
    return { anioActivo: activo?.anio ?? null, hijos };
  }

  private async resumirHijo(
    cuentaUsuarioId: string,
    representado: VinculoRepresentado,
    anioActivoId: string | undefined,
    siguiente: { id: string; anio: number } | null,
  ): Promise<ResumenHijoEntity> {
    const cuenta = await this.estadoCuenta.obtenerEstadoCuenta(
      cuentaUsuarioId,
      representado.estudianteId,
      anioActivoId,
    );
    const resumen = resumirCuentaHijo([
      ...cuenta.matricula,
      ...cuenta.pensiones,
      ...cuenta.actividades,
    ]);

    return {
      estudianteId: representado.estudianteId,
      codigoEstudiante: representado.codigoEstudiante,
      nombres: representado.nombres,
      apellidoPaterno: representado.apellidoPaterno,
      apellidoMaterno: representado.apellidoMaterno,
      anio: cuenta.anio,
      anioEscolarId: cuenta.anioEscolarId,
      grado: cuenta.grado,
      seccion: cuenta.seccion,
      tutor: cuenta.matriculaId ? await this.buscarTutor(cuenta.matriculaId) : null,
      estadoMatricula: cuenta.estadoMatricula,
      anioSiguiente: siguiente?.anio ?? null,
      estadoMatriculaSiguiente: siguiente
        ? await this.estadoMatriculaEn(representado.estudianteId, siguiente.id)
        : null,
      ...resumen,
    };
  }

  private async buscarTutor(matriculaId: string): Promise<string | null> {
    const matricula = await this.prisma.matricula.findUnique({
      where: { id: matriculaId },
      select: {
        seccion_grado_anio: {
          select: {
            docente: {
              select: {
                persona: {
                  select: { nombres: true, apellido_paterno: true, apellido_materno: true },
                },
              },
            },
          },
        },
      },
    });
    const persona = matricula?.seccion_grado_anio?.docente?.persona;
    return persona
      ? [persona.nombres, persona.apellido_paterno, persona.apellido_materno]
          .filter(Boolean)
          .join(' ')
      : null;
  }

  private async estadoMatriculaEn(
    estudianteId: string,
    anioEscolarId: string,
  ): Promise<EstadoProcesoMatricula> {
    const matricula = await this.prisma.matricula.findUnique({
      where: {
        estudiante_id_anio_escolar_id: {
          estudiante_id: estudianteId,
          anio_escolar_id: anioEscolarId,
        },
      },
      select: {
        estado: true,
        fecha_conformidad: true,
        _count: { select: { obligacion_pago: true } },
      },
    });
    return determinarEstadoProceso(
      matricula
        ? {
            estado: matricula.estado,
            fechaConformidad: matricula.fecha_conformidad,
            cantidadObligaciones: matricula._count.obligacion_pago,
          }
        : null,
    );
  }
}
