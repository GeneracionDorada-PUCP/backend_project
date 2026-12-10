import { Injectable, NotFoundException } from '@nestjs/common';
import { estado_transaccion, Prisma, tipo_pago } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { ESTADOS_ANULADOS_REPORTE } from '../reporte-pagos.constants.js';
import { escribirReportePagosExcel } from '../infraestructura/escribir-reporte-pagos-excel.js';
import { fechaDeHoy } from '../../../matricula/matriculas/dominio/obligaciones-matricula.js';
import type { ConfiguracionMora } from '../../../matricula/portal-apoderado/dominio/reglas-pago.js';
import { resolverAnioEscolar } from '../../compartido/resolver-anio-escolar.js';
import type { FilterReportePagosDto } from '../api/dto/filter-reporte-pagos.dto.js';
import {
  calcularImportesReporte,
  situacionFinanciera,
  totalizar,
} from '../dominio/reporte-pagos.js';
import {
  AnioFinancieroEntity,
  DetalleFinancieroEstudianteEntity,
  FilaReporteEstudianteEntity,
  ObligacionReporteEntity,
  ReportePagosEntity,
} from '../dominio/reporte-pagos.entity.js';

/** Relaciones de cada obligación que necesita el reporte. */
const OBLIGACION_REPORTE_INCLUDE = {
  pago_transaccion: {
    where: { estado_transaccion: estado_transaccion.PAGADO },
    orderBy: { fecha_hora_pago: 'desc' },
    select: {
      fecha_hora_pago: true,
      codigo_operacion: true,
      comprobante_pago: { select: { id: true } },
    },
  },
  matricula: {
    select: {
      id: true,
      estudiante: {
        select: {
          id: true,
          codigo_estudiante: true,
          persona: {
            select: { nombres: true, apellido_paterno: true, apellido_materno: true, dni: true },
          },
        },
      },
      seccion_grado_anio: {
        select: { nombre: true, grado: { select: { nombre: true, edad_inferior: true } } },
      },
    },
  },
} as const satisfies Prisma.obligacion_pagoInclude;

type ObligacionConRelaciones = Prisma.obligacion_pagoGetPayload<{
  include: typeof OBLIGACION_REPORTE_INCLUDE;
}>;

/**
 * @description Obligación del reporte con los datos del estudiante al que pertenece
 */
export interface LineaReporte extends ObligacionReporteEntity {
  matriculaId: string;
  estudianteId: string;
  codigoEstudiante: string;
  estudiante: string;
  dni: string;
  grado: string;
  seccion: string;
  ordenGrado: number;
}

/**
 * @author Equipo Administración
 * @date 2026-11-16
 * @description Reporte de pagos de pensiones, matrícula y actividades (AD-H12): montos
 * recaudados, pendientes, vencidos y mora; detalle por estudiante y exportación según los
 * filtros elegidos. La mora de las pensiones se calcula a la fecha de corte (AD-H10).
 */
/** Una palabra de la búsqueda: código, DNI, nombres o apellidos del estudiante. */
function coincidenciaEstudiante(palabra: string): Prisma.estudianteWhereInput {
  return {
    OR: [
      { codigo_estudiante: { contains: palabra, mode: 'insensitive' } },
      { persona: { dni: { contains: palabra } } },
      { persona: { nombres: { contains: palabra, mode: 'insensitive' } } },
      { persona: { apellido_paterno: { contains: palabra, mode: 'insensitive' } } },
      { persona: { apellido_materno: { contains: palabra, mode: 'insensitive' } } },
    ],
  };
}

@Injectable()
export class ReportePagosService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Reporte del año con los filtros indicados: resumen general, por tipo de cobro y por
   * estudiante
   *
   * @param filtro filtros del reporte
   */
  async generar(filtro: FilterReportePagosDto): Promise<ReportePagosEntity> {
    const { anio, lineas, fechaCorte } = await this.obtenerLineas(filtro);
    return this.armarReporte(anio, lineas, fechaCorte);
  }

  /**
   * Años escolares registrados, del más reciente al más antiguo, para los filtros financieros
   */
  async listarAnios(): Promise<AnioFinancieroEntity[]> {
    const anios = await this.prisma.anio_escolar.findMany({
      select: { id: true, anio: true, activo: true },
      orderBy: { anio: 'desc' },
    });
    return anios.map((a) => ({ id: a.id, anio: a.anio, estado: a.activo }));
  }

  /**
   * Libro de Excel con el reporte según los filtros: resumen, estudiantes y obligaciones
   *
   * @param filtro filtros del reporte
   * @returns contenido del archivo y nombre sugerido
   */
  async exportar(filtro: FilterReportePagosDto): Promise<{ archivo: Buffer; nombre: string }> {
    const { anio, lineas, fechaCorte } = await this.obtenerLineas(filtro);
    const reporte = this.armarReporte(anio, lineas, fechaCorte);
    const archivo = await escribirReportePagosExcel(reporte, lineas);
    const fecha = fechaCorte.toISOString().slice(0, 10);
    return { archivo, nombre: `reporte-pagos-${anio.anio}-${fecha}.xlsx` };
  }

  private armarReporte(
    anio: { id: string; anio: number },
    lineas: LineaReporte[],
    fechaCorte: Date,
  ): ReportePagosEntity {
    const porMatricula = new Map<string, LineaReporte[]>();
    for (const linea of lineas) {
      porMatricula.set(linea.matriculaId, [...(porMatricula.get(linea.matriculaId) ?? []), linea]);
    }
    const estudiantes: FilaReporteEstudianteEntity[] = [...porMatricula.values()]
      .map((grupo) => {
        const primera = grupo[0];
        const totales = totalizar(grupo);
        return {
          matriculaId: primera.matriculaId,
          estudianteId: primera.estudianteId,
          codigoEstudiante: primera.codigoEstudiante,
          estudiante: primera.estudiante,
          grado: primera.grado,
          seccion: primera.seccion,
          ordenGrado: primera.ordenGrado,
          situacion: situacionFinanciera(totales),
          ...totales,
        };
      })
      .sort(
        (a, b) =>
          a.ordenGrado - b.ordenGrado ||
          a.seccion.localeCompare(b.seccion, 'es') ||
          a.estudiante.localeCompare(b.estudiante, 'es'),
      )
      .map(({ ordenGrado: _orden, ...fila }) => fila);

    const tipos = [tipo_pago.MATRICULA, tipo_pago.PENSION, tipo_pago.COBRO_ADICIONAL];
    return {
      anioEscolarId: anio.id,
      anio: anio.anio,
      fechaCorte,
      resumen: totalizar(lineas),
      porTipo: tipos.map((tipoPago) => ({
        tipoPago,
        ...totalizar(lineas.filter((l) => l.tipoPago === tipoPago)),
      })),
      estudiantes,
    };
  }

  /**
   * Obligaciones del reporte una por fila, listas para exportarlas
   *
   * @param filtro filtros del reporte
   */
  async obtenerLineas(
    filtro: FilterReportePagosDto,
  ): Promise<{ anio: { id: string; anio: number }; lineas: LineaReporte[]; fechaCorte: Date }> {
    const anio = await resolverAnioEscolar(this.prisma, filtro.anioEscolarId);
    const fechaCorte = fechaDeHoy();
    const [obligaciones, configuracion] = await Promise.all([
      this.prisma.obligacion_pago.findMany({
        where: this.armarFiltro(anio.id, filtro),
        include: OBLIGACION_REPORTE_INCLUDE,
        orderBy: [{ fecha_limite_pago: 'asc' }, { numero_cuota: 'asc' }],
      }),
      this.obtenerConfiguracionMora(anio.id),
    ]);
    const lineas = obligaciones
      .map((o) => this.aLinea(o, configuracion, fechaCorte))
      .filter((linea) => !filtro.estado || linea.estado === filtro.estado);
    return { anio, lineas, fechaCorte };
  }

  /**
   * Detalle financiero de un estudiante: todas sus obligaciones del año con su estado vigente
   *
   * @param matriculaId matrícula del estudiante
   */
  async obtenerDetalle(matriculaId: string): Promise<DetalleFinancieroEstudianteEntity> {
    const matricula = await this.prisma.matricula.findUnique({
      where: { id: matriculaId },
      select: {
        id: true,
        anio_escolar_id: true,
        porcentaje_descuento: true,
        anio_escolar: { select: { anio: true } },
        estudiante: {
          select: {
            estudiante_apoderado: {
              where: { es_principal: true },
              select: {
                apoderado: {
                  select: {
                    persona: {
                      select: {
                        nombres: true,
                        apellido_paterno: true,
                        apellido_materno: true,
                        correo: true,
                        telefono: true,
                      },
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
      throw new NotFoundException(`Matrícula con ID '${matriculaId}' no encontrada`);
    }
    const fechaCorte = fechaDeHoy();
    const [obligaciones, configuracion, cabecera] = await Promise.all([
      this.prisma.obligacion_pago.findMany({
        where: { matricula_id: matriculaId },
        include: OBLIGACION_REPORTE_INCLUDE,
        orderBy: [{ fecha_limite_pago: 'asc' }, { numero_cuota: 'asc' }],
      }),
      this.obtenerConfiguracionMora(matricula.anio_escolar_id),
      this.prisma.matricula.findUniqueOrThrow({
        where: { id: matriculaId },
        select: OBLIGACION_REPORTE_INCLUDE.matricula.select,
      }),
    ]);
    const lineas = obligaciones.map((o) => this.aLinea(o, configuracion, fechaCorte));
    const apoderado = matricula.estudiante.estudiante_apoderado[0]?.apoderado.persona ?? null;
    const persona = cabecera.estudiante.persona;

    return {
      matriculaId,
      anio: matricula.anio_escolar.anio,
      estudianteId: cabecera.estudiante.id,
      codigoEstudiante: cabecera.estudiante.codigo_estudiante,
      estudiante: this.nombreAlumno(persona),
      dni: persona.dni,
      grado: cabecera.seccion_grado_anio?.grado.nombre ?? '—',
      seccion: cabecera.seccion_grado_anio?.nombre ?? '—',
      porcentajeDescuento: Number(matricula.porcentaje_descuento),
      apoderado: apoderado
        ? [apoderado.nombres, apoderado.apellido_paterno, apoderado.apellido_materno]
            .filter(Boolean)
            .join(' ')
        : null,
      correoApoderado: apoderado?.correo ?? null,
      telefonoApoderado: apoderado?.telefono ?? null,
      totales: totalizar(lineas),
      obligaciones: lineas.map((linea) => this.aObligacion(linea)),
    };
  }

  private armarFiltro(
    anioEscolarId: string,
    filtro: FilterReportePagosDto,
  ): Prisma.obligacion_pagoWhereInput {
    const termino = filtro.buscar?.trim();
    const fechaLimite: Prisma.DateTimeFilter = {};
    if (filtro.fechaDesde) {
      fechaLimite.gte = new Date(filtro.fechaDesde);
    }
    if (filtro.fechaHasta) {
      fechaLimite.lte = new Date(filtro.fechaHasta);
    }
    return {
      anio_escolar_id: anioEscolarId,
      ...(filtro.tipoPago ? { tipo_pago: filtro.tipoPago } : {}),
      ...(filtro.fechaDesde || filtro.fechaHasta ? { fecha_limite_pago: fechaLimite } : {}),
      matricula: {
        estado: { notIn: ESTADOS_ANULADOS_REPORTE },
        ...(filtro.seccionId ? { seccion_grado_anio_id: filtro.seccionId } : {}),
        ...(filtro.gradoId ? { seccion_grado_anio: { grado_id: filtro.gradoId } } : {}),
        estudiante: {
          fecha_eliminacion: null,
          // Cada palabra debe aparecer en algún dato: así se encuentra por nombre completo
          ...(termino ? { AND: termino.split(/\s+/).map(coincidenciaEstudiante) } : {}),
        },
      },
    };
  }

  private aLinea(
    o: ObligacionConRelaciones,
    configuracion: ConfiguracionMora | null,
    fechaCorte: Date,
  ): LineaReporte {
    const importes = calcularImportesReporte(
      {
        tipoPago: o.tipo_pago,
        estado: o.estado_obligacion,
        fechaLimitePago: o.fecha_limite_pago,
        montoBase: Number(o.monto_base),
        descuento: Number(o.descuento_aplicado),
        mora: Number(o.mora_calculada),
        montoTotal: Number(o.monto_total),
      },
      configuracion,
      fechaCorte,
    );
    const pago = o.pago_transaccion[0];
    const estudiante = o.matricula.estudiante;
    return {
      id: o.id,
      concepto: o.concepto,
      tipoPago: o.tipo_pago,
      numeroCuota: o.numero_cuota,
      fechaLimitePago: o.fecha_limite_pago,
      montoBase: Number(o.monto_base),
      descuento: Number(o.descuento_aplicado),
      mora: importes.mora,
      montoTotal: importes.montoTotal,
      estado: importes.estado,
      fechaPago: pago?.fecha_hora_pago ?? null,
      codigoOperacion: pago?.codigo_operacion ?? null,
      comprobanteId:
        o.pago_transaccion.find((p) => p.comprobante_pago)?.comprobante_pago?.id ?? null,
      matriculaId: o.matricula.id,
      estudianteId: estudiante.id,
      codigoEstudiante: estudiante.codigo_estudiante,
      estudiante: this.nombreAlumno(estudiante.persona),
      dni: estudiante.persona.dni,
      grado: o.matricula.seccion_grado_anio?.grado.nombre ?? 'Sin sección',
      seccion: o.matricula.seccion_grado_anio?.nombre ?? '—',
      ordenGrado: o.matricula.seccion_grado_anio?.grado.edad_inferior ?? Number.MAX_SAFE_INTEGER,
    };
  }

  private aObligacion(linea: LineaReporte): ObligacionReporteEntity {
    return {
      id: linea.id,
      concepto: linea.concepto,
      tipoPago: linea.tipoPago,
      numeroCuota: linea.numeroCuota,
      fechaLimitePago: linea.fechaLimitePago,
      montoBase: linea.montoBase,
      descuento: linea.descuento,
      mora: linea.mora,
      montoTotal: linea.montoTotal,
      estado: linea.estado,
      fechaPago: linea.fechaPago,
      codigoOperacion: linea.codigoOperacion,
      comprobanteId: linea.comprobanteId,
    };
  }

  private async obtenerConfiguracionMora(anioEscolarId: string): Promise<ConfiguracionMora | null> {
    const configuracion = await this.prisma.configuracion_pensiones.findUnique({
      where: { anio_escolar_id: anioEscolarId },
      select: { aplica_mora: true, porcentaje_mora: true, dias_gracia: true },
    });
    if (!configuracion) {
      return null;
    }
    return {
      aplicaMora: configuracion.aplica_mora,
      porcentajeMora: Number(configuracion.porcentaje_mora),
      diasGracia: configuracion.dias_gracia,
    };
  }

  private nombreAlumno(persona: {
    nombres: string;
    apellido_paterno: string;
    apellido_materno: string | null;
  }): string {
    const apellidos = [persona.apellido_paterno, persona.apellido_materno]
      .filter(Boolean)
      .join(' ');
    return `${apellidos}, ${persona.nombres}`;
  }
}
