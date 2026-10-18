import { Injectable } from '@nestjs/common';
import { ConsultaOcupacionDocente } from '../dominio/puertos/consulta-ocupacion-docente.js';
import { RepositorioHorario } from '../dominio/puertos/repositorio-horario.js';
import { ContextoHorarioService } from './contexto-horario.service.js';
import { traducirErrorHorario } from './traducir-error-horario.js';

/**
 * @description Casos de uso de aprobación: aprobar un horario completo y reabrirlo para editarlo.
 */
@Injectable()
export class AprobacionHorarioService {
  constructor(
    private readonly contexto: ContextoHorarioService,
    private readonly horarios: RepositorioHorario,
    private readonly ocupacion: ConsultaOcupacionDocente,
  ) {}

  /**
   * Aprueba el horario de la sección. Exige que esté completo y sin cruces, y guarda quién lo
   * aprobó y cuándo.
   */
  async aprobar(seccionId: string, aprobadorId: string, ahora: Date = new Date()): Promise<void> {
    const { seccion, horario, cursos } = await this.contexto.cargarParaEscritura(seccionId);

    const docenteIds = [...new Set(horario.asignaciones.map((a) => a.docenteId))];
    const ocupacionDocente = await this.ocupacion.deDocentes(
      docenteIds,
      seccion.anioEscolarId,
      seccionId,
    );

    try {
      horario.aprobar(aprobadorId, ahora, cursos, ocupacionDocente);
    } catch (error) {
      throw traducirErrorHorario(error);
    }

    await this.horarios.guardar(horario);
  }

  /**
   * Devuelve a borrador un horario aprobado para poder editarlo.
   */
  async reabrir(seccionId: string): Promise<void> {
    const { horario } = await this.contexto.cargarParaEscritura(seccionId);

    try {
      horario.reabrir();
    } catch (error) {
      throw traducirErrorHorario(error);
    }

    await this.horarios.guardar(horario);
  }
}
