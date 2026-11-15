import { describe, expect, it } from 'vitest';
import { CodigoErrorConfiguracion } from '../../errores/codigo-error-configuracion.js';
import { ErrorConfiguracion } from '../../errores/error-configuracion.js';
import { exigirJornadaEditable, motivoBloqueoJornada } from '../regla-edicion-jornada.js';
import { EstadoAnioEscolar } from '../../../../armado-horarios/dominio/modelo/estado-anio-escolar.js';
import { MotivoBloqueoJornada } from '../../modelo/motivo-bloqueo-jornada.js';

const INICIO_CLASES = '2026-03-16';

describe('motivoBloqueoJornada', () => {
  it('permite editar antes de que inicien las clases', () => {
    expect(
      motivoBloqueoJornada(
        { estado: EstadoAnioEscolar.POR_ABRIR, fechaInicio: INICIO_CLASES },
        '2026-03-15',
      ),
    ).toBeNull();
  });

  it('bloquea desde el mismo día en que inician las clases', () => {
    expect(
      motivoBloqueoJornada(
        { estado: EstadoAnioEscolar.ACTIVO, fechaInicio: INICIO_CLASES },
        INICIO_CLASES,
      ),
    ).toBe(MotivoBloqueoJornada.CLASES_INICIADAS);
  });

  it('bloquea después del inicio de clases', () => {
    expect(
      motivoBloqueoJornada(
        { estado: EstadoAnioEscolar.ACTIVO, fechaInicio: INICIO_CLASES },
        '2026-10-20',
      ),
    ).toBe(MotivoBloqueoJornada.CLASES_INICIADAS);
  });

  it('no depende de que el año esté por abrir: si las clases iniciaron, bloquea', () => {
    expect(
      motivoBloqueoJornada(
        { estado: EstadoAnioEscolar.POR_ABRIR, fechaInicio: INICIO_CLASES },
        '2026-10-20',
      ),
    ).toBe(MotivoBloqueoJornada.CLASES_INICIADAS);
  });

  it('un año cerrado se informa como cerrado aunque las clases hayan iniciado', () => {
    expect(
      motivoBloqueoJornada(
        { estado: EstadoAnioEscolar.CERRADO, fechaInicio: INICIO_CLASES },
        '2026-10-20',
      ),
    ).toBe(MotivoBloqueoJornada.ANIO_CERRADO);
  });

  it('un año con las clases por iniciar sigue editable aunque esté activo', () => {
    expect(
      motivoBloqueoJornada(
        { estado: EstadoAnioEscolar.ACTIVO, fechaInicio: '2027-03-15' },
        '2026-10-20',
      ),
    ).toBeNull();
  });
});

describe('exigirJornadaEditable', () => {
  it('no lanza nada si la jornada se puede modificar', () => {
    expect(() =>
      exigirJornadaEditable(
        { estado: EstadoAnioEscolar.POR_ABRIR, fechaInicio: '2027-03-15' },
        '2026-10-20',
      ),
    ).not.toThrow();
  });

  it('lanza ANIO_CERRADO con el mensaje correspondiente', () => {
    try {
      exigirJornadaEditable(
        { estado: EstadoAnioEscolar.CERRADO, fechaInicio: INICIO_CLASES },
        '2026-10-20',
      );
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ErrorConfiguracion);
      expect((error as ErrorConfiguracion).codigo).toBe(CodigoErrorConfiguracion.ANIO_CERRADO);
      expect((error as ErrorConfiguracion).message).toBe(
        'El año escolar está cerrado y no se puede modificar.',
      );
    }
  });

  it('lanza CLASES_INICIADAS con la fecha en el mensaje y en el detalle', () => {
    try {
      exigirJornadaEditable(
        { estado: EstadoAnioEscolar.ACTIVO, fechaInicio: INICIO_CLASES },
        '2026-10-20',
      );
      expect.unreachable();
    } catch (error) {
      expect((error as ErrorConfiguracion).codigo).toBe(CodigoErrorConfiguracion.CLASES_INICIADAS);
      expect((error as ErrorConfiguracion).message).toBe(
        'Las clases de este año iniciaron el 2026-03-16; la jornada ya no se puede modificar.',
      );
      expect((error as ErrorConfiguracion).detalle).toEqual({ fechaInicio: INICIO_CLASES });
    }
  });
});
