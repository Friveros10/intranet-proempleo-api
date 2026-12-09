import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware';
import { requirePermisos } from '../middlewares/rbac.middleware';
import { validate } from '../middlewares/validate.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { condocController as controller } from '../controllers/condoc.controller';
import {
  cambiarEstadoCondocSchema,
  guardarCondocSchema,
  listarCondocSchema,
  obtenerCondocSchema,
  programasCondocSchema,
} from '../validations/condoc.validation';

const router = Router();
router.use(requireAuth);
router.get('/', requirePermisos("CON_VER"), validate(listarCondocSchema), asyncHandler(controller.listar));
router.get('/anios', requirePermisos("CON_VER"), asyncHandler(controller.anios));
router.get('/areas', requirePermisos("CON_VER"), asyncHandler(controller.areas));
router.get('/programas/anios', requirePermisos("CON_VER"), asyncHandler(controller.programasAnios));
router.get('/programas/listado', requirePermisos("CON_VER"), asyncHandler(controller.programasListado));
router.get('/creadores', requirePermisos("CON_VER"), asyncHandler(controller.creadores));
router.get('/programas', requirePermisos("CON_VER"), validate(programasCondocSchema), asyncHandler(controller.programas));
router.post('/', requirePermisos("CON_CREAR"), validate(guardarCondocSchema), asyncHandler(controller.crear));
router.patch('/proempleo/:id/estado', requirePermisos("CON_ESTADO"), validate(cambiarEstadoCondocSchema), asyncHandler(controller.avanzarEstado));
router.get('/:id', requirePermisos("CON_VER"), validate(obtenerCondocSchema), asyncHandler(controller.obtener));

export default router;
