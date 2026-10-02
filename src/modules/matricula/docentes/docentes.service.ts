import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { CreateDocenteDto } from './dto/create-docente.dto.js';
import { UpdateDocenteDto } from './dto/update-docente.dto.js';

@Injectable()
export class DocentesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateDocenteDto) {
    const existingDocente = await this.prisma.docente.findUnique({
      where: { codigo_docente: dto.codigo_docente },
    });
    if (existingDocente) {
      throw new ConflictException(
        `Ya existe un docente con el código ${dto.codigo_docente}`,
      );
    }

    const existingPersona = await this.prisma.persona.findUnique({
      where: { dni: dto.dni },
    });
    if (existingPersona) {
      throw new ConflictException(
        `Ya existe una persona con el DNI ${dto.dni}`,
      );
    }

    const createdDocente = await this.prisma.$transaction(async (tx) => {
      const persona = await tx.persona.create({
        data: {
          nombres: dto.nombres,
          apellidos: dto.apellidos,
          dni: dto.dni,
          fecha_nacimiento: dto.fecha_nacimiento,
          genero: dto.genero,
          direccion: dto.direccion,
          telefono: dto.telefono,
          correo: dto.correo,
        },
      });

      return await tx.docente.create({
        data: {
          persona_id: persona.id,
          codigo_docente: dto.codigo_docente,
          fecha_ingreso: dto.fecha_ingreso,
          activo: dto.activo ?? true,
        },
        include: {
          persona: true,
        },
      });
    });

    console.log(`El Docente ID ${createdDocente.id} fue creado`);
    return createdDocente;
  }

  findAll() {
    return this.prisma.docente.findMany({
      include: {
        persona: true,
      },
    });
  }

  async findOne(id: string) {
    const docente = await this.prisma.docente.findUnique({
      where: { id },
      include: {
        persona: true,
      },
    });

    if (!docente) {
      console.warn(`El Docente con ID ${id} no fue encontrado`);
      throw new NotFoundException(`Docente con ID ${id} no encontrado`);
    }

    return docente;
  }

  async update(id: string, dto: UpdateDocenteDto) {
    const docente = await this.findOne(id);

    if (dto.codigo_docente && dto.codigo_docente !== docente.codigo_docente) {
      const existingCode = await this.prisma.docente.findUnique({
        where: { codigo_docente: dto.codigo_docente },
      });
      if (existingCode) {
        throw new ConflictException(
          `Ya existe un docente con el código ${dto.codigo_docente}`,
        );
      }
    }

    if (dto.dni && dto.dni !== docente.persona.dni) {
      const existingPersona = await this.prisma.persona.findUnique({
        where: { dni: dto.dni },
      });
      if (existingPersona) {
        throw new ConflictException(
          `Ya existe una persona con el DNI ${dto.dni}`,
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      const personaData: {
        nombres?: string;
        apellidos?: string;
        dni?: string;
        fecha_nacimiento?: Date;
        genero?: string;
        direccion?: string;
        telefono?: string;
        correo?: string;
      } = {};

      if (dto.nombres !== undefined) personaData.nombres = dto.nombres;
      if (dto.apellidos !== undefined) personaData.apellidos = dto.apellidos;
      if (dto.dni !== undefined) personaData.dni = dto.dni;
      if (dto.fecha_nacimiento !== undefined)
        personaData.fecha_nacimiento = dto.fecha_nacimiento;
      if (dto.genero !== undefined) personaData.genero = dto.genero;
      if (dto.direccion !== undefined) personaData.direccion = dto.direccion;
      if (dto.telefono !== undefined) personaData.telefono = dto.telefono;
      if (dto.correo !== undefined) personaData.correo = dto.correo;

      if (Object.keys(personaData).length > 0) {
        await tx.persona.update({
          where: { id: docente.persona_id },
          data: personaData,
        });
      }

      const docenteData: {
        codigo_docente?: string;
        fecha_ingreso?: Date;
        activo?: boolean;
      } = {};

      if (dto.codigo_docente !== undefined)
        docenteData.codigo_docente = dto.codigo_docente;
      if (dto.fecha_ingreso !== undefined)
        docenteData.fecha_ingreso = dto.fecha_ingreso;
      if (dto.activo !== undefined) docenteData.activo = dto.activo;

      if (Object.keys(docenteData).length > 0) {
        await tx.docente.update({
          where: { id },
          data: docenteData,
        });
      }
    });

    console.log(`Se actualizó la información del Docente ID: ${id}`);
    return this.findOne(id);
  }

  async remove(id: string) {
    await this.findOne(id);

    await this.prisma.docente.update({
      where: { id },
      data: { activo: false },
    });

    console.log(`Se desactivó al Docente ID: ${id}`);

    return {
      message: `Docente desactivado correctamente`,
    };
  }
}
