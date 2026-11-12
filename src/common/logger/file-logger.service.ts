import { ConsoleLogger, Injectable } from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { aTexto } from './formato-linea.js';

@Injectable()
export class FileLoggerService extends ConsoleLogger {
  private readonly logFilePath: string;

  constructor(context?: string) {
    super(context ?? 'Application');
    const logsDir = path.resolve(process.cwd(), 'logs');
    if (!fs.existsSync(logsDir)) {
      fs.mkdirSync(logsDir, { recursive: true });
    }
    this.logFilePath = path.join(logsDir, 'app.log');
  }

  private writeToFile(level: string, message: unknown, ...optionalParams: unknown[]): void {
    const timestamp = new Date().toISOString();
    const formattedParams =
      optionalParams && optionalParams.length > 0
        ? ' ' +
          optionalParams
            .map((p) => (typeof p === 'object' ? JSON.stringify(p) : aTexto(p)))
            .join(' ')
        : '';
    const logLine = `[${timestamp}] [${level.toUpperCase()}] [${this.context || 'Application'}] ${
      typeof message === 'object' ? JSON.stringify(message) : aTexto(message)
    }${formattedParams}\n`;

    try {
      fs.appendFileSync(this.logFilePath, logLine, 'utf8');
    } catch {
      // Prevenir que un fallo en escritura interrumpa el servidor
    }
  }

  override log(message: unknown, ...optionalParams: unknown[]): void {
    super.log(message, ...optionalParams);
    this.writeToFile('INFO', message, ...optionalParams);
  }

  override error(message: unknown, ...optionalParams: unknown[]): void {
    super.error(message, ...optionalParams);
    this.writeToFile('ERROR', message, ...optionalParams);
  }

  override warn(message: unknown, ...optionalParams: unknown[]): void {
    super.warn(message, ...optionalParams);
    this.writeToFile('WARN', message, ...optionalParams);
  }

  override debug(message: unknown, ...optionalParams: unknown[]): void {
    super.debug(message, ...optionalParams);
    this.writeToFile('DEBUG', message, ...optionalParams);
  }

  override verbose(message: unknown, ...optionalParams: unknown[]): void {
    super.verbose(message, ...optionalParams);
    this.writeToFile('VERBOSE', message, ...optionalParams);
  }
}
