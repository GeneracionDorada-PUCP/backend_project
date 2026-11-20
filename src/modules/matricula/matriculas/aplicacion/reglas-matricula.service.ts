import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import {
  anio_escolar,
  estado_anio_escolar,
  estado_matricula,
  estado_obligacion,
  Prisma,
  seccion_grado_anio,
  tipo_resultado_promocion,
} from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { evaluarResultadoPromocion } from '../dominio/continuidad.js';
import { ESTADOS_MATRICULA_SIN_VACANTE } from '../matriculas.constants.js';
import { fechaDeHoy, TarifasMatricula } from '../dominio/obligaciones-matricula.js';
import { SeccionVacantesEntity } from '../dominio/seccion-vacantes.entity.js';

/**
 * @description Grado vigente con su posición en la secuencia de la secundaria
 */
export interface GradoOrdenado {
  id: string;
  nombre: string;
}

/**
 * @description Matrícula del año anterior desde la que un estudiante continúa (AD-H01)
 */
export interface OrigenContinuidad {
  matriculaOrigenId: string;
  estudianteId: string;
  estadoOrigen: estado_matricula;
  gradoOrigen: GradoOrdenado | null;
  seccionOrigenNombre: string | null;
  porcentajeDescuento: number;
  /** Repite el grado porque el módulo Académico registró PERMANECE (o NO_PROMOVIDO). */
  repite: boolean;
  /** Resultado de promoción del año de origen (AC-H27); null si aún no se registró. */
  resultadoPromocion: tipo_resultado_promocion | null;
  /** Motivo académico por el que todavía no puede continuar; null si puede hacerlo. */
  bloqueoAcademico: string | null;
  /** Grado que le corresponde en el año del proceso; null si culminó la secundaria. */
  gradoDestino: GradoOrdenado | null;
}

/**
 * @description Reglas de negocio compartidas por los procesos y consultas de matrícula:
 * años escolares matriculables, tarifas vigentes, vacantes por sección, secuencia de grados e
 * impedimentos administrativos para la continuidad.
 */
@Injectable()
export class ReglasMatriculaService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Año escolar del proceso de matrícula. Si no se indica uno, se toma el año activo (en el que el
   * colegio registra a los alumnos) y, si no hay, el próximo año por abrir.
   *
   * @param anioEscolarId año elegido por el usuario, opcional
   */
  async obtenerAnioProceso(anioEscolarId?: string): Promise<anio_escolar> {
    if (anioEscolarId) {
      return this.obtenerAnioMatriculable(anioEscolarId);
    }
    const anios = await this.prisma.anio_escolar.findMany({
      where: { activo: { not: estado_anio_escolar.CERRADO } },
      orderBy: { anio: 'asc' },
    });
    const porAbrir = anios.find((a) => a.activo === estado_anio_escolar.POR_ABRIR);
    const activo = [...anios].reverse().find((a) => a.activo === estado_anio_escolar.ACTIVO);
    const anio = porAbrir ?? activo;
    if (!anio) {
      throw new UnprocessableEntityException(
        'No hay un año escolar abierto para matrículas; comuníquese con la Dirección',
      );
    }
    return anio;
  }

  /**
   * Año escolar inmediatamente anterior al del proceso, del que vienen los estudiantes que
   * continúan. Devuelve null si no existe (por ejemplo, el primer año del sistema).
   */
  async obtenerAnioOrigen(destino: anio_escolar): Promise<anio_escolar | null> {
    return this.prisma.anio_escolar.findFirst({
      where: { institucion_id: destino.institucion_id, anio: { lt: destino.anio } },
      orderBy: { anio: 'desc' },
    });
  }

  /**
   * Matrículas del año anterior desde las que los estudiantes pueden continuar, con el grado
   * que les corresponde en el año del proceso (el siguiente, o el mismo si no fue promovido).
   *
   * @param destino año escolar del proceso
   * @param estudianteIds limita la búsqueda a estos estudiantes (portal del apoderado)
   */
  async buscarOrigenesContinuidad(
    destino: anio_escolar,
    estudianteIds?: string[],
  ): Promise<OrigenContinuidad[]> {
    const origen = await this.obtenerAnioOrigen(destino);
    if (!origen) {
      return [];
    }

    const matriculas = await this.prisma.matricula.findMany({
      where: {
        anio_escolar_id: origen.id,
        // Un estudiante retirado o con matrícula anulada no continúa al año siguiente
        estado: { notIn: ESTADOS_MATRICULA_SIN_VACANTE },
        estudiante: { fecha_eliminacion: null },
        ...(estudianteIds ? { estudiante_id: { in: estudianteIds } } : {}),
      },
      include: {
        seccion_grado_anio: {
          select: { nombre: true, grado: { select: { id: true, nombre: true } } },
        },
        resultado_promocion: { select: { resultado: true } },
      },
    });
    const grados = await this.obtenerGradosOrdenados();

    return matriculas.map((m) => {
      const gradoOrigen = m.seccion_grado_anio?.grado ?? null;
      const resultadoPromocion = m.resultado_promocion?.resultado ?? null;
      const { repite, bloqueo } = evaluarResultadoPromocion(resultadoPromocion);
      let gradoDestino: GradoOrdenado | null = null;
      if (gradoOrigen) {
        gradoDestino = repite ? gradoOrigen : this.siguienteEn(grados, gradoOrigen.id);
      }
      return {
        matriculaOrigenId: m.id,
        estudianteId: m.estudiante_id,
        estadoOrigen: m.estado,
        gradoOrigen,
        seccionOrigenNombre: m.seccion_grado_anio?.nombre ?? null,
        porcentajeDescuento: Number(m.porcentaje_descuento),
        repite,
        resultadoPromocion,
        bloqueoAcademico: bloqueo,
        gradoDestino,
      };
    });
  }

  /**
   * Secciones de un año escolar con aforo, matriculados y vacantes (AD-H02 criterio 2). Las
   * solicitudes que aún no tienen sección no ocupan vacante.
   *
   * @param anioEscolarId id del año escolar
   * @param gradoId filtra por grado si se indica
   */
  async listarSeccionesConVacantes(
    anioEscolarId: string,
    gradoId?: string,
  ): Promise<SeccionVacantesEntity[]> {
    const secciones = await this.prisma.seccion_grado_anio.findMany({
      where: { anio_escolar_id: anioEscolarId, ...(gradoId ? { grado_id: gradoId } : {}) },
      include: {
        grado: { select: { id: true, nombre: true, edad_inferior: true } },
        _count: {
          select: { matricula: { where: { estado: { notIn: ESTADOS_MATRICULA_SIN_VACANTE } } } },
        },
      },
      orderBy: [{ grado: { edad_inferior: 'asc' } }, { nombre: 'asc' }],
    });

    return secciones.map((s) => ({
      id: s.id,
      nombre: s.nombre,
      gradoId: s.grado.id,
      gradoNombre: s.grado.nombre,
      aforo: s.aforo,
      matriculados: s._count.matricula,
      vacantes: Math.max(s.aforo - s._count.matricula, 0),
    }));
  }

  /**
   * Devuelve el año escolar si admite matrículas (por abrir o activo)
   *
   * @param anioEscolarId id del año escolar
   */
  async obtenerAnioMatriculable(anioEscolarId: string): Promise<anio_escolar> {
    const anio = await this.prisma.anio_escolar.findUnique({ where: { id: anioEscolarId } });
    if (!anio) {
      throw new NotFoundException(`Año escolar con ID '${anioEscolarId}' no encontrado`);
    }
    if (anio.activo === estado_anio_escolar.CERRADO) {
      throw new UnprocessableEntityException(
        `El año escolar ${anio.anio} está cerrado y no admite matrículas`,
      );
    }
    return anio;
  }

  /**
   * Lee las tarifas vigentes del año (monto de matrícula, pensión y cronograma). Sin ellas no se
   * puede liquidar la matrícula, por eso su ausencia es un error de negocio.
   *
   * @param anioEscolarId id del año escolar
   * @param anio año lectivo, usado en el concepto de la cuota
   */
  async obtenerTarifas(anioEscolarId: string, anio: number): Promise<TarifasMatricula> {
    const configuracion = await this.prisma.configuracion_pensiones.findUnique({
      where: { anio_escolar_id: anioEscolarId },
      include: { cronograma_pension: { orderBy: { numero_cuota: 'asc' } } },
    });
    if (!configuracion) {
      throw new UnprocessableEntityException(
        `El año escolar ${anio} no tiene configurados el monto de matrícula y las pensiones`,
      );
    }
    return {
      anio,
      montoMatricula: Number(configuracion.monto_matricula),
      montoPension: Number(configuracion.monto_pension),
      cronograma: configuracion.cronograma_pension.map((c) => ({
        numeroCuota: c.numero_cuota,
        concepto: c.concepto,
        fechaVencimiento: c.fecha_vencimiento,
      })),
    };
  }

  /**
   * Devuelve la sección si pertenece al año escolar indicado
   */
  async obtenerSeccionDelAnio(
    seccionGradoAnioId: string,
    anioEscolarId: string,
  ): Promise<seccion_grado_anio> {
    const seccion = await this.prisma.seccion_grado_anio.findUnique({
      where: { id: seccionGradoAnioId },
    });
    if (!seccion) {
      throw new NotFoundException(`Sección con ID '${seccionGradoAnioId}' no encontrada`);
    }
    if (seccion.anio_escolar_id !== anioEscolarId) {
      throw new UnprocessableEntityException(
        'La sección elegida no pertenece al año escolar de la matrícula',
      );
    }
    return seccion;
  }

  /**
   * Bloquea la fila de la sección hasta que termine la transacción y verifica que quede al
   * menos una vacante. El bloqueo evita que dos matrículas simultáneas ocupen la última vacante.
   * La vacante se descuenta (-1) al insertar la matrícula, porque las vacantes se calculan
   * como aforo menos matrículas vigentes.
   *
   * @param tx cliente de la transacción en curso
   * @param seccionGradoAnioId id de la sección
   */
  async reservarVacante(tx: Prisma.TransactionClient, seccionGradoAnioId: string): Promise<void> {
    const filas = await tx.$queryRaw<Array<{ aforo: number }>>`
      SELECT aforo FROM seccion_grado_anio WHERE id = ${seccionGradoAnioId}::uuid FOR UPDATE`;
    if (filas.length === 0) {
      throw new NotFoundException(`Sección con ID '${seccionGradoAnioId}' no encontrada`);
    }

    const ocupadas = await tx.matricula.count({
      where: {
        seccion_grado_anio_id: seccionGradoAnioId,
        estado: { notIn: ESTADOS_MATRICULA_SIN_VACANTE },
      },
    });
    if (ocupadas >= Number(filas[0].aforo)) {
      throw new UnprocessableEntityException(
        'La sección elegida ya no tiene vacantes disponibles; elija otra sección',
      );
    }
  }

  /**
   * Grados vigentes ordenados de menor a mayor según la edad de ingreso
   */
  async obtenerGradosOrdenados(): Promise<GradoOrdenado[]> {
    return this.prisma.grado.findMany({
      where: { vigente: true, fecha_eliminacion: null },
      orderBy: [{ edad_inferior: 'asc' }, { nombre: 'asc' }],
      select: { id: true, nombre: true },
    });
  }

  /**
   * Devuelve un grado vigente por su id, o null si no existe
   */
  async obtenerGrado(gradoId: string): Promise<GradoOrdenado | null> {
    const grados = await this.obtenerGradosOrdenados();
    return grados.find((g) => g.id === gradoId) ?? null;
  }

  /**
   * Devuelve el grado siguiente en la secuencia, o null si es el último (culmina la secundaria)
   */
  async obtenerGradoSiguiente(gradoId: string): Promise<GradoOrdenado | null> {
    const grados = await this.obtenerGradosOrdenados();
    return this.siguienteEn(grados, gradoId);
  }

  /**
   * Busca el grado siguiente dentro de una lista ya ordenada
   */
  siguienteEn(grados: GradoOrdenado[], gradoId: string): GradoOrdenado | null {
    const indice = grados.findIndex((g) => g.id === gradoId);
    if (indice < 0 || indice === grados.length - 1) {
      return null;
    }
    return grados[indice + 1];
  }

  /**
   * Impedimentos administrativos críticos que bloquean la continuidad (AD-H01 criterio 3):
   * matrícula de origen sin pagar o retirada, deudas vencidas del estudiante y un resultado de
   * promoción (AC-H27) que todavía no permite continuar.
   *
   * @param estudianteId id del estudiante
   * @param origen matrícula del año de origen
   * @returns lista de impedimentos en lenguaje del usuario; vacía si no hay ninguno
   */
  async buscarImpedimentos(
    estudianteId: string,
    origen: { id: string; estado: estado_matricula },
  ): Promise<string[]> {
    const impedimentos: string[] = [];

    if (origen.estado === estado_matricula.PENDIENTE) {
      impedimentos.push(
        'La matrícula del año de origen no está confirmada (pago de matrícula pendiente)',
      );
    }
    if (origen.estado === estado_matricula.RETIRADO) {
      impedimentos.push('El estudiante fue retirado del colegio en el año de origen');
    }

    const resultado = await this.prisma.resultado_promocion.findUnique({
      where: { matricula_id: origen.id },
      select: { resultado: true },
    });
    const { bloqueo } = evaluarResultadoPromocion(resultado?.resultado);
    if (bloqueo) {
      impedimentos.push(bloqueo);
    }

    const vencidas = await this.prisma.obligacion_pago.findMany({
      where: {
        matricula: { estudiante_id: estudianteId, estado: { not: estado_matricula.ANULADA } },
        OR: [
          { estado_obligacion: estado_obligacion.VENCIDO },
          {
            estado_obligacion: estado_obligacion.PENDIENTE,
            fecha_limite_pago: { lt: fechaDeHoy() },
          },
        ],
      },
      select: { monto_total: true },
    });

    if (vencidas.length > 0) {
      // monto_total ya incluye la mora calculada (base - descuento + mora)
      const deuda = vencidas.reduce((total, o) => total + Number(o.monto_total), 0);
      impedimentos.push(
        `Tiene ${vencidas.length} pago(s) vencido(s) por S/ ${deuda.toFixed(2)} en total`,
      );
    }

    return impedimentos;
  }
}
