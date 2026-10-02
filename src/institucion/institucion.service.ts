import {
    Injectable,
    NotFoundException,
    ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { CreateInstitucionDto } from './dto/create-institucion.dto.js';
import { UpdateInstitucionDto } from './dto/update-institucion.dto.js';

@Injectable()
export class InstitucionService {
    constructor(private readonly prisma: PrismaService) { }

    /** Create a new institution */
    async create(dto: CreateInstitucionDto) {
        try {
            return await this.prisma.institucion.create({ data: dto });
        } catch (error: any) {
            // Unique constraint violation on codigo_modular
            if (error.code === 'P2002') {
                throw new ConflictException(
                    `El código modular '${dto.codigo_modular}' ya está registrado`,
                );
            }
            throw error;
        }
    }

    /** List all institutions */
    async findAll() {
        return this.prisma.institucion.findMany();
    }

    /** Find one institution by id */
    async findOne(id: string) {
        const record = await this.prisma.institucion.findUnique({
            where: { id },
        });
        if (!record) {
            throw new NotFoundException(`Institución con id '${id}' no encontrada`);
        }
        return record;
    }

    /** Update an institution */
    async update(id: string, dto: UpdateInstitucionDto) {
        const existing = await this.prisma.institucion.findUnique({
            where: { id },
        });
        if (!existing) {
            throw new NotFoundException(`Institución con id '${id}' no encontrada`);
        }

        try {
            return await this.prisma.institucion.update({
                where: { id },
                data: dto as any,
            });
        } catch (error: any) {
            if (error.code === 'P2002') {
                throw new ConflictException(
                    `El código modular '${dto.codigo_modular}' ya está registrado`,
                );
            }
            throw error;
        }
    }

    /** Delete an institution (checks dependent school years) */
    async remove(id: string) {
        const existing = await this.prisma.institucion.findUnique({
            where: { id },
        });
        if (!existing) {
            throw new NotFoundException(`Institución con id '${id}' no encontrada`);
        }

        // Prevent deletion if there are related anio_escolar rows
        const dependent = await this.prisma.anio_escolar.findFirst({
            where: { institucion_id: id },
        });
        if (dependent) {
            throw new ConflictException(
                'No se puede eliminar la institución porque tiene años escolares asociados',
            );
        }

        return this.prisma.institucion.delete({ where: { id } });
    }
}
