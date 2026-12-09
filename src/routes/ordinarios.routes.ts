import { Router } from 'express';
import { ordinariosController as controller } from '../controllers/ordinarios.controller';
import { requireAuth } from '../middlewares/auth.middleware';
import { requirePermisos } from '../middlewares/rbac.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import transferenciasRoutes from './transferencias.routes';

const router = Router();
router.use(requireAuth);
router.get('/', requirePermisos("TRA_VER"), asyncHandler(controller.listar));
router.post('/', requirePermisos("TRA_CREAR"), asyncHandler(controller.crear));
router.get('/:ordinario', requirePermisos("TRA_VER"), asyncHandler(controller.obtener));
router.use(transferenciasRoutes);

export default router;
