import { Module } from '@nestjs/common';
import { MatriculasController } from './api/matriculas.controller.js';
import { ContinuidadMatriculasService } from './aplicacion/continuidad-matriculas.service.js';
import { GestionMatriculasService } from './aplicacion/gestion-matriculas.service.js';
import { MatriculaEstudianteService } from './aplicacion/matricula-estudiante.service.js';
import { MatriculasService } from './aplicacion/matriculas.service.js';
import { ProcesoMatriculaService } from './aplicacion/proceso-matricula.service.js';
import { ReglasMatriculaService } from './aplicacion/reglas-matricula.service.js';
import { RetirosMatriculaService } from './aplicacion/retiros-matricula.service.js';
import { AlmacenDocumentos } from './dominio/almacen-documentos.js';
import { RepositorioSolicitudes } from './dominio/repositorio-solicitudes.js';
import { AlmacenDocumentosLocal } from './infraestructura/almacen-documentos.local.js';
import { RepositorioSolicitudesAuditoria } from './infraestructura/repositorio-solicitudes.auditoria.js';

/**
 * @description Submódulo de matrículas del encargado: panel del proceso, revisión y aprobación
 * de fichas en admisión (AD-H02) y continuidad (AD-H01), retiros, descuentos (AD-H04) y
 * documentación.
 * Exporta las reglas y puertos que usa el portal del apoderado.
 */
@Module({
  controllers: [MatriculasController],
  providers: [
    MatriculasService,
    GestionMatriculasService,
    ProcesoMatriculaService,
    ReglasMatriculaService,
    ContinuidadMatriculasService,
    RetirosMatriculaService,
    MatriculaEstudianteService,
    { provide: AlmacenDocumentos, useClass: AlmacenDocumentosLocal },
    { provide: RepositorioSolicitudes, useClass: RepositorioSolicitudesAuditoria },
  ],
  exports: [
    MatriculasService,
    ReglasMatriculaService,
    ProcesoMatriculaService,
    AlmacenDocumentos,
    RepositorioSolicitudes,
  ],
})
export class MatriculasModule {}
