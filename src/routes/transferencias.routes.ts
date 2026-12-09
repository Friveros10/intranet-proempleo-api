import { requirePermisos } from "../middlewares/rbac.middleware";
import { Router } from 'express';
import { transferenciasController as controller } from '../controllers/transferencias.controller';
import { asyncHandler } from '../utils/asyncHandler';

// Subrutas de ordinarios. El router padre aplica autenticación.
const router = Router();
router.get('/decretos/:decreto', requirePermisos("TRA_VER", "GAS_VER", "REI_VER"), asyncHandler(controller.buscarDecreto));
router.get('/decretos/:decreto/proyectos', requirePermisos("TRA_VER"), asyncHandler(controller.proyectos));
router.get('/:ordinario/transferencias', requirePermisos("TRA_VER"), asyncHandler(controller.listar));
router.post('/:ordinario/transferencias', requirePermisos("TRA_REG"), asyncHandler(controller.registrar));
router.patch('/:ordinario/transferencias/:id', requirePermisos("TRA_EDIT"), asyncHandler(controller.actualizar));

export default router;
