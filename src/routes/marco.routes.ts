import { Router } from "express";
import { requireAuth } from "../middlewares/auth.middleware";
import { requirePermisos } from "../middlewares/rbac.middleware";
import { validate } from "../middlewares/validate.middleware";
import { asyncHandler } from "../utils/asyncHandler";
import { marcoController } from "../controllers/marco.controller";
import {
  guardarMarcoSchema,
  listarMarcosSchema,
  obtenerMarcoSchema,
  resumenFinalMarcoSchema,
} from "../validations/marco.validation";
import itemGastosRoutes from "./itemGastos.routes";

const router = Router();
router.use(requireAuth);
router.use(itemGastosRoutes);
router.get(
  "/",
  requirePermisos("MAR_VER"),
  validate(listarMarcosSchema),
  asyncHandler(marcoController.listar),
);
router.get("/anios", requirePermisos("MAR_VER"), asyncHandler(marcoController.anios));
router.post(
  "/",
  requirePermisos("MAR_CREAR"),
  validate(guardarMarcoSchema),
  asyncHandler(marcoController.crear),
);
router.put(
  "/proempleo/:id",
  requirePermisos("MAR_EDIT"),
  validate(obtenerMarcoSchema),
  validate(guardarMarcoSchema),
  asyncHandler(marcoController.actualizar),
);
router.get(
  "/:id/resumen-final",
  requirePermisos("MAR_VER"),
  requirePermisos("FIN_GLOBAL"),
  validate(resumenFinalMarcoSchema),
  asyncHandler(marcoController.resumenFinal),
);
router.get(
  "/:id",
  requirePermisos("MAR_VER"),
  validate(obtenerMarcoSchema),
  asyncHandler(marcoController.obtener),
);

export default router;
