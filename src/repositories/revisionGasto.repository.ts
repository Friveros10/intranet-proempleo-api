import { QueryTypes, type Transaction } from "sequelize";
import { sequelize } from "../database/sequelize";
import { ObsDetRendicionModel, type ObsDetRendicion } from "../models/ObsDetRendicion.model";
import { ObsDetRendicionProempleoModel } from "../models/ObsDetRendicionProempleo.model";
import type { AlcanceRevision, DatosObservacion, OrigenGasto } from "../validations/revisionGasto.validation";
import { insertarConCorrelativo } from "./correlativosPresupuesto.sql";

type GastoRevision = {
  correlativo: number; folio: number; decreto: string; mes: number; anio: number;
  proyecto: string | null; ejecutor: string | null; glosa: string | null;
  cheque: string | null; factura: string | null; egreso: string | null;
  fecha: string | null; region: number | null; nombreRegion: string | null; monto: string;
};

type ObservacionGasto = Omit<ObsDetRendicion, "corr_detren" | "fec_crea"> & {
  fec_crea: string | null;
  origen: OrigenGasto;
};

const tabla = `dbo.${ObsDetRendicionProempleoModel.tableName}`;
const tablaLegacy = `dbo.${ObsDetRendicionModel.tableName}`;
const tablaGastos = { legacy: "dbo.DETRENDICION", proempleo: "dbo.detrendicion_proempleo" };

export const revisionGastoRepository = {
  async obtener(id: number, origen: OrigenGasto, transaction?: Transaction) {
    const [gasto] = await sequelize.query<GastoRevision>(`
      SELECT g.corr_detren correlativo, g.fol_pro folio, RTRIM(g.fol_dec) decreto,
        COALESCE(MONTH(g.fecfac_detren), g.mes_detren) mes,
        COALESCE(YEAR(g.fecfac_detren), g.ano_detren) anio,
        RTRIM(p.nom_pro) proyecto, RTRIM(e.nom_eje) ejecutor,
        RTRIM(g.glo_detren) glosa, RTRIM(g.che_detren) cheque, CONVERT(VARCHAR(40), g.fac_detren) factura,
        RTRIM(g.egr_detren) egreso, CONVERT(CHAR(10), g.fecfac_detren, 23) fecha,
        g.cod_region region, RTRIM(r.Nom_region) nombreRegion, CONVERT(VARCHAR(40), g.mon_detren) monto
      FROM ${tablaGastos[origen]} g
      LEFT JOIN dbo.REGIONES r ON r.cod_region = g.cod_region
      OUTER APPLY (
        SELECT TOP (1) nom_pro, ruteje_pro FROM (
          SELECT fol_pro, nom_pro, ruteje_pro, 'legacy' origen FROM dbo.PROYECTOS
          UNION ALL SELECT fol_pro, nom_pro, ruteje_pro, 'proempleo' FROM dbo.proyectos_proempleo
        ) proyectos WHERE fol_pro = g.fol_pro ORDER BY CASE WHEN origen = :origen THEN 0 ELSE 1 END
      ) p
      OUTER APPLY (
        SELECT TOP (1) nom_eje FROM (
          SELECT rut_eje, nom_eje, 'legacy' origen FROM dbo.EJECUTORES
          UNION ALL SELECT rut_eje, nom_eje, 'proempleo' FROM dbo.ejecutores_proempleo
        ) ejecutores WHERE rut_eje = p.ruteje_pro ORDER BY CASE WHEN origen = :origen THEN 0 ELSE 1 END
      ) e
      WHERE g.corr_detren = :id AND ISNULL(g.est_detren, '') <> 'ELIMINADO'
        AND RTRIM(g.fol_dec) <> '00000000'
    `, { type: QueryTypes.SELECT, replacements: { id, origen }, transaction });
    return gasto ?? null;
  },

  listar(id: number, origen: OrigenGasto, incluirNuevas: boolean, transaction?: Transaction) {
    return sequelize.query<ObservacionGasto>(`
      SELECT id_obsren, RTRIM(est_obsren) est_obsren, RTRIM(obs_obsren) obs_obsren,
        CONVERT(CHAR(10), fec_crea, 23) fec_crea, RTRIM(usu_crea) usu_crea, origen
      FROM (
        SELECT id_obsren, est_obsren, obs_obsren, fec_crea, usu_crea, 'legacy' origen
          FROM ${tablaLegacy} WHERE corr_detren = :id AND :origen = 'legacy'
        UNION ALL
        SELECT id_obsren, est_obsren, obs_obsren, fec_crea, usu_crea, 'proempleo'
          FROM ${tabla} WHERE corr_detren = :id AND :incluirNuevas = 1
      ) observaciones
      ORDER BY id_obsren DESC
    `, { type: QueryTypes.SELECT, replacements: { id, origen, incluirNuevas: incluirNuevas ? 1 : 0 }, transaction });
  },

  async destinoAmbiguo(ids: number[], origen: OrigenGasto, transaction?: Transaction) {
    const otraTabla = origen === "legacy" ? tablaGastos.proempleo : tablaGastos.legacy;
    const [fila] = await sequelize.query<{ existe: number }>(`
      SELECT TOP (1) 1 existe FROM ${otraTabla} WHERE corr_detren IN (:ids)
    `, { type: QueryTypes.SELECT, replacements: { ids }, transaction });
    return Boolean(fila);
  },

  async destinos(gasto: GastoRevision, origen: OrigenGasto, alcance: AlcanceRevision, transaction: Transaction) {
    if (alcance === "gasto") return [gasto.correlativo];
    const filas = await sequelize.query<{ id: number }>(`
      SELECT corr_detren id FROM ${tablaGastos[origen]}
      WHERE fol_dec = :decreto AND fol_pro = :folio
        AND COALESCE(MONTH(fecfac_detren), mes_detren) = :mes
        AND COALESCE(YEAR(fecfac_detren), ano_detren) = :anio
        AND ISNULL(est_detren, '') <> 'ELIMINADO'
        ${alcance === "egreso" ? "AND RTRIM(egr_detren) = :egreso" : ""}
      ORDER BY corr_detren
    `, { type: QueryTypes.SELECT, replacements: { ...gasto }, transaction });
    return filas.map(({ id }) => id);
  },

  async crear(id: number, datos: DatosObservacion, usuario: string, transaction: Transaction) {
    await sequelize.query(insertarConCorrelativo(
      "OBSDETRENDICION", "obsdetrendicion_proempleo", "id_obsren",
      "corr_detren, est_obsren, obs_obsren, fec_crea, usu_crea",
      ":id, :estado, :observacion, GETDATE(), :usuario",
    ), { replacements: { id, ...datos, usuario }, transaction });
  },

  async actualizar(id: number, observacionId: number, datos: DatosObservacion, transaction: Transaction) {
    const [filas] = await ObsDetRendicionProempleoModel.update(
      { est_obsren: datos.estado, obs_obsren: datos.observacion },
      { where: { corr_detren: id, id_obsren: observacionId }, transaction },
    );
    return filas > 0;
  },

  async eliminar(id: number, observacionId: number, transaction: Transaction) {
    const filas = await ObsDetRendicionProempleoModel.destroy({
      where: { corr_detren: id, id_obsren: observacionId }, transaction,
    });
    return filas > 0;
  },
};
