/**
 * @description Pruebas de la regla que normaliza los datos personales que se quieren cambiar: la comparten las
 * ediciones de docentes, estudiantes y apoderados.
 */
import { describe, expect, it } from 'vitest';
import { cambiosDePersona } from '../cambios-persona.js';

describe('cambiosDePersona', () => {
  it('sin datos no hay cambios', () => {
    expect(cambiosDePersona({})).toEqual({});
  });

  it('solo incluye los campos enviados', () => {
    expect(cambiosDePersona({ nombres: 'Ana' })).toEqual({ nombres: 'Ana' });
  });

  it('recorta los espacios de los textos', () => {
    expect(
      cambiosDePersona({
        nombres: '  Ana María ',
        apellidoPaterno: ' Quispe ',
        dni: ' 12345678 ',
        genero: ' Femenino ',
      }),
    ).toEqual({
      nombres: 'Ana María',
      apellidoPaterno: 'Quispe',
      dni: '12345678',
      genero: 'Femenino',
    });
  });

  it('un dato opcional vacío o nulo se guarda como nulo, y uno con texto se recorta', () => {
    expect(
      cambiosDePersona({ apellidoMaterno: null, direccion: undefined, telefono: ' 987654321 ' }),
    ).toEqual({ apellidoMaterno: null, telefono: '987654321' });
  });

  it('el correo se recorta y se guarda en minúsculas; nulo borra el correo', () => {
    expect(cambiosDePersona({ correo: '  Ana@Colegio.EDU.pe ' })).toEqual({
      correo: 'ana@colegio.edu.pe',
    });
    expect(cambiosDePersona({ correo: null })).toEqual({ correo: null });
  });

  it('la fecha de nacimiento pasa tal cual', () => {
    const fecha = new Date('2010-05-12');

    expect(cambiosDePersona({ fechaNacimiento: fecha })).toEqual({ fechaNacimiento: fecha });
  });
});
