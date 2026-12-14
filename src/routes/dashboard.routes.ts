import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware';
import { requirePermisos } from '../middlewares/rbac.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { dashboardSchema } from '../validations/dashboard.validation';
import { dashboardService } from '../services/dashboard.service';
import { fuentesDashboard } from '../services/dashboardFuentes';
import { PERFIL_ADMIN } from '../constants/permisos';

const router = Router();
router.get('/', requireAuth, requirePermisos('DAS_VER'), asyncHandler(async (req, res) => {
  const { query } = dashboardSchema.parse({ query: req.query });
  const usuario = req.user!;
  const datos = await dashboardService.obtener(query, Number(usuario.sub), usuario.permisos);
  const puedeVerFuentes = usuario.perfilId === PERFIL_ADMIN;
  res.json({ ...datos, ...(puedeVerFuentes ? { fuentes: fuentesDashboard } : {}) });
}));
export default router;
