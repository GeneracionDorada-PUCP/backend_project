import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  estado_anio_escolar,
  estado_matricula,
  estado_obligacion,
  Prisma,
  tipo_pago,
} from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { AlmacenDocumentos } from '../dominio/almacen-documentos.js';
import { DocumentoMatriculaEntity } from '../dominio/documento-matricula.entity.js';
import { nombreOriginalUtf8, validarDocumentosPdf } from '../dominio/documentos-pdf.js';
import { calcularLiquidacion } from '../dominio/liquidacion.js';
import {
  MATRICULA_INCLUDE,
  MATRICULA_INCLUDE_CON_OBLIGACIONES,
  MatriculaEntity,
} from '../dominio/matricula.entity.js';
import { ArchivoSubido, FiltroMatricula } from '../dominio/matricula.types.js';
import { RepositorioSolicitudes } from '../dominio/repositorio-solicitudes.js';
import { ResultadoMatriculaEntity } from '../dominio/resultado-matricula.entity.js';
import { SeccionVacantesEntity } from '../dominio/seccion-vacantes.entity.js';
import { TarifasAnioEscolarEntity } from '../dominio/tarifas-anio-escolar.entity.js';
import {
  calcularFechaLimiteMatricula,
  fechaDeHoy,
  generarObligacionesMatricula,
} from '../dominio/obligaciones-matricula.js';
import { DIAS_PLAZO_PAGO_MATRICULA, OPCIONES_TRANSACCION } from '../matriculas.constants.js';
import { ReglasMatriculaService } from './reglas-matricula.service.js';

/** Obligaciones que todavía se pueden recalcular: las que no se pagaron ni se excluyeron. */
const ESTADOS_RECALCULABLES: estado_obligacion[] = [
  estado_obligacion.PENDIENTE,
  estado_obligacion.VENCIDO,
];

/**
 * @description Consultas y operaciones de gestión sobre las matrículas: listado, detalle,
 * vacantes, tarifas, candidatos para continuidad, porcentaje de descuento (AD-H04) y
 * documentación PDF (AD-H02).
 */
/** El motivo solo se guarda si hay descuento; sin descuento no hay nada que explicar. */
function normalizarMotivoDescuento(porcentaje: number, motivo?: string | null): string | null {
  const texto = motivo?.trim();
  return porcentaje > 0 && texto ? texto : null;
}

@Injectable()
export class MatriculasService {
  private readonly logger = new Logger(MatriculasService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly reglas: ReglasMatriculaService,
    private readonly almacen: AlmacenDocumentos,
    private readonly solicitudes: RepositorioSolicitudes,
  ) {}

  async listarAniosMatriculables(): Promise<TarifasAnioEscolarEntity[]> {
    const anios = await this.prisma.anio_escolar.findMany({
      where: { activo: { not: estado_anio_escolar.CERRADO } },
      orderBy: { anio: 'desc' },
      include: {
        configuracion_pensiones: {
          include: { cronograma_pension: { orderBy: { numero_cuota: 'asc' } } },
        },
      },
    });
    return anios.map((anio) => this.aTarifas(anio));
  }

  async obtenerTarifas(anioEscolarId: string): Promise<TarifasAnioEscolarEntity> {
    const anio = await this.prisma.anio_escolar.findUnique({
      where: { id: anioEscolarId },
      include: {
        configuracion_pensiones: {
          include: { cronograma_pension: { orderBy: { numero_cuota: 'asc' } } },
        },
      },
    });
    if (!anio) {
      throw new NotFoundException(`Año escolar con ID '${anioEscolarId}' no encontrado`);
    }
    return this.aTarifas(anio);
  }

  async listarSeccionesConVacantes(
    anioEscolarId: string,
    gradoId?: string,
  ): Promise<SeccionVacantesEntity[]> {
    return this.reglas.listarSeccionesConVacantes(anioEscolarId, gradoId);
  }

  async listar(filtro: FiltroMatricula): Promise<MatriculaEntity[]> {
    const where: Prisma.matriculaWhereInput = {
      anio_escolar_id: filtro.anioEscolarId,
      estado: filtro.estado,
      seccion_grado_anio_id: filtro.seccionGradoAnioId,
    };
    const texto = filtro.buscar?.trim();
    if (texto) {
      where.estudiante = this.filtroTextoEstudiante(texto);
    }

    const matriculas = await this.prisma.matricula.findMany({
      where,
      include: MATRICULA_INCLUDE,
      orderBy: [
        { anio_escolar: { anio: 'desc' } },
        { estudiante: { persona: { apellido_paterno: 'asc' } } },
        { estudiante: { persona: { nombres: 'asc' } } },
      ],
    });
    return matriculas.map((m) => MatriculaEntity.fromPrisma(m));
  }

  async obtener(id: string): Promise<MatriculaEntity> {
    const matricula = await this.prisma.matricula.findUnique({
      where: { id },
      include: MATRICULA_INCLUDE_CON_OBLIGACIONES,
    });
    if (!matricula) {
      throw new NotFoundException(`Matrícula con ID '${id}' no encontrada`);
    }
    return MatriculaEntity.fromPrisma(matricula);
  }

  async actualizarDescuento(
    id: string,
    porcentajeDescuento: number,
    motivoDescuento?: string,
  ): Promise<ResultadoMatriculaEntity> {
    const matricula = await this.prisma.matricula.findUnique({
      where: { id },
      include: { obligacion_pago: true },
    });
    if (!matricula) {
      throw new NotFoundException(`Matrícula con ID '${id}' no encontrada`);
    }
    if (matricula.estado === estado_matricula.ANULADA) {
      throw new UnprocessableEntityException('No se puede modificar una matrícula anulada');
    }
    if (matricula.estado === estado_matricula.RETIRADO) {
      throw new UnprocessableEntityException(
        'No se puede modificar el descuento de un estudiante retirado',
      );
    }

    const recalculables = matricula.obligacion_pago.filter(
      (o) =>
        o.tipo_pago !== tipo_pago.COBRO_ADICIONAL &&
        ESTADOS_RECALCULABLES.includes(o.estado_obligacion),
    );
    const cuotaMatricula = recalculables.find((o) => o.tipo_pago === tipo_pago.MATRICULA);

    await this.prisma.$transaction(async (tx) => {
      let montoMatricula = Number(matricula.monto_total);

      for (const obligacion of recalculables) {
        const liquidacion = calcularLiquidacion(Number(obligacion.monto_base), porcentajeDescuento);
        const montoTotal = liquidacion.montoNeto + Number(obligacion.mora_calculada);
        await tx.obligacion_pago.update({
          where: { id: obligacion.id },
          data: { descuento_aplicado: liquidacion.descuento, monto_total: montoTotal },
        });
        if (obligacion.id === cuotaMatricula?.id) {
          montoMatricula = liquidacion.montoNeto;
        }
      }

      await tx.matricula.update({
        where: { id },
        data: {
          porcentaje_descuento: porcentajeDescuento,
          motivo_descuento: normalizarMotivoDescuento(porcentajeDescuento, motivoDescuento),
          monto_total: montoMatricula,
        },
      });
    });

    this.logger.log(`Descuento de la matrícula ${id} actualizado a ${porcentajeDescuento}%`);

    const advertencias: string[] = [];
    if (!cuotaMatricula) {
      advertencias.push(
        'El derecho de matrícula ya fue pagado; el nuevo descuento se aplica a las pensiones pendientes',
      );
    }
    const pagadas = matricula.obligacion_pago.length - recalculables.length;
    if (pagadas > 0) {
      advertencias.push(`${pagadas} cobro(s) ya pagado(s) o cerrado(s) no se modificaron`);
    }

    return Object.assign(new ResultadoMatriculaEntity(), await this.obtener(id), {
      advertencias,
    });
  }

  async adjuntarDocumentos(
    id: string,
    archivos: ArchivoSubido[],
  ): Promise<DocumentoMatriculaEntity[]> {
    if (!archivos || archivos.length === 0) {
      throw new BadRequestException('Adjunte al menos un documento en formato PDF');
    }
    const matricula = await this.prisma.matricula.findUnique({
      where: { id },
      select: { estado: true },
    });
    if (!matricula) {
      throw new NotFoundException(`Matrícula con ID '${id}' no encontrada`);
    }
    if (matricula.estado === estado_matricula.ANULADA) {
      throw new UnprocessableEntityException(
        'No se pueden adjuntar documentos a una matrícula anulada',
      );
    }

    const problema = validarDocumentosPdf(archivos);
    if (problema) {
      throw new BadRequestException(problema);
    }

    const guardados: DocumentoMatriculaEntity[] = [];
    for (const archivo of archivos) {
      guardados.push(await this.almacen.guardar(id, nombreOriginalUtf8(archivo), archivo.buffer));
    }
    return guardados;
  }

  async listarDocumentos(id: string): Promise<DocumentoMatriculaEntity[]> {
    await this.verificarExiste(id);
    return this.almacen.listar(id);
  }

  async leerDocumento(id: string, nombre: string): Promise<Buffer> {
    await this.verificarExiste(id);
    const contenido = await this.almacen.leer(id, nombre);
    if (!contenido) {
      throw new NotFoundException('Documento no encontrado');
    }
    return contenido;
  }

  private async verificarExiste(id: string): Promise<void> {
    const existe = await this.prisma.matricula.count({ where: { id } });
    if (existe === 0) {
      throw new NotFoundException(`Matrícula con ID '${id}' no encontrada`);
    }
  }

  private filtroTextoEstudiante(texto: string): Prisma.estudianteWhereInput {
    return {
      OR: [
        { codigo_estudiante: { contains: texto, mode: 'insensitive' } },
        { persona: { nombres: { contains: texto, mode: 'insensitive' } } },
        { persona: { apellido_paterno: { contains: texto, mode: 'insensitive' } } },
        { persona: { apellido_materno: { contains: texto, mode: 'insensitive' } } },
        { persona: { dni: { contains: texto } } },
      ],
    };
  }

  private aTarifas(
    anio: Prisma.anio_escolarGetPayload<{
      include: { configuracion_pensiones: { include: { cronograma_pension: true } } };
    }>,
  ): TarifasAnioEscolarEntity {
    const configuracion = anio.configuracion_pensiones;
    return {
      anioEscolarId: anio.id,
      anio: anio.anio,
      estado: anio.activo,
      configurado: configuracion !== null,
      montoMatricula: configuracion ? Number(configuracion.monto_matricula) : null,
      montoPension: configuracion ? Number(configuracion.monto_pension) : null,
      numeroPensiones: configuracion?.numero_pensiones ?? null,
      cronograma: (configuracion?.cronograma_pension ?? []).map((c) => ({
        numeroCuota: c.numero_cuota,
        concepto: c.concepto,
        fechaVencimiento: c.fecha_vencimiento,
      })),
    };
  }

  async buscarApoderados(criterio: string) {
    if (!criterio || criterio.trim().length < 2) {
      return [];
    }

    const termino = criterio.trim();

    const apoderados = await this.prisma.apoderado.findMany({
      where: {
        persona: {
          OR: [
            { dni: { contains: termino, mode: 'insensitive' } },
            { nombres: { contains: termino, mode: 'insensitive' } },
            { apellido_paterno: { contains: termino, mode: 'insensitive' } },
            { apellido_materno: { contains: termino, mode: 'insensitive' } },
          ],
        },
      },
      include: {
        persona: {
          include: {
            cuenta_usuario: true,
          },
        },
      },
      take: 5,
    });

    return apoderados.map((a) => ({
      apoderadoId: a.id,
      personaId: a.persona.id,
      dni: a.persona.dni,
      nombreCompleto:
        `${a.persona.nombres} ${a.persona.apellido_paterno} ${a.persona.apellido_materno || ''}`.trim(),
      correo: a.persona.cuenta_usuario?.correo_acceso || a.persona.correo || 'Sin correo',
      telefono: a.persona.telefono || 'Sin teléfono',
    }));
  }

  async confirmarFicha(id: string): Promise<MatriculaEntity> {
    const matricula = await this.prisma.matricula.findUnique({
      where: { id },
      include: MATRICULA_INCLUDE,
    });
    if (!matricula) {
      throw new NotFoundException(`Matrícula con ID '${id}' no encontrada`);
    }
    if (matricula.anio_escolar.activo !== estado_anio_escolar.POR_ABRIR) {
      throw new UnprocessableEntityException(
        'La confirmación de ficha solo aplica para años escolares en estado POR_ABRIR',
      );
    }
    if (matricula.estado !== estado_matricula.PENDIENTE) {
      throw new UnprocessableEntityException(
        'Solo se puede confirmar una matrícula en estado PENDIENTE',
      );
    }
    if (matricula.obligacion_pago.length > 0) {
      throw new UnprocessableEntityException(
        'La matrícula ya tiene obligaciones de pago generadas',
      );
    }
    if (matricula.fecha_conformidad !== null) {
      throw new UnprocessableEntityException(
        'La ficha de esta matrícula ya cuenta con conformidad',
      );
    }

    const actualizada = await this.prisma.matricula.update({
      where: { id },
      data: {
        fecha_conformidad: new Date(),
        fecha_modificacion: new Date(),
      },
      include: MATRICULA_INCLUDE,
    });

    this.logger.log(
      `Ficha de matrícula ${id} confirmada por el apoderado (avanza a PENDIENTE_VALIDACION_DESCUENTO)`,
    );
    return MatriculaEntity.fromPrisma(actualizada);
  }

  async aprobarFicha(id: string): Promise<MatriculaEntity> {
    const matricula = await this.prisma.matricula.findUnique({
      where: { id },
      include: MATRICULA_INCLUDE,
    });
    if (!matricula) {
      throw new NotFoundException(`Matrícula con ID '${id}' no encontrada`);
    }
    if (matricula.anio_escolar.activo !== estado_anio_escolar.POR_ABRIR) {
      throw new UnprocessableEntityException(
        'La aprobación de ficha solo aplica para años escolares en estado POR_ABRIR',
      );
    }
    if (matricula.estado !== estado_matricula.PENDIENTE) {
      throw new UnprocessableEntityException(
        'Solo se puede aprobar la ficha de una matrícula en estado PENDIENTE',
      );
    }
    if (matricula.obligacion_pago.length > 0) {
      throw new UnprocessableEntityException(
        'La matrícula ya tiene obligaciones de pago generadas',
      );
    }
    if (matricula.fecha_conformidad !== null) {
      throw new UnprocessableEntityException(
        'La ficha de esta matrícula ya cuenta con aprobación o conformidad',
      );
    }

    const fichaModificacion = matricula.estudiante.ficha_complementaria?.fecha_modificacion;
    const fueModificada =
      fichaModificacion !== null &&
      fichaModificacion !== undefined &&
      new Date(fichaModificacion).getTime() > new Date(matricula.fecha_registro).getTime();

    if (!fueModificada) {
      throw new UnprocessableEntityException(
        'La ficha no presenta modificaciones del apoderado posteriores a la fecha de registro',
      );
    }

    const actualizada = await this.prisma.matricula.update({
      where: { id },
      data: {
        fecha_conformidad: new Date(),
        fecha_modificacion: new Date(),
      },
      include: MATRICULA_INCLUDE,
    });

    this.logger.log(
      `Ficha de matrícula ${id} aprobada por el admin (avanza a PENDIENTE_VALIDACION_DESCUENTO)`,
    );
    return MatriculaEntity.fromPrisma(actualizada);
  }

  async actualizarDescuentosMasivos(
    items: Array<{
      matricula_id?: string;
      matriculaId?: string;
      porcentaje_descuento?: number;
      porcentajeDescuento?: number;
      motivoDescuento?: string;
    }>,
  ): Promise<{ actualizados: number; matriculas: MatriculaEntity[] }> {
    if (!items || items.length === 0) {
      throw new BadRequestException('Debe proporcionar al menos una matrícula para actualizar');
    }

    const matriculasActualizadas: MatriculaEntity[] = [];

    await this.prisma.$transaction(async (tx) => {
      for (const item of items) {
        const id = item.matricula_id ?? item.matriculaId;
        const porcentaje = item.porcentaje_descuento ?? item.porcentajeDescuento;

        if (!id) {
          throw new BadRequestException('Cada elemento debe contener matricula_id o matriculaId');
        }
        if (porcentaje === undefined || porcentaje === null || porcentaje < 0 || porcentaje > 100) {
          throw new BadRequestException(
            `El porcentaje de descuento para la matrícula '${id}' debe estar entre 0 y 100`,
          );
        }

        const matricula = await tx.matricula.findUnique({
          where: { id },
          include: {
            anio_escolar: { select: { activo: true } },
            obligacion_pago: { select: { id: true } },
          },
        });
        if (!matricula) {
          throw new NotFoundException(`Matrícula con ID '${id}' no encontrada`);
        }
        if (matricula.anio_escolar.activo !== estado_anio_escolar.POR_ABRIR) {
          throw new UnprocessableEntityException(
            `La matrícula '${id}' no pertenece a un año escolar POR_ABRIR`,
          );
        }
        if (matricula.estado !== estado_matricula.PENDIENTE) {
          throw new UnprocessableEntityException(
            `La matrícula '${id}' no está en estado PENDIENTE`,
          );
        }
        if (matricula.fecha_conformidad === null) {
          throw new UnprocessableEntityException(
            `La matrícula '${id}' no cuenta con conformidad de ficha (aún no está en etapa PENDIENTE_VALIDACION_DESCUENTO)`,
          );
        }
        if (matricula.obligacion_pago.length > 0) {
          throw new UnprocessableEntityException(
            `La matrícula '${id}' ya tiene obligaciones de pago generadas`,
          );
        }

        const actualizada = await tx.matricula.update({
          where: { id },
          data: {
            porcentaje_descuento: porcentaje,
            motivo_descuento: normalizarMotivoDescuento(porcentaje, item.motivoDescuento),
            fecha_modificacion: new Date(),
          },
          include: MATRICULA_INCLUDE,
        });

        matriculasActualizadas.push(MatriculaEntity.fromPrisma(actualizada));
      }
    }, OPCIONES_TRANSACCION);

    this.logger.log(
      `Descuentos masivos actualizados para ${matriculasActualizadas.length} matrícula(s)`,
    );
    return {
      actualizados: matriculasActualizadas.length,
      matriculas: matriculasActualizadas,
    };
  }

  /**
   * Endpoint POST /matriculas/aprobar-descuentos (Admin)
   * Asigna automáticamente la sección con mayor cantidad de vacantes libres (si aún no tiene sección),
   * genera sus registros en obligacion_pago aplicando el descuento final y avanza a PENDIENTE_PAGO.
   */
  async aprobarDescuentos(matriculaIds?: string[]): Promise<{
    procesadas: number;
    matriculas: MatriculaEntity[];
  }> {
    const where: Prisma.matriculaWhereInput = {
      estado: estado_matricula.PENDIENTE,
      fecha_conformidad: { not: null },
      obligacion_pago: { none: {} },
      anio_escolar: { activo: estado_anio_escolar.POR_ABRIR },
    };

    if (matriculaIds && matriculaIds.length > 0) {
      where.id = { in: matriculaIds };
    }

    const candidatos = await this.prisma.matricula.findMany({
      where,
      include: {
        anio_escolar: true,
      },
    });

    if (matriculaIds && matriculaIds.length > 0 && candidatos.length !== matriculaIds.length) {
      const encontrados = new Set(candidatos.map((c) => c.id));
      const faltantes = matriculaIds.filter((id) => !encontrados.has(id));
      throw new UnprocessableEntityException(
        `Las siguientes matrículas no existen o no están en etapa PENDIENTE_VALIDACION_DESCUENTO: ${faltantes.join(', ')}`,
      );
    }

    const matriculasProcesadas: MatriculaEntity[] = [];

    for (const matricula of candidatos) {
      const anio = matricula.anio_escolar;
      const hoy = fechaDeHoy();
      const tarifas = await this.reglas.obtenerTarifas(anio.id, anio.anio);
      const fechaLimite = calcularFechaLimiteMatricula(
        anio.fecha_inicio,
        fechaDeHoy(),
        DIAS_PLAZO_PAGO_MATRICULA,
      );
      const obligaciones = generarObligacionesMatricula(
        tarifas,
        Number(matricula.porcentaje_descuento),
        fechaLimite,
        hoy,
      );

      // Determinar grado destino para asignar la sección más libre si aún no tiene sección
      let gradoDestinoId: string | null = null;
      if (!matricula.seccion_grado_anio_id) {
        const solicitud = await this.solicitudes.obtenerUltimaSolicitud(matricula.id);
        if (solicitud?.gradoDestinoId) {
          gradoDestinoId = solicitud.gradoDestinoId;
        } else {
          const [origen] = await this.reglas.buscarOrigenesContinuidad(anio, [
            matricula.estudiante_id,
          ]);
          gradoDestinoId = origen?.gradoDestino?.id ?? null;
        }
      }

      const actualizada = await this.prisma.$transaction(async (tx) => {
        let seccionAsignadaId = matricula.seccion_grado_anio_id;
        if (!seccionAsignadaId && gradoDestinoId) {
          const equilibrada = await this.reglas.asignarSeccionEquilibrada(
            tx,
            anio.id,
            gradoDestinoId,
          );
          seccionAsignadaId = equilibrada.id;
        }

        await tx.obligacion_pago.createMany({
          data: obligaciones.map((o) => ({
            matricula_id: matricula.id,
            anio_escolar_id: anio.id,
            concepto: o.concepto,
            tipo_pago: o.tipoPago,
            numero_cuota: o.numeroCuota,
            monto_base: o.montoBase,
            descuento_aplicado: o.descuento,
            mora_calculada: 0,
            monto_total: o.montoTotal,
            fecha_limite_pago: o.fechaLimitePago,
          })),
        });

        return tx.matricula.update({
          where: { id: matricula.id },
          data: {
            ...(seccionAsignadaId ? { seccion_grado_anio_id: seccionAsignadaId } : {}),
            monto_total: obligaciones[0].montoTotal,
            fecha_modificacion: new Date(),
          },
          include: MATRICULA_INCLUDE,
        });
      }, OPCIONES_TRANSACCION);

      matriculasProcesadas.push(MatriculaEntity.fromPrisma(actualizada));
    }

    this.logger.log(
      `Aprobación de descuentos ejecutada: ${matriculasProcesadas.length} matrícula(s) avanzan a PENDIENTE_PAGO`,
    );
    return {
      procesadas: matriculasProcesadas.length,
      matriculas: matriculasProcesadas,
    };
  }
}
