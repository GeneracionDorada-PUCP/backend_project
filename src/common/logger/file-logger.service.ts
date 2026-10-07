import { ConsoleLogger, Injectable } from "@nestjs/common";
import * as fs from "node:fs";
import * as path from "node:path";

@Injectable()
export class FileLoggerService extends ConsoleLogger {
  private readonly logFilePath: string;

  constructor(context?: string) {
    super(context ?? "Application");
    const logsDir = path.resolve(process.cwd(), "logs");
    if (!fs.existsSync(logsDir)) {
      fs.mkdirSync(logsDir, { recursive: true });
    }
    this.logFilePath = path.join(logsDir, "app.log");
  }

  private writeToFile(level: string, message: any, ...optionalParams: any[]) {
    const timestamp = new Date().toISOString();
    const formattedParams =
      optionalParams && optionalParams.length > 0
        ? " " +
          optionalParams
            .map((p) => (typeof p === "object" ? JSON.stringify(p) : String(p)))
            .join(" ")
        : "";
    const logLine = `[${timestamp}] [${level.toUpperCase()}] [${this.context || "Application"}] ${
      typeof message === "object" ? JSON.stringify(message) : message
    }${formattedParams}\n`;

    try {
      fs.appendFileSync(this.logFilePath, logLine, "utf8");
    } catch {
      // Prevenir que un fallo en escritura interrumpa el servidor
    }
  }

  override log(message: any, ...optionalParams: any[]) {
    super.log(message, ...optionalParams);
    this.writeToFile("INFO", message, ...optionalParams);
  }

  override error(message: any, ...optionalParams: any[]) {
    super.error(message, ...optionalParams);
    this.writeToFile("ERROR", message, ...optionalParams);
  }

  override warn(message: any, ...optionalParams: any[]) {
    super.warn(message, ...optionalParams);
    this.writeToFile("WARN", message, ...optionalParams);
  }

  override debug(message: any, ...optionalParams: any[]) {
    super.debug(message, ...optionalParams);
    this.writeToFile("DEBUG", message, ...optionalParams);
  }

  override verbose(message: any, ...optionalParams: any[]) {
    super.verbose(message, ...optionalParams);
    this.writeToFile("VERBOSE", message, ...optionalParams);
  }
}
