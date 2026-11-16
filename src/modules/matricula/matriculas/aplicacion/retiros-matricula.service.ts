import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { estado_matricula, estado_obligacion, tipo_pago } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { determinarEstadoProceso } from '../dominio/estado-proceso.js';
import {
  calcularDeudaPendiente,
  obligacionesACongelar,
  obligacionesARestaurar,
  type ObligacionRetiro,
} from '../dominio/retiro.js';
import { ResultadoRetiroEntity } from '../dominio/retiro-matricula.entity.js';
import { OPCIONES_TRANSACCION } from '../matriculas.constants.js';

/** Estados desde los que se puede retirar a un estudiante. */
const ESTADOS_RETIRABLES: estado_matricula[] = [
  estado_matricula.CONFIRMADA,
  estado_matricula.PENDIENTE,
];

/**
 * @author Equipo Administración
 * @date 2026-11-16
 * @description Retiro de estudiantes del colegio: marca la matrícula como RETIRADO para que el
 * estudiante no continúe automáticamente al año siguiente (AD-H01), congela las pensiones y
 * actividades posteriores al retiro y anula la matrícula del año siguiente aún no pagada
 * (AD-H14, versión simplificada). El retiro se puede revertir si se registró por error.
 */
@Injectable()
export class RetirosMatriculaService {
  private readonly logger = new Logger(RetirosMatriculaService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Registra el retiro del estudiante de la matrícula indicada
   *
   * @param matriculaId matrícula del año en que se retira
   * @param datos fecha efectiva y motivo del retiro
   * @returns estado final, obligaciones congeladas y deuda que queda por liquidar
   */
  async registrar(
    matriculaId: string,
    datos: { fechaRetiro: string; motivo: string },
  ): Promise<ResultadoRetiroEntity> {
    const matricula = await this.buscarConObligaciones(matriculaId);
    if (matricula.estado === estado_matricula.RETIRADO) {
      throw new ConflictException('El estudiante ya figura como retirado en este año');
    }
    if (!ESTADOS_RETIRABLES.includes(matricula.estado)) {
      throw new UnprocessableEntityException('No se puede retirar una matrícula anulada');
    }

    const fechaRetiro = new Date(datos.fechaRetiro);
    if (fechaRetiro.getTime() > matricula.anio_escolar.fecha_fin.getTime()) {
      throw new UnprocessableEntityException(
        `La fecha de retiro no puede ser posterior al fin del año escolar ${matricula.anio_escolar.anio}`,
      );
    }

    const obligaciones = this.aObligacionesRetiro(matricula.obligacion_pago);
    const congeladas = obligacionesACongelar(obligaciones, fechaRetiro);

    const anuladas = await this.prisma.$transaction(async (tx) => {
      await tx.matricula.update({
        where: { id: matriculaId },
        data: {
          estado: estado_matricula.RETIRADO,
          fecha_retiro: fechaRetiro,
          motivo_retiro: datos.motivo.trim(),
          fecha_modificacion: new Date(),
        },
      });
      if (congeladas.length > 0) {
        await tx.obligacion_pago.updateMany({
          where: { id: { in: congeladas } },
          data: {
            estado_obligacion: estado_obligacion.NO_PARTICIPANTE,
            fecha_modificacion: new Date(),
          },
        });
      }
      // Si ya inició la matrícula del año siguiente y no la pagó, deja de tener sentido
      const siguientes = await tx.matricula.updateMany({
        where: {
          estudiante_id: matricula.estudiante_id,
          estado: estado_matricula.PENDIENTE,
          anio_escolar: {
            institucion_id: matricula.anio_escolar.institucion_id,
            anio: { gt: matricula.anio_escolar.anio },
          },
        },
        data: { estado: estado_matricula.ANULADA, fecha_modificacion: new Date() },
      });
      return siguientes.count;
    }, OPCIONES_TRANSACCION);

    this.logger.log(`Estudiante retirado en la matrícula ${matriculaId}`);
    return {
      matriculaId,
      estado: determinarEstadoProceso({
        estado: estado_matricula.RETIRADO,
        fechaConformidad: matricula.fecha_conformidad,
        cantidadObligaciones: matricula.obligacion_pago.length,
      }),
      fechaRetiro,
      motivoRetiro: datos.motivo.trim(),
      obligacionesAfectadas: congeladas.length,
      deudaPendiente: calcularDeudaPendiente(obligaciones, congeladas),
      matriculasSiguientesAnuladas: anuladas,
    };
  }

  /**
   * Revierte un retiro registrado por error: la matrícula vuelve a estar vigente y se
   * restauran las pensiones y actividades que se habían congelado
   *
   * @param matriculaId matrícula retirada
   */
  async revertir(matriculaId: string): Promise<ResultadoRetiroEntity> {
    const matricula = await this.buscarConObligaciones(matriculaId);
    if (matricula.estado !== estado_matricula.RETIRADO || !matricula.fecha_retiro) {
      throw new UnprocessableEntityException('El estudiante no figura como retirado en este año');
    }

    const obligaciones = this.aObligacionesRetiro(matricula.obligacion_pago);
    const restauradas = obligacionesARestaurar(obligaciones, matricula.fecha_retiro);
    // Vuelve a CONFIRMADA solo si ya había pagado el derecho de matrícula
    const pagoMatricula = matricula.obligacion_pago.some(
      (o) =>
        o.tipo_pago === tipo_pago.MATRICULA && o.estado_obligacion === estado_obligacion.PAGADO,
    );
    const estado = pagoMatricula ? estado_matricula.CONFIRMADA : estado_matricula.PENDIENTE;

    await this.prisma.$transaction(async (tx) => {
      await tx.matricula.update({
        where: { id: matriculaId },
        data: { estado, fecha_retiro: null, motivo_retiro: null, fecha_modificacion: new Date() },
      });
      if (restauradas.length > 0) {
        await tx.obligacion_pago.updateMany({
          where: { id: { in: restauradas } },
          data: { estado_obligacion: estado_obligacion.PENDIENTE, fecha_modificacion: new Date() },
        });
      }
    }, OPCIONES_TRANSACCION);

    this.logger.log(`Retiro revertido en la matrícula ${matriculaId}`);
    return {
      matriculaId,
      estado: determinarEstadoProceso({
        estado,
        fechaConformidad: matricula.fecha_conformidad,
        cantidadObligaciones: matricula.obligacion_pago.length,
      }),
      fechaRetiro: null,
      motivoRetiro: null,
      obligacionesAfectadas: restauradas.length,
      deudaPendiente: calcularDeudaPendiente(obligaciones, restauradas),
      matriculasSiguientesAnuladas: 0,
    };
  }

  private async buscarConObligaciones(matriculaId: string) {
    const matricula = await this.prisma.matricula.findUnique({
      where: { id: matriculaId },
      include: {
        anio_escolar: {
          select: { anio: true, fecha_fin: true, institucion_id: true },
        },
        obligacion_pago: {
          select: {
            id: true,
            tipo_pago: true,
            estado_obligacion: true,
            fecha_limite_pago: true,
            monto_total: true,
          },
        },
      },
    });
    if (!matricula) {
      throw new NotFoundException(`Matrícula con ID '${matriculaId}' no encontrada`);
    }
    return matricula;
  }

  private aObligacionesRetiro(
    obligaciones: {
      id: string;
      tipo_pago: tipo_pago;
      estado_obligacion: estado_obligacion;
      fecha_limite_pago: Date;
      monto_total: unknown;
    }[],
  ): ObligacionRetiro[] {
    return obligaciones.map((o) => ({
      id: o.id,
      tipoPago: o.tipo_pago,
      estado: o.estado_obligacion,
      fechaLimitePago: o.fecha_limite_pago,
      montoTotal: Number(o.monto_total),
    }));
  }
}
