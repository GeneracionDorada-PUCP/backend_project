import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { ErrorEspacio } from '../../dominio/errores/error-espacio.js';
import { traducirErrorEspacio } from '../traducir-error-espacio.js';

describe('traducirErrorEspacio', () => {
  it('datos inválidos → 400 con código y mensaje', () => {
    const traducido = traducirErrorEspacio(ErrorEspacio.datosInvalidos('Nombre corto'));

    expect(traducido).toBeInstanceOf(BadRequestException);
    expect((traducido as BadRequestException).getResponse()).toMatchObject({
      message: 'Nombre corto',
      codigo: 'ESPACIO_DATOS_INVALIDOS',
    });
  });

  it('espacio no encontrado → 404', () => {
    expect(traducirErrorEspacio(ErrorEspacio.noEncontrado())).toBeInstanceOf(NotFoundException);
  });

  it.each([
    ErrorEspacio.nombreDuplicado('Auditorio'),
    ErrorEspacio.capacidadInsuficiente([
      { nombre: 'A', gradoNombre: '1.°', anio: 2026, aforo: 30 },
    ]),
    ErrorEspacio.enUso({ secciones: [], clases: 3 }),
  ])('los conflictos → 409 y conservan el detalle', (error) => {
    const traducido = traducirErrorEspacio(error);

    expect(traducido).toBeInstanceOf(ConflictException);
    expect((traducido as ConflictException).getResponse()).toMatchObject({
      codigo: error.codigo,
      detalle: error.detalle,
    });
  });

  it('cualquier otro error se devuelve sin cambios', () => {
    const otro = new Error('fallo de red');

    expect(traducirErrorEspacio(otro)).toBe(otro);
  });
});
