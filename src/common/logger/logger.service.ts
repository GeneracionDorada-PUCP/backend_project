import { Injectable, LoggerService as NestLoggerService } from '@nestjs/common';
import { createLogger, Logger, format, transports } from 'winston';
import 'winston-daily-rotate-file';
import { formatearLinea } from './formato-linea.js';

/**
 * Registro de winston que rota su archivo por día en `log/<carpeta>` y conserva 7 días. El registro
 * general (`conConsola`) escribe además en la consola.
 */
function crearRegistro(carpeta: string, nivel?: string, conConsola = false): Logger {
  return createLogger({
    ...(nivel ? { level: nivel } : {}),
    format: format.combine(
      format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
      format.printf(formatearLinea),
    ),
    transports: [
      new transports.DailyRotateFile({
        filename: `log/${carpeta}/${carpeta}-%DATE%.log`,
        datePattern: 'YYYY-MM-DD',
        maxFiles: '7d',
      }),
      ...(conConsola ? [new transports.Console()] : []),
    ],
  });
}

/**
 * @description Servicio de logging centralizado basado en Winston con rotación de archivos.
 * Implementa la interfaz LoggerService de NestJS y es compatible hacia atrás con llamadas previas.
 */
@Injectable()
export class LoggerService implements NestLoggerService {
  private loggerInfo: Logger;
  private loggerError: Logger;
  private loggerWarn: Logger;
  private loggerAll: Logger;

  constructor() {
    this.createLoggers();
    this.replaceConsole();
  }

  createLoggers(): void {
    this.loggerInfo = crearRegistro('info', 'info');
    this.loggerError = crearRegistro('error', 'error');
    this.loggerWarn = crearRegistro('warn', 'warn');
    this.loggerAll = crearRegistro('all', undefined, true);
  }

  replaceConsole(): void {
    console.log = (message, params) => {
      if (params) {
        this.loggerInfo.info(message + ' ' + JSON.stringify(params));
        this.loggerAll.info(message + ' ' + JSON.stringify(params));
      } else {
        this.loggerInfo.info(message);
        this.loggerAll.info(message);
      }
    };

    console.error = (message, params) => {
      if (params) {
        this.loggerError.error(message + ' ' + JSON.stringify(params));
        this.loggerAll.error(message + ' ' + JSON.stringify(params));
      } else {
        this.loggerError.error(message);
        this.loggerAll.error(message);
      }
    };

    console.warn = (message, params) => {
      if (params) {
        this.loggerWarn.warn(message + ' ' + JSON.stringify(params));
        this.loggerAll.warn(message + ' ' + JSON.stringify(params));
      } else {
        this.loggerWarn.warn(message);
        this.loggerAll.warn(message);
      }
    };
  }

  log(message: string, context?: string): void {
    this.loggerInfo.info(message, { context });
    this.loggerAll.info(message, { context });
  }

  error(message: string, stack?: string, context?: string): void {
    this.loggerError.error(message, { stack, context });
    this.loggerAll.error(message, { stack, context });
  }

  warn(message: string, context?: string): void {
    this.loggerWarn.warn(message, { context });
    this.loggerAll.warn(message, { context });
  }

  debug(message: string, context?: string): void {
    this.loggerAll.debug(message, { context });
  }

  verbose(message: string, context?: string): void {
    this.loggerAll.verbose(message, { context });
  }
}
