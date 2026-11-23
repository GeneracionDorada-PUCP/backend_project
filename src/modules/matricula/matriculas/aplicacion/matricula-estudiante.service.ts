import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { estado_anio_escolar, estado_matricula, Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { decidirAccionMatricula } from '../dominio/matricula-estudiante.js';
import {
  MatriculaIniciadaEntity,
  SituacionMatriculaEstudianteEntity,
} from '../dominio/situacion-matricula-estudiante.entity.js';
import { OPCIONES_TRANSACCION } from '../matriculas.constants.js';

/** Años en los que se puede matricular desde Personal Administrativo. */
const ESTADOS_ANIO_ABIERTO: estado_anio_escolar[] = [
  estado_anio_escolar.ACTIVO,
  estado_anio_escolar.POR_ABRIR,
];

/**
 * @author Equipo Administración
 * @date 2026-11-22
 * @description Matrícula de un estudiante ya registrado desde Personal Administrativo: indica si
 * se puede iniciar o agregar una matrícula y la inicia en el año y grado elegidos, con el mismo
 * flujo de admisión (la familia completa la ficha y el colegio la revisa).
 */
@Injectable()
export class MatriculaEstudianteService {
  private readonly logger = new Logger(MatriculaEstudianteService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Situación de matrícula de varios estudiantes en los años abiertos
   *
   * @param estudianteIds estudiantes de la página del listado
   * @returns la acción disponible (iniciar, agregar o ninguna) y sus matrículas en años abiertos
   */
  async consultarSituacion(estudianteIds: string[]): Promise<SituacionMatriculaEstudianteEntity[]> {
    const anios = await this.prisma.anio_escolar.findMany({
      where: { activo: { in: ESTADOS_ANIO_ABIERTO } },
      select: { id: true },
    });
    const aniosAbiertos = anios.map((a) => a.id);
    const matriculas = await this.prisma.matricula.findMany({
      where: {
        estudiante_id: { in: estudianteIds },
        anio_escolar_id: { in: aniosAbiertos },
      },
      select: {
        estudiante_id: true,
        anio_escolar: { select: { id: true, anio: true } },
        seccion_grado_anio: { select: { grado: { select: { nombre: true } } } },
      },
      orderBy: { anio_escolar: { anio: 'asc' } },
    });

    return [...new Set(estudianteIds)].map((estudianteId) => {
      const propias = matriculas.filter((m) => m.estudiante_id === estudianteId);
      return {
        estudianteId,
        accion: decidirAccionMatricula(
          aniosAbiertos,
          propias.map((m) => m.anio_escolar.id),
        ),
        matriculas: propias.map((m) => ({
          anioEscolarId: m.anio_escolar.id,
          anio: m.anio_escolar.anio,
          grado: m.seccion_grado_anio?.grado.nombre ?? null,
        })),
      };
    });
  }

  /**
   * Inicia la matrícula de un estudiante registrado en el año y grado elegidos. Queda pendiente,
   * con una sección provisional, para que la familia complete la ficha como en una admisión.
   *
   * @param estudianteId estudiante ya registrado
   * @param datos año escolar abierto y grado
   * @throws ConflictException si ya tiene matrícula en ese año
   */
  async iniciar(
    estudianteId: string,
    datos: { anioEscolarId: string; gradoId: string },
  ): Promise<MatriculaIniciadaEntity> {
    const estudiante = await this.prisma.estudiante.findFirst({
      where: { id: estudianteId, fecha_eliminacion: null },
      select: { id: true },
    });
    if (!estudiante) {
      throw new NotFoundException(`Estudiante con ID '${estudianteId}' no encontrado`);
    }
    const anio = await this.prisma.anio_escolar.findUnique({ where: { id: datos.anioEscolarId } });
    if (!anio || !ESTADOS_ANIO_ABIERTO.includes(anio.activo)) {
      throw new UnprocessableEntityException(
        'Solo se puede matricular en el año en curso o en el año por abrir',
      );
    }
    // La sección es provisional: el encargado la confirma al aprobar la ficha
    const seccion = await this.prisma.seccion_grado_anio.findFirst({
      where: { anio_escolar_id: anio.id, grado_id: datos.gradoId },
      orderBy: { nombre: 'asc' },
      select: { id: true, grado: { select: { nombre: true } } },
    });
    if (!seccion) {
      throw new UnprocessableEntityException(
        `El grado elegido no tiene secciones abiertas en ${anio.anio}`,
      );
    }

    try {
      const matricula = await this.prisma.$transaction(async (tx) => {
        const previa = await tx.matricula.findUnique({
          where: {
            estudiante_id_anio_escolar_id: {
              estudiante_id: estudianteId,
              anio_escolar_id: anio.id,
            },
          },
          select: { estado: true },
        });
        // Una matrícula anulada o retirada del mismo año conserva su historial (pagos, notas)
        if (previa) {
          throw new ConflictException(`El estudiante ya tiene una matrícula en ${anio.anio}`);
        }
        return tx.matricula.create({
          data: {
            estudiante_id: estudianteId,
            anio_escolar_id: anio.id,
            seccion_grado_anio_id: seccion.id,
            estado: estado_matricula.PENDIENTE,
            monto_total: 0,
            porcentaje_descuento: 0,
          },
          select: { id: true },
        });
      }, OPCIONES_TRANSACCION);

      this.logger.log(`Matrícula ${anio.anio} iniciada para el estudiante ${estudianteId}`);
      return { matriculaId: matricula.id, anio: anio.anio, grado: seccion.grado.nombre };
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`El estudiante ya tiene una matrícula en ${anio.anio}`);
      }
      throw error;
    }
  }
}
