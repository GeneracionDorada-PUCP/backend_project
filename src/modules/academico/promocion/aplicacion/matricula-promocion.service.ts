import { Injectable, Logger, UnprocessableEntityException } from '@nestjs/common';
import { estado_anio_escolar, estado_matricula, tipo_resultado_promocion } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';

@Injectable()
export class MatriculaPromocionService {
  private readonly logger = new Logger(MatriculaPromocionService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ejecuta el disparador de matrícula POR_ABRIR cuando se registra un resultado_promocion.
   * Solo actúa si:
   * - matricula.estado !== 'RETIRADO' && !== 'ANULADA'
   * - resultado es 'PROMOVIDO' o 'NO_PROMOVIDO'
   * - El año de la matrícula es ACTIVO
   */
  async dispararMatriculaSiguienteAnio(matriculaId: string): Promise<void> {
    const matricula = await this.prisma.matricula.findUnique({
      where: { id: matriculaId },
      include: {
        anio_escolar: true,
        seccion_grado_anio: {
          include: { grado: true },
        },
        resultado_promocion: { select: { resultado: true } },
      },
    });
if (!matricula) {
      return;
    }
    if (
      matricula.estado === estado_matricula.RETIRADO ||
      matricula.estado === estado_matricula.ANULADA
    ) {
      return;
    }
    if (matricula.anio_escolar.activo !== estado_anio_escolar.ACTIVO) {
      return;
    }

    const resultado = matricula.resultado_promocion?.resultado;
    if (
      !resultado ||
      (resultado !== tipo_resultado_promocion.PROMOVIDO &&
        resultado !== tipo_resultado_promocion.NO_PROMOVIDO)
    ) {
      return;
    }

    // Buscar el año POR_ABRIR de la misma institución
    const anioPorAbrir = await this.prisma.anio_escolar.findFirst({
      where: {
        institucion_id: matricula.anio_escolar.institucion_id,
        activo: estado_anio_escolar.POR_ABRIR,
        anio: { gt: matricula.anio_escolar.anio },
      },
      orderBy: { anio: 'asc' },
    });

    if (!anioPorAbrir) {
      return;
    }

    // Determinar el grado destino
    let gradoDestinoId: string | null = null;
    if (resultado === tipo_resultado_promocion.NO_PROMOVIDO) {
      // Mismo grado
      gradoDestinoId = matricula.seccion_grado_anio?.grado_id ?? null;
    } else {
      // PROMOVIDO: buscar el grado siguiente
      if (matricula.seccion_grado_anio?.grado) {
        const gradoActual = matricula.seccion_grado_anio.grado;
        const todosGrados = await this.prisma.grado.findMany({
          where: { vigente: true, fecha_eliminacion: null },
          orderBy: [{ edad_inferior: 'asc' }, { nombre: 'asc' }],
          select: { id: true },
        });
        const indiceActual = todosGrados.findIndex((g) => g.id === gradoActual.id);
        if (indiceActual !== -1 && indiceActual < todosGrados.length - 1) {
          gradoDestinoId = todosGrados[indiceActual + 1].id;
        } else {
          // Es el último grado (5to sec): egresa, no crear matrícula
          this.logger.log(
            `Estudiante egresa (último grado), no se crea matrícula POR_ABRIR`,
          );
          return;
        }
      }
    }

    if (!gradoDestinoId) {
      return;
    }

    // Obtener todas las secciones del grado destino en el año POR_ABRIR con su conteo de ocupadas
    const seccionesDestino = await this.prisma.seccion_grado_anio.findMany({
      where: {
        anio_escolar_id: anioPorAbrir.id,
        grado_id: gradoDestinoId,
      },
      include: {
        _count: {
          select: {
            matricula: {
              where: {
                estado: { notIn: [estado_matricula.ANULADA, estado_matricula.RETIRADO] },
                estudiante_id: { not: matricula.estudiante_id },
              },
            },
          },
        },
      },
      orderBy: { nombre: 'asc' },
    });

    // Calcular vacantes libres (aforo - matriculados) y elegir la sección con mayor cantidad de vacantes
    const seccionDestino =
      seccionesDestino
        .map((s) => ({
          id: s.id,
          nombre: s.nombre,
          vacantes: Number(s.aforo) - s._count.matricula,
        }))
        .filter((s) => s.vacantes > 0)
        .sort((a, b) => b.vacantes - a.vacantes || a.nombre.localeCompare(b.nombre))[0] ?? null;

    if (!seccionDestino) {
      throw new UnprocessableEntityException(
        'No quedan vacantes disponibles en ninguna sección del grado destino para el próximo año',
      );
    }

    // Verificar si ya existe matrícula en el año POR_ABRIR
    const existente = await this.prisma.matricula.findUnique({
      where: {
        estudiante_id_anio_escolar_id: {
          estudiante_id: matricula.estudiante_id,
          anio_escolar_id: anioPorAbrir.id,
        },
      },
      include: {
        obligacion_pago: { select: { id: true }, take: 1 },
      },
    });

    if (existente) {
      // Si ya existe y no está CONFIRMADA y no tiene pagos, actualizar asignando la sección más libre
      if (
        existente.estado !== estado_matricula.CONFIRMADA &&
        existente.obligacion_pago.length === 0
      ) {
        await this.prisma.matricula.update({
          where: { id: existente.id },
          data: {
            seccion_grado_anio_id: seccionDestino.id,
            porcentaje_descuento: matricula.porcentaje_descuento,
            fecha_conformidad: null,
            fecha_modificacion: new Date(),
          },
        });
        this.logger.log(
          `Matrícula POR_ABRIR ${existente.id} actualizada para estudiante ${matricula.estudiante_id} en Sección ${seccionDestino.nombre}`,
        );
      }
      return;
    }

    // Crear nueva matrícula PENDIENTE en el año POR_ABRIR asignando la sección con más vacantes libres
    await this.prisma.matricula.create({
      data: {
        estudiante_id: matricula.estudiante_id,
        anio_escolar_id: anioPorAbrir.id,
        seccion_grado_anio_id: seccionDestino.id,
        porcentaje_descuento: matricula.porcentaje_descuento,
        monto_total: 0,
        estado: estado_matricula.PENDIENTE,
        fecha_conformidad: null,
      },
    });
    this.logger.log(
      `Matrícula POR_ABRIR creada para estudiante ${matricula.estudiante_id} en año ${anioPorAbrir.anio} (Sección ${seccionDestino.nombre})`,
    );
  }
}
