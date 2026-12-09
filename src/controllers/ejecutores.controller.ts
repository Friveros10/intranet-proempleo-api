import { regionAutorizada, verificarRegion } from '../middlewares/alcanceRegional';
import { Request, Response } from 'express';
import { ejecutoresService as service } from '../services/ejecutores.service';
import {
  guardarEjecutorSchema,
  listarEjecutoresSchema,
  obtenerEjecutorSchema,
} from '../validations/ejecutores.validation';
import {
  ciudadesSchema,
  comunasSchema,
  guardarResponsableSchema,
  responsablesPorRegionSchema,
} from '../validations/intermediarios.validation';
import { AppError } from '../utils/AppError';
import { diferenciasAuditables, valorAuditable } from '../utils/auditoriaCambios';
import { registrarAuditoriaOpcional } from '../utils/auditoriaOpcional';

const modulo = 'EJECUTORES';

function usuario(req: Request) {
  if (!req.user || !/^\d{1,50}$/.test(req.user.sub)) throw new AppError('Sesión inválida', 401);
  return req.user.sub;
}

export const ejecutoresController = {
  async listar(req: Request, res: Response) {
    const { query } = listarEjecutoresSchema.parse({ query: req.query });
    const region = await regionAutorizada(req, 'MAE_GLOBAL');
    res.json(await service.listar({ ...query, region: region ?? query.region }));
  },
  async regiones(req: Request, res: Response) {
    const region = await regionAutorizada(req, 'MAE_GLOBAL');
    const regiones = await service.regiones();
    res.json(region === undefined ? regiones : regiones.filter((fila) => fila.cod_region === region));
  },
  async ciudades(req: Request, res: Response) {
    const { query } = ciudadesSchema.parse({ query: req.query });
    verificarRegion(await regionAutorizada(req, 'MAE_GLOBAL'), query.region);
    res.json(await service.ciudades(query.region));
  },
  async comunas(req: Request, res: Response) {
    const { query } = comunasSchema.parse({ query: req.query });
    const region = await regionAutorizada(req, 'MAE_GLOBAL');
    res.json(await service.comunas({ ...query, region: region ?? query.region }));
  },
  async responsables(req: Request, res: Response) {
    const { query } = responsablesPorRegionSchema.parse({ query: req.query });
    verificarRegion(await regionAutorizada(req, 'MAE_GLOBAL'), query.region);
    res.json(await service.responsablesPorRegion(query.region));
  },
  async crearResponsable(req: Request, res: Response) {
    const { body } = guardarResponsableSchema.parse({ body: req.body });
    const usuarioId = usuario(req);
    verificarRegion(await regionAutorizada(req, 'MAE_GLOBAL'), body.reg_res);
    const responsable = await service.crearResponsable(body, usuarioId);
    registrarAuditoriaOpcional({
      req, usuarioId, modulo, entidad: 'RESPONSABLES',
      accion: 'EJECUTOR_RESPONSABLE_CREADO', registroId: String(responsable.rut_res),
      region: body.reg_res,
      detalle: `Responsable ${responsable.rut_res}-${responsable.dig_res} creado en la comuna ${body.com_res}.`,
    });
    res.status(201).json(responsable);
  },
  async obtener(req: Request, res: Response) {
    const { params, query } = obtenerEjecutorSchema.parse({ params: req.params, query: req.query });
    const registro = await service.obtener(params.rut, query.origen);
    verificarRegion(await regionAutorizada(req, 'MAE_GLOBAL'), registro.reg_eje);
    res.json(registro);
  },
  async crear(req: Request, res: Response) {
    const { body } = guardarEjecutorSchema.parse({ body: req.body });
    const usuarioId = usuario(req);
    verificarRegion(await regionAutorizada(req, 'MAE_GLOBAL'), body.reg_eje);
    const ejecutor = await service.crear(body, usuarioId);
    registrarAuditoriaOpcional({
      req, usuarioId, modulo, entidad: 'EJECUTORES',
      accion: 'EJECUTOR_CREADO', registroId: String(ejecutor.rut_eje), region: ejecutor.reg_eje,
      detalle: `Ejecutor ${valorAuditable(ejecutor.nom_eje)} creado en la comuna ${ejecutor.com_eje}.`,
    });
    res.status(201).json(ejecutor);
  },
  async actualizar(req: Request, res: Response) {
    const { body } = guardarEjecutorSchema.parse({ body: req.body });
    const usuarioId = usuario(req);
    const region = await regionAutorizada(req, 'MAE_GLOBAL');
    if (region !== undefined) {
      verificarRegion(region, body.reg_eje);
      verificarRegion(region, (await service.obtener(Number(req.params.rut), 'proempleo')).reg_eje);
    }
    const { anterior, actualizado } = await service.actualizar(Number(req.params.rut), body, usuarioId);
    const cambios = diferenciasAuditables(anterior, actualizado, [
      ['dir_eje', 'Dirección'], ['tel_eje', 'Teléfono'], ['rut_res', 'RUT del responsable'],
    ]);
    registrarAuditoriaOpcional({
      req, usuarioId, modulo, entidad: 'EJECUTORES',
      accion: 'EJECUTOR_ACTUALIZADO', registroId: String(actualizado.rut_eje), region: actualizado.reg_eje,
      detalle: cambios.join(' · ') || 'Guardado sin cambios.',
    });
    res.json(actualizado);
  },
};
