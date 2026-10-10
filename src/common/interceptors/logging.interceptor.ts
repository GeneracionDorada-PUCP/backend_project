import {
  CallHandler,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

const CONTEXTO_LOG = 'HTTP';

/**
 * @description Interceptor global que registra cada petición recibida con su método, ruta,
 * código de respuesta y tiempo de atención (Estándar de programación 2.1.12).
 * La ruta se registra sin los parámetros de consulta para no dejar en los logs datos
 * personales usados como filtro (por ejemplo, un DNI en una búsqueda).
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger(CONTEXTO_LOG);

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const ruta = request.originalUrl.split('?')[0];
    const inicio = Date.now();

    return next.handle().pipe(
      tap({
        next: () => {
          const estado = http.getResponse<Response>().statusCode;
          this.logger.log(`${request.method} ${ruta} ${estado} - ${Date.now() - inicio}ms`);
        },
        error: (error: unknown) => {
          const estado =
            error instanceof HttpException ? error.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
          const motivo = error instanceof Error ? error.message : String(error);
          this.logger.error(
            `${request.method} ${ruta} ${estado} - ${Date.now() - inicio}ms - ${motivo}`,
            undefined,
          );
        },
      }),
    );
  }
}
