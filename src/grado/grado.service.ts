import {
    Injectable,
    NotFoundException,
    ConflictException,
    BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { CreateGradoDto } from './dto/create-grado.dto.js';
import { UpdateGradoDto } from './dto/update-grado.dto.js';

@Injectable()
export class GradoService {
    constructor(private readonly prisma: PrismaService) { }

    /** CREATE */
    async create(dto: CreateGradoDto) {
        try {
            return await this.prisma.grado.create({ data: dto });
        } catch (error: any) {
            if (error.code === 'P2002') {
                // nombre unique
                throw new ConflictException(
                    `El nombre de grado '${dto.nombre}' ya está registrado`,
                );
            }
            throw error;
        }
    }

    /** READ ALL */
    async findAll() {
        return this.prisma.grado.findMany();
    }

    /** READ ONE */
    async findOne(id: string) {
        const record = await this.prisma.grado.findUnique({ where: { id } });
        if (!record) {
            throw new NotFoundException(`Grado con id '${id}' no encontrado`);
        }
        return record;
    }

    /** UPDATE */
    async update(id: string, dto: UpdateGradoDto) {
        const existing = await this.prisma.grado.findUnique({ where: { id } });
        if (!existing) {
            throw new NotFoundException(`Grado con id '${id}' no encontrado`);
        }
        try {
            return await this.prisma.grado.update({
                where: { id },
                data: dto as any,
            });
        } catch (error: any) {
            if (error.code === 'P2002') {
                // nombre unique
                throw new ConflictException(
                    `El nombre de grado '${dto.nombre}' ya está registrado`,
                );
            }
            throw error;
        }
    }

    /** DELETE → soft‑delete (set vigente = false) */
    async remove(id: string) {
        const existing = await this.prisma.grado.findUnique({ where: { id } });
        if (!existing) {
            throw new NotFoundException(`Grado con id '${id}' no encontrado`);
        }

        // Soft‑delete: set vigente = false
        return await this.prisma.grado.update({
            where: { id },
            data: { vigente: false } as any,
        });
    }
}
