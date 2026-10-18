import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';
import { LoggerService } from '../logger/logger.service.js';

/**
 * @description Filtro global de excepciones que uniformiza las respuestas de error,
 * oculta trazas técnicas y detalles internos al cliente y registra información detallada
 * en los logs del servidor mediante LoggerService (TR-H01).
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger: LoggerService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    // Errores controlados 4xx: extraer mensaje limpio y retornar al cliente sin registrar stack trace
    if (status < HttpStatus.INTERNAL_SERVER_ERROR && exception instanceof HttpException) {
      const exceptionResponse = exception.getResponse();
      let message: string | string[];

      if (
        typeof exceptionResponse === 'object' &&
        exceptionResponse !== null &&
        'message' in exceptionResponse
      ) {
        // Preservar arreglos de validación (class-validator) tal cual sin concatenar
        message = (exceptionResponse as { message: string | string[] }).message;
      } else if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else {
        message = exception.message;
      }

      // Si la excepción trae un código de error y un detalle (por ejemplo, los cruces de un
      // horario), se incluyen en la respuesta para que el cliente pueda mostrarlos
      const adicionales: { codigo?: string; detalle?: unknown } = {};
      if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const { codigo, detalle } = exceptionResponse as { codigo?: unknown; detalle?: unknown };
        if (typeof codigo === 'string') {
          adicionales.codigo = codigo;
        }
        if (detalle !== undefined) {
          adicionales.detalle = detalle;
        }
      }

      response.status(status).json({
        statusCode: status,
        message,
        ...adicionales,
        timestamp: new Date().toISOString(),
        path: request.url,
      });
      return;
    }

    // Errores 5xx o excepciones inesperadas no controladas: registrar stack completo internamente
    const errorDetails = exception instanceof Error ? exception.message : String(exception);
    const stack = exception instanceof Error ? exception.stack : undefined;
    const logMessage = `${request.method} ${request.url} - IP: ${request.ip ?? 'N/A'} - Error: ${errorDetails}`;

    this.logger.error(logMessage, stack, 'HttpExceptionFilter');

    // Mensaje seguro para el cliente: nunca revelar stack traces, nombres de librerías ni rutas
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Ha ocurrido un error interno. Contacte a soporte si persiste.',
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
