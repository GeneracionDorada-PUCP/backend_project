import { Injectable, LoggerService as NestLoggerService } from "@nestjs/common";
import { createLogger, Logger, format, transports } from "winston";
import "winston-daily-rotate-file";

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

    createLoggers() {
        const dateFormat = format.timestamp({
            format: "YYYY-MM-DD HH:mm:ss",
        });

        const textFormat = format.printf((log) => {
            const contextStr = log.context ? ` [${log.context}]` : "";
            const stackStr = log.stack ? `\n${log.stack}` : "";
            return `${log.timestamp} - [${log.level.toUpperCase().charAt(0)}]${contextStr} ${log.message}${stackStr}`;
        });

        this.loggerInfo = createLogger({
            level: "info",
            format: format.combine(dateFormat, textFormat),
            transports: [
                new transports.DailyRotateFile({
                    filename: "log/info/info-%DATE%.log",
                    datePattern: "YYYY-MM-DD",
                    maxFiles: "7d",
                }),
            ],
        });

        this.loggerError = createLogger({
            level: "error",
            format: format.combine(dateFormat, textFormat),
            transports: [
                new transports.DailyRotateFile({
                    filename: "log/error/error-%DATE%.log",
                    datePattern: "YYYY-MM-DD",
                    maxFiles: "7d",
                }),
            ],
        });

        this.loggerWarn = createLogger({
            level: "warn",
            format: format.combine(dateFormat, textFormat),
            transports: [
                new transports.DailyRotateFile({
                    filename: "log/warn/warn-%DATE%.log",
                    datePattern: "YYYY-MM-DD",
                    maxFiles: "7d",
                }),
            ],
        });

        this.loggerAll = createLogger({
            format: format.combine(dateFormat, textFormat),
            transports: [
                new transports.DailyRotateFile({
                    filename: "log/all/all-%DATE%.log",
                    datePattern: "YYYY-MM-DD",
                    maxFiles: "7d",
                }),
                new transports.Console(),
            ],
        });
    }

    replaceConsole() {
        console.log = (message, params) => {
            if (params) {
                this.loggerInfo.info(message + " " + JSON.stringify(params));
                this.loggerAll.info(message + " " + JSON.stringify(params));
            } else {
                this.loggerInfo.info(message);
                this.loggerAll.info(message);
            }
        };

        console.error = (message, params) => {
            if (params) {
                this.loggerError.error(message + " " + JSON.stringify(params));
                this.loggerAll.error(message + " " + JSON.stringify(params));
            } else {
                this.loggerError.error(message);
                this.loggerAll.error(message);
            }
        };

        console.warn = (message, params) => {
            if (params) {
                this.loggerWarn.warn(message + " " + JSON.stringify(params));
                this.loggerAll.warn(message + " " + JSON.stringify(params));
            } else {
                this.loggerWarn.warn(message);
                this.loggerAll.warn(message);
            }
        };
    }

    log(message: string, context?: string) {
        this.loggerInfo.info(message, { context });
        this.loggerAll.info(message, { context });
    }

    error(message: string, stack?: string, context?: string) {
        this.loggerError.error(message, { stack, context });
        this.loggerAll.error(message, { stack, context });
    }

    warn(message: string, context?: string) {
        this.loggerWarn.warn(message, { context });
        this.loggerAll.warn(message, { context });
    }

    debug(message: string, context?: string) {
        this.loggerAll.debug(message, { context });
    }

    verbose(message: string, context?: string) {
        this.loggerAll.verbose(message, { context });
    }
}
