import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { PrismaModule } from '../../../../prisma/prisma.module.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { EspaciosController } from '../api/espacios.controller.js';
import { EspaciosService } from '../aplicacion/espacios.service.js';
import { RepositorioEspacios } from '../dominio/puertos/repositorio-espacios.js';
import { RepositorioEspaciosPrisma } from '../infraestructura/repositorio-espacios.prisma.js';
import { EspaciosModule } from '../espacios.module.js';

describe('EspaciosModule', () => {
  it('conecta el controlador con el servicio y el puerto con el repositorio Prisma', async () => {
    const modulo = await Test.createTestingModule({ imports: [PrismaModule, EspaciosModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();

    expect(modulo.get(EspaciosController)).toBeInstanceOf(EspaciosController);
    expect(modulo.get(EspaciosService)).toBeInstanceOf(EspaciosService);
    expect(modulo.get(RepositorioEspacios)).toBeInstanceOf(RepositorioEspaciosPrisma);
  });
});
