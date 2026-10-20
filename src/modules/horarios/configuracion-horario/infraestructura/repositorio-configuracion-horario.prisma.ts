import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { generarFranjas, type ParametrosHorario } from '../dominio/configuracion-horario.types.js';
import { RepositorioConfiguracionHorario } from '../dominio/repositorio-configuracion-horario.js';

@Injectable()
export class RepositorioConfiguracionHorarioPrisma extends RepositorioConfiguracionHorario {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async obtener(anioEscolarId: string): Promise<Record<string, unknown> | null> {
    const registro = await this.prisma.configuracion_horario.findUnique({
      where: { anio_escolar_id: anioEscolarId },
      include: {
        franja_horaria: { orderBy: { orden: 'asc' } },
        receso: true,
        anio_escolar: { select: { anio: true, fecha_inicio: true, activo: true } },
      },
    });
    if (!registro) return null;
    const horariosArmados = await this.prisma.horario.count({
      where: { seccion_grado_anio: { anio_escolar_id: anioEscolarId } },
    });
    return this.aRespuesta(registro, horariosArmados);
  }

  async guardar(
    anioEscolarId: string,
    parametros: ParametrosHorario,
    hoyLima: string,
  ): Promise<Record<string, unknown>> {
    return this.prisma.$transaction(async (tx) => {
      const anio = await tx.anio_escolar.findUnique({ where: { id: anioEscolarId } });
      if (!anio) throw new Error('ANIO_NO_ENCONTRADO');
      const fechaInicio = anio.fecha_inicio.toISOString().slice(0, 10);
      if (anio.activo === 'CERRADO') throw new Error('ANIO_CERRADO');
      if (hoyLima >= fechaInicio) throw new Error(`CLASES_INICIADAS:${fechaInicio}`);

      const existente = await tx.configuracion_horario.findUnique({
        where: { anio_escolar_id: anioEscolarId },
        include: { franja_horaria: { orderBy: { orden: 'asc' } } },
      });
      const horarios = await tx.horario.count({
        where: { seccion_grado_anio: { anio_escolar_id: anioEscolarId } },
      });
      if (existente) {
        const franjasReducidas = existente.franja_horaria.filter(
          (franja) => franja.orden > parametros.cantidadHoras,
        );
        if (franjasReducidas.length > 0) {
          const uso = await tx.bloque_horario.findFirst({
            where: { franja_horaria_id: { in: franjasReducidas.map((franja) => franja.id) } },
            select: { franja_horaria_id: true },
          });
          if (uso) {
            const franja = franjasReducidas.find((item) => item.id === uso.franja_horaria_id);
            throw new Error(`FRANJA_EN_USO:${horarios}:${franja?.orden ?? ''}`);
          }
          await tx.franja_horaria.deleteMany({
            where: { id: { in: franjasReducidas.map((franja) => franja.id) } },
          });
        }
        await tx.configuracion_horario.update({
          where: { id: existente.id },
          data: {
            hora_inicio_jornada: this.aHora(parametros.horaInicio),
            duracion_hora_pedagogica: parametros.duracionHoraMin,
            cantidad_horas_pedagogicas: parametros.cantidadHoras,
            fecha_modificacion: new Date(),
          },
        });
      } else {
        await tx.configuracion_horario.create({
          data: {
            anio_escolar_id: anioEscolarId,
            hora_inicio_jornada: this.aHora(parametros.horaInicio),
            duracion_hora_pedagogica: parametros.duracionHoraMin,
            cantidad_horas_pedagogicas: parametros.cantidadHoras,
          },
        });
      }
      const configuracion = await tx.configuracion_horario.findUniqueOrThrow({
        where: { anio_escolar_id: anioEscolarId },
      });
      await tx.receso.deleteMany({ where: { configuracion_horario_id: configuracion.id } });
      if (parametros.recesos.length > 0) {
        await tx.receso.createMany({
          data: parametros.recesos.map((receso) => ({
            configuracion_horario_id: configuracion.id,
            despues_de_hora_pedagogica: receso.despuesDeHora,
            duracion: receso.duracionMin,
          })),
        });
      }
      const franjas = generarFranjas(parametros);
      for (const franja of franjas) {
        const actual = await tx.franja_horaria.findFirst({
          where: { configuracion_horario_id: configuracion.id, orden: franja.orden },
          select: { id: true },
        });
        if (actual) {
          await tx.franja_horaria.update({
            where: { id: actual.id },
            data: {
              hora_inicio: this.aHora(franja.horaInicio),
              hora_fin: this.aHora(franja.horaFin),
            },
          });
        } else {
          await tx.franja_horaria.create({
            data: {
              configuracion_horario_id: configuracion.id,
              orden: franja.orden,
              hora_inicio: this.aHora(franja.horaInicio),
              hora_fin: this.aHora(franja.horaFin),
            },
          });
        }
      }
      const guardada = await tx.configuracion_horario.findUniqueOrThrow({
        where: { id: configuracion.id },
        include: {
          franja_horaria: { orderBy: { orden: 'asc' } },
          receso: true,
          anio_escolar: { select: { anio: true, fecha_inicio: true, activo: true } },
        },
      });
      return this.aRespuesta(guardada, horarios);
    });
  }

  private aHora(hora: string): Date {
    return new Date(`1970-01-01T${hora}:00.000Z`);
  }

  private aRespuesta(
    registro: {
      hora_inicio_jornada: Date;
      duracion_hora_pedagogica: number;
      cantidad_horas_pedagogicas: number;
      franja_horaria: Array<{ id: string; orden: number; hora_inicio: Date; hora_fin: Date }>;
      receso: Array<{ despues_de_hora_pedagogica: number; duracion: number }>;
      anio_escolar: { anio: number; fecha_inicio: Date; activo: string };
    },
    horariosArmados: number,
  ): Record<string, unknown> {
    const hora = (valor: Date): string => valor.toISOString().slice(11, 16);
    const inicio = hora(registro.hora_inicio_jornada);
    const franjas = registro.franja_horaria.map((franja) => ({
      id: franja.id,
      orden: franja.orden,
      horaInicio: hora(franja.hora_inicio),
      horaFin: hora(franja.hora_fin),
    }));
    const ultimo = franjas.at(-1)?.horaFin ?? inicio;
    const recesos = registro.receso.map((receso) => ({
      despuesDeHora: receso.despues_de_hora_pedagogica,
      duracionMin: receso.duracion,
    }));
    const hoyLima = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Lima',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const motivoBloqueo =
      registro.anio_escolar.activo === 'CERRADO'
        ? 'ANIO_CERRADO'
        : hoyLima >= registro.anio_escolar.fecha_inicio.toISOString().slice(0, 10)
          ? 'CLASES_INICIADAS'
          : null;
    return {
      anio: registro.anio_escolar.anio,
      horaInicio: inicio,
      duracionHoraMin: registro.duracion_hora_pedagogica,
      cantidadHoras: registro.cantidad_horas_pedagogicas,
      recesos,
      franjas,
      horaFin: ultimo,
      editable: motivoBloqueo === null,
      motivoBloqueo,
      fechaInicioClases: registro.anio_escolar.fecha_inicio.toISOString().slice(0, 10),
      horariosArmados,
    };
  }
}
