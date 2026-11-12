import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import type {
  FranjaGenerada,
  ParametrosHorario,
} from '../dominio/tipos/configuracion-horario.types.js';
import { ErrorConfiguracion } from '../dominio/errores/error-configuracion.js';
import type {
  AnioConfigurable,
  JornadaGuardada,
} from '../dominio/tipos/jornada-configurada.types.js';
import { RepositorioConfiguracionHorario } from '../dominio/puertos/repositorio-configuracion-horario.js';

const INCLUDE_JORNADA = {
  franja_horaria: { orderBy: { orden: 'asc' } },
  receso: { orderBy: { despues_de_hora_pedagogica: 'asc' } },
  anio_escolar: { select: { anio: true, fecha_inicio: true, activo: true } },
} satisfies Prisma.configuracion_horarioInclude;

type RegistroJornada = Prisma.configuracion_horarioGetPayload<{
  include: typeof INCLUDE_JORNADA;
}>;

const INCLUDE_FRANJAS = {
  franja_horaria: { orderBy: { orden: 'asc' } },
} satisfies Prisma.configuracion_horarioInclude;

type ConfiguracionConFranjas = Prisma.configuracion_horarioGetPayload<{
  include: typeof INCLUDE_FRANJAS;
}>;

interface FranjaExistente {
  id: string;
  orden: number;
}

/**
 * @description Lee y guarda la jornada escolar en `configuracion_horario`, `receso` y
 * `franja_horaria`. Las horas se almacenan como `time` y se leen siempre en UTC para que no
 * dependan de la zona horaria del servidor.
 */
@Injectable()
export class RepositorioConfiguracionHorarioPrisma extends RepositorioConfiguracionHorario {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async obtener(anioEscolarId: string): Promise<JornadaGuardada | null> {
    const registro = await this.prisma.configuracion_horario.findUnique({
      where: { anio_escolar_id: anioEscolarId },
      include: INCLUDE_JORNADA,
    });
    if (!registro) {
      return null;
    }
    const horariosArmados = await this.prisma.horario.count({
      where: { seccion_grado_anio: { anio_escolar_id: anioEscolarId } },
    });
    return this.aJornada(registro, horariosArmados);
  }

  async guardar(
    anioEscolarId: string,
    parametros: ParametrosHorario,
    franjas: readonly FranjaGenerada[],
    verificarEditable: (anio: AnioConfigurable) => void,
  ): Promise<JornadaGuardada> {
    return this.prisma.$transaction(async (tx) => {
      const { configuracionId, horariosArmados } = await this.aplicarJornada(
        tx,
        anioEscolarId,
        parametros,
        franjas,
        verificarEditable,
      );
      const guardada = await tx.configuracion_horario.findUniqueOrThrow({
        where: { id: configuracionId },
        include: INCLUDE_JORNADA,
      });
      return this.aJornada(guardada, horariosArmados);
    });
  }

  /** Escribe los parámetros, los recesos y las franjas del año; devuelve la configuración resultante. */
  private async aplicarJornada(
    tx: Prisma.TransactionClient,
    anioEscolarId: string,
    parametros: ParametrosHorario,
    franjas: readonly FranjaGenerada[],
    verificarEditable: (anio: AnioConfigurable) => void,
  ): Promise<{ configuracionId: string; horariosArmados: number }> {
    await this.exigirAnioEditable(tx, anioEscolarId, verificarEditable);
    const { existente, horariosArmados } = await this.leerJornadaActual(tx, anioEscolarId);

    const franjasVigentes = await this.quitarFranjasSobrantes(
      tx,
      existente?.franja_horaria ?? [],
      parametros.cantidadHoras,
      horariosArmados,
    );
    const configuracionId = await this.guardarParametros(
      tx,
      anioEscolarId,
      existente?.id,
      parametros,
    );
    await this.reemplazarRecesos(tx, configuracionId, parametros);
    await this.sincronizarFranjas(tx, configuracionId, franjasVigentes, franjas);
    return { configuracionId, horariosArmados };
  }

  /** El año debe existir y estar en un estado en el que todavía se pueda cambiar su jornada. */
  private async exigirAnioEditable(
    tx: Prisma.TransactionClient,
    anioEscolarId: string,
    verificarEditable: (anio: AnioConfigurable) => void,
  ): Promise<void> {
    const anio = await tx.anio_escolar.findUnique({ where: { id: anioEscolarId } });
    if (!anio) {
      throw ErrorConfiguracion.anioNoEncontrado();
    }
    verificarEditable({ estado: anio.activo, fechaInicio: this.aFecha(anio.fecha_inicio) });
  }

  /** La configuración que ya existe del año (si hay) y cuántos horarios están armados con ella. */
  private async leerJornadaActual(
    tx: Prisma.TransactionClient,
    anioEscolarId: string,
  ): Promise<{ existente: ConfiguracionConFranjas | null; horariosArmados: number }> {
    const existente = await tx.configuracion_horario.findUnique({
      where: { anio_escolar_id: anioEscolarId },
      include: INCLUDE_FRANJAS,
    });
    const horariosArmados = await tx.horario.count({
      where: { seccion_grado_anio: { anio_escolar_id: anioEscolarId } },
    });
    return { existente, horariosArmados };
  }

  /**
   * Borra las franjas que quedan fuera cuando se reduce la cantidad de horas. Si algún horario ya
   * usa una de ellas, no se borra ninguna y se rechaza la operación.
   *
   * @returns Las franjas que se conservan.
   */
  private async quitarFranjasSobrantes(
    tx: Prisma.TransactionClient,
    franjas: readonly FranjaExistente[],
    cantidadHoras: number,
    horariosArmados: number,
  ): Promise<FranjaExistente[]> {
    const sobrantes = franjas.filter((franja) => franja.orden > cantidadHoras);
    if (sobrantes.length === 0) {
      return [...franjas];
    }
    const ids = sobrantes.map((franja) => franja.id);

    const uso = await tx.bloque_horario.findFirst({
      where: { franja_horaria_id: { in: ids } },
      select: { franja_horaria_id: true },
    });
    if (uso) {
      const enUso = sobrantes.find((franja) => franja.id === uso.franja_horaria_id);
      throw ErrorConfiguracion.franjaEnUso(horariosArmados, enUso?.orden);
    }

    // Si una clase ocupó una de estas franjas después de la verificación anterior, la clave
    // foránea impide borrarla: se responde igual que cuando ya estaba en uso.
    try {
      await tx.franja_horaria.deleteMany({ where: { id: { in: ids } } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        throw ErrorConfiguracion.franjaEnUso(horariosArmados, sobrantes.at(-1)?.orden);
      }
      throw error;
    }
    return franjas.filter((franja) => franja.orden <= cantidadHoras);
  }

  /** Crea la configuración del año o actualiza la existente, y devuelve su identificador. */
  private async guardarParametros(
    tx: Prisma.TransactionClient,
    anioEscolarId: string,
    configuracionId: string | undefined,
    parametros: ParametrosHorario,
  ): Promise<string> {
    const datos = {
      hora_inicio_jornada: this.aHora(parametros.horaInicio),
      duracion_hora_pedagogica: parametros.duracionHoraMin,
      cantidad_horas_pedagogicas: parametros.cantidadHoras,
    };

    if (configuracionId) {
      await tx.configuracion_horario.update({
        where: { id: configuracionId },
        data: { ...datos, fecha_modificacion: new Date() },
      });
      return configuracionId;
    }
    const creada = await tx.configuracion_horario.create({
      data: { anio_escolar_id: anioEscolarId, ...datos },
    });
    return creada.id;
  }

  private async reemplazarRecesos(
    tx: Prisma.TransactionClient,
    configuracionId: string,
    parametros: ParametrosHorario,
  ): Promise<void> {
    await tx.receso.deleteMany({ where: { configuracion_horario_id: configuracionId } });
    if (parametros.recesos.length === 0) {
      return;
    }
    await tx.receso.createMany({
      data: parametros.recesos.map((receso) => ({
        configuracion_horario_id: configuracionId,
        despues_de_hora_pedagogica: receso.despuesDeHora,
        duracion: receso.duracionMin,
      })),
    });
  }

  /**
   * Deja las franjas con las horas calculadas: actualiza en su sitio las que ya existían (por
   * orden, para que conserven su identificador) y crea las que faltan.
   */
  private async sincronizarFranjas(
    tx: Prisma.TransactionClient,
    configuracionId: string,
    vigentes: readonly FranjaExistente[],
    franjas: readonly FranjaGenerada[],
  ): Promise<void> {
    const idPorOrden = new Map(vigentes.map((franja) => [franja.orden, franja.id]));
    const nuevas: Prisma.franja_horariaCreateManyInput[] = [];

    for (const franja of franjas) {
      const horas = {
        hora_inicio: this.aHora(franja.horaInicio),
        hora_fin: this.aHora(franja.horaFin),
      };
      const id = idPorOrden.get(franja.orden);
      if (id) {
        await tx.franja_horaria.update({ where: { id }, data: horas });
      } else {
        nuevas.push({ configuracion_horario_id: configuracionId, orden: franja.orden, ...horas });
      }
    }
    if (nuevas.length > 0) {
      await tx.franja_horaria.createMany({ data: nuevas });
    }
  }

  private aHora(hora: string): Date {
    return new Date(`1970-01-01T${hora}:00.000Z`);
  }

  private aTexto(hora: Date): string {
    return hora.toISOString().slice(11, 16);
  }

  private aFecha(fecha: Date): string {
    return fecha.toISOString().slice(0, 10);
  }

  private aJornada(registro: RegistroJornada, horariosArmados: number): JornadaGuardada {
    return {
      anio: registro.anio_escolar.anio,
      estadoAnio: registro.anio_escolar.activo,
      fechaInicioClases: this.aFecha(registro.anio_escolar.fecha_inicio),
      horaInicio: this.aTexto(registro.hora_inicio_jornada),
      duracionHoraMin: registro.duracion_hora_pedagogica,
      cantidadHoras: registro.cantidad_horas_pedagogicas,
      recesos: registro.receso.map((receso) => ({
        despuesDeHora: receso.despues_de_hora_pedagogica,
        duracionMin: receso.duracion,
      })),
      franjas: registro.franja_horaria.map((franja) => ({
        id: franja.id,
        orden: franja.orden,
        horaInicio: this.aTexto(franja.hora_inicio),
        horaFin: this.aTexto(franja.hora_fin),
      })),
      horariosArmados,
    };
  }
}
