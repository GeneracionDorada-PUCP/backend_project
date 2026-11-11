import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import type {
  AlumnoConfirmado,
  EstadoAsistencia,
} from '../../compartido/dominio/tipos/asistencia-comun.types.js';
import { RepositorioReporteAsistencia } from '../dominio/puertos/repositorio-reporte-asistencia.js';
import type {
  AsistenciaDelPeriodo,
  PeriodoAcademico,
  RegistroDetallado,
} from '../dominio/tipos/reporte.types.js';

interface FilaPeriodo {
  id: string;
  orden: number;
  inicio: string;
  fin: string;
}

/** Un alumno por cada registro que tiene; un alumno sin registros aparece una vez con los campos nulos. */
interface FilaAsistencia {
  matricula_id: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  dni: string;
  fecha: string | null;
  estado: EstadoAsistencia | null;
  observacion: string | null;
  motivo: string | null;
}

/** Reparte las filas en alumnos (sin repetir, en el orden recibido) y registros. */
function armarAsistencia(filas: readonly FilaAsistencia[]): AsistenciaDelPeriodo {
  const alumnos = new Map<string, AlumnoConfirmado>();
  const registros: RegistroDetallado[] = [];
  for (const fila of filas) {
    if (!alumnos.has(fila.matricula_id)) {
      alumnos.set(fila.matricula_id, {
        matriculaId: fila.matricula_id,
        nombres: fila.nombres,
        apellidoPaterno: fila.apellido_paterno,
        apellidoMaterno: fila.apellido_materno,
        dni: fila.dni,
      });
    }
    if (fila.fecha !== null && fila.estado !== null) {
      registros.push({
        matriculaId: fila.matricula_id,
        fecha: fila.fecha,
        estado: fila.estado,
        observacion: fila.observacion,
        motivoJustificacion: fila.motivo,
      });
    }
  }
  return { alumnos: [...alumnos.values()], registros };
}

/**
 * @description Lee el reporte de asistencia con SQL parametrizado: cada lectura es una sola consulta con
 * JOIN, porque cada nivel de relación anidado en Prisma sería una consulta más a la base de datos. Las
 * fechas salen como texto `AAAA-MM-DD` para que ninguna zona horaria las desplace.
 */
@Injectable()
export class RepositorioReporteAsistenciaPrisma extends RepositorioReporteAsistencia {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async listarPeriodosDeLaSeccion(seccionId: string): Promise<PeriodoAcademico[]> {
    const filas = await this.prisma.$queryRaw<FilaPeriodo[]>`
      SELECT pa.id, pa.orden,
             to_char(pa.fecha_inicio, 'YYYY-MM-DD') AS inicio,
             to_char(pa.fecha_fin, 'YYYY-MM-DD') AS fin
      FROM periodo_academico pa
      JOIN seccion_grado_anio s ON s.anio_escolar_id = pa.anio_escolar_id
      WHERE s.id = ${seccionId}::uuid
      ORDER BY pa.orden`;
    return filas.map(({ id, orden, inicio, fin }) => ({ id, orden, inicio, fin }));
  }

  async leerAsistenciaDelPeriodo(
    seccionId: string,
    periodoId: string,
  ): Promise<AsistenciaDelPeriodo> {
    // El periodo se une por el año de la sección: uno de otro año no produce filas.
    const filas = await this.prisma.$queryRaw<FilaAsistencia[]>`
      SELECT m.id AS matricula_id, p.nombres, p.apellido_paterno, p.apellido_materno, p.dni,
             to_char(r.fecha, 'YYYY-MM-DD') AS fecha, r.estado::text AS estado, r.observacion,
             j.motivo::text AS motivo
      FROM matricula m
      JOIN seccion_grado_anio s ON s.id = m.seccion_grado_anio_id
      JOIN periodo_academico pa ON pa.id = ${periodoId}::uuid AND pa.anio_escolar_id = s.anio_escolar_id
      JOIN estudiante e ON e.id = m.estudiante_id
      JOIN persona p ON p.id = e.persona_id
      LEFT JOIN registro_asistencia r ON r.matricula_id = m.id
        AND r.fecha BETWEEN pa.fecha_inicio AND pa.fecha_fin
      LEFT JOIN justificacion j ON j.registro_asistencia_id = r.id
      WHERE m.seccion_grado_anio_id = ${seccionId}::uuid
        AND m.estado = 'CONFIRMADA'
        AND e.fecha_eliminacion IS NULL
      ORDER BY p.apellido_paterno, p.apellido_materno, p.nombres, m.id, r.fecha`;
    return armarAsistencia(filas);
  }

  async leerAsistenciaDelAnio(seccionId: string): Promise<AsistenciaDelPeriodo> {
    const filas = await this.prisma.$queryRaw<FilaAsistencia[]>`
      SELECT m.id AS matricula_id, p.nombres, p.apellido_paterno, p.apellido_materno, p.dni,
             to_char(r.fecha, 'YYYY-MM-DD') AS fecha, r.estado::text AS estado, r.observacion,
             j.motivo::text AS motivo
      FROM matricula m
      JOIN seccion_grado_anio s ON s.id = m.seccion_grado_anio_id
      JOIN (
        SELECT anio_escolar_id, min(fecha_inicio) AS desde, max(fecha_fin) AS hasta
        FROM periodo_academico
        GROUP BY anio_escolar_id
      ) pa ON pa.anio_escolar_id = s.anio_escolar_id
      JOIN estudiante e ON e.id = m.estudiante_id
      JOIN persona p ON p.id = e.persona_id
      LEFT JOIN registro_asistencia r ON r.matricula_id = m.id
        AND r.fecha BETWEEN pa.desde AND pa.hasta
      LEFT JOIN justificacion j ON j.registro_asistencia_id = r.id
      WHERE m.seccion_grado_anio_id = ${seccionId}::uuid
        AND m.estado = 'CONFIRMADA'
        AND e.fecha_eliminacion IS NULL
      ORDER BY p.apellido_paterno, p.apellido_materno, p.nombres, m.id, r.fecha`;
    return armarAsistencia(filas);
  }
}
