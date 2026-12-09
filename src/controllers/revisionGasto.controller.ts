import { regionAutorizada } from '../middlewares/alcanceRegional';
import type { Request, Response } from "express";
import { AppError } from "../utils/AppError";
import { revisionGastoService as service } from "../services/revisionGasto.service";
import {
  actualizarObservacionSchema, consultarRevisionSchema,
  eliminarObservacionSchema, guardarObservacionSchema,
} from "../validations/revisionGasto.validation";

export const revisionGastoController = {
  async obtener(req: Request, res: Response) {
    const { params: { id, origen } } = consultarRevisionSchema.parse(req);
    res.json(await service.obtener(id, origen, await regionAutorizada(req, "FIN_GLOBAL")));
  },
  async guardar(req: Request, res: Response) {
    if (!req.user?.sub) throw new AppError("Sesión inválida.", 401);
    const { params: { id, origen }, body: { alcance, ...datos } } = guardarObservacionSchema.parse(req);
    const usuario = req.user.username?.trim() || req.user.sub;
    if (usuario.length > 20) throw new AppError("El usuario supera el largo admitido para las observaciones.", 409);
    res.status(201).json(await service.guardar(id, origen, datos, alcance, usuario));
  },
  async actualizar(req: Request, res: Response) {
    const { params: { id, origen, observacionId }, body } = actualizarObservacionSchema.parse(req);
    res.json(await service.cambiar(id, origen, observacionId, body));
  },
  async eliminar(req: Request, res: Response) {
    const { params: { id, origen, observacionId } } = eliminarObservacionSchema.parse(req);
    res.json(await service.cambiar(id, origen, observacionId, null));
  },
};
