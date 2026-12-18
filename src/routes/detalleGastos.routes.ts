import { Router } from 'express';
import { detalleGastosController as controller } from '../controllers/detalleGastos.controller';
import revisionGastoRoutes from './revisionGasto.routes';
import { requireAuth } from '../middlewares/auth.middleware';
import { requirePermisos } from '../middlewares/rbac.middleware';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();
router.use(requireAuth);
router.get('/', requirePermisos("GAS_VER"), asyncHandler(controller.listar));
router.get('/proyecto', requirePermisos("GAS_VER"), asyncHandler(controller.buscarProyecto));
router.get('/rendicion-cierre', requirePermisos("GAS_VER"), requirePermisos("TRA_VER"), requirePermisos("REI_VER"), asyncHandler(controller.rendicionCierre));
router.get('/resumen-decreto', requirePermisos("GAS_VER"), asyncHandler(controller.resumenDecreto));
router.get('/resumen-centro-costo', requirePermisos("GAS_VER"), asyncHandler(controller.resumenCentroCosto));
router.post('/', requirePermisos("GAS_CREAR"), asyncHandler(controller.crear));
router.use(['/:origen/:id/observaciones', '/:origen/:id/revision'], revisionGastoRoutes);
router.patch('/proempleo/:id', requirePermisos("GAS_EDIT"), asyncHandler(controller.editar));
router.delete('/proempleo/:id', requirePermisos("GAS_ELIM"), asyncHandler(controller.eliminar));

export default router;
