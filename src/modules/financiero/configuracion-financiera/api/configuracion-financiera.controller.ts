
import {
    Body,
    Controller,
    Get,
    Param,
    ParseUUIDPipe,
    Put,
    UseGuards,
} from '@nestjs/common';
import {
    ApiBearerAuth,
    ApiForbiddenResponse,
    ApiOperation,
    ApiResponse,
    ApiTags,
    ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { Rol } from '../../../../common/constants/roles.constants.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';

import { ConfiguracionFinancieraService } from '../aplicacion/configuracion-financiera.service.js';
import { ConfiguracionFinancieraEntity } from '../dominio/configuracion-financiera.entity.js';
import { GuardarConfiguracionFinancieraDto } from './dto/guardar-configuracion-financiera.dto.js';
import { Auditar } from '../../../auditoria/api/auditar.decorator.js';

/**
 * @description  Controlador para consultar y gestionar la configuración
 * financiera de los años escolares. Acceso exclusivo del Director.
 */
@ApiTags('configuracion-financiera')
@ApiBearerAuth()
@ApiUnauthorizedResponse({
    description: 'No autenticado o token inválido',
})
@ApiForbiddenResponse({
    description: 'Solo el Director puede acceder',
})
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.DIRECTOR)
@Controller('configuracion-financiera')
export class ConfiguracionFinancieraController {
    constructor(
        private readonly configuracionService: ConfiguracionFinancieraService,
    ) { }

    /**
     * Obtiene la configuración financiera de un año escolar.
     *
     * @param anioEscolarId Identificador UUID del año escolar.
     * @returns Montos, mora y cronograma de pensiones.
     */
    @Get(':anioEscolarId')
    @ApiOperation({
        summary: 'Consultar configuración financiera de un año escolar',
    })
    @ApiResponse({
        status: 200,
        description: 'Configuración financiera guardada correctamente',
        type: ConfiguracionFinancieraEntity,
    })
    @ApiResponse({
        status: 400,
        description: 'Los datos de la configuración financiera no son válidos',
    })
    @ApiResponse({
        status: 404,
        description: 'El año escolar solicitado no existe',
    })
    @ApiResponse({
        status: 409,
        description: 'La configuración no puede modificarse por restricciones del año escolar o sus obligaciones',
    })
    obtenerConfiguracion(
        @Param('anioEscolarId', ParseUUIDPipe) anioEscolarId: string,
    ): Promise<ConfiguracionFinancieraEntity> {
        return this.configuracionService.obtenerConfiguracion(anioEscolarId);
    }

    /**
     * Registra o actualiza la configuración financiera
     * de un año escolar.
     *
     * @param anioEscolarId Identificador del año escolar.
     * @param datos Configuración financiera a guardar.
     * @returns Configuración financiera actualizada.
     */
    @Put(':anioEscolarId')
    @Auditar('GUARDAR_CONFIGURACION_FINANCIERA', 'configuracion_pensiones')
    @ApiOperation({
        summary: 'Guardar configuración financiera de un año escolar',
    })
    async guardarConfiguracion(
        @Param('anioEscolarId', ParseUUIDPipe) anioEscolarId: string,
        @Body() datos: GuardarConfiguracionFinancieraDto,
    ): Promise<ConfiguracionFinancieraEntity> {
        return this.configuracionService.guardarConfiguracion(
            anioEscolarId,
            datos,
        );
    }
}
