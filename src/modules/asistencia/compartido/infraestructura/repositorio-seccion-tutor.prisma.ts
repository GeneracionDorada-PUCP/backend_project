import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { RepositorioSeccionTutor } from '../dominio/puertos/repositorio-seccion-tutor.js';
import type { SeccionDelTutor } from '../dominio/tipos/asistencia-comun.types.js';

interface FilaSeccion {
  id: string;
  nombre: string;
  grado: string;
  anio_inicio: string;
  anio_fin: string;
  tutor_activo: boolean;
}

/**
 * @description Resuelve la sección del tutor con una sola consulta que une la sección, el año escolar
 * activo, el docente y la cuenta, porque cada nivel de relación anidado en Prisma sería una consulta
 * más a la base de datos.
 */
@Injectable()
export class RepositorioSeccionTutorPrisma extends RepositorioSeccionTutor {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async buscarSeccionDelTutor(cuentaId: string): Promise<SeccionDelTutor | null> {
    // Un índice único garantiza una sola sección por docente y año; ORDER BY y LIMIT 1 fijan la
    // elección si hubiera más de un año activo. Los límites del año vienen en esta misma consulta,
    // como texto para que ninguna zona horaria los desplace, y así no hace falta otra consulta.
    const filas = await this.prisma.$queryRaw<FilaSeccion[]>`
      SELECT s.id, s.nombre, g.nombre AS grado,
             to_char(a.fecha_inicio, 'YYYY-MM-DD') AS anio_inicio,
             to_char(a.fecha_fin, 'YYYY-MM-DD') AS anio_fin,
             d.activo AS tutor_activo
      FROM seccion_grado_anio s
      JOIN anio_escolar a ON a.id = s.anio_escolar_id AND a.activo = 'ACTIVO'
      JOIN docente d ON d.id = s.tutor_docente_id
      JOIN cuenta_usuario c ON c.persona_id = d.persona_id
      JOIN grado g ON g.id = s.grado_id
      WHERE c.id = ${cuentaId}::uuid
      ORDER BY a.anio DESC
      LIMIT 1`;
    const fila = filas[0];
    return fila
      ? {
          id: fila.id,
          nombre: fila.nombre,
          grado: fila.grado,
          anioInicio: fila.anio_inicio,
          anioFin: fila.anio_fin,
          tutorActivo: fila.tutor_activo,
        }
      : null;
  }
}
