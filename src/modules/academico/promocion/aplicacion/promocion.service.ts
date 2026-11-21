import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma, tipo_resultado_promocion } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { MatriculaPromocionService } from './matricula-promocion.service.js';
import { ConsolidacionAnualService } from '../../consolidacion-anual/aplicacion/consolidacion-anual.service.js';
import {
  determinarPromocion,
  type AreaAnual,
  type DetallePromocion,
  type NivelPromocion,
  type SituacionPromocion,
} from '../dominio/determinar-promocion.js';

export interface SituacionAcademicaRespuesta {
  matriculaId: string;
  estudiante: { nombre: string; codigo: string; dni: string | null };
  grado: string;
  seccion: string;
  anio: number;
  situacion: SituacionPromocion;
  politica: { nombre: string; version: string; fuente: string | null };
  fechaCalculo: Date;
  detalle: DetallePromocion;
}

@Injectable()
export class PromocionService {
  private readonly logger = new Logger(PromocionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly matriculaPromocion: MatriculaPromocionService,
    private readonly consolidacionAnual: ConsolidacionAnualService,
  ) {}

  async calcular(matriculaId: string): Promise<SituacionAcademicaRespuesta> {
    const matricula = await this.obtenerMatricula(matriculaId);
    if (matricula.estado === 'RETIRADO' || matricula.estado === 'ANULADA') {
      throw new UnprocessableEntityException(
        `No se puede calcular la promoción de una matrícula con estado ${matricula.estado}`,
      );
    }

    const evaluacion = await this.evaluar(matricula);
    const guardado = await this.prisma.resultado_promocion.upsert({
      where: { matricula_id: matriculaId },
      create: {
        matricula_id: matriculaId,
        politica_promocion_id: matricula.anio_escolar.politica_promocion_id,
        resultado: evaluacion.situacion as tipo_resultado_promocion,
        detalle: evaluacion.detalle as unknown as Prisma.InputJsonValue,
      },
      update: {
        politica_promocion_id: matricula.anio_escolar.politica_promocion_id,
        resultado: evaluacion.situacion as tipo_resultado_promocion,
        detalle: evaluacion.detalle as unknown as Prisma.InputJsonValue,
        fecha_calculo: new Date(),
      },
    });

    await this.matriculaPromocion.dispararMatriculaSiguienteAnio(matriculaId).catch((err) => {
      this.logger.warn(`Error al disparar matrícula siguiente: ${err}`);
    });

    return this.respuesta(
      matricula,
      evaluacion.situacion,
      evaluacion.detalle,
      guardado.fecha_calculo,
    );
  }

  async consultar(matriculaId: string): Promise<SituacionAcademicaRespuesta> {
    const matricula = await this.obtenerMatricula(matriculaId);
    if (matricula.resultado_promocion) {
      return this.respuesta(
        matricula,
        matricula.resultado_promocion.resultado as SituacionPromocion,
        matricula.resultado_promocion.detalle as unknown as DetallePromocion,
        matricula.resultado_promocion.fecha_calculo,
      );
    }

    const evaluacion = await this.evaluar(matricula);
    return this.respuesta(matricula, evaluacion.situacion, evaluacion.detalle, new Date());
  }

  async listar(anioEscolarId: string, seccionGradoAnioId?: string, busqueda?: string) {
    const matriculas = await this.prisma.matricula.findMany({
      where: {
        anio_escolar_id: anioEscolarId,
        estado: 'CONFIRMADA',
        ...(seccionGradoAnioId ? { seccion_grado_anio_id: seccionGradoAnioId } : {}),
        ...(busqueda
          ? {
              estudiante: {
                OR: [
                  { codigo_estudiante: { contains: busqueda, mode: 'insensitive' } },
                  { persona: { nombres: { contains: busqueda, mode: 'insensitive' } } },
                  { persona: { apellido_paterno: { contains: busqueda, mode: 'insensitive' } } },
                ],
              },
            }
          : {}),
      },
      select: { id: true },
      orderBy: { estudiante: { persona: { apellido_paterno: 'asc' } } },
    });

    // La consulta es de solo lectura: no debe crear ni actualizar resultados de promoción.
    return Promise.all(matriculas.map(({ id }) => this.consultar(id)));
  }

  private async evaluar(matricula: Awaited<ReturnType<PromocionService['obtenerMatricula']>>) {
    const gradoNumero = Number.parseInt(matricula.seccion_grado_anio?.grado.nombre ?? '', 10);
    const esperadas = await this.prisma.componente_grado_competencia.findMany({
      where: {
        grado_id: matricula.seccion_grado_anio?.grado_id,
        competencia: { fecha_eliminacion: null },
        componente_grado: { componente_curricular: { area_curricular_id: { not: null } } },
      },
      select: {
        competencia: {
          select: {
            id: true,
            nombre: true,
            area_curricular: { select: { id: true, nombre: true } },
          },
        },
      },
    });
    const unicas = new Map(esperadas.map((fila) => [fila.competencia.id, fila.competencia]));
    const notas = new Map(
      matricula.nota_competencia_anual.map((nota) => [
        nota.competencia_id,
        nota.nivel_logro.nombre,
      ]),
    );
    let faltantes = [...unicas.values()]
      .filter((competencia) => !notas.has(competencia.id))
      .map((competencia) => `Falta el resultado anual de ${competencia.nombre}.`);
    if (!matricula.seccion_grado_anio) {
      faltantes.push('La matrícula no tiene una sección y grado asignados.');
    }
    if (faltantes.length && matricula.seccion_grado_anio) {
      const anual = await this.consolidacionAnual.previsualizar(matricula.anio_escolar.id, {
        matriculaId: matricula.id,
      });
      if (anual.estado === 'LISTA') {
        const recomendaciones = new Map(
          anual.resultados
            .filter((item) => item.estado === 'CONSOLIDABLE' && item.nivelRecomendado)
            .map((item) => [item.competenciaId, item.nivelRecomendado]),
        );
        for (const competencia of unicas.values()) {
          const nivel = recomendaciones.get(competencia.id);
          if (nivel && ['AD', 'A', 'B', 'C'].includes(nivel)) {
            notas.set(competencia.id, nivel);
          }
        }
        faltantes = [...unicas.values()]
          .filter((competencia) => !notas.has(competencia.id))
          .map((competencia) => `Falta el resultado anual de ${competencia.nombre}.`);
      }
    }
    const agrupadas = new Map<string, AreaAnual>();
    for (const competencia of unicas.values()) {
      const nivel = notas.get(competencia.id);
      const nivelFinal =
        nivel && ['AD', 'A', 'B', 'C'].includes(nivel) ? (nivel as NivelPromocion) : 'FALTA';
      const area = agrupadas.get(competencia.area_curricular.id) ?? {
        areaId: competencia.area_curricular.id,
        area: competencia.area_curricular.nombre,
        competencias: [],
      };
      area.competencias.push({
        competenciaId: competencia.id,
        competencia: competencia.nombre,
        nivel: nivelFinal,
      });
      agrupadas.set(area.areaId, area);
    }
    const evaluacion = determinarPromocion(gradoNumero, [...agrupadas.values()], faltantes);
    return { situacion: evaluacion.situacion, detalle: evaluacion.detalle };
  }

  async anios() {
    return this.prisma.anio_escolar.findMany({
      select: { id: true, anio: true },
      orderBy: { anio: 'desc' },
    });
  }

  async secciones(anioEscolarId: string) {
    return this.prisma.seccion_grado_anio.findMany({
      where: { anio_escolar_id: anioEscolarId },
      select: { id: true, nombre: true, grado: { select: { nombre: true } } },
      orderBy: [{ grado: { nombre: 'asc' } }, { nombre: 'asc' }],
    });
  }

  private async obtenerMatricula(matriculaId: string) {
    const matricula = await this.prisma.matricula.findUnique({
      where: { id: matriculaId },
      include: {
        estudiante: { include: { persona: true } },
        seccion_grado_anio: { include: { grado: true } },
        anio_escolar: { include: { politica_promocion: true } },
        nota_competencia_anual: { include: { nivel_logro: true } },
        resultado_promocion: true,
      },
    });
    if (!matricula) {
      throw new NotFoundException('Matrícula no encontrada');
    }
    return matricula;
  }

  private respuesta(
    matricula: Awaited<ReturnType<PromocionService['obtenerMatricula']>>,
    situacion: SituacionPromocion,
    detalle: DetallePromocion,
    fechaCalculo: Date,
  ): SituacionAcademicaRespuesta {
    const persona = matricula.estudiante.persona;
    return {
      matriculaId: matricula.id,
      estudiante: {
        nombre: [persona.apellido_paterno, persona.apellido_materno, persona.nombres]
          .filter(Boolean)
          .join(' '),
        codigo: matricula.estudiante.codigo_estudiante,
        dni: persona.dni,
      },
      grado: matricula.seccion_grado_anio?.grado.nombre ?? 'Sin grado',
      seccion: matricula.seccion_grado_anio?.nombre ?? 'Sin sección',
      anio: matricula.anio_escolar.anio,
      situacion,
      politica: {
        nombre: matricula.anio_escolar.politica_promocion.nombre,
        version: matricula.anio_escolar.politica_promocion.version,
        fuente: matricula.anio_escolar.politica_promocion.fuente_normativa,
      },
      fechaCalculo,
      detalle,
    };
  }
}
