import { requirePermisos } from "../middlewares/rbac.middleware";
import { Router } from "express";
import { revisionGastoController as controller } from "../controllers/revisionGasto.controller";
import { validate } from "../middlewares/validate.middleware";
import { asyncHandler } from "../utils/asyncHandler";
import {
  actualizarObservacionSchema, consultarRevisionSchema,
  eliminarObservacionSchema, guardarObservacionSchema,
} from "../validations/revisionGasto.validation";

const router = Router({ mergeParams: true });

router.get("/", requirePermisos("GAS_VER"), validate(consultarRevisionSchema), asyncHandler(controller.obtener));
router.post("/", requirePermisos("GAS_REV"), validate(guardarObservacionSchema), asyncHandler(controller.guardar));
router.patch("/:observacionId", requirePermisos("GAS_REV"), validate(actualizarObservacionSchema), asyncHandler(controller.actualizar));
router.delete("/:observacionId", requirePermisos("GAS_REV"), validate(eliminarObservacionSchema), asyncHandler(controller.eliminar));

export default router;
