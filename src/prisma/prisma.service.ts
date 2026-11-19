import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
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

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
