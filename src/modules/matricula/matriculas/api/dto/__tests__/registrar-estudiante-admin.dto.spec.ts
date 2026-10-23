import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { RegistrarEstudianteAdminDto } from '../registrar-estudiante-admin.dto.js';

const GRADO_ID = '8a194f44-0991-49fe-896a-f848756763d1';
const ANIO_ID = '32b035fd-f6f4-4310-a2aa-2b9cf61b00a2';
const APODERADO_ID = '6177eacf-d843-4867-ada4-1ba408a3397a';

/** Cuerpo tal como lo envía el formulario del administrador al crear un apoderado */
function cuerpoCrear(extra: Record<string, unknown> = {}) {
  return {
    dniEstudiante: '90000003',
    nombresEstudiante: 'Lucia',
    apellidoPaternoEstudiante: 'Prueba',
    apellidoMaternoEstudiante: '',
    fechaNacimientoEstudiante: '2012-05-10',
    gradoId: GRADO_ID,
    anioEscolarId: ANIO_ID,
    parentesco: 'MADRE',
    modoApoderado: 'CREAR',
    apoderadoId: '',
    dniApoderado: '80000004',
    nombresApoderado: 'Rosa',
    apellidoPaternoApoderado: 'Prueba',
    apellidoMaternoApoderado: '',
    fechaNacimientoApoderado: '1985-03-20',
    correoApoderado: 'rosa.prueba@correo.com',
    telefonoApoderado: '',
    ...extra,
  };
}

function camposConError(cuerpo: Record<string, unknown>): string[] {
  const dto = plainToInstance(RegistrarEstudianteAdminDto, cuerpo);
  return validateSync(dto).map((error) => error.property);
}

describe('RegistrarEstudianteAdminDto', () => {
  it('acepta un registro completo con apoderado nuevo y campos opcionales vacíos', () => {
    expect(camposConError(cuerpoCrear())).toEqual([]);
  });

  it('convierte las fechas a Date', () => {
    const dto = plainToInstance(RegistrarEstudianteAdminDto, cuerpoCrear());
    expect(dto.fechaNacimientoEstudiante).toBeInstanceOf(Date);
    expect(dto.fechaNacimientoApoderado).toBeInstanceOf(Date);
  });

  it('rechaza un DNI que no tiene 8 dígitos', () => {
    expect(camposConError(cuerpoCrear({ dniEstudiante: 'hola' }))).toContain('dniEstudiante');
    expect(camposConError(cuerpoCrear({ dniApoderado: '123' }))).toContain('dniApoderado');
  });

  it('exige los datos del apoderado al crearlo, incluida su fecha de nacimiento', () => {
    const errores = camposConError(
      cuerpoCrear({
        dniApoderado: '',
        nombresApoderado: '',
        fechaNacimientoApoderado: undefined,
        correoApoderado: 'no-es-correo',
      }),
    );
    expect(errores).toEqual(
      expect.arrayContaining([
        'dniApoderado',
        'nombresApoderado',
        'fechaNacimientoApoderado',
        'correoApoderado',
      ]),
    );
  });

  it('con un apoderado existente solo exige su identificador', () => {
    const cuerpo = cuerpoCrear({
      modoApoderado: 'EXISTENTE',
      apoderadoId: APODERADO_ID,
      dniApoderado: '',
      nombresApoderado: '',
      apellidoPaternoApoderado: '',
      fechaNacimientoApoderado: '',
      correoApoderado: '',
    });
    expect(camposConError(cuerpo)).toEqual([]);
    expect(camposConError({ ...cuerpo, apoderadoId: '' })).toEqual(['apoderadoId']);
  });

  it('rechaza un parentesco, un género o un modo que no existen', () => {
    const errores = camposConError(
      cuerpoCrear({ parentesco: 'VECINO', generoEstudiante: 'OTRO', modoApoderado: 'X' }),
    );
    expect(errores).toEqual(
      expect.arrayContaining(['parentesco', 'generoEstudiante', 'modoApoderado']),
    );
  });

  it('exige grado y año escolar válidos', () => {
    const errores = camposConError(cuerpoCrear({ gradoId: '', anioEscolarId: 'abc' }));
    expect(errores).toEqual(expect.arrayContaining(['gradoId', 'anioEscolarId']));
  });
});
