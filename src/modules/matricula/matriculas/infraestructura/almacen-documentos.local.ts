import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AlmacenDocumentos } from '../dominio/almacen-documentos.js';
import { DocumentoMatriculaEntity } from '../dominio/documento-matricula.entity.js';
import { DIRECTORIO_DOCUMENTOS_POR_DEFECTO } from '../matriculas.constants.js';

/** Solo se aceptan nombres generados por este almacén: dígitos, letras, guiones y .pdf */
const PATRON_NOMBRE_SEGURO = /^[\w-]+\.pdf$/;

/**
 * @description Guarda los PDF de la matrícula en el disco del servidor, en una carpeta por
 * matrícula (`<DOCUMENTOS_DIR>/<matriculaId>/`). Para el despliegue en AWS basta con apuntar
 * DOCUMENTOS_DIR a un volumen persistente o reemplazar esta clase por una que use S3.
 */
@Injectable()
export class AlmacenDocumentosLocal extends AlmacenDocumentos {
  private readonly directorioBase: string;

  constructor(config: ConfigService) {
    super();
    this.directorioBase = path.resolve(
      config.get<string>('DOCUMENTOS_DIR') ?? DIRECTORIO_DOCUMENTOS_POR_DEFECTO,
    );
  }

  async guardar(
    matriculaId: string,
    nombreOriginal: string,
    contenido: Buffer,
  ): Promise<DocumentoMatriculaEntity> {
    const carpeta = this.carpetaDe(matriculaId);
    await mkdir(carpeta, { recursive: true });

    // El nombre se normaliza para que no pueda contener rutas ni caracteres especiales
    const base = path
      .basename(nombreOriginal, path.extname(nombreOriginal))
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '') // quita tildes; la ñ queda como n
      .replace(/[^\w-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
    const nombre = `${Date.now()}-${base || 'documento'}.pdf`;
    await writeFile(path.join(carpeta, nombre), contenido);

    return { nombre, tamanoBytes: contenido.length, fechaCarga: new Date() };
  }

  async listar(matriculaId: string): Promise<DocumentoMatriculaEntity[]> {
    const carpeta = this.carpetaDe(matriculaId);
    let nombres: string[];
    try {
      nombres = await readdir(carpeta);
    } catch {
      return [];
    }

    const documentos = await Promise.all(
      nombres
        .filter((nombre) => PATRON_NOMBRE_SEGURO.test(nombre))
        .map(async (nombre) => {
          const info = await stat(path.join(carpeta, nombre));
          return { nombre, tamanoBytes: info.size, fechaCarga: info.mtime };
        }),
    );
    return documentos.sort((a, b) => a.fechaCarga.getTime() - b.fechaCarga.getTime());
  }

  async leer(matriculaId: string, nombre: string): Promise<Buffer | null> {
    if (!PATRON_NOMBRE_SEGURO.test(nombre)) {
      return null;
    }
    try {
      return await readFile(path.join(this.carpetaDe(matriculaId), nombre));
    } catch {
      return null;
    }
  }

  private carpetaDe(matriculaId: string): string {
    // matriculaId llega validado como UUID por ParseUUIDPipe; basename evita salir de la carpeta
    return path.join(this.directorioBase, path.basename(matriculaId));
  }
}
