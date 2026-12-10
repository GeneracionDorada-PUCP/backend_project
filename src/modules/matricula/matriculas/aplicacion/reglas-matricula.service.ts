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

export interface GradoOrdenado {
  id: string;
  nombre: string;
}

export interface OrigenContinuidad {
  matriculaOrigenId: string;
  estudianteId: string;
  estadoOrigen: estado_matricula;
  gradoOrigen: GradoOrdenado | null;
  seccionOrigenNombre: string | null;
  porcentajeDescuento: number;
  repite: boolean;
  resultadoPromocion: tipo_resultado_promocion | null;
  bloqueoAcademico: string | null;
  gradoDestino: GradoOrdenado | null;
}

@Injectable()
export class ReglasMatriculaService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Año escolar del proceso de matrícula. Si no se indica uno, se toma el año ACTIVO (año en curso)
   * y, si no hay ninguno activo, el próximo año POR_ABRIR.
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

  async obtenerAnioOrigen(destino: anio_escolar): Promise<anio_escolar | null> {
    return this.prisma.anio_escolar.findFirst({
      where: { institucion_id: destino.institucion_id, anio: { lt: destino.anio } },
      orderBy: { anio: 'desc' },
    });
  }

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
   * Bloquea la sección y verifica que tenga vacante. La matrícula que se asigna no cuenta contra
   * el aforo (puede tener ya esa sección registrada).
   */
  async reservarVacante(
    tx: Prisma.TransactionClient,
    seccionGradoAnioId: string,
    matriculaId?: string,
  ): Promise<void> {
    const filas = await tx.$queryRaw<Array<{ aforo: number }>>`
      SELECT aforo FROM seccion_grado_anio WHERE id = ${seccionGradoAnioId}::uuid FOR UPDATE`;
    if (filas.length === 0) {
      throw new NotFoundException(`Sección con ID '${seccionGradoAnioId}' no encontrada`);
    }

    const ocupadas = await tx.matricula.count({
      where: {
        seccion_grado_anio_id: seccionGradoAnioId,
        estado: { notIn: ESTADOS_MATRICULA_SIN_VACANTE },
        ...(matriculaId ? { id: { not: matriculaId } } : {}),
      },
    });
    if (ocupadas >= Number(filas[0].aforo)) {
      throw new UnprocessableEntityException(
        'La sección elegida ya no tiene vacantes disponibles; elija otra sección',
      );
    }
  }

  /**
   * Asigna automáticamente la sección con mayor cantidad de vacantes libres dentro de un grado
   * y año escolar, bloqueando las filas con FOR UPDATE para evitar sobrepasar el aforo.
   * Si todas las secciones tienen igual cantidad de vacantes libres, elige la primera alfabéticamente.
   */
  async asignarSeccionEquilibrada(
    tx: Prisma.TransactionClient,
    anioEscolarId: string,
    gradoId: string,
  ): Promise<{ id: string; nombre: string }> {
    const secciones = await tx.$queryRaw<Array<{ id: string; nombre: string; aforo: number }>>`
      SELECT id, nombre, aforo
      FROM seccion_grado_anio
      WHERE anio_escolar_id = ${anioEscolarId}::uuid
        AND grado_id = ${gradoId}::uuid
      ORDER BY nombre ASC
      FOR UPDATE`;

    if (secciones.length === 0) {
      throw new UnprocessableEntityException(
        'El grado seleccionado no tiene secciones configuradas para este año escolar',
      );
    }

    const conteos = await tx.matricula.groupBy({
      by: ['seccion_grado_anio_id'],
      where: {
        seccion_grado_anio_id: { in: secciones.map((s) => s.id) },
        estado: { notIn: ESTADOS_MATRICULA_SIN_VACANTE },
      },
      _count: { _all: true },
    });

    const ocupadasPorSeccion = new Map(
      conteos
        .filter((c): c is typeof c & { seccion_grado_anio_id: string } =>
          Boolean(c.seccion_grado_anio_id),
        )
        .map((c) => [c.seccion_grado_anio_id, c._count._all]),
    );

    const candidatas = secciones
      .map((s) => ({
        id: s.id,
        nombre: s.nombre,
        vacantes: Number(s.aforo) - (ocupadasPorSeccion.get(s.id) ?? 0),
      }))
      .filter((s) => s.vacantes > 0)
      .sort((a, b) => b.vacantes - a.vacantes || a.nombre.localeCompare(b.nombre));

    if (candidatas.length === 0) {
      throw new UnprocessableEntityException(
        'No quedan vacantes disponibles en ninguna sección del grado seleccionado',
      );
    }

    return { id: candidatas[0].id, nombre: candidatas[0].nombre };
  }

  async obtenerGradosOrdenados(): Promise<GradoOrdenado[]> {
    return this.prisma.grado.findMany({
      where: { vigente: true, fecha_eliminacion: null },
      orderBy: [{ edad_inferior: 'asc' }, { nombre: 'asc' }],
      select: { id: true, nombre: true },
    });
  }

  async obtenerGrado(gradoId: string): Promise<GradoOrdenado | null> {
    const grados = await this.obtenerGradosOrdenados();
    return grados.find((g) => g.id === gradoId) ?? null;
  }

  async obtenerGradoSiguiente(gradoId: string): Promise<GradoOrdenado | null> {
    const grados = await this.obtenerGradosOrdenados();
    return this.siguienteEn(grados, gradoId);
  }

  siguienteEn(grados: GradoOrdenado[], gradoId: string): GradoOrdenado | null {
    const indice = grados.findIndex((g) => g.id === gradoId);
    if (indice < 0 || indice === grados.length - 1) {
      return null;
    }
    return grados[indice + 1];
  }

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
      const deuda = vencidas.reduce((total, o) => total + Number(o.monto_total), 0);
      impedimentos.push(
        `Tiene ${vencidas.length} pago(s) vencido(s) por S/ ${deuda.toFixed(2)} en total`,
      );
    }

    return impedimentos;
  }
}
