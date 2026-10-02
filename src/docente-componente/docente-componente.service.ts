import {
    Injectable,
    NotFoundException,
    ConflictException,
    BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { CreateDocenteComponenteDto } from './dto/create-docente-componente.dto.js';

@Injectable()
export class DocenteComponenteService {
    constructor(private readonly prisma: PrismaService) { }

    /** Verifica existencia de docente y componente */
    private async ensureExists(dto: CreateDocenteComponenteDto) {
        const docente = await this.prisma.docente.findUnique({
            where: { id: dto.docente_id },
        });
        if (!docente) {
            throw new BadRequestException(
                `Docente con id '${dto.docente_id}' no existe`,
            );
        }

        const componente = await this.prisma.componente_curricular.findUnique({
            where: { id: dto.componente_curricular_id },
        });
        if (!componente) {
            throw new BadRequestException(
                `Componente curricular con id '${dto.componente_curricular_id}' no existe`,
            );
        }
    }

    async create(dto: CreateDocenteComponenteDto) {
        await this.ensureExists(dto);
        try {
            return await this.prisma.docente_componente_curricular.create({
                data: {
                    docente_id: dto.docente_id,
                    componente_curricular_id: dto.componente_curricular_id,
                },
            });
        } catch (err: any) {
            // Prisma lanza P2002 por violación de clave primaria/única
            if (err.code === 'P2002') {
                throw new ConflictException('La relación ya está registrada');
            }
            throw err;
        }
    }

    /** Listado completo */
    async findAll() {
        return this.prisma.docente_componente_curricular.findMany({
            include: {
                docente: true,
                componente_curricular: true,
            },
        });
    }

    /** Componentes asignados a un docente */
    async findByDocente(docenteId: string) {
        return this.prisma.docente_componente_curricular.findMany({
            where: { docente_id: docenteId },
            include: {
                componente_curricular: {
                    include: { area_curricular: true },
                },
            },
        });
    }

    /** Elimina la relación usando la PK compuesta */
    async remove(docenteId: string, componenteId: string) {
        try {
            return await this.prisma.docente_componente_curricular.delete({
                where: {
                    docente_id_componente_curricular_id: {
                        docente_id: docenteId,
                        componente_curricular_id: componenteId,
                    },
                },
            });
        } catch (err: any) {
            throw new NotFoundException(
                `Relación docente (${docenteId}) ↔ componente (${componenteId}) no encontrada`,
            );
        }
    }
}
