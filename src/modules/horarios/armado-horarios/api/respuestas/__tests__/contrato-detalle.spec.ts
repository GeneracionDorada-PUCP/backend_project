import 'reflect-metadata';
import { estado_horario } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { HorarioEntity as HorarioAnterior } from '../../../../horario/dominio/horario.entity.js';
import { AsignacionCursoEntity as AsignacionAnterior } from '../../../../asignaciones-curso/dominio/asignacion-curso.entity.js';
import { AsignacionCursoDetalleRespuesta } from '../asignacion-curso-detalle.respuesta.js';
import { HorarioDetalleRespuesta } from '../horario-detalle.respuesta.js';
import { EstadoHorario } from '../../../dominio/modelo/estado-horario.js';

/**
 * Equivalencia con las entidades anteriores: las clases de respuesta de este módulo deben producir
 * el mismo JSON que `HorarioEntity` y `AsignacionCursoEntity` de `horarios/horario` y
 * `horarios/asignaciones-curso`, que hoy consume Académico. Si alguna prueba falla, cambiar al
 * import nuevo alteraría lo que reciben los clientes de la API.
 */

const FECHA = new Date('2026-10-18T10:00:00Z');
const FECHA_APROBACION = new Date('2026-10-19T15:30:00Z');

const registroHorario = {
  id: 'horario-1',
  seccion_grado_anio_id: 'seccion-1',
  aprobado_por_id: null,
  estado: estado_horario.BORRADOR,
  fecha_creacion: FECHA,
  fecha_publicacion: null,
  fecha_modificacion: FECHA,
};

const registroHorarioAprobado = {
  ...registroHorario,
  aprobado_por_id: 'cuenta-1',
  estado: estado_horario.PUBLICADO,
  fecha_publicacion: FECHA_APROBACION,
};

const registroSeccion = {
  id: 'seccion-1',
  nombre: 'A',
  aforo: 30,
  grado_id: 'grado-1',
  anio_escolar_id: 'anio-1',
  tutor_docente_id: null,
  espacio_id: null,
};

const registroDocente = {
  id: 'docente-1',
  codigo_docente: 'DOC-001',
  fecha_ingreso: FECHA,
  activo: true,
  persona: {
    id: 'persona-1',
    nombres: 'Marcos Javier',
    apellido_paterno: 'Salazar',
    apellido_materno: 'Ríos',
    dni: '12345678',
    fecha_nacimiento: null,
    genero: null,
    direccion: null,
    telefono: null,
    correo: null,
  },
  docente_componente: [],
};

const registroComponente = {
  id: 'componente-1',
  area_curricular_id: 'area-1',
  nombre: 'Álgebra y Trigonometría',
  codigo: 'MAT-02',
  horas_semanas: 4,
  descripcion: null,
  fecha_creacion: new Date('2026-01-01T00:00:00Z'),
  fecha_modificacion: new Date('2026-01-01T00:00:00Z'),
  anio_inicio: 2026,
  anio_fin: null,
  fecha_eliminacion: null,
};

const registroAsignacion = {
  id: 'asignacion-1',
  horario_id: 'horario-1',
  docente_id: 'docente-1',
  componente_curricular_id: 'componente-1',
};

/** El JSON que recibe el cliente: lo que importa es que coincida, no la clase que lo produjo. */
function aJson(valor: unknown): unknown {
  return JSON.parse(JSON.stringify(valor));
}

function propiedadesDocumentadas(clase: { prototype: object }): string[] {
  const lista = Reflect.getMetadata('swagger/apiModelPropertiesArray', clase.prototype) as
    string[] | undefined;
  return [...(lista ?? [])].sort();
}

describe('HorarioDetalleRespuesta equivale al HorarioEntity anterior', () => {
  it('produce el mismo JSON para un horario en borrador', () => {
    expect(aJson(HorarioDetalleRespuesta.fromPrisma(registroHorario))).toEqual(
      aJson(HorarioAnterior.fromPrisma(registroHorario)),
    );
  });

  it('produce el mismo JSON para un horario aprobado, con quién y cuándo', () => {
    const nuevo = aJson(HorarioDetalleRespuesta.fromPrisma(registroHorarioAprobado));

    expect(nuevo).toEqual(aJson(HorarioAnterior.fromPrisma(registroHorarioAprobado)));
    expect(nuevo).toMatchObject({ aprobadoPorId: 'cuenta-1', estado: EstadoHorario.PUBLICADO });
  });

  it('produce el mismo JSON cuando trae la sección anidada', () => {
    const registro = { ...registroHorario, seccion_grado_anio: registroSeccion };

    const nuevo = aJson(HorarioDetalleRespuesta.fromPrisma(registro));

    expect(nuevo).toEqual(aJson(HorarioAnterior.fromPrisma(registro)));
    expect(nuevo).toMatchObject({ seccionGradoAnio: { id: 'seccion-1', nombre: 'A' } });
  });

  it('documenta en Swagger las mismas propiedades', () => {
    expect(propiedadesDocumentadas(HorarioDetalleRespuesta)).toEqual(
      propiedadesDocumentadas(HorarioAnterior),
    );
  });
});

describe('AsignacionCursoDetalleRespuesta equivale al AsignacionCursoEntity anterior', () => {
  it('produce el mismo JSON con solo los identificadores', () => {
    const nuevo = aJson(AsignacionCursoDetalleRespuesta.fromPrisma(registroAsignacion));

    expect(nuevo).toEqual(aJson(AsignacionAnterior.fromPrisma(registroAsignacion)));
    expect(nuevo).toEqual({
      id: 'asignacion-1',
      horarioId: 'horario-1',
      docenteId: 'docente-1',
      componenteCurricularId: 'componente-1',
    });
  });

  it('produce el mismo JSON con el horario anidado', () => {
    const registro = { ...registroAsignacion, horario: registroHorario };

    expect(aJson(AsignacionCursoDetalleRespuesta.fromPrisma(registro))).toEqual(
      aJson(AsignacionAnterior.fromPrisma(registro)),
    );
  });

  it('produce el mismo JSON con el horario y su sección anidados', () => {
    const registro = {
      ...registroAsignacion,
      horario: { ...registroHorarioAprobado, seccion_grado_anio: registroSeccion },
    };

    expect(aJson(AsignacionCursoDetalleRespuesta.fromPrisma(registro))).toEqual(
      aJson(AsignacionAnterior.fromPrisma(registro)),
    );
  });

  it('produce el mismo JSON con el docente y el curso anidados', () => {
    const registro = {
      ...registroAsignacion,
      docente_componente: { docente: registroDocente, componente_curricular: registroComponente },
      horario: registroHorario,
    };

    const nuevo = aJson(AsignacionCursoDetalleRespuesta.fromPrisma(registro));

    expect(nuevo).toEqual(aJson(AsignacionAnterior.fromPrisma(registro)));
    expect(nuevo).toMatchObject({
      docente: { id: 'docente-1', persona: { nombres: 'Marcos Javier' } },
      componenteCurricular: { id: 'componente-1', nombre: 'Álgebra y Trigonometría' },
    });
  });

  it('sin relaciones no agrega campos de más', () => {
    const nuevo = aJson(AsignacionCursoDetalleRespuesta.fromPrisma(registroAsignacion));

    expect(Object.keys(nuevo as object).sort()).toEqual([
      'componenteCurricularId',
      'docenteId',
      'horarioId',
      'id',
    ]);
  });

  it('documenta en Swagger las mismas propiedades', () => {
    expect(propiedadesDocumentadas(AsignacionCursoDetalleRespuesta)).toEqual(
      propiedadesDocumentadas(AsignacionAnterior),
    );
  });

  it('se construye como la anterior: a partir de un objeto parcial', () => {
    const nueva = new AsignacionCursoDetalleRespuesta({ id: 'a1', docenteId: 'd1' });

    expect(nueva).toMatchObject({ id: 'a1', docenteId: 'd1' });
  });
});
