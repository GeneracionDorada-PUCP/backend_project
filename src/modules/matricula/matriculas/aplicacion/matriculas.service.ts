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
import { ResultadoMatriculaEntity } from '../dominio/resultado-matricula.entity.js';
import { SeccionVacantesEntity } from '../dominio/seccion-vacantes.entity.js';
import { TarifasAnioEscolarEntity } from '../dominio/tarifas-anio-escolar.entity.js';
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
@Injectable()
export class MatriculasService {
  private readonly logger = new Logger(MatriculasService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly reglas: ReglasMatriculaService,
    private readonly almacen: AlmacenDocumentos,
  ) {}

  /**
   * Años escolares que admiten matrícula (por abrir o activos) con sus tarifas vigentes
   */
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

  /**
   * Tarifas vigentes de un año escolar (configuración de matrícula y pensiones)
   *
   * @param anioEscolarId id del año escolar
   */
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

  /**
   * Secciones de un año escolar con aforo, matriculados y vacantes (AD-H02 criterio 2)
   *
   * @param anioEscolarId id del año escolar
   * @param gradoId filtra por grado si se indica
   */
  async listarSeccionesConVacantes(
    anioEscolarId: string,
    gradoId?: string,
  ): Promise<SeccionVacantesEntity[]> {
    return this.reglas.listarSeccionesConVacantes(anioEscolarId, gradoId);
  }

  /**
   * Lista las matrículas según los filtros indicados
   */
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

  /**
   * Detalle de una matrícula con su compromiso de pago
   *
   * @param id id de la matrícula
   */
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

  /**
   * Registra un nuevo porcentaje de descuento y recalcula la cuota de matrícula y las pensiones
   * que aún no se pagaron (AD-H04 criterios 2 y 3). Los cobros pagados no se modifican.
   *
   * @param id id de la matrícula
   * @param porcentajeDescuento nuevo porcentaje entre 0 y 100
   */
  async actualizarDescuento(
    id: string,
    porcentajeDescuento: number,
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
        data: { porcentaje_descuento: porcentajeDescuento, monto_total: montoMatricula },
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

  /**
   * Guarda la documentación PDF de la matrícula (AD-H02 criterio 1). Se valida el tipo, la
   * firma del archivo y el tamaño de cada documento antes de guardar cualquiera de ellos.
   *
   * @param id id de la matrícula
   * @param archivos archivos recibidos
   */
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

  /**
   * Lista los documentos de una matrícula
   */
  async listarDocumentos(id: string): Promise<DocumentoMatriculaEntity[]> {
    await this.verificarExiste(id);
    return this.almacen.listar(id);
  }

  /**
   * Devuelve el contenido de un documento de la matrícula
   */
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
  /**
   * Busca apoderados registrados en la base de datos por DNI, Nombres o Apellidos.
   * Usado en el módulo administrativo para vincular un estudiante a un apoderado existente (hermanos).
   *
   * @param criterio Término de búsqueda (DNI, nombres o apellidos)
   */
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
}
