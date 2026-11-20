import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  estado_anio_escolar,
  estado_matricula,
  estado_obligacion,
  tipo_pago,
} from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { EstadoProcesoMatricula } from '../dominio/estado-proceso.js';
import { fechaDeHoy } from '../dominio/obligaciones-matricula.js';
import { ResultadoRetiroEntity } from '../dominio/retiro-matricula.entity.js';
import { OPCIONES_TRANSACCION } from '../matriculas.constants.js';
import { ReglasMatriculaService } from './reglas-matricula.service.js';

@Injectable()
export class RetirosMatriculaService {
  private readonly logger = new Logger(RetirosMatriculaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly reglas: ReglasMatriculaService,
  ) {}

  async registrar(
    matriculaId: string,
    datos: { fechaRetiro: Date | string; motivo: string },
  ): Promise<ResultadoRetiroEntity> {
    const matricula = await this.prisma.matricula.findUnique({
      where: { id: matriculaId },
      include: {
        anio_escolar: true,
        obligacion_pago: true,
      },
    });
    if (!matricula) {
      throw new NotFoundException(`Matrícula con ID '${matriculaId}' no encontrada`);
    }
    if (matricula.estado === estado_matricula.RETIRADO) {
      throw new ConflictException('El estudiante ya figura como retirado en esta matrícula');
    }
    if (matricula.estado === estado_matricula.ANULADA) {
      throw new UnprocessableEntityException('No se puede retirar una matrícula anulada');
    }

    const fechaRetiro =
      datos.fechaRetiro instanceof Date ? datos.fechaRetiro : new Date(datos.fechaRetiro);
    const motivo = datos.motivo.trim();
    const esAnioPorAbrir = matricula.anio_escolar.activo === estado_anio_escolar.POR_ABRIR;

    // CASO A: El retiro se ejecuta sobre la matrícula del año POR_ABRIR (2027) -> Se elimina de 2027
    if (esAnioPorAbrir) {
      const resultado = await this.prisma.$transaction(async (tx) => {
        const obligacionesEliminadas = await tx.obligacion_pago.deleteMany({
          where: { matricula_id: matricula.id },
        });
        await tx.matricula.delete({
          where: { id: matricula.id },
        });

        const matriculaAnterior = await tx.matricula.findFirst({
          where: {
            estudiante_id: matricula.estudiante_id,
            anio_escolar: { anio: { lt: matricula.anio_escolar.anio } },
            estado: { in: [estado_matricula.CONFIRMADA, estado_matricula.PENDIENTE] },
          },
          orderBy: { anio_escolar: { anio: 'desc' } },
          include: { obligacion_pago: true },
        });

        let deudaPendiente = 0;
        if (matriculaAnterior) {
          await tx.matricula.update({
            where: { id: matriculaAnterior.id },
            data: {
              estado: estado_matricula.RETIRADO,
              fecha_retiro: fechaRetiro,
              motivo_retiro: motivo,
              fecha_modificacion: new Date(),
            },
          });
          const pendientes = matriculaAnterior.obligacion_pago.filter(
            (o) =>
              o.estado_obligacion === estado_obligacion.PENDIENTE ||
              o.estado_obligacion === estado_obligacion.VENCIDO,
          );
          deudaPendiente = pendientes.reduce((acc, o) => acc + Number(o.monto_total), 0);
        }

        return {
          obligacionesAfectadas: obligacionesEliminadas.count,
          deudaPendiente: Math.round(deudaPendiente * 100) / 100,
        };
      }, OPCIONES_TRANSACCION);

      this.logger.log(
        `Retiro definitivo: matrícula ${matriculaId} (${matricula.anio_escolar.anio}) eliminada`,
      );

      return {
        matriculaId,
        estado: EstadoProcesoMatricula.RETIRADO,
        fechaRetiro,
        motivoRetiro: motivo,
        obligacionesAfectadas: resultado.obligacionesAfectadas,
        deudaPendiente: resultado.deudaPendiente,
        matriculasSiguientesAnuladas: 1,
      };
    }

    // CASO B: El retiro se ejecuta sobre el año ACTIVO (2026)
    const hoy = fechaDeHoy();
    if (fechaRetiro > hoy) {
      throw new UnprocessableEntityException('La fecha de retiro no puede ser futura');
    }
    if (fechaRetiro < matricula.anio_escolar.fecha_inicio) {
      throw new UnprocessableEntityException(
        'La fecha de retiro es anterior al inicio del año escolar',
      );
    }

    const cuotasPorAnular = matricula.obligacion_pago.filter(
      (o) =>
        (o.estado_obligacion === estado_obligacion.PENDIENTE ||
          o.estado_obligacion === estado_obligacion.VENCIDO) &&
        o.tipo_pago !== tipo_pago.MATRICULA &&
        o.fecha_limite_pago > fechaRetiro,
    );
    const deuda = matricula.obligacion_pago.filter(
      (o) =>
        (o.estado_obligacion === estado_obligacion.PENDIENTE ||
          o.estado_obligacion === estado_obligacion.VENCIDO) &&
        !cuotasPorAnular.some((a) => a.id === o.id),
    );
    const deudaPendiente =
      Math.round(deuda.reduce((acc, o) => acc + Number(o.monto_total), 0) * 100) / 100;

    const siguienteAnio = await this.prisma.matricula.findMany({
      where: {
        estudiante_id: matricula.estudiante_id,
        anio_escolar: { activo: estado_anio_escolar.POR_ABRIR },
        estado: { in: [estado_matricula.PENDIENTE, estado_matricula.CONFIRMADA] },
      },
      select: { id: true },
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.matricula.update({
        where: { id: matriculaId },
        data: {
          estado: estado_matricula.RETIRADO,
          fecha_retiro: fechaRetiro,
          motivo_retiro: motivo,
          fecha_modificacion: new Date(),
        },
      });
      if (cuotasPorAnular.length > 0) {
        await tx.obligacion_pago.updateMany({
          where: { id: { in: cuotasPorAnular.map((o) => o.id) } },
          data: {
            estado_obligacion: estado_obligacion.NO_PARTICIPANTE,
            fecha_modificacion: new Date(),
          },
        });
      }

      for (const futura of siguienteAnio) {
        await tx.obligacion_pago.deleteMany({ where: { matricula_id: futura.id } });
        await tx.matricula.delete({ where: { id: futura.id } });
      }
    }, OPCIONES_TRANSACCION);

    this.logger.log(
      `Retiro de matrícula ${matriculaId} registrado; ${siguienteAnio.length} matrícula(s) siguiente(s) eliminada(s)`,
    );
    return {
      matriculaId,
      estado: EstadoProcesoMatricula.RETIRADO,
      fechaRetiro,
      motivoRetiro: motivo,
      obligacionesAfectadas: cuotasPorAnular.length,
      deudaPendiente,
      matriculasSiguientesAnuladas: siguienteAnio.length,
    };
  }

  async revertir(_matriculaId: string): Promise<ResultadoRetiroEntity> {
    throw new UnprocessableEntityException(
      'El retiro de un estudiante es definitivo y no puede revertirse',
    );
  }
}
