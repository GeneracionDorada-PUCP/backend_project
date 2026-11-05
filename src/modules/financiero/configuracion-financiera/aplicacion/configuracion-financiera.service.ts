
import {
    Injectable,
    NotFoundException,
    BadRequestException,
    ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import type { ConfiguracionFinancieraEntity } from '../dominio/configuracion-financiera.entity.js';
import type { GuardarConfiguracionFinancieraDto } from '../api/dto/guardar-configuracion-financiera.dto.js';

/**
 * @description Servicio para consultar la configuración financiera
 * de los años escolares.
 */
@Injectable()
export class ConfiguracionFinancieraService {
    constructor(private readonly prisma: PrismaService) { }

    /**
     * Obtiene los montos, la mora y el cronograma de pensiones.
     *
     * @param anioEscolarId Identificador del año escolar.
     * @returns Configuración financiera del año seleccionado.
     */
    async obtenerConfiguracion(
        anioEscolarId: string,
    ): Promise<ConfiguracionFinancieraEntity> {
        const anio = await this.prisma.anio_escolar.findUnique({
            where: { id: anioEscolarId },
            select: {
                id: true,
                anio: true,
                activo: true,
                configuracion_pensiones: {
                    select: {
                        monto_matricula: true,
                        monto_pension: true,
                        numero_pensiones: true,
                        aplica_mora: true,
                        porcentaje_mora: true,
                        dias_gracia: true,
                        cronograma_pension: {
                            select: {
                                numero_cuota: true,
                                concepto: true,
                                fecha_vencimiento: true,
                            },
                            orderBy: {
                                numero_cuota: 'asc',
                            },
                        },
                    },
                },
            },
        });

        if (!anio) {
            throw new NotFoundException(
                'El año escolar solicitado no existe',
            );
        }

        // Consultar si existen obligaciones de pago generadas.
        const cantidadObligaciones = await this.prisma.obligacion_pago.count({
            where: {
                anio_escolar_id: anioEscolarId,
            },
        });

        // Aplicar las mismas restricciones del PUT.
        const anioCerrado = anio.activo === 'CERRADO';
        const tieneObligaciones = cantidadObligaciones > 0;

        const puedeEditar = !anioCerrado && !tieneObligaciones;

        let motivoBloqueo: string | null = null;

        if (anioCerrado) {
            motivoBloqueo =
                'No se puede modificar la configuración de un año escolar cerrado.';
        } else if (tieneObligaciones) {
            motivoBloqueo =
                'Este año ya tiene obligaciones de pago generadas. ' +
                'Puede consultar su configuración financiera, pero no modificarla.';
        }

        const configuracion = anio.configuracion_pensiones;

        return {
            anioEscolarId: anio.id,
            anio: anio.anio,
            configurado: configuracion !== null,
            puedeEditar,
            motivoBloqueo,

            montoMatricula: configuracion
                ? Number(configuracion.monto_matricula)
                : null,

            montoPension: configuracion
                ? Number(configuracion.monto_pension)
                : null,

            numeroPensiones: configuracion?.numero_pensiones ?? null,

            aplicaMora: configuracion?.aplica_mora ?? null,

            porcentajeMora: configuracion
                ? Number(configuracion.porcentaje_mora)
                : null,

            diasGracia: configuracion?.dias_gracia ?? null,

            cronograma: (configuracion?.cronograma_pension ?? []).map(
                (cuota) => ({
                    numeroCuota: cuota.numero_cuota,
                    concepto: cuota.concepto,
                    fechaVencimiento: cuota.fecha_vencimiento
                        .toISOString()
                        .slice(0, 10),
                }),
            ),
        };
    }

    /**
     * Registra o actualiza la configuración financiera de un año escolar.
     */
    async guardarConfiguracion(
        anioEscolarId: string,
        datos: GuardarConfiguracionFinancieraDto,
    ): Promise<ConfiguracionFinancieraEntity> {

        // Validar que la cantidad de cuotas coincida.
        if (datos.cronograma.length !== datos.numeroPensiones) {
            throw new BadRequestException(
                'La cantidad de cuotas debe coincidir con el número de pensiones',
            );
        }

        // Ordenar el cronograma por número de cuota.
        const cronograma = [...datos.cronograma].sort(
            (a, b) => a.numeroCuota - b.numeroCuota,
        );

        // Validar numeración consecutiva.
        for (let i = 0; i < cronograma.length; i++) {
            if (cronograma[i]!.numeroCuota !== i + 1) {
                throw new BadRequestException(
                    'Las cuotas deben numerarse consecutivamente desde 1',
                );
            }
        }

        await this.prisma.$transaction(async (tx) => {

            // Comprobar que el año escolar exista.
            const anio = await tx.anio_escolar.findUnique({
                where: { id: anioEscolarId },
            });

            if (!anio) {
                throw new NotFoundException(
                    'El año escolar solicitado no existe',
                );
            }

            if (anio.activo === 'CERRADO') {
                throw new ConflictException(
                    'No se puede modificar la configuración de un año escolar cerrado',
                );
            }

            // Comprobar si existen obligaciones generadas.
            const obligaciones = await tx.obligacion_pago.count({
                where: { anio_escolar_id: anioEscolarId },
            });

            if (obligaciones > 0) {
                throw new ConflictException(
                    'Este año ya tiene obligaciones de pago generadas. ' +
                    'No se puede modificar su configuración financiera sin ' +
                    'revisar primero los cobros existentes.',
                );
            }

            const cuotas = cronograma.map((cuota) => {

                // Validar que la fecha pertenezca al año seleccionado.
                const fecha = new Date(
                    `${cuota.fechaVencimiento}T00:00:00.000Z`,
                );

                if (
                    Number.isNaN(fecha.getTime()) ||
                    fecha.toISOString().slice(0, 10) !== cuota.fechaVencimiento ||
                    fecha.getUTCFullYear() !== anio.anio
                ) {
                    throw new BadRequestException(
                        `La fecha de vencimiento de la cuota ${cuota.numeroCuota} no es válida para el año ${anio.anio}`,
                    );
                }

                return {
                    numero_cuota: cuota.numeroCuota,
                    concepto: cuota.concepto,
                    fecha_vencimiento: fecha,
                };
            });

            // Validar que las fechas estén en orden cronológico.
            for (let i = 1; i < cuotas.length; i++) {
                if (
                    cuotas[i]!.fecha_vencimiento <=
                    cuotas[i - 1]!.fecha_vencimiento
                ) {
                    throw new BadRequestException(
                        'Las fechas de vencimiento deben estar en orden cronológico',
                    );
                }
            }

            // Crear la configuración si no existe o actualizarla.
            await tx.configuracion_pensiones.upsert({
                where: { anio_escolar_id: anioEscolarId },

                create: {
                    anio_escolar_id: anioEscolarId,
                    monto_matricula: datos.montoMatricula,
                    monto_pension: datos.montoPension,
                    numero_pensiones: datos.numeroPensiones,
                    aplica_mora: datos.aplicaMora,
                    porcentaje_mora: datos.porcentajeMora,
                    dias_gracia: datos.diasGracia,

                    cronograma_pension: {
                        create: cuotas,
                    },
                },

                update: {
                    monto_matricula: datos.montoMatricula,
                    monto_pension: datos.montoPension,
                    numero_pensiones: datos.numeroPensiones,
                    aplica_mora: datos.aplicaMora,
                    porcentaje_mora: datos.porcentajeMora,
                    dias_gracia: datos.diasGracia,
                    fecha_modificacion: new Date(),

                    cronograma_pension: {
                        deleteMany: {},
                        create: cuotas,
                    },
                },
            });
        });

        // Devolver la configuración guardada.
        return this.obtenerConfiguracion(anioEscolarId);
    }
}
