import {
  CallHandler,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import type { UsuarioAutenticado } from '../../../common/types/usuario-autenticado.js';
import { AuditoriaService } from '../aplicacion/auditoria.service.js';
import { AUDITAR_KEY, PATRON_UUID, PREFIJO_IPV4_EN_IPV6 } from '../auditoria.constants.js';
import { ResultadoAuditoria } from '../dominio/registro-auditoria.types.js';
import type { MetadatosAuditoria } from './auditar.decorator.js';

type SolicitudAutenticada = Request & { user?: UsuarioAutenticado };

/**
 * @description Interceptor global que registra en la bitácora cada llamada a un endpoint marcado
 * con `@Auditar()`, con su resultado: éxito, rechazado (error 4xx lanzado por el handler o por
 * las reglas de negocio) o error (5xx). El registro no retrasa la respuesta.
 *
 * Los rechazos que producen los guards de autenticación y roles (401 y 403) ocurren antes de
 * llegar a un interceptor, por lo que este no los ve.
 */
@Injectable()
export class AuditoriaInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditoria: AuditoriaService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const metadatos = this.reflector.get<MetadatosAuditoria | undefined>(
      AUDITAR_KEY,
      context.getHandler(),
    );
    if (!metadatos) {
      return next.handle();
    }

    const solicitud = context.switchToHttp().getRequest<SolicitudAutenticada>();

    return next.handle().pipe(
      tap({
        next: (respuesta: unknown) => {
          this.registrar(metadatos, solicitud, ResultadoAuditoria.EXITO, respuesta);
        },
        error: (error: unknown) => {
          const rechazado =
            error instanceof HttpException && error.getStatus() < HttpStatus.INTERNAL_SERVER_ERROR;
          this.registrar(
            metadatos,
            solicitud,
            rechazado ? ResultadoAuditoria.RECHAZADO : ResultadoAuditoria.ERROR,
          );
        },
      }),
    );
  }

  private registrar(
    metadatos: MetadatosAuditoria,
    solicitud: SolicitudAutenticada,
    resultado: ResultadoAuditoria,
    respuesta?: unknown,
  ): void {
    void this.auditoria.registrar({
      cuentaUsuarioId: solicitud.user?.id ?? null,
      ip: solicitud.ip?.replace(PREFIJO_IPV4_EN_IPV6, '') ?? null,
      accion: metadatos.accion,
      entidadAfectada: metadatos.entidad,
      entidadId: this.obtenerEntidadId(metadatos, solicitud, respuesta),
      resultado,
    });
  }

  /**
   * Toma el id de la entidad, por orden, de la función indicada en `@Auditar`, del parámetro `:id` de la
   * ruta, del `id` del cuerpo de la respuesta (una creación) y de cualquier otro parámetro de la ruta que
   * sea un UUID. Devuelve null si ninguno lo es. Un fallo al calcularlo nunca afecta la respuesta.
   */
  private obtenerEntidadId(
    metadatos: MetadatosAuditoria,
    solicitud: SolicitudAutenticada,
    respuesta: unknown,
  ): string | null {
    const idRespuesta =
      typeof respuesta === 'object' && respuesta !== null
        ? (respuesta as { id?: unknown }).id
        : undefined;
    const parametros = solicitud.params ?? {};

    const candidatos: unknown[] = [
      this.idIndicado(metadatos, solicitud, respuesta),
      parametros.id,
      idRespuesta,
      ...Object.values(parametros),
    ];
    const valido = candidatos.find(
      (id): id is string => typeof id === 'string' && PATRON_UUID.test(id),
    );
    return valido ?? null;
  }

  private idIndicado(
    metadatos: MetadatosAuditoria,
    solicitud: SolicitudAutenticada,
    respuesta: unknown,
  ): unknown {
    try {
      return metadatos.entidadId?.(solicitud, respuesta);
    } catch {
      return undefined;
    }
  }
}
