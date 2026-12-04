import { Router } from "express";
import { revisionGastoController as controller } from "../controllers/revisionGasto.controller";
import { validate } from "../middlewares/validate.middleware";
import { asyncHandler } from "../utils/asyncHandler";
import {
  actualizarObservacionSchema, consultarRevisionSchema,
  eliminarObservacionSchema, guardarObservacionSchema,
} from "../validations/revisionGasto.validation";

const router = Router({ mergeParams: true });

router.get("/", validate(consultarRevisionSchema), asyncHandler(controller.obtener));
router.post("/", validate(guardarObservacionSchema), asyncHandler(controller.guardar));
router.patch("/:observacionId", validate(actualizarObservacionSchema), asyncHandler(controller.actualizar));
router.delete("/:observacionId", validate(eliminarObservacionSchema), asyncHandler(controller.eliminar));

export default router;
