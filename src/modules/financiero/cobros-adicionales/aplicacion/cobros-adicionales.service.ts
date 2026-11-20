import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  estado_anio_escolar,
  estado_matricula,
  estado_obligacion,
  estado_transaccion,
  Prisma,
  tipo_pago,
} from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { fechaDeHoy } from '../../../matricula/matriculas/dominio/obligaciones-matricula.js';
import { resolverAnioEscolar } from '../../compartido/resolver-anio-escolar.js';
import type { CreateCobroAdicionalDto } from '../api/dto/create-cobro-adicional.dto.js';
import { OPCIONES_TRANSACCION_COBRO } from '../cobros-adicionales.constants.js';
import {
  estadoAlumnoCobro,
  resumirCobro,
  seleccionarMatriculas,
} from '../dominio/cobro-adicional.js';
import {
  AlumnoCobroEntity,
  CandidatoCobroEntity,
  CobroAdicionalEntity,
  DetalleCobroAdicionalEntity,
} from '../dominio/cobro-adicional.entity.js';

/** Relaciones del cobro necesarias para el listado y el detalle. */
const COBRO_INCLUDE = {
  cobro_seccion: {
    include: {
      seccion_grado_anio: {
        select: {
          id: true,
          nombre: true,
          grado: { select: { nombre: true, edad_inferior: true } },
        },
      },
    },
  },
  obligacion_pago: {
    select: {
      id: true,
      estado_obligacion: true,
      monto_total: true,
    },
  },
} as const satisfies Prisma.cobro_extracurricularInclude;

type CobroConRelaciones = Prisma.cobro_extracurricularGetPayload<{ include: typeof COBRO_INCLUDE }>;

/** Datos del alumno para mostrar en el detalle del cobro. */
const OBLIGACION_ALUMNO_INCLUDE = {
  pago_transaccion: {
    where: { estado_transaccion: estado_transaccion.PAGADO },
    orderBy: { fecha_hora_pago: 'desc' },
    select: { fecha_hora_pago: true, comprobante_pago: { select: { id: true } } },
  },
  matricula: {
    select: {
      id: true,
      estudiante: {
        select: {
          id: true,
          codigo_estudiante: true,
          persona: { select: { nombres: true, apellido_paterno: true, apellido_materno: true } },
        },
      },
      seccion_grado_anio: { select: { nombre: true, grado: { select: { nombre: true } } } },
    },
  },
} as const satisfies Prisma.obligacion_pagoInclude;

/**
 * @author Equipo Administración
 * @date 2026-11-16
 * @description Cobros adicionales por actividades (AD-H11): el administrador registra el
 * título, descripción, monto y fecha límite, elige grados y secciones, deselecciona alumnos y
 * publica el cobro. Cada alumno recibe una obligación COBRO_ADICIONAL que su apoderado ve y
 * paga en "Pagos y pensiones" (AD-H09). Al vencer sin pago, el alumno queda como no
 * participante y no se genera mora.
 */
@Injectable()
export class CobrosAdicionalesService {
  private readonly logger = new Logger(CobrosAdicionalesService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Cobros adicionales de un año escolar con sus totales, del más reciente al más antiguo
   *
   * @param anioEscolarId año escolar; por defecto, el activo
   */
  async listar(anioEscolarId?: string): Promise<CobroAdicionalEntity[]> {
    const anio = await resolverAnioEscolar(this.prisma, anioEscolarId);
    await this.cerrarVencidos();
    const cobros = await this.prisma.cobro_extracurricular.findMany({
      where: { cobro_seccion: { some: { seccion_grado_anio: { anio_escolar_id: anio.id } } } },
      include: COBRO_INCLUDE,
      orderBy: [{ fecha_creacion: 'desc' }, { nombre: 'asc' }],
    });
    const hoy = fechaDeHoy();
    return cobros.map((cobro) => this.aCobro(cobro, hoy));
  }

  /**
   * Detalle de un cobro: qué alumnos pagaron y cuáles no
   *
   * @param id cobro adicional
   */
  async obtener(id: string): Promise<DetalleCobroAdicionalEntity> {
    await this.cerrarVencidos();
    const cobro = await this.prisma.cobro_extracurricular.findUnique({
      where: { id },
      include: COBRO_INCLUDE,
    });
    if (!cobro) {
      throw new NotFoundException(`Cobro adicional con ID '${id}' no encontrado`);
    }
    const obligaciones = await this.prisma.obligacion_pago.findMany({
      where: { cobro_extracurricular_id: id },
      include: OBLIGACION_ALUMNO_INCLUDE,
    });
    const hoy = fechaDeHoy();
    const alumnos = obligaciones
      .map((o) => this.aAlumno(o, cobro.fecha_limite_pago, hoy))
      .sort(
        (a, b) =>
          a.grado.localeCompare(b.grado, 'es') ||
          a.seccion.localeCompare(b.seccion, 'es') ||
          a.estudiante.localeCompare(b.estudiante, 'es'),
      );
    return { ...this.aCobro(cobro, hoy), alumnos };
  }

  /**
   * Alumnos con matrícula confirmada en las secciones elegidas; el administrador parte de todos
   * ellos y deselecciona los casos específicos
   *
   * @param anioEscolarId año escolar
   * @param seccionIds secciones elegidas
   */
  async listarCandidatos(
    anioEscolarId: string,
    seccionIds: string[],
  ): Promise<CandidatoCobroEntity[]> {
    await this.validarSecciones(anioEscolarId, seccionIds);
    const matriculas = await this.buscarMatriculasConfirmadas(anioEscolarId, seccionIds);
    return matriculas.map((m) => ({
      matriculaId: m.id,
      codigoEstudiante: m.estudiante.codigo_estudiante,
      estudiante: this.nombreAlumno(m.estudiante.persona),
      seccionId: m.seccion_grado_anio?.id ?? '',
      seccion: m.seccion_grado_anio?.nombre ?? '—',
      grado: m.seccion_grado_anio?.grado.nombre ?? '—',
    }));
  }

  /**
   * Registra y publica el cobro: crea el cobro, lo vincula a las secciones y genera una
   * obligación de pago por cada alumno seleccionado, todo en una transacción
   *
   * @param datos datos del cobro, secciones y alumnos deseleccionados
   * @returns el cobro publicado con sus alumnos
   */
  async crear(datos: CreateCobroAdicionalDto): Promise<DetalleCobroAdicionalEntity> {
    const anio = await resolverAnioEscolar(this.prisma, datos.anioEscolarId);
    if (anio.activo === estado_anio_escolar.CERRADO) {
      throw new UnprocessableEntityException(
        `El año escolar ${anio.anio} está cerrado; no se pueden registrar cobros`,
      );
    }
    const hoy = fechaDeHoy();
    const fechaLimite = new Date(datos.fechaLimitePago);
    const fechaInicio = datos.fechaInicioPago ? new Date(datos.fechaInicioPago) : hoy;
    this.validarFechas(fechaInicio, fechaLimite, hoy);

    const seccionIds = [...new Set(datos.seccionIds)];
    await this.validarSecciones(anio.id, seccionIds);
    const candidatas = await this.buscarMatriculasConfirmadas(anio.id, seccionIds);
    const seleccionadas = seleccionarMatriculas(
      candidatas.map((m) => m.id),
      datos.matriculasExcluidas ?? [],
    );
    if (seleccionadas.length === 0) {
      throw new UnprocessableEntityException(
        'No hay alumnos seleccionados: las secciones no tienen matrículas confirmadas o se ' +
          'deseleccionaron todos',
      );
    }

    const monto = new Prisma.Decimal(datos.monto.toFixed(2));
    const cobroId = await this.prisma.$transaction(async (tx) => {
      const cobro = await tx.cobro_extracurricular.create({
        data: {
          nombre: datos.nombre,
          descripcion: datos.descripcion || null,
          monto,
          fecha_inicio_pago: fechaInicio,
          fecha_limite_pago: fechaLimite,
        },
      });
      await tx.cobro_seccion.createMany({
        data: seccionIds.map((seccionId) => ({
          cobro_extracurricular_id: cobro.id,
          seccion_grado_anio_id: seccionId,
        })),
      });
      await tx.obligacion_pago.createMany({
        data: seleccionadas.map((matriculaId) => ({
          matricula_id: matriculaId,
          anio_escolar_id: anio.id,
          cobro_extracurricular_id: cobro.id,
          concepto: datos.nombre,
          tipo_pago: tipo_pago.COBRO_ADICIONAL,
          monto_base: monto,
          descuento_aplicado: 0,
          mora_calculada: 0,
          monto_total: monto,
          fecha_limite_pago: fechaLimite,
        })),
      });
      return cobro.id;
    }, OPCIONES_TRANSACCION_COBRO);

    this.logger.log(`Cobro adicional ${cobroId} publicado para ${seleccionadas.length} alumnos`);
    return this.obtener(cobroId);
  }

  /**
   * Cierra los cobros adicionales vencidos sin pago: el alumno queda como no participante y no
   * se genera mora (AD-H09 / AD-H11)
   *
   * @returns cantidad de obligaciones cerradas
   */
  async cerrarVencidos(): Promise<number> {
    const resultado = await this.prisma.obligacion_pago.updateMany({
      where: {
        tipo_pago: tipo_pago.COBRO_ADICIONAL,
        estado_obligacion: { in: [estado_obligacion.PENDIENTE, estado_obligacion.VENCIDO] },
        fecha_limite_pago: { lt: fechaDeHoy() },
      },
      data: {
        estado_obligacion: estado_obligacion.NO_PARTICIPANTE,
        fecha_modificacion: new Date(),
      },
    });
    return resultado.count;
  }

  private validarFechas(fechaInicio: Date, fechaLimite: Date, hoy: Date): void {
    if (fechaLimite.getTime() < hoy.getTime()) {
      throw new UnprocessableEntityException('La fecha límite de pago no puede ser anterior a hoy');
    }
    if (fechaInicio.getTime() > fechaLimite.getTime()) {
      throw new UnprocessableEntityException(
        'La fecha de inicio de pago no puede ser posterior a la fecha límite',
      );
    }
  }

  private async validarSecciones(anioEscolarId: string, seccionIds: string[]): Promise<void> {
    const encontradas = await this.prisma.seccion_grado_anio.count({
      where: { id: { in: seccionIds }, anio_escolar_id: anioEscolarId },
    });
    if (encontradas !== new Set(seccionIds).size) {
      throw new UnprocessableEntityException(
        'Alguna de las secciones elegidas no pertenece al año escolar del cobro',
      );
    }
  }

  private async buscarMatriculasConfirmadas(anioEscolarId: string, seccionIds: string[]) {
    return this.prisma.matricula.findMany({
      where: {
        anio_escolar_id: anioEscolarId,
        seccion_grado_anio_id: { in: seccionIds },
        estado: estado_matricula.CONFIRMADA,
        estudiante: { fecha_eliminacion: null },
      },
      select: {
        id: true,
        estudiante: {
          select: {
            codigo_estudiante: true,
            persona: { select: { nombres: true, apellido_paterno: true, apellido_materno: true } },
          },
        },
        seccion_grado_anio: {
          select: { id: true, nombre: true, grado: { select: { nombre: true } } },
        },
      },
      orderBy: [
        { seccion_grado_anio: { grado: { edad_inferior: 'asc' } } },
        { seccion_grado_anio: { nombre: 'asc' } },
        { estudiante: { persona: { apellido_paterno: 'asc' } } },
      ],
    });
  }

  private aCobro(cobro: CobroConRelaciones, hoy: Date): CobroAdicionalEntity {
    const resumen = resumirCobro(
      cobro.obligacion_pago.map((o) => ({
        estado: o.estado_obligacion,
        montoTotal: Number(o.monto_total),
      })),
      cobro.fecha_limite_pago,
      hoy,
    );
    return {
      id: cobro.id,
      nombre: cobro.nombre,
      descripcion: cobro.descripcion,
      monto: Number(cobro.monto),
      fechaInicioPago: cobro.fecha_inicio_pago,
      fechaLimitePago: cobro.fecha_limite_pago,
      fechaCreacion: cobro.fecha_creacion,
      estado: cobro.fecha_limite_pago.getTime() < hoy.getTime() ? 'CERRADO' : 'VIGENTE',
      secciones: cobro.cobro_seccion
        .map((cs) => cs.seccion_grado_anio)
        .sort(
          (a, b) =>
            a.grado.edad_inferior - b.grado.edad_inferior || a.nombre.localeCompare(b.nombre, 'es'),
        )
        .map((s) => ({ id: s.id, nombre: s.nombre, grado: s.grado.nombre })),
      ...resumen,
    };
  }

  private aAlumno(
    o: Prisma.obligacion_pagoGetPayload<{ include: typeof OBLIGACION_ALUMNO_INCLUDE }>,
    fechaLimite: Date,
    hoy: Date,
  ): AlumnoCobroEntity {
    const pago = o.pago_transaccion[0];
    return {
      obligacionId: o.id,
      matriculaId: o.matricula.id,
      estudianteId: o.matricula.estudiante.id,
      codigoEstudiante: o.matricula.estudiante.codigo_estudiante,
      estudiante: this.nombreAlumno(o.matricula.estudiante.persona),
      grado: o.matricula.seccion_grado_anio?.grado.nombre ?? '—',
      seccion: o.matricula.seccion_grado_anio?.nombre ?? '—',
      estado: estadoAlumnoCobro(o.estado_obligacion, fechaLimite, hoy),
      monto: Number(o.monto_total),
      fechaPago: pago?.fecha_hora_pago ?? null,
      comprobanteId:
        o.pago_transaccion.find((p) => p.comprobante_pago)?.comprobante_pago?.id ?? null,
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
