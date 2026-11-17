import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { fechaEnLima } from '../../../../common/fechas/fecha-en-lima.js';
import { AuditoriaService } from '../../../auditoria/aplicacion/auditoria.service.js';
import { ResultadoAuditoria } from '../../../auditoria/dominio/registro-auditoria.types.js';
import { RepositorioSeccionTutor } from '../../compartido/dominio/puertos/repositorio-seccion-tutor.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import type { IncidenciaJustificable, MotivoJustificacion } from '../dominio/justificaciones.types.js';

interface FilaIncidencia {
  registro_asistencia_id: string;
  fecha: string;
  estado: 'TARDANZA' | 'AUSENTE';
  matricula_id: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  dni: string;
  justificacion_id: string | null;
  motivo: MotivoJustificacion | null;
  fecha_justificacion: string | null;
  fecha_modificacion: string | null;
  justificada_por: string | null;
}

@Injectable()
export class JustificacionesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly seccionTutor: RepositorioSeccionTutor,
    private readonly auditoria: AuditoriaService,
  ) {}

  async listar(cuentaId: string): Promise<IncidenciaJustificable[]> {
    const seccion = await this.seccionTutor.buscarSeccionDelTutor(cuentaId);
    if (!seccion) {
      throw new ForbiddenException('No tiene una sección asignada como tutor.');
    }
    const filas = await this.prisma.$queryRaw<FilaIncidencia[]>`
      SELECT r.id AS registro_asistencia_id, to_char(r.fecha, 'YYYY-MM-DD') AS fecha,
        r.estado::text AS estado, m.id AS matricula_id, p.nombres, p.apellido_paterno,
        p.apellido_materno, p.dni, j.id AS justificacion_id, j.motivo::text AS motivo,
        to_char(j.fecha, 'YYYY-MM-DD') AS fecha_justificacion,
        to_char(j.fecha_modificacion AT TIME ZONE 'America/Lima', 'YYYY-MM-DD HH24:MI') AS fecha_modificacion,
        CASE WHEN j.id IS NULL THEN NULL
          ELSE concat_ws(' ', pj.nombres, pj.apellido_paterno, pj.apellido_materno)
        END AS justificada_por
      FROM registro_asistencia r
      JOIN matricula m ON m.id = r.matricula_id
      JOIN estudiante e ON e.id = m.estudiante_id
      JOIN persona p ON p.id = e.persona_id
      LEFT JOIN justificacion j ON j.registro_asistencia_id = r.id
      LEFT JOIN docente dj ON dj.id = j.justificada_por_id
      LEFT JOIN persona pj ON pj.id = dj.persona_id
      WHERE m.seccion_grado_anio_id = ${seccion.id}::uuid
        AND m.estado = 'CONFIRMADA' AND e.fecha_eliminacion IS NULL
        AND r.estado IN ('AUSENTE', 'TARDANZA')
      ORDER BY r.fecha DESC, p.apellido_paterno, p.apellido_materno, p.nombres`;
    return filas.map((fila) => this.aIncidencia(fila));
  }

  async crear(
    cuentaId: string,
    registroId: string,
    motivo: MotivoJustificacion,
  ): Promise<IncidenciaJustificable> {
    const seccion = await this.seccionTutor.buscarSeccionDelTutor(cuentaId);
    if (!seccion) {
      throw new ForbiddenException('No tiene una sección asignada como tutor.');
    }
    const docente = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT d.id FROM docente d JOIN cuenta_usuario c ON c.persona_id = d.persona_id
      WHERE c.id = ${cuentaId}::uuid AND d.activo = true`;
    if (!docente[0]) {
      throw new NotFoundException('No se encontró el perfil docente del tutor.');
    }
    const incidencias = await this.leerRegistro(seccion.id, registroId);
    if (!incidencias) {
      throw new NotFoundException('La incidencia no pertenece a su sección.');
    }
    if (incidencias.justificacion) {
      throw new ConflictException('La incidencia ya tiene una justificación.');
    }
    const creada = await this.prisma.justificacion.create({
      data: {
        registro_asistencia_id: registroId,
        justificada_por_id: docente[0].id,
        motivo,
        fecha: new Date(`${fechaEnLima(new Date())}T00:00:00.000Z`),
      },
    }).catch((error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('La incidencia ya tiene una justificación.');
      }
      throw error;
    });
    await this.auditoria.registrar({
      cuentaUsuarioId: cuentaId,
      ip: null,
      accion: 'JUSTIFICAR_ASISTENCIA',
      entidadAfectada: 'justificacion',
      entidadId: creada.id,
      datosDespues: { registroAsistenciaId: registroId, motivo },
      resultado: ResultadoAuditoria.EXITO,
    });
    const incidencia = await this.leerRegistro(seccion.id, registroId);
    if (!incidencia) {
      throw new NotFoundException('La incidencia ya no está disponible.');
    }
    return incidencia;
  }

  async editar(
    cuentaId: string,
    justificacionId: string,
    motivo: MotivoJustificacion,
  ): Promise<IncidenciaJustificable> {
    const seccion = await this.seccionTutor.buscarSeccionDelTutor(cuentaId);
    if (!seccion) {
      throw new ForbiddenException('No tiene una sección asignada como tutor.');
    }
    const anterior = await this.prisma.justificacion.findFirst({
      where: {
        id: justificacionId,
        registro_asistencia: { matricula: { seccion_grado_anio_id: seccion.id } },
      },
      select: { motivo: true, registro_asistencia_id: true },
    });
    if (!anterior) {
      throw new NotFoundException('La justificación no pertenece a su sección.');
    }
    const docente = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT d.id FROM docente d JOIN cuenta_usuario c ON c.persona_id = d.persona_id
      WHERE c.id = ${cuentaId}::uuid AND d.activo = true`;
    if (!docente[0]) {
      throw new NotFoundException('No se encontró el perfil docente del tutor.');
    }
    await this.prisma.justificacion.update({
      where: { id: justificacionId },
      data: { motivo, justificada_por_id: docente[0].id, fecha_modificacion: new Date() },
    });
    await this.auditoria.registrar({
      cuentaUsuarioId: cuentaId,
      ip: null,
      accion: 'MODIFICAR_JUSTIFICACION_ASISTENCIA',
      entidadAfectada: 'justificacion',
      entidadId: justificacionId,
      datosAntes: { registroAsistenciaId: anterior.registro_asistencia_id, motivo: anterior.motivo },
      datosDespues: { registroAsistenciaId: anterior.registro_asistencia_id, motivo }, resultado: ResultadoAuditoria.EXITO,
    });
    const incidencia = await this.leerRegistro(seccion.id, anterior.registro_asistencia_id);
    if (!incidencia) {
      throw new NotFoundException('La incidencia ya no está disponible.');
    }
    return incidencia;
  }

  private async leerRegistro(seccionId: string, registroId: string): Promise<IncidenciaJustificable | null> {
    const filas = await this.prisma.$queryRaw<FilaIncidencia[]>`
      SELECT r.id AS registro_asistencia_id, to_char(r.fecha, 'YYYY-MM-DD') AS fecha,
        r.estado::text AS estado, m.id AS matricula_id, p.nombres, p.apellido_paterno,
        p.apellido_materno, p.dni, j.id AS justificacion_id, j.motivo::text AS motivo,
        to_char(j.fecha, 'YYYY-MM-DD') AS fecha_justificacion,
        to_char(j.fecha_modificacion AT TIME ZONE 'America/Lima', 'YYYY-MM-DD HH24:MI') AS fecha_modificacion,
        CASE WHEN j.id IS NULL THEN NULL
          ELSE concat_ws(' ', pj.nombres, pj.apellido_paterno, pj.apellido_materno)
        END AS justificada_por
      FROM registro_asistencia r JOIN matricula m ON m.id = r.matricula_id
      JOIN estudiante e ON e.id = m.estudiante_id JOIN persona p ON p.id = e.persona_id
      LEFT JOIN justificacion j ON j.registro_asistencia_id = r.id
      LEFT JOIN docente dj ON dj.id = j.justificada_por_id
      LEFT JOIN persona pj ON pj.id = dj.persona_id
      WHERE r.id = ${registroId}::uuid AND m.seccion_grado_anio_id = ${seccionId}::uuid
        AND m.estado = 'CONFIRMADA' AND e.fecha_eliminacion IS NULL AND r.estado IN ('AUSENTE', 'TARDANZA')`;
    return filas[0] ? this.aIncidencia(filas[0]) : null;
  }

  private aIncidencia(fila: FilaIncidencia): IncidenciaJustificable {
    if (!fila.fecha || !fila.estado) {
      throw new BadRequestException('Registro de asistencia inválido.');
    }
    return {
      registroAsistenciaId: fila.registro_asistencia_id,
      fecha: fila.fecha,
      estado: fila.estado,
      matriculaId: fila.matricula_id,
      nombres: fila.nombres,
      apellidoPaterno: fila.apellido_paterno,
      apellidoMaterno: fila.apellido_materno, dni: fila.dni,
      justificacion: fila.justificacion_id && fila.motivo ? {
        id: fila.justificacion_id,
        motivo: fila.motivo,
        fecha: fila.fecha_justificacion ?? fila.fecha,
        justificadaPor: fila.justificada_por ?? '',
        fechaModificacion: fila.fecha_modificacion ?? '',
      } : null,
    };
  }
}
