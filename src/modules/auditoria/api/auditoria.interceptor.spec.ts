import { BadRequestException, CallHandler, ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { lastValueFrom, Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditoriaService } from '../aplicacion/auditoria.service.js';
import { ResultadoAuditoria } from '../dominio/registro-auditoria.types.js';
import type { MetadatosAuditoria } from './auditar.decorator.js';
import { AuditoriaInterceptor } from './auditoria.interceptor.js';

const ID_CUENTA = '2f6a3b5e-3c1d-4d6e-9a7b-1c2d3e4f5a6b';
const ID_ENTIDAD = '9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a';
const METADATOS: MetadatosAuditoria = {
  accion: 'ACTUALIZAR_ESTUDIANTE',
  entidad: 'estudiante',
};

describe('AuditoriaInterceptor', () => {
  let registrar: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    registrar = vi.fn().mockResolvedValue(undefined);
  });

  function crearInterceptor(metadatos?: MetadatosAuditoria) {
    const reflector = { get: () => metadatos } as unknown as Reflector;
    const auditoria = { registrar } as unknown as AuditoriaService;
    return new AuditoriaInterceptor(reflector, auditoria);
  }

  function crearContexto(solicitud: object): ExecutionContext {
    return {
      getHandler: () => () => undefined,
      switchToHttp: () => ({ getRequest: () => solicitud }),
    } as unknown as ExecutionContext;
  }

  function manejador(flujo: Observable<unknown>): CallHandler {
    return { handle: () => flujo };
  }

  it('no registra nada si el endpoint no está marcado con @Auditar', async () => {
    const interceptor = crearInterceptor(undefined);

    await lastValueFrom(interceptor.intercept(crearContexto({}), manejador(of('ok'))));

    expect(registrar).not.toHaveBeenCalled();
  });

  it('registra el éxito con usuario, IP y el id de la ruta', async () => {
    const solicitud = {
      user: { id: ID_CUENTA },
      ip: '::ffff:192.168.1.20',
      params: { id: ID_ENTIDAD },
    };

    await lastValueFrom(
      crearInterceptor(METADATOS).intercept(
        crearContexto(solicitud),
        manejador(of({ id: 'otro' })),
      ),
    );

    expect(registrar).toHaveBeenCalledWith({
      cuentaUsuarioId: ID_CUENTA,
      ip: '192.168.1.20',
      accion: 'ACTUALIZAR_ESTUDIANTE',
      entidadAfectada: 'estudiante',
      entidadId: ID_ENTIDAD,
      resultado: ResultadoAuditoria.EXITO,
    });
  });

  it('en una creación toma el id de la respuesta', async () => {
    await lastValueFrom(
      crearInterceptor(METADATOS).intercept(
        crearContexto({ user: { id: ID_CUENTA }, params: {} }),
        manejador(of({ id: ID_ENTIDAD })),
      ),
    );

    expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ entidadId: ID_ENTIDAD }));
  });

  it('deja entidadId en null si ningún id es un UUID válido', async () => {
    await lastValueFrom(
      crearInterceptor(METADATOS).intercept(
        crearContexto({ params: { id: 'no-es-uuid' } }),
        manejador(of({ id: 123 })),
      ),
    );

    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        cuentaUsuarioId: null,
        ip: null,
        entidadId: null,
      }),
    );
  });

  describe('id de la entidad', () => {
    const ID_ANIO = '5b4a3c2d-1e0f-4a9b-8c7d-6e5f4a3b2c1d';

    async function idRegistrado(
      solicitud: object,
      respuesta: unknown,
      metadatos: MetadatosAuditoria = METADATOS,
    ) {
      await lastValueFrom(
        crearInterceptor(metadatos).intercept(crearContexto(solicitud), manejador(of(respuesta))),
      );
      const [llamada] = registrar.mock.calls;
      if (!llamada) {
        throw new Error('No se registró ninguna auditoría');
      }
      return (llamada[0] as { entidadId: string | null }).entidadId;
    }

    it('toma un parámetro de la ruta con otro nombre que id, si es un UUID', async () => {
      const solicitud = { params: { anioEscolarId: ID_ANIO } };

      expect(await idRegistrado(solicitud, { ok: true })).toBe(ID_ANIO);
    });

    it('ignora los parámetros de la ruta que no son un UUID', async () => {
      const solicitud = { params: { anio: '2026', anioEscolarId: ID_ANIO } };

      expect(await idRegistrado(solicitud, { ok: true })).toBe(ID_ANIO);
    });

    it('prefiere el parámetro id y luego el id de la respuesta antes que otros parámetros', async () => {
      const conId = { params: { anioEscolarId: ID_ANIO, id: ID_ENTIDAD } };
      expect(await idRegistrado(conId, { id: 'no-es-uuid' })).toBe(ID_ENTIDAD);

      registrar.mockClear();
      const conRespuesta = { params: { anioEscolarId: ID_ANIO } };
      expect(await idRegistrado(conRespuesta, { id: ID_ENTIDAD })).toBe(ID_ENTIDAD);
    });

    it('si el decorador indica de dónde sacar el id, usa ese valor primero', async () => {
      const metadatos: MetadatosAuditoria = {
        ...METADATOS,
        entidadId: (_solicitud, respuesta) => (respuesta as { seccion: { id: string } }).seccion.id,
      };
      const solicitud = { params: { id: ID_ANIO } };

      expect(await idRegistrado(solicitud, { seccion: { id: ID_ENTIDAD } }, metadatos)).toBe(
        ID_ENTIDAD,
      );
    });

    it('la función del decorador también ve la solicitud', async () => {
      const metadatos: MetadatosAuditoria = {
        ...METADATOS,
        entidadId: (solicitud) => (solicitud.query as { periodoId?: string }).periodoId,
      };

      expect(await idRegistrado({ query: { periodoId: ID_ANIO } }, 'archivo', metadatos)).toBe(
        ID_ANIO,
      );
    });

    it('si la función devuelve algo que no es un UUID, se usan los demás orígenes', async () => {
      const metadatos: MetadatosAuditoria = { ...METADATOS, entidadId: () => 'anio' };
      const solicitud = { params: { id: ID_ENTIDAD } };

      expect(await idRegistrado(solicitud, undefined, metadatos)).toBe(ID_ENTIDAD);
    });

    it('si la función falla, la auditoría no rompe la respuesta y deja el id en null', async () => {
      const metadatos: MetadatosAuditoria = {
        ...METADATOS,
        entidadId: () => {
          throw new Error('respuesta inesperada');
        },
      };

      expect(await idRegistrado({ params: {} }, 'ok', metadatos)).toBeNull();
    });
  });

  it('registra RECHAZADO cuando el handler lanza un error 4xx y lo vuelve a lanzar', async () => {
    const flujo = throwError(() => new BadRequestException('dato inválido'));

    await expect(
      lastValueFrom(
        crearInterceptor(METADATOS).intercept(
          crearContexto({ user: { id: ID_CUENTA }, params: {} }),
          { handle: () => flujo },
        ),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({ resultado: ResultadoAuditoria.RECHAZADO }),
    );
  });

  it('registra ERROR cuando el handler falla con un error inesperado', async () => {
    const flujo = throwError(() => new Error('fallo interno'));

    await expect(
      lastValueFrom(
        crearInterceptor(METADATOS).intercept(crearContexto({ params: {} }), {
          handle: () => flujo,
        }),
      ),
    ).rejects.toThrow('fallo interno');

    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({ resultado: ResultadoAuditoria.ERROR }),
    );
  });
});
