import type { Request } from 'express';
import { usuarioSicapRepository } from '../repositories/sicap/usuarioSicap.repository';
import { AppError } from '../utils/AppError';

export async function regionAutorizada(req: Request, permisoGlobal?: string): Promise<number | undefined> {
  if (permisoGlobal && req.user?.permisos.includes(permisoGlobal)) return undefined;
  const usuario = await usuarioSicapRepository.findByRut(Number(req.user?.sub));
  const region = Number(usuario?.reg_usu);
  if (!Number.isInteger(region) || region <= 0) throw new AppError('El usuario no tiene una región asignada', 403);
  return region;
}

export function verificarRegion(region: number | undefined, regionRegistro: number | null | undefined) {
  if (region !== undefined && Number(regionRegistro) !== region) {
    throw new AppError('El registro no pertenece a su región', 403);
  }
}
