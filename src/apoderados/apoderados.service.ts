import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { CreateApoderadoDto } from './dto/create-apoderado.dto.js';
import { UpdateApoderadoDto } from './dto/update-apoderado.dto.js';

@Injectable()
export class ApoderadosService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateApoderadoDto) {
    const result = await this.prisma.$queryRaw<
      { fn_crear_apoderado: string }[]
    >`
      SELECT fn_crear_apoderado(
        ${dto.nombres},
        ${dto.apellidos},
        ${dto.dni},
        ${dto.fecha_nacimiento ?? null}::date,
        ${dto.genero ?? null},
        ${dto.direccion ?? null},
        ${dto.telefono ?? null},
        ${dto.correo ?? null}
      );
    `;

    const createdId = result[0].fn_crear_apoderado;
    console.log(`El Apoderado ID ${createdId} fue creado`);
    return this.findOne(createdId);
  }

  findAll() {
    return this.prisma.apoderado.findMany({
      include: { persona: true },
    });
  }

  async findOne(id: string) {
    const apoderado = await this.prisma.apoderado.findUnique({
      where: { id },
      include: {
        persona: true,
        estudiante: { include: { persona: true } },
      },
    });

    if (!apoderado) {
      console.warn(`El Apoderado con ID ${id} no fue encontrado`);
      throw new NotFoundException(`Apoderado con ID ${id} no encontrado`);
    }

    return apoderado;
  }

  async update(id: string, dto: UpdateApoderadoDto) {
    await this.findOne(id);

    await this.prisma.$executeRaw`
      SELECT fn_actualizar_apoderado(
        ${id}::uuid,
        ${dto.nombres ?? null},
        ${dto.apellidos ?? null},
        ${dto.dni ?? null},
        ${dto.fecha_nacimiento ?? null}::date,
        ${dto.genero ?? null},
        ${dto.direccion ?? null},
        ${dto.telefono ?? null},
        ${dto.correo ?? null}
      );
    `;

    console.log(`Se actualizó la información del Apoderado ID: ${id}`);

    return this.findOne(id);
  }

  async remove(id: string) {
    await this.findOne(id);

    await this.prisma.$executeRaw`
      SELECT fn_eliminar_apoderado(${id}::uuid);
    `;

    console.log(`Se eliminó al Apoderado ID: ${id}`);

    return {
      message: `Apoderado e información de persona eliminados correctamente`,
    };
  }
}
