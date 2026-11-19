import { Injectable, NotFoundException } from '@nestjs/common';
import type { PerfilUsuarioEntity } from '../dominio/perfil-usuario.entity.js';
import type { PersonaEntity } from '../dominio/persona.entity.js';
import type { DatosActualizacionPerfil, FiltroPersona } from '../dominio/persona.types.js';
import { RepositorioDirectorioPersonas } from '../dominio/puertos/repositorio-directorio-personas.js';
import { RepositorioPerfilUsuario } from '../dominio/puertos/repositorio-perfil-usuario.js';

/**
 * @author Claudia Fernanda Chauca Polanco
 * @date 07/10/2026
 * @description Servicio de la lógica de consulta, búsqueda y filtrado de personas, y del perfil propio de quien tiene
 * sesión. La base de datos queda detrás de los puertos de directorio y de perfil.
 */
@Injectable()
export class PersonasService {
  constructor(
    private readonly directorio: RepositorioDirectorioPersonas,
    private readonly perfiles: RepositorioPerfilUsuario,
  ) {}

  /**
   * Obtiene la lista de personas registradas aplicando criterios de busqueda y filtros
   * @param filtro Criterios de busqueda por texto, tipo de rol y estado activo
   * @returns Lista de personas con sus datos personales y los roles asociados
   */
  listarPersonas(filtro: FiltroPersona): Promise<PersonaEntity[]> {
    return this.directorio.listar(filtro);
  }

  /**
   * Busca una persona por su DNI exacto
   * @param dni DNI de 8 dígitos de la persona
   */
  buscarPorDni(dni: string): Promise<PersonaEntity | null> {
    return this.directorio.buscarPorDni(dni);
  }

  /**
   * Consulta los datos completos del perfil correspondientes a la cuenta autenticada (TR-H14).
   * Solo devuelve la informacion de la persona con la sesion iniciada.
   *
   * @param cuentaUsuarioId Identificador UUID de la cuenta de usuario autenticada (extraido del JWT)
   * @returns Datos personales, correo de acceso y roles asignados en modo lectura
   * @throws NotFoundException si la cuenta o la persona asociada no existen o estan dadas de baja
   */
  async obtenerMiPerfil(cuentaUsuarioId: string): Promise<PerfilUsuarioEntity> {
    const perfil = await this.perfiles.perfilDeCuenta(cuentaUsuarioId);
    if (!perfil) {
      throw new NotFoundException('Perfil de usuario no encontrado');
    }
    return perfil;
  }

  /**
   * Modifica exclusivamente los datos de contacto (telefono, correo personal y direccion)
   * de la persona asociada a la sesion actual (TR-H17).
   * Los datos de identidad y los roles permanecen inmutables.
   *
   * @param cuentaUsuarioId Identificador UUID de la cuenta de usuario autenticada
   * @param datos Campos de contacto validados a actualizar
   * @returns Perfil del usuario con los datos actualizados
   * @throws NotFoundException si la cuenta o la persona asociada no existen o estan dadas de baja
   */
  async actualizarMiPerfil(
    cuentaUsuarioId: string,
    datos: DatosActualizacionPerfil,
  ): Promise<PerfilUsuarioEntity> {
    const actualizado = await this.perfiles.actualizarContacto(cuentaUsuarioId, datos);
    if (!actualizado) {
      throw new NotFoundException('Perfil de usuario no encontrado');
    }
    return this.obtenerMiPerfil(cuentaUsuarioId);
  }
}
