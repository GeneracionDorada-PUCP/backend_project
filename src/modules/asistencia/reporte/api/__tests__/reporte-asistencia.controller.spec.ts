import 'reflect-metadata';
import { GUARDS_METADATA } from '@nestjs/common/constants.js';
import { describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import { ROLES_KEY } from '../../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../../common/guards/roles.guard.js';
import type { MetadatosAuditoria } from '../../../../auditoria/api/auditar.decorator.js';
import { AUDITAR_KEY } from '../../../../auditoria/auditoria.constants.js';
import type { ReporteAsistenciaService } from '../../aplicacion/reporte-asistencia.service.js';
import type {
  DetalleDiarioAlumno,
  ReporteDeAsistencia,
} from '../../dominio/tipos/reporte.types.js';
import { ReporteAsistenciaController } from '../reporte-asistencia.controller.js';

const REPORTE: ReporteDeAsistencia = {
  seccion: {
    id: 's1',
    nombre: 'A',
    grado: '3ro de Secundaria',
    anioInicio: '2026-03-01',
    anioFin: '2026-12-20',
    tutorActivo: true,
  },
  periodos: [],
  periodo: { id: 'p4', orden: 4, inicio: '2026-09-01', fin: '2026-12-18', seleccionable: true },
  fechaCorte: '2026-10-29',
  resumen: {
    totalInasistencias: 0,
    inasistenciasSinJustificar: 0,
    totalTardanzas: 0,
    tardanzasSinJustificar: 0,
    incidencias: 0,
    justificadas: 0,
    porcentajeJustificadas: null,
  },
  alumnos: [],
};
const DETALLE: DetalleDiarioAlumno[] = [];

function crear() {
  const servicio = {
    consultar: vi.fn().mockResolvedValue(REPORTE),
    prepararExcel: vi.fn().mockResolvedValue({ reporte: REPORTE, detalle: DETALLE }),
  };
  const controlador = new ReporteAsistenciaController(
    servicio as unknown as ReporteAsistenciaService,
  );
  return { servicio, controlador };
}

function auditoriaDe(metodo: 'consultar' | 'exportarExcel'): MetadatosAuditoria | undefined {
  const { value } = Object.getOwnPropertyDescriptor(ReporteAsistenciaController.prototype, metodo)!;
  return Reflect.getMetadata(AUDITAR_KEY, value as object);
}

async function leer(archivo: { getStream(): NodeJS.ReadableStream }): Promise<Buffer> {
  const partes: Buffer[] = [];
  for await (const parte of archivo.getStream()) {
    partes.push(Buffer.from(parte as Uint8Array));
  }
  return Buffer.concat(partes);
}

describe('ReporteAsistenciaController', () => {
  it('exige sesión y el rol Tutor en todo el controlador', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, ReporteAsistenciaController)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, ReporteAsistenciaController)).toEqual([Rol.TUTOR]);
  });

  it('audita la exportación sobre el periodo y no audita la consulta', () => {
    const auditoria = auditoriaDe('exportarExcel');
    const periodoId = '5b4a3c2d-1e0f-4a9b-8c7d-6e5f4a3b2c1d';

    expect(auditoria).toMatchObject({
      accion: 'EXPORTAR_REPORTE_ASISTENCIA',
      entidad: 'periodo_academico',
    });
    expect(auditoria?.entidadId?.({ query: { periodoId } } as never, 'archivo')).toBe(periodoId);
    expect(auditoriaDe('consultar')).toBeUndefined();
  });

  it('la consulta delega en el servicio con la cuenta y el periodo', async () => {
    const { servicio, controlador } = crear();

    const reporte = await controlador.consultar('cuenta-1', { periodoId: 'p4' });

    expect(servicio.consultar).toHaveBeenCalledWith('cuenta-1', 'p4');
    expect(reporte).toBe(REPORTE);
  });

  it('la consulta sin periodo se la pasa vacía al servicio', async () => {
    const { servicio, controlador } = crear();

    await controlador.consultar('cuenta-1', {});

    expect(servicio.consultar).toHaveBeenCalledWith('cuenta-1', undefined);
  });

  it('la exportación entrega un .xlsx con el tipo de contenido y el nombre del archivo', async () => {
    const { servicio, controlador } = crear();

    const archivo = await controlador.exportarExcel('cuenta-1', { periodoId: 'p4' });

    expect(servicio.prepararExcel).toHaveBeenCalledWith('cuenta-1', 'p4');
    const cabeceras = archivo.getHeaders();
    expect(cabeceras.type).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(cabeceras.disposition).toBe(
      'attachment; filename="reporte-asistencia-3ro-de-secundaria-a-bimestre-4.xlsx"',
    );
    expect((await leer(archivo)).subarray(0, 2).toString()).toBe('PK');
  });
});
