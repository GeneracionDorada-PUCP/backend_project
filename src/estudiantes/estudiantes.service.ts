import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { CreateEstudianteDto } from './dto/create-estudiante.dto.js';
import { UpdateEstudianteDto } from './dto/update-estudiante.dto.js';

@Injectable()
export class EstudiantesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateEstudianteDto) {
    const result = await this.prisma.$queryRaw<
      { fn_crear_estudiante: string }[]
    >`
      SELECT fn_crear_estudiante(
        ${dto.codigo_estudiante},
        ${dto.apoderado_id}::uuid,
        ${dto.estado ?? null}::estado_estudiante,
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

    const createdId = result[0].fn_crear_estudiante;
    console.log(`El Estudiante ID ${createdId} fue creado`);
    return this.findOne(createdId);
  }

  findAll() {
    return this.prisma.estudiante.findMany({
      include: {
        persona: true,
        /* apoderado: { include: { persona: true } }, */
      },
    });
  }

  async findOne(id: string) {
    const estudiante = await this.prisma.estudiante.findUnique({
      where: { id },
      include: {
        persona: true,
        apoderado: { include: { persona: true } },
      },
    });

    if (!estudiante) {
      console.warn(`El Estudiante con ID ${id} no fue encontrado`);
      throw new NotFoundException(`Estudiante con ID ${id} no encontrado`);
    }

    return estudiante;
  }

  async update(id: string, dto: UpdateEstudianteDto) {
    await this.findOne(id);

    await this.prisma.$executeRaw`
      SELECT fn_actualizar_estudiante(
        ${id}::uuid,
        ${dto.codigo_estudiante ?? null},
        ${dto.apoderado_id ?? null}::uuid,
        ${dto.estado ?? null}::estado_estudiante,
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

    console.log(`Se actualizó la información del Estudiante ID: ${id}`);

    return this.findOne(id);
  }

  async remove(id: string) {
    await this.findOne(id);

    await this.prisma.$executeRaw`
      SELECT fn_eliminar_estudiante(${id}::uuid);
    `;

    console.log(`Se eliminó al Estudiante ID: ${id}`);

    return {
      message: `Estudiante e información de persona eliminados correctamente`,
    };
  }
}
