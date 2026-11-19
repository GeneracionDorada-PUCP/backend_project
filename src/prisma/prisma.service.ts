import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

const CONEXIONES_A_CALENTAR = 4;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    const rawUrl = process.env.DATABASE_URL ?? '';
    const separator = rawUrl.includes('?') ? '&' : '?';
    const cleanUrl = rawUrl.replace(/([?&])(connection_limit|pool_timeout)=[^&]*/g, '');
    super({
      datasources: {
        db: {
          url: `${cleanUrl}${separator}connection_limit=8&pool_timeout=30`,
        },
      },
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.$connect();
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
