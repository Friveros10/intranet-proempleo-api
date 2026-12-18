import { QueryTypes } from "sequelize";
import { sequelize } from "../database/sequelize";
import {
  decretosUnificados,
  transferenciasUnificadas,
} from "./transferencias.repository";

type Fila = {
  tipo: "decreto" | "partida" | "transferido" | "reintegro";
  folio: string | null;
  fecha: string | null;
  item: number | null;
  nombre: string | null;
  monto: string;
  gasto: string | null;
};

export async function consultarRendicionCierre(
  decreto: string,
  fecha: string,
  anio: number,
  mes: number,
  region?: number,
) {
  const filas = await sequelize.query<Fila>(
    `
    WITH asociaciones AS (
      SELECT fol_dec, fol_pro FROM dbo.DECPRO WHERE ISNULL(est_decpro, '') <> 'ELIMINADO'
      UNION
      SELECT fol_dec, fol_pro FROM dbo.decpro_proempleo WHERE ISNULL(est_decpro, '') <> 'ELIMINADO'
    ), proyectosBase AS (
      SELECT fol_pro, corr_mar, reg_pro, est_pro, 'legacy' origen FROM dbo.PROYECTOS
      UNION ALL
      SELECT fol_pro, corr_mar, reg_pro, est_pro, 'proempleo' FROM dbo.proyectos_proempleo
    ), proyectos AS (
      SELECT *, ROW_NUMBER() OVER (PARTITION BY fol_pro ORDER BY origen DESC) prioridad
      FROM proyectosBase
    ), iniciales AS (
      SELECT a.fol_pro FROM asociaciones a JOIN proyectos p ON p.fol_pro = a.fol_pro AND p.prioridad = 1
      WHERE a.fol_dec = :decreto AND ISNULL(p.est_pro, '') <> 'ELIMINADO'
        AND (:region IS NULL OR p.reg_pro = :region)
    ), candidatos AS (
      SELECT DISTINCT a.fol_dec FROM asociaciones a JOIN iniciales i ON i.fol_pro = a.fol_pro
      UNION SELECT :decreto
    ), decretosBase AS (${decretosUnificados}), decretos AS (
      SELECT d.*, ROW_NUMBER() OVER (PARTITION BY d.fol_dec ORDER BY d.origen DESC) prioridad
      FROM decretosBase d JOIN candidatos c ON c.fol_dec = d.fol_dec
      WHERE ISNULL(d.est_dec, '') <> 'ELIMINADO' AND (:region IS NULL OR d.reg_dec = :region)
        AND (d.fol_dec = :decreto OR (d.fec_dec > :fecha AND YEAR(d.fec_dec) * 100 + MONTH(d.fec_dec) <= :anio * 100 + :mes))
    ), vinculados AS (
      SELECT DISTINCT p.fol_pro, p.corr_mar, p.origen FROM proyectos p
      JOIN asociaciones a ON a.fol_pro = p.fol_pro
      JOIN decretos d ON d.fol_dec = a.fol_dec AND d.prioridad = 1
      WHERE p.prioridad = 1 AND ISNULL(p.est_pro, '') <> 'ELIMINADO'
        AND (:region IS NULL OR p.reg_pro = :region)
    ), presupuesto AS (
      SELECT b.corr_itemGas item, CAST(b.mon_proitemgas AS DECIMAL(38,0)) monto
      FROM dbo.PROITEMGAS b JOIN vinculados p ON p.fol_pro = b.fol_pro AND p.origen = 'legacy'
      UNION ALL
      SELECT b.corr_itemGas, CAST(b.mon_proitemgas AS DECIMAL(38,0))
      FROM dbo.proitemgas_proempleo b JOIN vinculados p ON p.fol_pro = b.fol_pro
    ), gastos AS (
      SELECT fol_dec, fol_pro, corr_itemgas, mon_detren, ano_detren, mes_detren, cod_region, est_detren FROM dbo.DETRENDICION
      UNION ALL
      SELECT fol_dec, fol_pro, corr_itemgas, mon_detren, ano_detren, mes_detren, cod_region, est_detren FROM dbo.detrendicion_proempleo
    ), reintegros AS (
      SELECT fol_dec, mon_detrei, ano_detrei, mes_detrei, cod_region, est_detrei FROM dbo.DETREINTEGRO
      UNION ALL
      SELECT fol_dec, mon_detrei, ano_detrei, mes_detrei, cod_region, est_detrei FROM dbo.detreintegro_proempleo
    ), movimientos AS (
      SELECT item, monto presupuesto, CAST(0 AS DECIMAL(38,0)) gasto FROM presupuesto
      UNION ALL
      SELECT g.corr_itemgas, 0, CAST(g.mon_detren AS DECIMAL(38,0))
      FROM gastos g JOIN decretos d ON d.fol_dec = g.fol_dec AND d.prioridad = 1
      WHERE g.mes_detren BETWEEN 1 AND 12
        AND g.ano_detren * 100 + g.mes_detren BETWEEN :inicioPeriodo AND :anio * 100 + :mes
        AND ISNULL(g.est_detren, '') <> 'ELIMINADO'
        AND (:region IS NULL OR g.cod_region = :region)
      UNION ALL
      SELECT DISTINCT i.corr_itemGas, 0, 0 FROM dbo.itemgastos_unificados i
      JOIN vinculados p ON p.corr_mar = i.corr_mar
    ), partidas AS (
      SELECT item, SUM(presupuesto) presupuesto, SUM(gasto) gasto FROM movimientos GROUP BY item
    ), transferencias AS (${transferenciasUnificadas})
    SELECT 'decreto' tipo, RTRIM(fol_dec) folio, CONVERT(CHAR(10), fec_dec, 23) fecha,
      NULL item, NULL nombre, CONVERT(VARCHAR(40), mon_dec) monto, NULL gasto
    FROM decretos WHERE prioridad = 1
    UNION ALL
    SELECT 'partida', NULL, NULL, p.item, i.nombre, CONVERT(VARCHAR(40), p.presupuesto), CONVERT(VARCHAR(40), p.gasto)
    FROM partidas p OUTER APPLY (
      SELECT TOP (1) RTRIM(nom_itemGas) nombre FROM dbo.itemgastos_unificados WHERE corr_itemGas = p.item ORDER BY origen DESC
    ) i
    UNION ALL
    SELECT 'transferido', NULL, NULL, NULL, NULL, CONVERT(VARCHAR(40), COALESCE(SUM(CAST(t.monto AS DECIMAL(38,0))), 0)), NULL
    FROM transferencias t JOIN vinculados p ON p.fol_pro = t.folio
    WHERE ISNULL(t.estado, '') <> 'ELIMINADO'
    UNION ALL
    SELECT 'reintegro', NULL, NULL, NULL, NULL, CONVERT(VARCHAR(40), COALESCE(SUM(CAST(r.mon_detrei AS DECIMAL(38,0))), 0)), NULL
    FROM reintegros r JOIN decretos d ON d.fol_dec = r.fol_dec AND d.prioridad = 1
    WHERE r.ano_detrei = :anio AND r.mes_detrei = :mes AND ISNULL(r.est_detrei, '') <> 'ELIMINADO'
      AND (:region IS NULL OR r.cod_region = :region)
  `,
    {
      type: QueryTypes.SELECT,
      replacements: {
        decreto,
        fecha,
        anio,
        mes,
        inicioPeriodo:
          Number(fecha.slice(0, 4)) * 100 + Number(fecha.slice(5, 7)),
        region: region ?? null,
      },
    },
  );

  return {
    decretos: filas
      .filter((fila) => fila.tipo === "decreto")
      .map((fila) => ({
        fol_dec: fila.folio,
        fec_dec: fila.fecha,
        mon_dec: fila.monto,
        obs_dec: null,
      }))
      .sort((a, b) =>
        a.fol_dec === decreto
          ? -1
          : b.fol_dec === decreto
            ? 1
            : (a.fec_dec ?? "").localeCompare(b.fec_dec ?? ""),
      ),
    partidas: filas
      .filter((fila) => fila.tipo === "partida")
      .map((fila) => ({
        id: fila.item ?? 0,
        nombre: fila.nombre ?? "Sin ítem",
        presupuesto: Number(fila.monto),
        gasto: Number(fila.gasto),
      }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre)),
    transferido: Number(
      filas.find((fila) => fila.tipo === "transferido")?.monto ?? 0,
    ),
    reintegros: Number(
      filas.find((fila) => fila.tipo === "reintegro")?.monto ?? 0,
    ),
  };
}
