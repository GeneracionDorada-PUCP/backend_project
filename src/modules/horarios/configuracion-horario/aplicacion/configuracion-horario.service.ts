import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { generarFranjas, type ParametrosHorario } from '../dominio/configuracion-horario.types.js';
import { RepositorioConfiguracionHorario } from '../dominio/repositorio-configuracion-horario.js';

@Injectable()
export class ConfiguracionHorarioService {
  constructor(private readonly repositorio: RepositorioConfiguracionHorario) {}

  async consultar(anioEscolarId: string): Promise<Record<string, unknown>> {
    const configuracion = await this.repositorio.obtener(anioEscolarId);
    if (!configuracion)
      throw new NotFoundException('Aún no hay una jornada configurada para este año escolar');
    return { ...configuracion, anioEscolarId };
  }

  async guardar(
    anioEscolarId: string,
    parametros: ParametrosHorario,
  ): Promise<Record<string, unknown>> {
    let franjas: ReturnType<typeof generarFranjas>;
    try {
      franjas = generarFranjas(parametros);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'La configuración de horario no es válida',
      );
    }
    if (franjas.length !== parametros.cantidadHoras) {
      throw new BadRequestException('La cantidad de horas pedagógicas no es válida.');
    }
    const hoyLima = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Lima',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    try {
      return {
        ...(await this.repositorio.guardar(anioEscolarId, parametros, hoyLima)),
        anioEscolarId,
      };
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : '';
      if (mensaje === 'ANIO_NO_ENCONTRADO')
        throw new NotFoundException('El año escolar no existe.');
      if (mensaje === 'ANIO_CERRADO')
        throw new ConflictException('El año escolar está cerrado y no se puede modificar.');
      if (mensaje.startsWith('CLASES_INICIADAS:')) {
        const fecha = mensaje.split(':')[1];
        throw new ConflictException(
          `Las clases de este año iniciaron el ${fecha}; la jornada ya no se puede modificar.`,
        );
      }
      if (mensaje.startsWith('FRANJA_EN_USO:')) {
        const [, cantidad, orden] = mensaje.split(':');
        throw new ConflictException(
          `No se puede reducir la cantidad de horas pedagógicas: ${cantidad} horarios ya usan la hora ${orden}.`,
        );
      }
      throw error;
    }
  }
}
