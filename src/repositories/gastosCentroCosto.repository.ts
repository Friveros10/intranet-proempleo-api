import { QueryTypes } from "sequelize";
import { sequelize } from "../database/sequelize";
import { marcaAcumulado, marcaPresupuesto } from "./montosProyecto.sql";

type Partida = { item: number | null; nombre: string | null; monto: string };
type Marco = {
  tipo: "marco";
  marco: number;
  glosa: number | null;
  programa: string | null;
  nombreGlosa: string | null;
  anioMarco: number | null;
};
type Fila = Marco | (Partida & { tipo: "asignado" }) |
  (Partida & { tipo: "rendido"; anio: number; mes: number });

export async function consultarGastosPorCentroCosto(
  decreto: string,
  origen: string,
  region?: number,
) {
  const filas = await sequelize.query<Fila>(`
    WITH proyectosBase AS (
      SELECT fol_pro, corr_mar, corr_detmar, reg_pro, EstApr_pro, est_pro, 'legacy' origen FROM dbo.PROYECTOS
      UNION ALL
      SELECT fol_pro, corr_mar, corr_detmar, reg_pro, EstApr_pro, est_pro, 'proempleo' FROM dbo.proyectos_proempleo
    ), proyectos AS (
      SELECT *, ROW_NUMBER() OVER (PARTITION BY fol_pro ORDER BY origen DESC) prioridad
      FROM proyectosBase
    ), asociaciones AS (
      SELECT fol_dec, fol_pro FROM dbo.DECPRO WHERE ISNULL(est_decpro, '') <> 'ELIMINADO'
      UNION
      SELECT fol_dec, fol_pro FROM dbo.decpro_proempleo WHERE ISNULL(est_decpro, '') <> 'ELIMINADO'
    ), detalleDecreto AS (
      SELECT corr_mar, corr_detmar FROM dbo.DECDET WHERE fol_dec = :decreto AND :origen = 'legacy'
      UNION
      SELECT corr_mar, corr_detmar FROM dbo.decretosDetalle_proempleo WHERE fol_dec = :decreto AND :origen = 'proempleo'
    ), alcance AS (
      SELECT corr_mar, NULLIF(corr_detmar, 0) corr_detmar FROM detalleDecreto WHERE corr_mar > 0
      UNION
      SELECT p.corr_mar, NULLIF(p.corr_detmar, 0)
      FROM proyectos p INNER JOIN asociaciones a ON a.fol_pro = p.fol_pro
      WHERE a.fol_dec = :decreto AND p.prioridad = 1 AND p.corr_mar > 0
        AND ISNULL(p.est_pro, '') <> 'ELIMINADO' AND (:region IS NULL OR p.reg_pro = :region)
        AND NOT EXISTS (SELECT 1 FROM detalleDecreto WHERE corr_mar > 0)
    ), marcos AS (
      SELECT corr_mar, ano_mar, nombre_mar, 'legacy' origen FROM dbo.MARCO
      UNION ALL SELECT corr_mar, ano_mar, nombre_mar, 'proempleo' FROM dbo.marco_proempleo
    ), glosas AS (
      SELECT corr_mar, corr_detmar, nom_detmar, 'legacy' origen FROM dbo.MARCODET
      UNION ALL SELECT corr_mar, corr_detmar, nom_detmar, 'proempleo' FROM dbo.marcodet_proempleo
    ), proyectosInforme AS (
      SELECT p.fol_pro, p.origen FROM proyectos p
      WHERE p.prioridad = 1 AND ISNULL(p.est_pro, '') <> 'ELIMINADO'
        AND (p.EstApr_pro IS NULL OR p.EstApr_pro = 'Aprobado')
        AND (:region IS NULL OR p.reg_pro = :region)
        AND EXISTS (SELECT 1 FROM alcance a WHERE a.corr_mar = p.corr_mar
          AND (a.corr_detmar IS NULL OR a.corr_detmar = p.corr_detmar))
    ), decretosActivos AS (
      SELECT fol_dec FROM dbo.DECRETOS WHERE ISNULL(est_dec, '') <> 'ELIMINADO'
      UNION SELECT fol_dec FROM dbo.decretos_proempleo WHERE ISNULL(est_dec, '') <> 'ELIMINADO'
    ), presupuestoBase AS (
      SELECT b.fol_pro, b.corr_itemGas item, CAST(b.mon_proitemgas AS DECIMAL(38,0)) monto, 0 nuevo
      FROM dbo.PROITEMGAS b JOIN proyectosInforme p ON p.fol_pro = b.fol_pro AND p.origen = 'legacy'
      UNION ALL
      SELECT b.fol_pro, b.corr_itemGas, CAST(b.mon_proitemgas AS DECIMAL(38,0)), 0
      FROM dbo.proitemgas_proempleo b JOIN proyectosInforme p ON p.fol_pro = b.fol_pro
      WHERE ISNULL(b.obs_proitemgas, '') <> :marcaAcumulado
      UNION ALL
      SELECT g.fol_pro, g.corr_itemgas, CAST(g.mon_detren AS DECIMAL(38,0)), 1
      FROM dbo.detrendicion_proempleo g JOIN proyectosInforme p ON p.fol_pro = g.fol_pro
      WHERE g.fol_dec = '00000000' AND g.glo_detren = :marcaPresupuesto
        AND ISNULL(g.est_detren, '') <> 'ELIMINADO'
    ), presupuestoProyecto AS (
      SELECT item, COALESCE(SUM(CASE WHEN nuevo = 1 THEN monto END),
        SUM(CASE WHEN nuevo = 0 THEN monto END), 0) monto
      FROM presupuestoBase WHERE item IS NOT NULL GROUP BY fol_pro, item
    ), rendiciones AS (
      SELECT fol_pro, fol_dec, corr_itemgas, mes_detren, ano_detren, mon_detren, cod_region, est_detren FROM dbo.DETRENDICION
      UNION ALL
      SELECT fol_pro, fol_dec, corr_itemgas, mes_detren, ano_detren, mon_detren, cod_region, est_detren FROM dbo.detrendicion_proempleo
    ), rendido AS (
      SELECT g.corr_itemgas item, g.ano_detren anio, g.mes_detren mes,
        SUM(COALESCE(CAST(g.mon_detren AS DECIMAL(38,0)), 0)) monto
      FROM rendiciones g
      JOIN proyectosInforme p ON p.fol_pro = g.fol_pro
      JOIN asociaciones a ON a.fol_pro = g.fol_pro AND a.fol_dec = g.fol_dec
      JOIN decretosActivos d ON d.fol_dec = g.fol_dec
      WHERE g.fol_dec <> '00000000' AND ISNULL(g.est_detren, '') <> 'ELIMINADO'
        AND g.mes_detren BETWEEN 1 AND 12 AND g.ano_detren BETWEEN 1753 AND 9999
        AND (:region IS NULL OR g.cod_region = :region)
      GROUP BY g.corr_itemgas, g.ano_detren, g.mes_detren
    ), movimientos AS (
      SELECT 'asignado' tipo, item, NULL anio, NULL mes, SUM(monto) monto FROM presupuestoProyecto GROUP BY item
      UNION ALL
      SELECT 'rendido', item, anio, mes, monto FROM rendido
    )
    SELECT 'marco' tipo, a.corr_mar marco, a.corr_detmar glosa, m.nombre_mar programa,
      g.nom_detmar nombreGlosa, m.ano_mar anioMarco, NULL item, NULL nombre, NULL anio, NULL mes, NULL monto
    FROM alcance a
    OUTER APPLY (
      SELECT TOP (1) nombre_mar, ano_mar FROM marcos m WHERE m.corr_mar = a.corr_mar
      ORDER BY CASE WHEN m.origen = :origen THEN 0 ELSE 1 END
    ) m
    OUTER APPLY (
      SELECT TOP (1) nom_detmar FROM glosas g WHERE g.corr_mar = a.corr_mar AND g.corr_detmar = a.corr_detmar
      ORDER BY CASE WHEN g.origen = :origen THEN 0 ELSE 1 END
    ) g
    UNION ALL
    SELECT v.tipo, NULL, NULL, NULL, NULL, NULL, v.item, RTRIM(i.nom_itemGas), v.anio, v.mes,
      CONVERT(VARCHAR(40), v.monto)
    FROM movimientos v LEFT JOIN dbo.itemgastos_unificados i ON i.corr_itemGas = v.item
    ORDER BY marco, glosa, nombre, item, anio, mes
  `, { type: QueryTypes.SELECT, replacements: { decreto, origen, region: region ?? null, marcaAcumulado, marcaPresupuesto } });

  return {
    programas: filas.filter((fila) => fila.tipo === "marco").map(({ marco, glosa, programa, nombreGlosa, anioMarco }) =>
      ({ marco, glosa, programa, nombreGlosa, anioMarco }),
    ),
    asignaciones: filas.filter((fila) => fila.tipo === "asignado").map(({ item, nombre, monto }) => ({ item, nombre, monto })),
    rendiciones: filas.filter((fila) => fila.tipo === "rendido").map(({ item, nombre, monto, anio, mes }) => ({ item, nombre, monto, anio, mes })),
  };
}
