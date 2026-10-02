import {
    Injectable,
    NotFoundException,
    BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { CreateCompetenciaDto } from './dto/create-competencia.dto.js';
import { UpdateCompetenciaDto } from './dto/update-competencia.dto.js';

@Injectable()
export class CompetenciaService {
    constructor(private readonly prisma: PrismaService) { }

    /** Verifica que el área curricular exista antes de crear/actualizar */
    private async ensureAreaExists(id: string) {
        const area = await this.prisma.area_curricular.findUnique({
            where: { id },
        });
        if (!area) {
            throw new BadRequestException(
                `Área curricular con id '${id}' no existe`,
            );
        }
    }

    async create(dto: CreateCompetenciaDto) {
        await this.ensureAreaExists(dto.area_curricular_id);
        return this.prisma.competencia.create({
            data: {
                area_curricular_id: dto.area_curricular_id,
                nombre: dto.nombre,
                descripcion: dto.descripcion,
                ciclo: dto.ciclo,
            },
        });
    }

    async findAll() {
        return this.prisma.competencia.findMany({
            include: { area_curricular: true }, // solo la relación solicitada
        });
    }

    async findOne(id: string) {
        const competencia = await this.prisma.competencia.findUnique({
            where: { id },
        });
        if (!competencia) {
            throw new NotFoundException(`Competencia con id '${id}' no encontrada`);
        }
        return competencia;
    }

    async update(id: string, dto: UpdateCompetenciaDto) {
        if (dto.area_curricular_id) {
            await this.ensureAreaExists(dto.area_curricular_id);
        }
        try {
            return await this.prisma.competencia.update({
                where: { id },
                data: { ...dto },
            });
        } catch (err) {
            throw new NotFoundException(`Competencia con id '${id}' no encontrada`);
        }
    }

    async remove(id: string) {
        try {
            return await this.prisma.competencia.delete({
                where: { id },
            });
        } catch (err) {
            throw new NotFoundException(`Competencia con id '${id}' no encontrada`);
        }
    }
}
