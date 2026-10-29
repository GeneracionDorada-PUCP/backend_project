import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { ErrorAsistencia } from '../dominio/errores/error-asistencia.js';
import { RepositorioAsistencia } from '../dominio/puertos/repositorio-asistencia.js';
import type {
  AlumnoConfirmado,
  RegistroEntrada,
  RegistroGuardado,
  SeccionDelTutor,
} from '../dominio/tipos/asistencia.types.js';

interface FilaSeccion {
  id: string;
  nombre: string;
  grado: string;
}

interface FilaAlumno {
  matricula_id: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  dni: string;
}

/**
 * @description Lee y guarda la asistencia diaria en `registro_asistencia`. La fecha (AAAA-MM-DD) se
 * almacena como `date` y se construye en UTC para que no dependa de la zona horaria del servidor.
 * Las dos lecturas con varios cruces son una sola consulta con JOIN, porque cada nivel de relación
 * anidado en Prisma sería una consulta más a la base de datos.
 */
@Injectable()
export class RepositorioAsistenciaPrisma extends RepositorioAsistencia {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async buscarSeccionDelTutor(cuentaId: string): Promise<SeccionDelTutor | null> {
    // Un índice único garantiza una sola sección por docente y año; LIMIT 1 solo lo hace explícito.
    const filas = await this.prisma.$queryRaw<FilaSeccion[]>`
      SELECT s.id, s.nombre, g.nombre AS grado
      FROM seccion_grado_anio s
      JOIN anio_escolar a ON a.id = s.anio_escolar_id AND a.activo = 'ACTIVO'
      JOIN docente d ON d.id = s.tutor_docente_id
      JOIN cuenta_usuario c ON c.persona_id = d.persona_id
      JOIN grado g ON g.id = s.grado_id
      WHERE c.id = ${cuentaId}::uuid
      LIMIT 1`;
    const fila = filas[0];
    return fila ? { id: fila.id, nombre: fila.nombre, grado: fila.grado } : null;
  }

  async listarAlumnosConfirmados(seccionId: string): Promise<AlumnoConfirmado[]> {
    const filas = await this.prisma.$queryRaw<FilaAlumno[]>`
      SELECT m.id AS matricula_id, p.nombres, p.apellido_paterno, p.apellido_materno, p.dni
      FROM matricula m
      JOIN estudiante e ON e.id = m.estudiante_id
      JOIN persona p ON p.id = e.persona_id
      WHERE m.seccion_grado_anio_id = ${seccionId}::uuid
        AND m.estado = 'CONFIRMADA'
        AND e.fecha_eliminacion IS NULL
      ORDER BY p.apellido_paterno, p.apellido_materno, p.nombres`;
    return filas.map((fila) => ({
      matriculaId: fila.matricula_id,
      nombres: fila.nombres,
      apellidoPaterno: fila.apellido_paterno,
      apellidoMaterno: fila.apellido_materno,
      dni: fila.dni,
    }));
  }

  async listarRegistros(seccionId: string, fecha: string): Promise<RegistroGuardado[]> {
    const registros = await this.prisma.registro_asistencia.findMany({
      where: { fecha: this.aFecha(fecha), matricula: { seccion_grado_anio_id: seccionId } },
      select: { matricula_id: true, estado: true, observacion: true },
    });
    return registros.map((registro) => ({
      matriculaId: registro.matricula_id,
      estado: registro.estado,
      observacion: registro.observacion,
    }));
  }

  async crearRegistros(fecha: string, registros: readonly RegistroEntrada[]): Promise<void> {
    try {
      await this.prisma.registro_asistencia.createMany({ data: this.aAltas(fecha, registros) });
    } catch (error) {
      // Otra petición pudo guardar el día entre la lectura y esta escritura: la clave única lo impide.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw ErrorAsistencia.registroYaExiste();
      }
      throw error;
    }
  }

  async corregirRegistros(
    fecha: string,
    plan: Parameters<RepositorioAsistencia['corregirRegistros']>[1],
  ): Promise<void> {
    if (plan.crear.length === 0 && plan.actualizar.length === 0) {
      return;
    }
    const dia = this.aFecha(fecha);
    const ahora = new Date();
    const operaciones: Prisma.PrismaPromise<unknown>[] = plan.actualizar.map((cambio) =>
      this.prisma.registro_asistencia.update({
        where: { matricula_id_fecha: { matricula_id: cambio.matriculaId, fecha: dia } },
        data: { estado: cambio.estado, observacion: cambio.observacion, fecha_modificacion: ahora },
      }),
    );
    if (plan.crear.length > 0) {
      operaciones.push(
        this.prisma.registro_asistencia.createMany({ data: this.aAltas(fecha, plan.crear) }),
      );
    }
    await this.prisma.$transaction(operaciones);
  }

  private aAltas(
    fecha: string,
    registros: readonly RegistroEntrada[],
  ): Prisma.registro_asistenciaCreateManyInput[] {
    const dia = this.aFecha(fecha);
    return registros.map((registro) => ({
      matricula_id: registro.matriculaId,
      fecha: dia,
      estado: registro.estado,
      observacion: registro.observacion ?? null,
    }));
  }

  private aFecha(fecha: string): Date {
    return new Date(`${fecha}T00:00:00.000Z`);
  }
}
