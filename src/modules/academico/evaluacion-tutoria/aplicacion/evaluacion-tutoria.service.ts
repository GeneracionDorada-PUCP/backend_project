import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { estado_matricula, estado_periodo } from '@prisma/client';
import { Rol } from '../../../../common/constants/roles.constants.js';
import type { UsuarioAutenticado } from '../../../../common/types/usuario-autenticado.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import type { GuardarEvaluacionTutoriaDto } from '../api/dto/guardar-evaluacion-tutoria.dto.js';

export interface EstudianteTutoriaRespuesta {
  matriculaId: string;
  estudianteId: string;
  codigo: string;
  dni: string | null;
  nombre: string;
  conducta: string | null;
  apreciacion: string | null;
  estado: 'CALIFICADO' | 'PENDIENTE';
}

export interface PeriodoTutoriaRespuesta {
  id: string;
  orden: number;
  estado: estado_periodo;
  abierto: boolean;
}

export interface DetalleSeccionTutoriaRespuesta {
  periodo: PeriodoTutoriaRespuesta;
  periodosDisponibles: PeriodoTutoriaRespuesta[];
  seccion: {
    id: string;
    nombre: string;
    grado: string;
    tutor: string | null;
  };
  puedeEditar: boolean;
  estudiantes: EstudianteTutoriaRespuesta[];
}

@Injectable()
export class EvaluacionTutoriaService {
  constructor(private readonly prisma: PrismaService) {}

  private async resolverDocenteId(usuarioId: string): Promise<string | null> {
    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { id: usuarioId },
      select: { persona: { select: { docente: { select: { id: true } } } } },
    });
    return cuenta?.persona?.docente?.id ?? null;
  }

  private validarPermisoTutor(
    usuario: UsuarioAutenticado,
    tutorDocenteId: string | null,
    docenteUsuarioId: string | null,
  ): void {
    const rolesUpper = (usuario.roles ?? []).map((r) => r.trim().toUpperCase());
    const esAdminODirector =
      rolesUpper.includes('DIRECTOR') || rolesUpper.includes('ADMINISTRADOR');
    if (esAdminODirector) {
      return;
    }

    if (!rolesUpper.includes('TUTOR')) {
      throw new ForbiddenException('Solo los tutores asignados o directores pueden gestionar la conducta.');
    }

    if (!tutorDocenteId || tutorDocenteId !== docenteUsuarioId) {
      throw new ForbiddenException('No eres el docente tutor asignado a esta sección.');
    }
  }

  async consultar(
    usuario: UsuarioAutenticado,
    seccionId: string,
    periodoId?: string,
  ): Promise<DetalleSeccionTutoriaRespuesta> {
    const seccion = await this.prisma.seccion_grado_anio.findUnique({
      where: { id: seccionId },
      include: {
        grado: { select: { nombre: true } },
        docente: { select: { persona: { select: { nombres: true, apellido_paterno: true, apellido_materno: true } } } },
        anio_escolar: {
          include: {
            periodo_academico: {
              orderBy: { orden: 'asc' },
            },
          },
        },
      },
    });

    if (!seccion) {
      throw new NotFoundException('Sección no encontrada.');
    }

    const docenteUsuarioId = await this.resolverDocenteId(usuario.id);
    this.validarPermisoTutor(usuario, seccion.tutor_docente_id, docenteUsuarioId);

    const periodos = seccion.anio_escolar.periodo_academico;
    if (!periodos.length) {
      throw new NotFoundException('No hay periodos académicos configurados para el año escolar.');
    }

    const periodoActual = periodoId
      ? periodos.find((p) => p.id === periodoId)
      : (periodos.find((p) => p.estado === estado_periodo.ABIERTO) ?? periodos[0]);

    if (!periodoActual) {
      throw new NotFoundException('El periodo académico especificado no existe en este año escolar.');
    }

    const rolesUpper = (usuario.roles ?? []).map((r) => r.trim().toUpperCase());
    const puedeEditar =
      periodoActual.estado === estado_periodo.ABIERTO &&
      (rolesUpper.includes('DIRECTOR') ||
        rolesUpper.includes('ADMINISTRADOR') ||
        seccion.tutor_docente_id === docenteUsuarioId);

    const matriculas = await this.prisma.matricula.findMany({
      where: {
        seccion_grado_anio_id: seccionId,
        estado: estado_matricula.CONFIRMADA,
      },
      include: {
        estudiante: {
          include: {
            persona: true,
          },
        },
        evaluacion_tutoria: {
          where: {
            periodo_academico_id: periodoActual.id,
          },
        },
      },
      orderBy: [
        { estudiante: { persona: { apellido_paterno: 'asc' } } },
        { estudiante: { persona: { apellido_materno: 'asc' } } },
        { estudiante: { persona: { nombres: 'asc' } } },
      ],
    });

    const estudiantes: EstudianteTutoriaRespuesta[] = matriculas.map((mat) => {
      const evalItem = mat.evaluacion_tutoria[0];
      const persona = mat.estudiante.persona;
      const apellidos = [persona.apellido_paterno, persona.apellido_materno].filter(Boolean).join(' ');
      const nombre = `${apellidos}, ${persona.nombres}`;
      const conducta = evalItem?.conducta ?? null;
      const apreciacion = evalItem?.apreciacion ?? null;
      const calificado = Boolean(conducta || apreciacion);

      return {
        matriculaId: mat.id,
        estudianteId: mat.estudiante_id,
        codigo: mat.estudiante.codigo_estudiante,
        dni: persona.dni,
        nombre,
        conducta,
        apreciacion,
        estado: calificado ? 'CALIFICADO' : 'PENDIENTE',
      };
    });

    const tutorPersona = seccion.docente?.persona;
    const tutorNombre = tutorPersona
      ? `${[tutorPersona.apellido_paterno, tutorPersona.apellido_materno].filter(Boolean).join(' ')}, ${tutorPersona.nombres}`
      : null;

    return {
      periodo: {
        id: periodoActual.id,
        orden: periodoActual.orden,
        estado: periodoActual.estado,
        abierto: periodoActual.estado === estado_periodo.ABIERTO,
      },
      periodosDisponibles: periodos.map((p) => ({
        id: p.id,
        orden: p.orden,
        estado: p.estado,
        abierto: p.estado === estado_periodo.ABIERTO,
      })),
      seccion: {
        id: seccion.id,
        nombre: seccion.nombre,
        grado: seccion.grado.nombre,
        tutor: tutorNombre,
      },
      puedeEditar,
      estudiantes,
    };
  }

  async guardar(
    usuario: UsuarioAutenticado,
    seccionId: string,
    periodoId: string,
    dto: GuardarEvaluacionTutoriaDto,
  ): Promise<{ mensaje: string; totalGuardados: number }> {
    const seccion = await this.prisma.seccion_grado_anio.findUnique({
      where: { id: seccionId },
      select: { id: true, tutor_docente_id: true },
    });

    if (!seccion) {
      throw new NotFoundException('Sección no encontrada.');
    }

    const docenteUsuarioId = await this.resolverDocenteId(usuario.id);
    this.validarPermisoTutor(usuario, seccion.tutor_docente_id, docenteUsuarioId);

    const periodo = await this.prisma.periodo_academico.findUnique({
      where: { id: periodoId },
    });

    if (!periodo) {
      throw new NotFoundException('Periodo académico no encontrado.');
    }

    if (periodo.estado !== estado_periodo.ABIERTO) {
      throw new ForbiddenException(
        'El periodo académico se encuentra cerrado. Solo se puede registrar o modificar conducta en periodos abiertos.',
      );
    }

    const tutorDocenteId = seccion.tutor_docente_id ?? docenteUsuarioId;
    if (!tutorDocenteId) {
      throw new ForbiddenException('La sección no tiene un docente tutor asignado para registrar la evaluación.');
    }

    let guardados = 0;
    for (const item of dto.evaluaciones) {
      const conductaLimpie = item.conducta?.trim() ? item.conducta.trim().toUpperCase() : null;
      const apreciacionLimpie = item.apreciacion?.trim() ? item.apreciacion.trim() : null;

      if (!conductaLimpie && !apreciacionLimpie) {
        await this.prisma.evaluacion_tutoria.deleteMany({
          where: {
            matricula_id: item.matriculaId,
            periodo_academico_id: periodoId,
          },
        });
      } else {
        await this.prisma.evaluacion_tutoria.upsert({
          where: {
            matricula_id_periodo_academico_id: {
              matricula_id: item.matriculaId,
              periodo_academico_id: periodoId,
            },
          },
          create: {
            matricula_id: item.matriculaId,
            periodo_academico_id: periodoId,
            docente_tutor_id: tutorDocenteId,
            conducta: conductaLimpie,
            apreciacion: apreciacionLimpie,
          },
          update: {
            docente_tutor_id: tutorDocenteId,
            conducta: conductaLimpie,
            apreciacion: apreciacionLimpie,
            fecha_modificacion: new Date(),
          },
        });
        guardados++;
      }
    }

    return {
      mensaje: 'Evaluaciones de tutoría guardadas exitosamente.',
      totalGuardados: guardados,
    };
  }
}

