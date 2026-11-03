import { Injectable, NotFoundException } from '@nestjs/common';
import { estado_entregable, estado_matricula } from '@prisma/client';
import { Rol } from '../../../../common/constants/roles.constants.js';
import type { UsuarioAutenticado } from '../../../../common/types/usuario-autenticado.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { consolidarLibreta } from '../dominio/reglas/consolidar-libreta.js';
import type { DatosLibretaNotas, OpcionAnioLibreta, OpcionCursoLibreta, OpcionEstudianteLibreta } from '../dominio/libreta-notas.types.js';

@Injectable()
export class LibretaNotasService {
  constructor(private readonly prisma: PrismaService) {}

  async listarAnios(usuario: UsuarioAutenticado): Promise<OpcionAnioLibreta[]> {
    const matriculas = await this.prisma.matricula.findMany({
      where: { estado: estado_matricula.CONFIRMADA, ...await this.filtroMatricula(usuario) },
      select: { anio_escolar: { select: { id: true, anio: true, activo: true } } },
      distinct: ['anio_escolar_id'],
      orderBy: { anio_escolar: { anio: 'desc' } },
    });
    return matriculas.map(({ anio_escolar }) => ({ id: anio_escolar.id, anio: anio_escolar.anio, estado: anio_escolar.activo }));
  }

  async listarCursos(anioEscolarId: string, usuario: UsuarioAutenticado): Promise<OpcionCursoLibreta[]> {
    const matriculas = await this.prisma.matricula.findMany({
      where: { anio_escolar_id: anioEscolarId, estado: estado_matricula.CONFIRMADA, ...await this.filtroMatricula(usuario) },
      include: {
        anio_escolar: { select: { id: true, anio: true } },
        seccion_grado_anio: {
          include: {
            grado: true,
            horario: { include: { asignacion_curso: { include: { docente_componente: { include: { componente_curricular: true, docente: { include: { persona: true } } } } } } } },
          },
        },
      },
    });
    const conteos = new Map<string, number>();
    for (const matricula of matriculas) {
      if (matricula.seccion_grado_anio_id) {
        conteos.set(matricula.seccion_grado_anio_id, (conteos.get(matricula.seccion_grado_anio_id) ?? 0) + 1);
      }
    }
    const cursos = new Map<string, OpcionCursoLibreta>();
    for (const matricula of matriculas) {
      const seccion = matricula.seccion_grado_anio;
      if (!seccion?.horario) {
        continue;
      }
      for (const asignacion of seccion.horario.asignacion_curso) {
        cursos.set(asignacion.id, {
          asignacionCursoId: asignacion.id,
          nombre: asignacion.docente_componente.componente_curricular.nombre,
          docente: `${asignacion.docente_componente.docente.persona.nombres} ${asignacion.docente_componente.docente.persona.apellido_paterno}`,
          seccionId: seccion.id,
          seccion: seccion.nombre,
          grado: seccion.grado.nombre,
          anioEscolarId: matricula.anio_escolar.id,
          anio: matricula.anio_escolar.anio,
          alumnos: conteos.get(seccion.id) ?? 0,
        });
      }
    }
    return [...cursos.values()].sort((a, b) => a.grado.localeCompare(b.grado) || a.seccion.localeCompare(b.seccion) || a.nombre.localeCompare(b.nombre));
  }

  async listarEstudiantes(anioEscolarId: string, usuario: UsuarioAutenticado, asignacionCursoId?: string): Promise<OpcionEstudianteLibreta[]> {
    let seccionId: string | undefined;
    if (asignacionCursoId) {
      const filtroAcceso = await this.filtroMatricula(usuario);
      const asignacion = await this.prisma.asignacion_curso.findFirst({
        where: {
          id: asignacionCursoId,
          horario: { seccion_grado_anio: { anio_escolar_id: anioEscolarId, matricula: { some: { estado: estado_matricula.CONFIRMADA, ...filtroAcceso } } } },
        },
        select: { horario: { select: { seccion_grado_anio_id: true } } },
      });
      if (!asignacion) {
        throw new NotFoundException('No se encontró un curso accesible para este usuario.');
      }
      seccionId = asignacion.horario.seccion_grado_anio_id;
    }
    const matriculas = await this.prisma.matricula.findMany({
      where: { anio_escolar_id: anioEscolarId, estado: estado_matricula.CONFIRMADA, ...(seccionId ? { seccion_grado_anio_id: seccionId } : {}), ...await this.filtroMatricula(usuario) },
      include: { estudiante: { include: { persona: true } }, anio_escolar: true, seccion_grado_anio: { include: { grado: true } } },
      orderBy: [{ seccion_grado_anio: { nombre: 'asc' } }, { estudiante: { persona: { apellido_paterno: 'asc' } } }],
    });
    return matriculas.map((m) => ({ matriculaId: m.id, estudianteId: m.estudiante_id, codigo: m.estudiante.codigo_estudiante,
      nombre: `${m.estudiante.persona.apellido_paterno} ${m.estudiante.persona.apellido_materno ?? ''}, ${m.estudiante.persona.nombres}`.trim(),
      seccion: m.seccion_grado_anio?.nombre ?? 'Sin sección', grado: m.seccion_grado_anio?.grado.nombre ?? '',
      anioEscolarId: m.anio_escolar_id, anio: m.anio_escolar.anio, correo: m.estudiante.persona.correo, dni: m.estudiante.persona.dni }));
  }

  async consultar(anioEscolarId: string, matriculaId: string, usuario: UsuarioAutenticado) {
    const matricula = await this.prisma.matricula.findFirst({
      where: { id: matriculaId, anio_escolar_id: anioEscolarId, estado: estado_matricula.CONFIRMADA, ...await this.filtroMatricula(usuario) },
      include: {
        estudiante: { include: { persona: true } },
        anio_escolar: {
          include: {
            periodo_academico: { orderBy: { orden: 'asc' } },
            configuracion_evaluacion: { include: { equivalencia_nivel_logro: { include: { nivel_logro: true } } } },
          },
        },
        seccion_grado_anio: {
          include: {
            grado: true,
            horario: {
              include: {
                asignacion_curso: {
                  include: {
                    docente_componente: {
                      include: { componente_curricular: true, docente: { include: { persona: true } } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!matricula) {
      throw new NotFoundException('No se encontró una matrícula accesible para este usuario.');
    }
    const asignaciones = matricula.seccion_grado_anio?.horario?.asignacion_curso ?? [];
    const entregables = await this.prisma.entregable.findMany({
      where: { asignacion_curso_id: { in: asignaciones.map((a) => a.id) }, periodo_academico: { anio_escolar_id: anioEscolarId }, estado: { in: [estado_entregable.HABILITADO, estado_entregable.CERRADO] }, fecha_eliminacion: null },
      include: { evidencia: { where: { matricula_id: matricula.id }, include: { nivel_logro: true } } }, orderBy: [{ periodo_academico: { orden: 'asc' } }, { fecha_creacion: 'asc' }],
    });
    const config = matricula.anio_escolar.configuracion_evaluacion;
    const datos: DatosLibretaNotas = {
      anioEscolar: { id: anioEscolarId, anio: matricula.anio_escolar.anio },
      matricula: { id: matricula.id, estudianteId: matricula.estudiante_id, codigo: matricula.estudiante.codigo_estudiante,
        nombre: `${matricula.estudiante.persona.apellido_paterno} ${matricula.estudiante.persona.apellido_materno ?? ''}, ${matricula.estudiante.persona.nombres}`.trim(),
        seccion: matricula.seccion_grado_anio?.nombre ?? 'Sin sección', grado: matricula.seccion_grado_anio?.grado.nombre ?? '',
        dni: matricula.estudiante.persona.dni, correo: matricula.estudiante.persona.correo },
      periodos: matricula.anio_escolar.periodo_academico.map((p) => ({ id: p.id, orden: p.orden, estado: p.estado })),
      tipoRegistro: config?.tipo_registro ?? null,
      equivalencias: config?.equivalencia_nivel_logro.map((e) => ({ nivel: e.nivel_logro.nombre, minimo: Number(e.valor_minimo), maximo: Number(e.valor_maximo) })) ?? [],
      cursos: asignaciones.map((a) => ({ asignacionCursoId: a.id,
        nombre: a.docente_componente.componente_curricular.nombre,
        docente: `${a.docente_componente.docente.persona.nombres} ${a.docente_componente.docente.persona.apellido_paterno}`,
        entregables: entregables.filter((e) => e.asignacion_curso_id === a.id).map((e) => ({ id: e.id, asignacionCursoId: e.asignacion_curso_id, periodoId: e.periodo_academico_id,
          titulo: e.titulo, descripcion: e.descripcion, padreId: e.entregable_padre_id, peso: Number(e.peso_componente), estado: e.estado,
          evidencia: e.evidencia[0] ? { estado: e.evidencia[0].estado, nota: e.evidencia[0].nota_original === null ? null : Number(e.evidencia[0].nota_original), nivel: e.evidencia[0].nivel_logro ? { nombre: e.evidencia[0].nivel_logro.nombre, valorOrdinal: e.evidencia[0].nivel_logro.valor_ordinal } : null } : null,
        })) })),
    };
    return { ...datos, cursos: consolidarLibreta(datos) };
  }

  private async filtroMatricula(usuario: UsuarioAutenticado) {
    if (usuario.roles.some((r) => [Rol.ADMINISTRADOR, Rol.DIRECTOR].includes(r as typeof Rol.ADMINISTRADOR))) {
      return {};
    }
    const cuenta = await this.prisma.cuenta_usuario.findUnique({ where: { id: usuario.id }, select: { persona_id: true } });
    if (!cuenta) {
      return { id: '__sin_acceso__' };
    }
    const or: Array<Record<string, unknown>> = [];
    if (usuario.roles.includes(Rol.APODERADO)) {
      const apoderado = await this.prisma.apoderado.findFirst({ where: { persona_id: cuenta.persona_id, fecha_eliminacion: null }, select: { estudiante_apoderado: { select: { estudiante_id: true } } } });
      const ids = apoderado?.estudiante_apoderado.map((x) => x.estudiante_id) ?? [];
      if (ids.length) {
        or.push({ estudiante_id: { in: ids } });
      }
    }
    if (usuario.roles.some((r) => r === Rol.DOCENTE || r === Rol.TUTOR)) {
      const docente = await this.prisma.docente.findUnique({ where: { persona_id: cuenta.persona_id }, select: { id: true } });
      if (docente) {
        if (usuario.roles.includes(Rol.TUTOR)) {
          const secciones = await this.prisma.seccion_grado_anio.findMany({ where: { tutor_docente_id: docente.id }, select: { id: true } });
          if (secciones.length) {
            or.push({ seccion_grado_anio_id: { in: secciones.map((s) => s.id) } });
          }
        }
        if (usuario.roles.includes(Rol.DOCENTE)) {
          const asignaciones = await this.prisma.asignacion_curso.findMany({ where: { docente_id: docente.id }, select: { horario: { select: { seccion_grado_anio_id: true } } } });
          const ids = [...new Set(asignaciones.map((a) => a.horario.seccion_grado_anio_id))];
          if (ids.length) {
            or.push({ seccion_grado_anio_id: { in: ids } });
          }
        }
      }
    }
    return or.length ? { OR: or } : { id: '__sin_acceso__' };
  }
}
