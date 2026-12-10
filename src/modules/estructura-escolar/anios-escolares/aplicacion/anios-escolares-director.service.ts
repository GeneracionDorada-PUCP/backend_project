import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { estado_anio_escolar } from '../dominio/anio-escolar.types.js';
import { generarPeriodosSugeridos } from '../../periodos-academicos/dominio/generar-periodos-sugeridos.js';
import type { CreateAnioEscolarCompletoDto } from '../api/dto/create-anio-escolar-completo.dto.js';
import type { UpdateAnioEscolarCompletoDto } from '../api/dto/update-anio-escolar-completo.dto.js';
import type { CambiarEstadoAnioDto } from '../api/dto/cambiar-estado-anio.dto.js';
import type { CuotaCronogramaDto } from '../api/dto/cuota-cronograma.dto.js';

// ─── Tipos de respuesta ───────────────────────────────────────────────────────

export interface CuotaRespuesta {
  id: string;
  numero_cuota: number;
  concepto: string;
  fecha_vencimiento: string;
}

export interface ConfiguracionPensionesRespuesta {
  id: string;
  monto_matricula: number;
  monto_pension: number;
  porcentaje_mora: number;
  numero_pensiones: number;
  aplica_mora: boolean;
  dias_gracia: number;
  cronograma_pension: CuotaRespuesta[];
}

export interface AnioEscolarConConfiguracionRespuesta {
  id: string;
  anio: number;
  fecha_inicio: string;
  fecha_fin: string;
  fecha_inicio_matricula: string | null;
  fecha_fin_matricula: string | null;
  activo: estado_anio_escolar;
  num_periodos: string;
  tieneMatriculas: boolean;
  tieneObligacionesGeneradas: boolean;
  configuracion_pensiones: ConfiguracionPensionesRespuesta | null;
}

// ─── Helpers de mapeo ─────────────────────────────────────────────────────────

function mapearCuota(c: {
  id: string;
  numero_cuota: number;
  concepto: string;
  fecha_vencimiento: Date;
}): CuotaRespuesta {
  return {
    id: c.id,
    numero_cuota: c.numero_cuota,
    concepto: c.concepto,
    fecha_vencimiento: c.fecha_vencimiento.toISOString().slice(0, 10),
  };
}

function mapearConfiguracion(
  cfg: {
    id: string;
    monto_matricula: Prisma.Decimal;
    monto_pension: Prisma.Decimal;
    porcentaje_mora: Prisma.Decimal;
    numero_pensiones: number;
    aplica_mora: boolean;
    dias_gracia: number;
    cronograma_pension: {
      id: string;
      numero_cuota: number;
      concepto: string;
      fecha_vencimiento: Date;
    }[];
  } | null,
): ConfiguracionPensionesRespuesta | null {
  if (!cfg) {return null;}
  return {
    id: cfg.id,
    monto_matricula: Number(cfg.monto_matricula),
    monto_pension: Number(cfg.monto_pension),
    porcentaje_mora: Number(cfg.porcentaje_mora),
    numero_pensiones: cfg.numero_pensiones,
    aplica_mora: cfg.aplica_mora,
    dias_gracia: cfg.dias_gracia,
    cronograma_pension: cfg.cronograma_pension.map(mapearCuota),
  };
}

function mapearAnio(
  record: {
    id: string;
    anio: number;
    fecha_inicio: Date;
    fecha_fin: Date;
    fecha_inicio_matricula: Date | null;
    fecha_fin_matricula: Date | null;
    activo: estado_anio_escolar;
    num_periodos: string;
    configuracion_pensiones: {
      id: string;
      monto_matricula: Prisma.Decimal;
      monto_pension: Prisma.Decimal;
      porcentaje_mora: Prisma.Decimal;
      numero_pensiones: number;
      aplica_mora: boolean;
      dias_gracia: number;
      cronograma_pension: {
        id: string;
        numero_cuota: number;
        concepto: string;
        fecha_vencimiento: Date;
      }[];
    } | null;
    _count?: {
      obligacion_pago?: number;
      matricula?: number;
    } | null;
  },
  flags?: {
    tieneObligacionesGeneradas?: boolean;
    tieneMatriculas?: boolean;
  },
): AnioEscolarConConfiguracionRespuesta {
  const tieneObligacionesGeneradas =
    flags?.tieneObligacionesGeneradas ?? ((record._count?.obligacion_pago ?? 0) > 0);
  const tieneMatriculas =
    flags?.tieneMatriculas ?? ((record._count?.matricula ?? 0) > 0);

  return {
    id: record.id,
    anio: record.anio,
    fecha_inicio: record.fecha_inicio.toISOString().slice(0, 10),
    fecha_fin: record.fecha_fin.toISOString().slice(0, 10),
    fecha_inicio_matricula: record.fecha_inicio_matricula?.toISOString().slice(0, 10) ?? null,
    fecha_fin_matricula: record.fecha_fin_matricula?.toISOString().slice(0, 10) ?? null,
    activo: record.activo,
    num_periodos: record.num_periodos,
    tieneMatriculas,
    tieneObligacionesGeneradas,
    configuracion_pensiones: mapearConfiguracion(record.configuracion_pensiones),
  };
}

// ─── Include estándar para los queries ───────────────────────────────────────

const INCLUDE_CONFIGURACION = {
  configuracion_pensiones: {
    include: {
      cronograma_pension: {
        orderBy: { numero_cuota: 'asc' as const },
      },
    },
  },
  _count: {
    select: {
      obligacion_pago: true,
      matricula: true,
    },
  },
} as const;

// ─── Servicio ─────────────────────────────────────────────────────────────────

/**
 * @description Servicio para la gestión completa de años escolares desde la
 * perspectiva del Director: lista con configuración financiera incrustada,
 * creación en transacción y edición con reglas de negocio por estado.
 */
@Injectable()
export class AniosEscolaresDirectorService {
  constructor(private readonly prisma: PrismaService) {}

  // ── Helpers privados ──────────────────────────────────────────────────────

  /** Obtiene la única institución del sistema. */
  private async obtenerInstitucion(): Promise<{ id: string }> {
    const institucion = await this.prisma.institucion.findFirst({
      select: { id: true },
    });
    if (!institucion) {
      throw new NotFoundException('No hay ninguna institución registrada en el sistema');
    }
    return institucion;
  }

  /** Obtiene la política de promoción VIGENTE (fallback: la última creada). */
  private async obtenerPoliticaVigente(tx: Prisma.TransactionClient): Promise<string> {
    const vigente = await tx.politica_promocion.findFirst({
      where: { estado: 'VIGENTE' },
      orderBy: { id: 'desc' },
      select: { id: true },
    });
    if (vigente) {return vigente.id;}

    const ultima = await tx.politica_promocion.findFirst({
      orderBy: { id: 'desc' },
      select: { id: true },
    });
    if (!ultima) {
      throw new BadRequestException(
        'No existe ninguna política de promoción registrada. Crea una antes de registrar un año escolar.',
      );
    }
    return ultima.id;
  }

  /** Valida el cronograma: cantidad, numeración consecutiva y fechas. */
  private validarCronograma(
    cronograma: CuotaCronogramaDto[],
    numeroPensiones: number,
    anio: number,
  ): { numero_cuota: number; concepto: string; fecha_vencimiento: Date }[] {
    if (cronograma.length !== numeroPensiones) {
      throw new BadRequestException(
        `El cronograma debe tener exactamente ${numeroPensiones} cuotas (recibidas: ${cronograma.length})`,
      );
    }

    const ordenado = [...cronograma].sort((a, b) => a.numero_cuota - b.numero_cuota);

    for (let i = 0; i < ordenado.length; i++) {
      if (ordenado[i]!.numero_cuota !== i + 1) {
        throw new BadRequestException('Las cuotas deben numerarse consecutivamente desde 1');
      }
    }

    const cuotas = ordenado.map((cuota) => {
      const fecha = new Date(`${cuota.fecha_vencimiento}T00:00:00.000Z`);
      if (
        Number.isNaN(fecha.getTime()) ||
        fecha.toISOString().slice(0, 10) !== cuota.fecha_vencimiento ||
        fecha.getUTCFullYear() !== anio
      ) {
        throw new BadRequestException(
          `La fecha de vencimiento de la cuota ${cuota.numero_cuota} no es válida para el año ${anio}`,
        );
      }
      return {
        numero_cuota: cuota.numero_cuota,
        concepto: cuota.concepto,
        fecha_vencimiento: fecha,
      };
    });

    for (let i = 1; i < cuotas.length; i++) {
      if (cuotas[i]!.fecha_vencimiento <= cuotas[i - 1]!.fecha_vencimiento) {
        throw new BadRequestException(
          'Las fechas de vencimiento del cronograma deben estar en orden cronológico ascendente',
        );
      }
    }

    return cuotas;
  }

  /** Verifica que fecha_fin > fecha_inicio. */
  private validarFechas(inicio: Date, fin: Date): void {
    if (fin <= inicio) {
      throw new BadRequestException(
        'La fecha de finalización debe ser estrictamente posterior a la fecha de inicio',
      );
    }
  }

  /**
   * Verifica el periodo de matrícula: el inicio no puede ser posterior al fin y la matrícula
   * debe terminar antes de que acabe el año escolar.
   */
  private validarPeriodoMatricula(inicio: Date, fin: Date, finAnio: Date): void {
    if (fin < inicio) {
      throw new BadRequestException(
        'La fecha de fin de matrícula no puede ser anterior a la fecha de inicio de matrícula',
      );
    }
    if (fin > finAnio) {
      throw new BadRequestException(
        'El periodo de matrícula debe terminar antes de que finalice el año escolar',
      );
    }
  }

  /** Cuenta las obligaciones de pago de un año escolar. */
  private async contarObligaciones(
    anioEscolarId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<number> {
    const cliente = tx ?? this.prisma;
    return cliente.obligacion_pago.count({ where: { anio_escolar_id: anioEscolarId } });
  }

  // ── Métodos públicos ──────────────────────────────────────────────────────

  /** Guarda el periodo de matrícula si el payload lo trae, validado contra el año escolar. */
  private async actualizarPeriodoMatricula(
    tx: Prisma.TransactionClient,
    anio: { id: string; fecha_fin: Date; fecha_inicio_matricula: Date | null; fecha_fin_matricula: Date | null },
    dto: UpdateAnioEscolarCompletoDto,
  ): Promise<void> {
    if (dto.fecha_inicio_matricula === undefined && dto.fecha_fin_matricula === undefined) {
      return;
    }
    const inicio = dto.fecha_inicio_matricula
      ? new Date(`${dto.fecha_inicio_matricula}T00:00:00.000Z`)
      : anio.fecha_inicio_matricula;
    const fin = dto.fecha_fin_matricula
      ? new Date(`${dto.fecha_fin_matricula}T00:00:00.000Z`)
      : anio.fecha_fin_matricula;
    if (!inicio || !fin) {
      throw new BadRequestException(
        'Indique la fecha de inicio y la fecha de fin del periodo de matrícula',
      );
    }
    const finAnio = dto.fecha_fin ? new Date(`${dto.fecha_fin}T00:00:00.000Z`) : anio.fecha_fin;
    this.validarPeriodoMatricula(inicio, fin, finAnio);
    await tx.anio_escolar.update({
      where: { id: anio.id },
      data: { fecha_inicio_matricula: inicio, fecha_fin_matricula: fin },
    });
  }

  /**
   * GET /anios-escolares
   * Lista todos los años escolares de la institución con su configuración
   * financiera incrustada, ordenados por año descendente.
   */
  async listar(): Promise<AnioEscolarConConfiguracionRespuesta[]> {
    const { id: institucionId } = await this.obtenerInstitucion();

    const anios = await this.prisma.anio_escolar.findMany({
      where: { institucion_id: institucionId },
      orderBy: { anio: 'desc' },
      include: INCLUDE_CONFIGURACION,
    });

    return anios.map((a) =>
      mapearAnio(a, {
        tieneObligacionesGeneradas: (a._count?.obligacion_pago ?? 0) > 0,
        tieneMatriculas: (a._count?.matricula ?? 0) > 0,
      }),
    );
  }

  /**
   * POST /anios-escolares
   * Crea un nuevo año escolar junto con su configuración financiera y
   * cronograma de pensiones dentro de una transacción atómica.
   */
  async crear(dto: CreateAnioEscolarCompletoDto): Promise<AnioEscolarConConfiguracionRespuesta> {
    const { id: institucionId } = await this.obtenerInstitucion();

    // Validar fechas antes de la transacción
    const fechaInicio = new Date(`${dto.fecha_inicio}T00:00:00.000Z`);
    const fechaFin = new Date(`${dto.fecha_fin}T00:00:00.000Z`);
    this.validarFechas(fechaInicio, fechaFin);
    const inicioMatricula = new Date(`${dto.fecha_inicio_matricula}T00:00:00.000Z`);
    const finMatricula = new Date(`${dto.fecha_fin_matricula}T00:00:00.000Z`);
    this.validarPeriodoMatricula(inicioMatricula, finMatricula, fechaFin);

    // Validar cronograma antes de la transacción
    const cuotas = this.validarCronograma(dto.cronograma, dto.numero_pensiones, dto.anio);

    return this.prisma.$transaction(async (tx) => {
      // Regla 1: no debe existir un año en POR_ABRIR
      const yaExistePorAbrir = await tx.anio_escolar.findFirst({
        where: { institucion_id: institucionId, activo: estado_anio_escolar.POR_ABRIR },
        select: { anio: true },
      });
      if (yaExistePorAbrir) {
        throw new BadRequestException(
          'Ya tienes un año escolar pendiente por abrir. Actívalo como año en curso antes de crear el siguiente.',
        );
      }

      // Regla 2: año no duplicado
      const yaExisteAnio = await tx.anio_escolar.findFirst({
        where: { institucion_id: institucionId, anio: dto.anio },
        select: { id: true },
      });
      if (yaExisteAnio) {
        throw new ConflictException(
          `Ya existe un año escolar registrado para el año ${dto.anio} en esta institución`,
        );
      }

      const politicaId = await this.obtenerPoliticaVigente(tx);

      // Generar periodos académicos sugeridos en estado POR_ABRIR
      const periodosSugeridos = generarPeriodosSugeridos(
        fechaInicio,
        fechaFin,
        dto.num_periodos,
      );

      // Crear año escolar
      const nuevoAnio = await tx.anio_escolar.create({
        data: {
          institucion_id: institucionId,
          politica_promocion_id: politicaId,
          anio: dto.anio,
          fecha_inicio: fechaInicio,
          fecha_fin: fechaFin,
          fecha_inicio_matricula: inicioMatricula,
          fecha_fin_matricula: finMatricula,
          activo: estado_anio_escolar.POR_ABRIR,
          num_periodos: dto.num_periodos,
          periodo_academico: {
            create: periodosSugeridos,
          },
          configuracion_pensiones: {
            create: {
              monto_matricula: dto.monto_matricula,
              monto_pension: dto.monto_pension,
              porcentaje_mora: dto.porcentaje_mora,
              numero_pensiones: dto.numero_pensiones,
              aplica_mora: dto.aplica_mora,
              dias_gracia: dto.dias_gracia,
              cronograma_pension: {
                create: cuotas,
              },
            },
          },
        },
        include: INCLUDE_CONFIGURACION,
      });

      return mapearAnio(nuevoAnio, {
        tieneObligacionesGeneradas: false,
        tieneMatriculas: false,
      });
    });
  }

  /**
   * PATCH /anios-escolares/:id
   * Edita el año escolar y/o su configuración financiera según las reglas
   * de estado (POR_ABRIR vs ACTIVO).
   */
  async actualizar(
    id: string,
    dto: UpdateAnioEscolarCompletoDto,
  ): Promise<AnioEscolarConConfiguracionRespuesta> {
    const { id: institucionId } = await this.obtenerInstitucion();

    return this.prisma.$transaction(async (tx) => {
      const anio = await tx.anio_escolar.findUnique({
        where: { id },
        include: INCLUDE_CONFIGURACION,
      });

      if (!anio || anio.institucion_id !== institucionId) {
        throw new NotFoundException(`Año escolar con id '${id}' no encontrado`);
      }

      if (anio.activo === estado_anio_escolar.CERRADO) {
        throw new BadRequestException(
          'No se puede modificar un año escolar que ya está cerrado',
        );
      }

      // El periodo de matrícula se puede ajustar (por ejemplo, ampliarlo) aunque ya haya matrículas
      const camposPeriodoMatricula = ['fecha_inicio_matricula', 'fecha_fin_matricula'];
      const soloPeriodoMatricula = Object.entries(dto).every(
        ([campo, valor]) => valor === undefined || camposPeriodoMatricula.includes(campo),
      );
      await this.actualizarPeriodoMatricula(tx, anio, dto);
      if (soloPeriodoMatricula) {
        const actualizado = await tx.anio_escolar.findUniqueOrThrow({
          where: { id },
          include: INCLUDE_CONFIGURACION,
        });
        return mapearAnio(actualizado);
      }

      // Si el año está POR_ABRIR y ya tiene al menos una matrícula registrada, rechazar cualquier modificación
      const tieneMatriculas = (anio._count?.matricula ?? 0) > 0;
      if (anio.activo === estado_anio_escolar.POR_ABRIR && tieneMatriculas) {
        throw new BadRequestException(
          'No se puede editar este año escolar porque ya tiene al menos una matrícula registrada.',
        );
      }

      const tieneObligaciones = (anio._count?.obligacion_pago ?? 0) > 0;

      // Detectar si hay cambios financieros en el payload
      const hayDatosFinancieros =
        dto.monto_matricula !== undefined ||
        dto.monto_pension !== undefined ||
        dto.porcentaje_mora !== undefined ||
        dto.numero_pensiones !== undefined ||
        dto.aplica_mora !== undefined ||
        dto.dias_gracia !== undefined ||
        dto.cronograma !== undefined;

      // Si está ACTIVO y ya tiene obligaciones no se puede editar lo financiero
      if (
        anio.activo === estado_anio_escolar.ACTIVO &&
        hayDatosFinancieros &&
        tieneObligaciones
      ) {
        throw new BadRequestException(
          'Este año ya tiene obligaciones de pago generadas. No se puede modificar su configuración financiera.',
        );
      }

      // Si está ACTIVO, tampoco se puede modificar datos del año escolar base
      if (anio.activo === estado_anio_escolar.ACTIVO) {
        const hayDatosAnio =
          dto.fecha_inicio !== undefined ||
          dto.fecha_fin !== undefined ||
          dto.num_periodos !== undefined;
        if (hayDatosAnio) {
          throw new BadRequestException(
            'Un año escolar en curso solo admite cambios en la configuración financiera (y únicamente si no tiene obligaciones generadas).',
          );
        }
      }

      // ── Actualizar año escolar base (solo POR_ABRIR) ──────────────────────
      let fechaInicio = anio.fecha_inicio;
      let fechaFin = anio.fecha_fin;

      if (anio.activo === estado_anio_escolar.POR_ABRIR) {
        if (dto.fecha_inicio !== undefined) {
          fechaInicio = new Date(`${dto.fecha_inicio}T00:00:00.000Z`);
        }
        if (dto.fecha_fin !== undefined) {
          fechaFin = new Date(`${dto.fecha_fin}T00:00:00.000Z`);
        }
        if (dto.fecha_inicio !== undefined || dto.fecha_fin !== undefined) {
          this.validarFechas(fechaInicio, fechaFin);
        }

        await tx.anio_escolar.update({
          where: { id },
          data: {
            ...(dto.fecha_inicio !== undefined && { fecha_inicio: fechaInicio }),
            ...(dto.fecha_fin !== undefined && { fecha_fin: fechaFin }),
            ...(dto.num_periodos !== undefined && { num_periodos: dto.num_periodos }),
          },
        });

        if (
          dto.fecha_inicio !== undefined ||
          dto.fecha_fin !== undefined ||
          dto.num_periodos !== undefined
        ) {
          const tieneDependencias =
            (await tx.entregable.count({
              where: { periodo_academico: { anio_escolar_id: id } },
            })) > 0;
          if (!tieneDependencias) {
            await tx.periodo_academico.deleteMany({ where: { anio_escolar_id: id } });
            const nuevosPeriodos = generarPeriodosSugeridos(
              fechaInicio,
              fechaFin,
              dto.num_periodos ?? anio.num_periodos,
            );
            await tx.periodo_academico.createMany({
              data: nuevosPeriodos.map((p) => ({ ...p, anio_escolar_id: id })),
            });
          }
        }
      }

      // ── Actualizar configuración financiera ───────────────────────────────
      if (hayDatosFinancieros) {
        const cfg = anio.configuracion_pensiones;

        // Número de pensiones efectivo para validar cronograma
        const numeroPensiones = dto.numero_pensiones ?? cfg?.numero_pensiones ?? 0;
        const anioNum = anio.anio;

        // Si se envía cronograma, validarlo
        let cuotas:
          | { numero_cuota: number; concepto: string; fecha_vencimiento: Date }[]
          | undefined;
        if (dto.cronograma !== undefined) {
          cuotas = this.validarCronograma(dto.cronograma, numeroPensiones, anioNum);
        }

        await tx.configuracion_pensiones.upsert({
          where: { anio_escolar_id: id },
          create: {
            anio_escolar_id: id,
            monto_matricula: dto.monto_matricula ?? 0,
            monto_pension: dto.monto_pension ?? 0,
            porcentaje_mora: dto.porcentaje_mora ?? 0,
            numero_pensiones: dto.numero_pensiones ?? 1,
            aplica_mora: dto.aplica_mora ?? false,
            dias_gracia: dto.dias_gracia ?? 0,
            ...(cuotas !== undefined && {
              cronograma_pension: { create: cuotas },
            }),
          },
          update: {
            ...(dto.monto_matricula !== undefined && { monto_matricula: dto.monto_matricula }),
            ...(dto.monto_pension !== undefined && { monto_pension: dto.monto_pension }),
            ...(dto.porcentaje_mora !== undefined && { porcentaje_mora: dto.porcentaje_mora }),
            ...(dto.numero_pensiones !== undefined && {
              numero_pensiones: dto.numero_pensiones,
            }),
            ...(dto.aplica_mora !== undefined && { aplica_mora: dto.aplica_mora }),
            ...(dto.dias_gracia !== undefined && { dias_gracia: dto.dias_gracia }),
            fecha_modificacion: new Date(),
            ...(cuotas !== undefined && {
              cronograma_pension: {
                deleteMany: {},
                create: cuotas,
              },
            }),
          },
        });
      }

      // Releer el registro actualizado
      const actualizado = await tx.anio_escolar.findUniqueOrThrow({
        where: { id },
        include: INCLUDE_CONFIGURACION,
      });

      return mapearAnio(actualizado, {
        tieneObligacionesGeneradas: (actualizado._count?.obligacion_pago ?? 0) > 0,
        tieneMatriculas: (actualizado._count?.matricula ?? 0) > 0,
      });
    });
  }

  /**
   * PATCH /anios-escolares/:id/estado
   * Cambia el estado del año escolar siguiendo las transiciones permitidas:
   *   POR_ABRIR → ACTIVO  (requiere que no haya otro año ACTIVO)
   *   ACTIVO    → CERRADO
   */
  async cambiarEstado(
    id: string,
    dto: CambiarEstadoAnioDto,
  ): Promise<AnioEscolarConConfiguracionRespuesta> {
    const { id: institucionId } = await this.obtenerInstitucion();

    return this.prisma.$transaction(async (tx) => {
      const anio = await tx.anio_escolar.findUnique({
        where: { id },
        include: INCLUDE_CONFIGURACION,
      });

      if (!anio || anio.institucion_id !== institucionId) {
        throw new NotFoundException(`Año escolar con id '${id}' no encontrado`);
      }

      const estadoActual = anio.activo;
      const estadoNuevo = dto.estado;

      // Validar transiciones permitidas
      const transicionValida =
        (estadoActual === estado_anio_escolar.POR_ABRIR &&
          estadoNuevo === estado_anio_escolar.ACTIVO) ||
        (estadoActual === estado_anio_escolar.ACTIVO &&
          estadoNuevo === estado_anio_escolar.CERRADO);

      if (!transicionValida) {
        throw new BadRequestException(
          `Transición de estado no permitida: ${estadoActual} → ${estadoNuevo}. ` +
            `Solo se permiten: POR_ABRIR → ACTIVO, ACTIVO → CERRADO.`,
        );
      }

      if (estadoNuevo === estado_anio_escolar.ACTIVO) {
        // Verificar que no haya otro año ACTIVO
        const otroActivo = await tx.anio_escolar.findFirst({
          where: {
            institucion_id: institucionId,
            activo: estado_anio_escolar.ACTIVO,
            NOT: { id },
          },
          select: { anio: true },
        });
        if (otroActivo) {
          throw new BadRequestException(
            'Ya hay un año escolar en curso. Ciérralo primero para poder iniciar el siguiente.',
          );
        }
      }

      await tx.anio_escolar.update({
        where: { id },
        data: { activo: estadoNuevo },
      });

      const actualizado = await tx.anio_escolar.findUniqueOrThrow({
        where: { id },
        include: INCLUDE_CONFIGURACION,
      });

      return mapearAnio(actualizado, {
        tieneObligacionesGeneradas: (actualizado._count?.obligacion_pago ?? 0) > 0,
        tieneMatriculas: (actualizado._count?.matricula ?? 0) > 0,
      });
    });
  }
}
