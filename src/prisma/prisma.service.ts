import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

/** Conexiones que se abren al arrancar, cerca de las que usa a la vez una pantalla con varias consultas. */
const CONEXIONES_A_CALENTAR = 4;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit(): Promise<void> {
    try {
      await this.$connect();
      // Abrir una conexión nueva hacia la base cuesta cientos de milisegundos: se abren ahora, en
      // paralelo, para que la primera petición no las pague.
      await Promise.all(
        Array.from({ length: CONEXIONES_A_CALENTAR }, () => this.$queryRaw`SELECT 1`),
      );
    } catch (error) {
      if (error instanceof Error) {
        this.logger.error(`No se pudo conectar con la base de datos: ${error.message}`);
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
