import { Router } from 'express';
import { detalleReintegrosController as controller } from '../controllers/detalleReintegros.controller';
import { requireAuth } from '../middlewares/auth.middleware';
import { requirePermisos } from '../middlewares/rbac.middleware';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();
router.use(requireAuth);
router.get('/', requirePermisos("REI_VER"), asyncHandler(controller.listar));
router.get('/proyecto', requirePermisos("REI_VER"), asyncHandler(controller.buscarProyecto));
router.post('/', requirePermisos("REI_CREAR"), asyncHandler(controller.crear));
router.patch('/proempleo/:id', requirePermisos("REI_EDIT"), asyncHandler(controller.editar));
router.delete('/proempleo/:id', requirePermisos("REI_ELIM"), asyncHandler(controller.eliminar));
export default router;
