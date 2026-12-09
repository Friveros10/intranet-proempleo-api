import express, { Express } from 'express';
import path from 'path';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import { env } from './config/env';
import { logger } from './utils/logger';
import { notFoundHandler, errorHandler } from './middlewares/error.middleware';
import routes from './routes';
import { requireAuth } from './middlewares/auth.middleware';
import { requirePermisos } from './middlewares/rbac.middleware';
import { flujoReemplazoService } from './services/flujoReemplazo.service';
import { reemplazoBenProyectoService } from './services/reemplazoBenProyecto.service';
import { asyncHandler } from './utils/asyncHandler';
import { AppError } from './utils/AppError';

export function createApp(): Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.cors.origin,
      credentials: true,
    })
  );
  app.use(express.json());
  app.use(cookieParser());
  app.use(pinoHttp({ logger }));
  app.use('/uploads', requireAuth, requirePermisos('REM_VERALL', 'REM_VERREG'),
    asyncHandler(async (req, _res, next) => {
      const archivo = /^\/(reemplazos|reemplazos-individuales)\/(\d+)\/[\w.-]+\.pdf$/i.exec(req.path);
      if (!archivo) throw new AppError('Archivo no encontrado', 404);
      const id = Number(archivo[2]);
      const { sub, permisos } = req.user!;
      if (archivo[1] === 'reemplazos-individuales') await flujoReemplazoService.obtener(id, Number(sub), permisos);
      else await reemplazoBenProyectoService.obtenerPorId(id, Number(sub), permisos);
      next();
    }), express.static(path.resolve(process.cwd(), 'uploads')));

  app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok', env: env.nodeEnv });
  });

  app.use('/api', routes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
