import { requirePermisos } from "../middlewares/rbac.middleware";
import { Router } from 'express';
import { wsController } from '../controllers/ws.controller';
import { requireAuth } from '../middlewares/auth.middleware';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

router.get('/rsh/:rut', requireAuth, requirePermisos("REM_CREAR", "BEN_CREAR"), asyncHandler(wsController.consultarRsh));

export default router;
