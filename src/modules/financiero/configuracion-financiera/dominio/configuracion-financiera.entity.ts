
import { ApiProperty } from '@nestjs/swagger';

/**
 * @description Representa una cuota del cronograma de pensiones.
 */
export class CuotaFinancieraEntity {
    @ApiProperty({ example: 1 })
    numeroCuota: number;

    @ApiProperty({ example: 'Pensión Marzo 2026' })
    concepto: string;

    @ApiProperty({
        example: '2026-03-27',
        format: 'date',
    })
    fechaVencimiento: string;
}

/**
 * @description Configuración financiera de un año escolar.
 */
export class ConfiguracionFinancieraEntity {
    @ApiProperty()
    anioEscolarId: string;

    @ApiProperty({ example: 2026 })
    anio: number;

    @ApiProperty({
        description: 'Indica si existe configuración financiera',
    })
    configurado: boolean;

    @ApiProperty({ type: Number, nullable: true })
    montoMatricula: number | null;

    @ApiProperty({ type: Number, nullable: true })
    montoPension: number | null;

    @ApiProperty({ type: Number, nullable: true })
    numeroPensiones: number | null;

    @ApiProperty({ type: Boolean, nullable: true })
    aplicaMora: boolean | null;

    @ApiProperty({ type: Number, nullable: true })
    porcentajeMora: number | null;

    @ApiProperty({ type: Number, nullable: true })
    diasGracia: number | null;

    @ApiProperty({ type: [CuotaFinancieraEntity] })
    cronograma: CuotaFinancieraEntity[];

    @ApiProperty({
        description: 'Indica si se puede modificar la configuración financiera',
        example: true,
    })
    puedeEditar: boolean;

    @ApiProperty({
        description: 'Motivo por el que no se permite editar la configuración',
        nullable: true,
        example: null,
    })
    motivoBloqueo: string | null;
}