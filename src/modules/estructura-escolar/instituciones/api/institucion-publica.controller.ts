import { Controller, Get, NotFoundException } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { NombreInstitucionService } from '../aplicacion/nombre-institucion.service.js';

/**
 * Datos de la institución que se pueden mostrar sin iniciar sesión (Home e inicio de sesión).
 * Va aparte de `InstitucionesController` porque aquel exige sesión en toda la clase; aquí solo se
 * publica el nombre: dirección, teléfono, correo y código modular no son públicos.
 */
@ApiTags('publico')
@Controller('publico/institucion')
export class InstitucionPublicaController {
  constructor(private readonly nombreInstitucion: NombreInstitucionService) {}

  @Get()
  @ApiOperation({ summary: 'Obtener el nombre de la institución (sin sesión)' })
  @ApiResponse({ status: 200, description: 'Nombre de la institución' })
  @ApiResponse({ status: 404, description: 'Todavía no hay una institución registrada' })
  async obtener(): Promise<{ nombre: string }> {
    const nombre = await this.nombreInstitucion.obtener();
    if (nombre === null) {
      throw new NotFoundException('No hay una institución registrada');
    }
    return { nombre };
  }
}
