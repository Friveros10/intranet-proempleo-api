import { Router } from "express";
import { beneficiarioController } from "../controllers/beneficiario.controller";
import { requireAuth } from "../middlewares/auth.middleware";
import { requirePermisos } from "../middlewares/rbac.middleware";
import { validate } from "../middlewares/validate.middleware";
import {
  completarFichaBeneficiarioSchema,
  crearBeneficiarioSchema,
  listarBeneficiariosSchema,
} from "../validations/beneficiario.validation";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.use(requireAuth);

router.get(
  "/",
  requirePermisos("BEN_VERALL", "BEN_VERCOM"),
  validate(listarBeneficiariosSchema),
  asyncHandler(beneficiarioController.listar),
);
router.post(
  "/",
  requirePermisos("BEN_CREAR"),
  validate(crearBeneficiarioSchema),
  asyncHandler(beneficiarioController.crear),
);
router.put(
  "/:rut/completar-ficha",
  requirePermisos("BEN_COMPF"),
  validate(completarFichaBeneficiarioSchema),
  asyncHandler(beneficiarioController.completarFicha),
);
router.delete(
  "/:rut",
  requirePermisos("BEN_ELIM"),
  asyncHandler(beneficiarioController.eliminar),
);
router.get(
  "/catalogos/regiones",
  requirePermisos("BEN_VERALL", "BEN_VERCOM", "BEN_CREAR", "USR_CREAR"),
  asyncHandler(beneficiarioController.listarRegiones),
);
router.get(
  "/catalogos/ciudades",
  asyncHandler(beneficiarioController.listarCiudades),
);
router.get(
  "/catalogos/comunas",
  asyncHandler(beneficiarioController.listarComunas),
);
router.get("/:rut/ficha", requirePermisos("REM_CREAR", "BEN_VERALL", "BEN_VERCOM"), asyncHandler(beneficiarioController.ficha));
router.get("/:rut/activo", requirePermisos("REM_CREAR", "BEN_VERALL", "BEN_VERCOM"), asyncHandler(beneficiarioController.activo));
router.get(
  "/:rut",
  requirePermisos("BEN_VERALL", "BEN_VERCOM"),
  asyncHandler(beneficiarioController.obtener),
);
router.get(
  "/:rut/proyectos",
  requirePermisos("BEN_VERALL", "BEN_VERCOM"),
  asyncHandler(beneficiarioController.obtenerBenpro),
);

export default router;
