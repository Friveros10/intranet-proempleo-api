import { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/AppError';
import { verifyAccessToken, AccessTokenPayload } from '../utils/jwt';
import { env } from '../config/env';
import { usuarioSicapRepository } from '../repositories/sicap/usuarioSicap.repository';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AccessTokenPayload & { perfilId: number; permisos: string[]; log_usu: string };
    }
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  if (req.user) return next();
  const token = req.cookies?.[env.cookies.accessTokenName];

  if (!token) {
    return next(new AppError('No autenticado', 401));
  }

  let usuario: AccessTokenPayload;
  try {
    usuario = verifyAccessToken(token);
  } catch {
    return next(new AppError('Sesión inválida o expirada', 401));
  }

  try {
    const actual = await usuarioSicapRepository.findByRut(Number(usuario.sub));
    if (actual?.est_usu !== 'ACTIVO' || actual.rol?.est_rol !== 'ACTIVO' || actual.corr_rol == null) {
      return next(new AppError('Sesión inválida o expirada', 401));
    }
    req.user = {
      ...usuario,
      log_usu: actual.log_usu,
      roles: actual.rol.nom_rol ? [actual.rol.nom_rol] : [],
      perfilId: actual.corr_rol,
      permisos: await usuarioSicapRepository.getPermisosDePerfil(actual.corr_rol),
    };
    next();
  } catch (error) {
    next(error);
  }
}
