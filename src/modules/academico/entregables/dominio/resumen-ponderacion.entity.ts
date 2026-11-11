import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * @fileoverview Entidades de dominio para el resumen de ponderaciones y fórmula de entregables.
 * @author Franklin Muñoz Palomino / Generación Dorada
 * @date 02/10/2026
 * @description Modela la estructura de distribución de pesos relativos, porcentajes e impacto en el curso sin límite de niveles.
 */

export class ItemPonderacionSubEntregableEntity {
  @ApiProperty({
    description: 'ID del sub-entregable hijo (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({
    description: 'Título del sub-entregable',
    example: 'Tarea 1: Ejercicios de Trigonometría',
  })
  titulo: string;

  @ApiProperty({
    description: 'Peso relativo asignado al sub-entregable',
    example: 10,
  })
  pesoComponente: number;

  @ApiProperty({
    description:
      'Porcentaje relativo de este hijo dentro de su entregable padre inmediato (0 - 100%)',
    example: 50.0,
  })
  porcentajeEnPadre: number;

  @ApiProperty({
    description: 'Porcentaje de impacto efectivo directo en la nota final del curso (0 - 100%)',
    example: 12.5,
  })
  porcentajeEfectivoCurso: number;

  @ApiPropertyOptional({
    description: 'Lista de sub-entregables hijos (para jerarquías de más de 2 niveles)',
    type: () => [ItemPonderacionSubEntregableEntity],
  })
  subEntregables?: ItemPonderacionSubEntregableEntity[];
}

export class ItemPonderacionEntregableEntity {
  @ApiProperty({
    description: 'ID del entregable padre (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({
    description: 'Título del entregable principal',
    example: 'Práctica Calificada 1',
  })
  titulo: string;

  @ApiProperty({
    description: 'Peso relativo asignado al entregable principal',
    example: 2,
  })
  pesoComponente: number;

  @ApiProperty({
    description: 'Porcentaje relativo respecto a la nota del curso (0 - 100%)',
    example: 25.0,
  })
  porcentajeRelativo: number;

  @ApiProperty({
    description: 'Indica si es un entregable padre (sin padre vinculado)',
    example: true,
  })
  esPadre: boolean;

  @ApiPropertyOptional({
    description:
      'Lista de sub-entregables hijos asociados con sus porcentajes internos y su impacto efectivo',
    type: () => [ItemPonderacionSubEntregableEntity],
  })
  subEntregables?: ItemPonderacionSubEntregableEntity[];
}

export class ResumenPonderacionEntity {
  @ApiProperty({
    description: 'ID de la asignación de curso (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  asignacionCursoId: string;

  @ApiProperty({
    description: 'ID del periodo académico / bimestre (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  periodoAcademicoId: string;

  @ApiProperty({
    description: 'Suma total de los pesos asignados a los entregables principales',
    example: 5,
  })
  totalPesoPadres: number;

  @ApiProperty({
    description: 'Cantidad de entregables principales registrados en el periodo',
    example: 2,
  })
  cantidadEntregables: number;

  @ApiProperty({
    description: 'Fórmula matemática generada automáticamente para la nota del periodo',
    example: 'Nota Final = (2*E1 + 3*E2) / 5',
  })
  formulaTexto: string;

  @ApiProperty({
    description: 'Lista de entregables principales con sus porcentajes relativos calculados',
    type: () => [ItemPonderacionEntregableEntity],
  })
  entregables: ItemPonderacionEntregableEntity[];

  constructor(partial?: Partial<ResumenPonderacionEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }
}
