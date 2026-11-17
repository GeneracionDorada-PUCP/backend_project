import { Injectable, NotFoundException } from '@nestjs/common';
import { LoggerService } from '../../../../common/logger/logger.service.js';
import type { DocenteTutoriaEntity } from '../dominio/docente-tutoria.entity.js';
import type { FiltroTutoriaDocente } from '../dominio/docente.types.js';
import { RepositorioCargaDocente } from '../dominio/puertos/repositorio-carga-docente.js';
import { RepositorioDocentes } from '../dominio/puertos/repositorio-docentes.js';

/**
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 07/10/2026
 * @description Tutorías de los docentes: las secciones donde cada docente ejerce el rol de tutor.
 */
@Injectable()
export class TutoriasDocenteService {
  constructor(
    private readonly carga: RepositorioCargaDocente,
    private readonly docentes: RepositorioDocentes,
    private readonly logger: LoggerService,
  ) {}

  /**
   * Consulta las secciones donde un docente ejerce rol de tutor
   * @param id Identificador único del docente (UUID)
   * @param dto Filtros opcionales por año escolar
   * @returns Lista de tutorías asignadas al docente
   * @throws {NotFoundException} Si el docente no existe
   */
  async findTutorias(id: string, dto: FiltroTutoriaDocente): Promise<DocenteTutoriaEntity[]> {
    // Validar previamente que el docente exista
    if (!(await this.docentes.obtener(id))) {
      this.logger.warn(`Docente con ID '${id}' no fue encontrado`);
      throw new NotFoundException('Docente no encontrado');
    }

    const tutorias = await this.carga.tutorias(id, dto.anioEscolarId);
    this.logger.log(
      `Consulta de tutorías para docente '${id}': ${tutorias.length} secciones encontradas`,
    );
    return tutorias;
  }
}
