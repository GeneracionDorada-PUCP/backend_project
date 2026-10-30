import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, alcance_exoneracion, estado_exoneracion } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { CrearExoneracionDto } from '../api/dto/crear-exoneracion.dto.js';
import {
  CoberturaExoneracionRespuesta,
  ResultadoCoberturaExoneracion,
} from '../dominio/exoneracion.types.js';

type Cliente = Prisma.TransactionClient | PrismaService;

export interface ExoneracionRespuesta {
  id: string;
  matriculaId: string;
  areaCurricularId: string;
  alcance: alcance_exoneracion;
  competenciaId: string | null;
  entregableId: string | null;
  estado: estado_exoneracion;
  fechaInicio: Date;
  fechaFin: Date | null;
  motivo: string | null;
  solicitadaPorId: string;
  autorizadaPorId: string | null;
  fechaAutorizacion: Date | null;
  revocadaPorId: string | null;
  fechaRevocacion: Date | null;
}

@Injectable()
export class ExoneracionesService {
  constructor(private readonly prisma: PrismaService) {}

  async crearSolicitud(dto: CrearExoneracionDto, cuentaUsuarioId: string) {
    const claveAlcance = this.claveAlcance(dto, dto.areaCurricularId);
    try {
      const registro = await this.prisma.$transaction(async (tx) => {
        // Serializa solicitudes del mismo alcance para que el control de solapamiento
        // no dependa únicamente de una comprobación previa en memoria.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`exoneracion:${dto.matriculaId}:${claveAlcance}`}, 0))`;
        const contexto = await this.validarContexto(tx, dto);
        const fechaInicio = this.fechaSoloDia(dto.fechaInicio);
        const fechaFin = dto.fechaFin ? this.fechaSoloDia(dto.fechaFin) : null;
        if (fechaFin && fechaFin < fechaInicio) {
          throw new BadRequestException('La fecha de fin no puede ser anterior a la fecha de inicio');
        }
        const solapada = await tx.exoneracion.findFirst({
          where: {
            matricula_id: dto.matriculaId,
            clave_alcance: claveAlcance,
            estado: { in: [estado_exoneracion.PENDIENTE, estado_exoneracion.AUTORIZADA] },
            ...(fechaFin ? { fecha_inicio: { lte: fechaFin } } : {}),
            OR: [{ fecha_fin: null }, { fecha_fin: { gte: fechaInicio } }],
          },
          select: { id: true },
        });
        if (solapada) {
          throw new ConflictException('Existe una autorización o solicitud solapada para el mismo alcance');
        }
        return tx.exoneracion.create({
          data: {
            matricula_id: dto.matriculaId,
            area_curricular_id: contexto.areaCurricularId,
            alcance: dto.alcance,
            clave_alcance: claveAlcance,
            competencia_id: dto.competenciaId ?? null,
            entregable_id: dto.entregableId ?? null,
            estado: estado_exoneracion.PENDIENTE,
            fecha_inicio: fechaInicio,
            fecha_fin: fechaFin,
            motivo: dto.motivo ?? null,
            solicitada_por_id: cuentaUsuarioId,
          },
        });
      });
      return this.mapear(registro);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Ya existe una solicitud para el mismo alcance y fecha de inicio');
      }
      throw error;
    }
  }

  async listarPorMatricula(matriculaId: string): Promise<ExoneracionRespuesta[]> {
    const existe = await this.prisma.matricula.findUnique({ where: { id: matriculaId }, select: { id: true } });
    if (!existe) throw new NotFoundException('Matrícula no encontrada');
    const registros = await this.prisma.exoneracion.findMany({
      where: { matricula_id: matriculaId },
      orderBy: [{ fecha_inicio: 'desc' }, { fecha_creacion: 'desc' }],
    });
    return registros.map((registro) => this.mapear(registro));
  }

  async autorizar(id: string, cuentaUsuarioId: string): Promise<ExoneracionRespuesta> {
    const actual = await this.obtener(id);
    if (actual.estado === estado_exoneracion.AUTORIZADA) return actual;
    if (actual.estado !== estado_exoneracion.PENDIENTE) {
      throw new ConflictException(`No se puede autorizar una exoneración ${actual.estado}`);
    }
    const actualizado = await this.prisma.exoneracion.updateMany({
      where: { id, estado: estado_exoneracion.PENDIENTE },
      data: {
        estado: estado_exoneracion.AUTORIZADA,
        autorizada_por_id: cuentaUsuarioId,
        fecha_autorizacion: new Date(),
        fecha_modificacion: new Date(),
      },
    });
    if (actualizado.count !== 1) throw new ConflictException('La exoneración cambió mientras se autorizaba');
    return this.obtener(id);
  }

  async rechazar(id: string): Promise<ExoneracionRespuesta> {
    const actual = await this.obtener(id);
    if (actual.estado === estado_exoneracion.RECHAZADA) return actual;
    if (actual.estado !== estado_exoneracion.PENDIENTE) {
      throw new ConflictException(`No se puede rechazar una exoneración ${actual.estado}`);
    }
    const actualizado = await this.prisma.exoneracion.updateMany({
      where: { id, estado: estado_exoneracion.PENDIENTE },
      data: { estado: estado_exoneracion.RECHAZADA, fecha_modificacion: new Date() },
    });
    if (actualizado.count !== 1) throw new ConflictException('La exoneración cambió mientras se rechazaba');
    return this.obtener(id);
  }

  async revocar(id: string, cuentaUsuarioId: string): Promise<ExoneracionRespuesta> {
    const actual = await this.obtener(id);
    if (actual.estado === estado_exoneracion.REVOCADA) return actual;
    if (actual.estado !== estado_exoneracion.AUTORIZADA) {
      throw new ConflictException(`Solo se puede revocar una exoneración AUTORIZADA`);
    }
    const actualizado = await this.prisma.exoneracion.updateMany({
      where: { id, estado: estado_exoneracion.AUTORIZADA },
      data: {
        estado: estado_exoneracion.REVOCADA,
        revocada_por_id: cuentaUsuarioId,
        fecha_revocacion: new Date(),
        fecha_modificacion: new Date(),
      },
    });
    if (actualizado.count !== 1) throw new ConflictException('La exoneración cambió mientras se revocaba');
    return this.obtener(id);
  }

  async verificarCoberturaExoneracion(
    matriculaId: string,
    entregableId: string,
    periodoAcademicoId: string,
  ): Promise<CoberturaExoneracionRespuesta> {
    const contexto = await this.contextoCobertura(matriculaId, entregableId, periodoAcademicoId);
    const areaCurricularId = contexto.areaCurricularId;
    if (!areaCurricularId) {
      return this.cobertura('NO_VERIFICABLE', 'El componente no tiene área curricular configurada', null);
    }
    const alcances: Prisma.exoneracionWhereInput[] = [
      { alcance: alcance_exoneracion.AREA },
      { alcance: alcance_exoneracion.ENTREGABLE, entregable_id: entregableId },
    ];
    if (contexto.competenciaId) {
      alcances.push({ alcance: alcance_exoneracion.COMPETENCIA, competencia_id: contexto.competenciaId });
    }
    const autorizadas = await this.prisma.exoneracion.findMany({
      where: {
        matricula_id: matriculaId,
        estado: estado_exoneracion.AUTORIZADA,
        area_curricular_id: areaCurricularId,
        OR: alcances,
      },
      orderBy: { fecha_inicio: 'desc' },
    });

    const completa = autorizadas.find(
      (e) => e.fecha_inicio <= contexto.fechaInicio && (!e.fecha_fin || e.fecha_fin >= contexto.fechaFin),
    );
    if (completa) return this.cobertura('APLICA', 'Existe una autorización vigente para todo el período', completa);

    const parcial = autorizadas.find(
      (e) => e.fecha_inicio <= contexto.fechaFin && (!e.fecha_fin || e.fecha_fin >= contexto.fechaInicio),
    );
    if (parcial) return this.cobertura('NO_VERIFICABLE', 'La autorización es parcial y falta fecha de evaluación', parcial);
    return this.cobertura('NO_APLICA', 'No existe una autorización vigente aplicable', null);
  }

  private async obtener(id: string): Promise<ExoneracionRespuesta> {
    const registro = await this.prisma.exoneracion.findUnique({ where: { id } });
    if (!registro) throw new NotFoundException('Exoneración no encontrada');
    return this.mapear(registro);
  }

  private async validarContexto(prisma: Cliente, dto: CrearExoneracionDto) {
    const [matricula, area] = await Promise.all([
      prisma.matricula.findUnique({
        where: { id: dto.matriculaId },
        select: { id: true, anio_escolar_id: true },
      }),
      prisma.area_curricular.findUnique({ where: { id: dto.areaCurricularId }, select: { id: true } }),
    ]);
    if (!matricula) throw new NotFoundException('Matrícula no encontrada');
    if (!area) throw new NotFoundException('Área curricular no encontrada');

    if (dto.alcance === alcance_exoneracion.AREA && (dto.competenciaId || dto.entregableId)) {
      throw new BadRequestException('El alcance AREA no admite competencia ni entregable');
    }
    if (dto.alcance === alcance_exoneracion.COMPETENCIA && (!dto.competenciaId || dto.entregableId)) {
      throw new BadRequestException('El alcance COMPETENCIA requiere solo competenciaId');
    }
    if (dto.alcance === alcance_exoneracion.ENTREGABLE && !dto.entregableId) {
      throw new BadRequestException('El alcance ENTREGABLE requiere entregableId');
    }

    if (dto.competenciaId) {
      const competencia = await prisma.competencia.findUnique({ where: { id: dto.competenciaId }, select: { area_curricular_id: true } });
      if (!competencia) throw new NotFoundException('Competencia no encontrada');
      if (competencia.area_curricular_id !== dto.areaCurricularId) {
        throw new BadRequestException('La competencia no pertenece al área curricular indicada');
      }
    }
    if (dto.entregableId) {
      const entregable = await prisma.entregable.findUnique({
        where: { id: dto.entregableId },
        select: {
          periodo_academico: { select: { anio_escolar_id: true } },
          asignacion_curso: {
            select: {
              docente_componente: { select: { componente_curricular: { select: { area_curricular_id: true } } } },
              horario: { select: { seccion_grado_anio_id: true } },
            },
          },
          competencia_id: true,
        },
      });
      if (!entregable) throw new NotFoundException('Entregable no encontrado');
      if (entregable.periodo_academico.anio_escolar_id !== matricula.anio_escolar_id) {
        throw new ConflictException('La matrícula y el entregable pertenecen a años escolares distintos');
      }
      if (entregable.asignacion_curso.docente_componente.componente_curricular.area_curricular_id !== dto.areaCurricularId) {
        throw new BadRequestException('El entregable no pertenece al área curricular indicada');
      }
      if (dto.competenciaId && entregable.competencia_id !== dto.competenciaId) {
        throw new BadRequestException('La competencia no corresponde al entregable indicado');
      }
      const seccion = await prisma.matricula.findUnique({ where: { id: dto.matriculaId }, select: { seccion_grado_anio_id: true } });
      if (seccion?.seccion_grado_anio_id && seccion.seccion_grado_anio_id !== entregable.asignacion_curso.horario.seccion_grado_anio_id) {
        throw new ConflictException('La matrícula y el entregable no pertenecen a la misma sección');
      }
    }
    return { areaCurricularId: dto.areaCurricularId };
  }

  private async contextoCobertura(matriculaId: string, entregableId: string, periodoAcademicoId: string) {
    const entregable = await this.prisma.entregable.findUnique({
      where: { id: entregableId },
      select: {
        competencia_id: true,
        periodo_academico_id: true,
        periodo_academico: { select: { anio_escolar_id: true, fecha_inicio: true, fecha_fin: true } },
        asignacion_curso: { select: { horario: { select: { seccion_grado_anio_id: true } }, docente_componente: { select: { componente_curricular: { select: { area_curricular_id: true } } } } } },
      },
    });
    const matricula = await this.prisma.matricula.findUnique({ where: { id: matriculaId }, select: { anio_escolar_id: true, seccion_grado_anio_id: true } });
    const periodo = await this.prisma.periodo_academico.findUnique({ where: { id: periodoAcademicoId }, select: { anio_escolar_id: true, fecha_inicio: true, fecha_fin: true } });
    if (!entregable || !matricula || !periodo) throw new NotFoundException('Contexto de exoneración no encontrado');
    if (entregable.periodo_academico_id !== periodoAcademicoId || matricula.anio_escolar_id !== periodo.anio_escolar_id || entregable.periodo_academico.anio_escolar_id !== periodo.anio_escolar_id) {
      throw new ConflictException('Matrícula, entregable y período deben pertenecer al mismo año y período');
    }
    if (matricula.seccion_grado_anio_id && matricula.seccion_grado_anio_id !== entregable.asignacion_curso.horario.seccion_grado_anio_id) {
      throw new ConflictException('La matrícula y el entregable no pertenecen a la misma sección');
    }
    return {
      areaCurricularId: entregable.asignacion_curso.docente_componente.componente_curricular.area_curricular_id,
      competenciaId: entregable.competencia_id,
      fechaInicio: periodo.fecha_inicio,
      fechaFin: periodo.fecha_fin,
    };
  }

  private claveAlcance(dto: CrearExoneracionDto, areaId: string): string {
    if (dto.alcance === alcance_exoneracion.AREA) return `AREA:${areaId}`;
    if (dto.alcance === alcance_exoneracion.COMPETENCIA) return `COMPETENCIA:${dto.competenciaId}`;
    return `ENTREGABLE:${dto.entregableId}`;
  }

  private fechaSoloDia(valor: string): Date {
    const fecha = new Date(`${valor.slice(0, 10)}T00:00:00.000Z`);
    if (Number.isNaN(fecha.getTime())) throw new BadRequestException('Fecha inválida');
    return fecha;
  }

  private cobertura(resultado: ResultadoCoberturaExoneracion, motivo: string, registro: { id: string; alcance: alcance_exoneracion } | null): CoberturaExoneracionRespuesta {
    return { resultado, motivo, exoneracionId: registro?.id ?? null, alcance: registro?.alcance ?? null };
  }

  private mapear(registro: {
    id: string; matricula_id: string; area_curricular_id: string; alcance: alcance_exoneracion;
    competencia_id: string | null; entregable_id: string | null; estado: estado_exoneracion;
    fecha_inicio: Date; fecha_fin: Date | null; motivo: string | null; solicitada_por_id: string;
    autorizada_por_id: string | null; fecha_autorizacion: Date | null; revocada_por_id: string | null; fecha_revocacion: Date | null;
  }): ExoneracionRespuesta {
    return {
      id: registro.id, matriculaId: registro.matricula_id, areaCurricularId: registro.area_curricular_id,
      alcance: registro.alcance, competenciaId: registro.competencia_id, entregableId: registro.entregable_id,
      estado: registro.estado, fechaInicio: registro.fecha_inicio, fechaFin: registro.fecha_fin, motivo: registro.motivo,
      solicitadaPorId: registro.solicitada_por_id, autorizadaPorId: registro.autorizada_por_id,
      fechaAutorizacion: registro.fecha_autorizacion, revocadaPorId: registro.revocada_por_id, fechaRevocacion: registro.fecha_revocacion,
    };
  }
}
