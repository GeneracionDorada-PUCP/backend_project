import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import {
  CompetenciasExigiblesRespuesta,
  DatosRegistroCompetenciaExigible,
} from '../dominio/competencias-exigibles.types.js';

@Injectable()
export class CompetenciasExigiblesService {
  constructor(private readonly prisma: PrismaService) {}

  async consultar(asignacionCursoId: string): Promise<CompetenciasExigiblesRespuesta> {
    const asignacion = await this.prisma.asignacion_curso.findUnique({
      where: { id: asignacionCursoId },
      select: {
        horario: {
          select: {
            seccion_grado_anio: {
              select: { anio_escolar_id: true, grado_id: true },
            },
          },
        },
        docente_componente: {
          select: {
            componente_curricular: {
              select: { id: true, area_curricular_id: true },
            },
          },
        },
      },
    });
    if (!asignacion) {
      throw new NotFoundException('Asignación de curso no encontrada');
    }

    const seccion = asignacion.horario.seccion_grado_anio;
    const componente = asignacion.docente_componente.componente_curricular;
    if (!componente.area_curricular_id) {
      return {
        asignacionCursoId,
        anioEscolarId: seccion.anio_escolar_id,
        gradoId: seccion.grado_id,
        componenteCurricularId: componente.id,
        areaCurricularId: null,
        esEvaluable: false,
        estadoConfiguracion: 'NO_EVALUABLE',
        competencias: [],
        observaciones: ['El componente no tiene área curricular asociada'],
      };
    }

    const oferta = await this.prisma.componente_grado.findUnique({
      where: {
        componente_curricular_id_grado_id: {
          componente_curricular_id: componente.id,
          grado_id: seccion.grado_id,
        },
      },
      select: {
        grado: { select: { nombre: true } },
        componente_grado_competencia: {
          where: { competencia: { fecha_eliminacion: null } },
          orderBy: { competencia: { nombre: 'asc' } },
          select: {
            ciclo_aplicable: true,
            competencia: {
              select: {
                id: true,
                nombre: true,
                descripcion: true,
                ciclo: true,
                area_curricular_id: true,
              },
            },
          },
        },
      },
    });

    if (!oferta) {
      return this.respuestaBase(
        asignacionCursoId,
        seccion.anio_escolar_id,
        seccion.grado_id,
        componente.id,
        componente.area_curricular_id,
        'INCOMPLETA',
        [],
        ['El componente no está ofertado para el grado de la asignación'],
      );
    }

    const observaciones: string[] = [];
    const validas = oferta.componente_grado_competencia.filter((fila) => {
      if (fila.competencia.area_curricular_id !== componente.area_curricular_id) {
        observaciones.push(
          `La competencia ${fila.competencia.id} pertenece a otra área curricular`,
        );
        return false;
      }
      const compCiclo = fila.competencia.ciclo.trim().toUpperCase();
      const cicloAplicable = fila.ciclo_aplicable.trim().toUpperCase();
      const coincide =
        compCiclo === 'TODOS' ||
        compCiclo === 'TODOS LOS GRADOS' ||
        compCiclo === cicloAplicable ||
        (oferta.grado && compCiclo === oferta.grado.nombre.trim().toUpperCase());
      if (!coincide) {
        observaciones.push(
          `La competencia ${fila.competencia.id} no corresponde al ciclo aplicable`,
        );
        return false;
      }
      return true;
    });

    if (!validas.length) {
      return this.respuestaBase(
        asignacionCursoId,
        seccion.anio_escolar_id,
        seccion.grado_id,
        componente.id,
        componente.area_curricular_id,
        'INCOMPLETA',
        [],
        observaciones.length
          ? observaciones
          : ['El componente evaluable no tiene competencias configuradas'],
      );
    }

    return {
      ...this.respuestaBase(
        asignacionCursoId,
        seccion.anio_escolar_id,
        seccion.grado_id,
        componente.id,
        componente.area_curricular_id,
        'CONFIGURADA',
        [],
        observaciones,
      ),
      competencias: validas.map((fila) => ({
        id: fila.competencia.id,
        nombre: fila.competencia.nombre,
        descripcion: fila.competencia.descripcion,
        ciclo: fila.competencia.ciclo,
        cicloAplicable: fila.ciclo_aplicable,
        areaCurricularId: fila.competencia.area_curricular_id,
      })),
    };
  }

  async asociar(datos: DatosRegistroCompetenciaExigible) {
    const [oferta, competencia] = await Promise.all([
      this.prisma.componente_grado.findUnique({
        where: {
          componente_curricular_id_grado_id: {
            componente_curricular_id: datos.componenteCurricularId,
            grado_id: datos.gradoId,
          },
        },
        include: { componente_curricular: true, grado: true },
      }),
      this.prisma.competencia.findFirst({
        where: { id: datos.competenciaId, fecha_eliminacion: null },
      }),
    ]);
    if (!oferta) {
      throw new NotFoundException('El componente no está ofertado para el grado indicado');
    }
    if (!competencia) {
      throw new NotFoundException('Competencia no encontrada o eliminada');
    }
    if (!oferta.componente_curricular.area_curricular_id) {
      throw new ConflictException(
        'Un componente sin área curricular no puede configurarse como evaluable',
      );
    }
    if (competencia.area_curricular_id !== oferta.componente_curricular.area_curricular_id) {
      throw new BadRequestException(
        'La competencia no pertenece al área curricular del componente',
      );
    }
    const cicloAplicable = datos.cicloAplicable.trim().toUpperCase();
    const compCiclo = competencia.ciclo.trim().toUpperCase();
    const coincide =
      compCiclo === 'TODOS' ||
      compCiclo === 'TODOS LOS GRADOS' ||
      compCiclo === cicloAplicable ||
      (oferta.grado && compCiclo === oferta.grado.nombre.trim().toUpperCase());
    if (!cicloAplicable || !coincide) {
      throw new BadRequestException(
        'El ciclo aplicable debe coincidir con el ciclo de la competencia',
      );
    }

    try {
      return await this.prisma.componente_grado_competencia.create({
        data: {
          componente_curricular_id: datos.componenteCurricularId,
          grado_id: datos.gradoId,
          competencia_id: datos.competenciaId,
          ciclo_aplicable: cicloAplicable,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('La competencia ya está asociada a este componente y grado');
      }
      throw error;
    }
  }

  private respuestaBase(
    asignacionCursoId: string,
    anioEscolarId: string,
    gradoId: string,
    componenteCurricularId: string,
    areaCurricularId: string,
    estadoConfiguracion: CompetenciasExigiblesRespuesta['estadoConfiguracion'],
    competencias: CompetenciasExigiblesRespuesta['competencias'],
    observaciones: string[],
  ): CompetenciasExigiblesRespuesta {
    return {
      asignacionCursoId,
      anioEscolarId,
      gradoId,
      componenteCurricularId,
      areaCurricularId,
      esEvaluable: estadoConfiguracion !== 'NO_EVALUABLE',
      estadoConfiguracion,
      competencias,
      observaciones,
    };
  }
}
