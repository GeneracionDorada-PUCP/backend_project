import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { parentesco, Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';

/**
 * @description Estudiante vinculado al apoderado de la cuenta
 */
export interface VinculoRepresentado {
  estudianteId: string;
  codigoEstudiante: string;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  dni: string;
  parentesco: parentesco;
}

/**
 * @description Reglas de acceso del portal del apoderado: resuelve el apoderado de la cuenta y
 * garantiza que solo vea a los estudiantes vinculados a él (TR-H10 criterio 3). Las reutilizan
 * la matrícula (AD-H05) y el módulo Financiero (AD-H06).
 */
@Injectable()
export class PortalApoderadoService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Obtiene el apoderado asociado a la cuenta de usuario
   *
   * @param cuentaUsuarioId id de la cuenta
   * @returns id del apoderado
   */
  async obtenerApoderadoId(cuentaUsuarioId: string): Promise<string> {
    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { id: cuentaUsuarioId },
      select: {
        persona: {
          select: { apoderado: { where: { fecha_eliminacion: null }, select: { id: true } } },
        },
      },
    });
    const apoderado = cuenta?.persona.apoderado[0];
    if (!apoderado) {
      throw new ForbiddenException('La cuenta no está asociada a un apoderado');
    }
    return apoderado.id;
  }

  /**
   * Estudiantes vinculados al apoderado de la cuenta, ordenados por apellidos
   *
   * @param cuentaUsuarioId id de la cuenta del apoderado
   */
  async listarRepresentados(cuentaUsuarioId: string): Promise<VinculoRepresentado[]> {
    const apoderadoId = await this.obtenerApoderadoId(cuentaUsuarioId);
    const vinculos = await this.prisma.estudiante_apoderado.findMany({
      where: { apoderado_id: apoderadoId, estudiante: { fecha_eliminacion: null } },
      include: {
        estudiante: {
          select: {
            id: true,
            codigo_estudiante: true,
            persona: {
              select: { nombres: true, apellido_paterno: true, apellido_materno: true, dni: true },
            },
          },
        },
      },
    });
    return vinculos
      .map((v) => ({
        estudianteId: v.estudiante.id,
        codigoEstudiante: v.estudiante.codigo_estudiante,
        nombres: v.estudiante.persona.nombres,
        apellidoPaterno: v.estudiante.persona.apellido_paterno,
        apellidoMaterno: v.estudiante.persona.apellido_materno,
        dni: v.estudiante.persona.dni,
        parentesco: v.parentesco,
      }))
      .sort(
        (a, b) =>
          a.apellidoPaterno.localeCompare(b.apellidoPaterno, 'es') ||
          a.nombres.localeCompare(b.nombres, 'es'),
      );
  }

  /**
   * Devuelve el vínculo con el estudiante solo si pertenece al apoderado de la cuenta. Responde
   * 404 en ambos casos para no revelar estudiantes de otras familias.
   *
   * @param cuentaUsuarioId id de la cuenta del apoderado
   * @param estudianteId id del estudiante
   */
  async obtenerRepresentado(
    cuentaUsuarioId: string,
    estudianteId: string,
  ): Promise<VinculoRepresentado> {
    const representado = (await this.listarRepresentados(cuentaUsuarioId)).find(
      (r) => r.estudianteId === estudianteId,
    );
    if (!representado) {
      throw new NotFoundException('Estudiante no encontrado');
    }
    return representado;
  }

  /**
   * Devuelve la matrícula solo si el estudiante está vinculado al apoderado de la cuenta.
   * Responde 404 en ambos casos para no revelar matrículas de otras familias.
   *
   * @param cuentaUsuarioId id de la cuenta del apoderado
   * @param matriculaId id de la matrícula
   */
  async obtenerMatriculaDelApoderado(
    cuentaUsuarioId: string,
    matriculaId: string,
  ): Promise<Prisma.matriculaGetPayload<{ include: { anio_escolar: true } }>> {
    const apoderadoId = await this.obtenerApoderadoId(cuentaUsuarioId);
    const matricula = await this.prisma.matricula.findFirst({
      where: {
        id: matriculaId,
        estudiante: {
          fecha_eliminacion: null,
          estudiante_apoderado: { some: { apoderado_id: apoderadoId } },
        },
      },
      include: { anio_escolar: true },
    });
    if (!matricula) {
      throw new NotFoundException('Matrícula no encontrada');
    }
    return matricula;
  }
}
