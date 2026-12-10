export type FilaDashboard = {
  grupo: string; etiqueta: string; region: number | null;
  serie: string | null; valor: number | string; extra: number | string | null;
};

export const analiticaDashboardSql = `, activos AS (
  SELECT a.rut_ben, p.reg_pro, p.com_pro, p.ruteje_pro,
    CASE WHEN RTRIM(p.jor_pro) LIKE '[0-9]%' THEN 'Código ' + RTRIM(p.jor_pro)
      ELSE COALESCE(NULLIF(LTRIM(RTRIM(p.jor_pro)), ''), 'Sin información') END jornada
  FROM asignaciones a JOIN cupos c ON c.fol_pro = a.fol_pro
  JOIN proyectos p ON p.fol_pro = c.fol_pro
), personas AS (
  SELECT DISTINCT rut_ben FROM activos
), historial AS (
  SELECT h.rut_ben, MIN(h.ano * 12 + h.mes) primerMes
  FROM (
    SELECT rut_ben, ano_BenPro ano, mes_benpro mes, est_benpro FROM dbo.BENPRO
    UNION ALL SELECT rut_ben, ano_BenPro, mes_benpro, est_benpro FROM dbo.benpro_proempleo
  ) h JOIN personas p ON p.rut_ben = h.rut_ben
  WHERE h.ano BETWEEN 1900 AND :anio AND h.mes BETWEEN 1 AND 12
    AND h.ano * 12 + h.mes <= :anio * 12 + :mes AND ISNULL(h.est_benpro, '') <> 'ELIMINADO'
  GROUP BY h.rut_ben
), perfil AS (
  SELECT p.rut_ben, CASE UPPER(LTRIM(RTRIM(b.sex_ben))) WHEN 'F' THEN 'Mujeres'
    WHEN 'M' THEN 'Hombres' ELSE 'Sin información' END sexo,
    CASE WHEN edad.edad BETWEEN 0 AND 120 THEN edad.edad END edad,
    (:anio * 12 + :mes - h.primerMes) / 12.0 antiguedad
  FROM personas p LEFT JOIN beneficiariosOrdenados b ON b.rut_ben = p.rut_ben AND b.prioridad = 1
  LEFT JOIN historial h ON h.rut_ben = p.rut_ben
  CROSS APPLY (SELECT CONVERT(date, CASE WHEN ISDATE(REPLACE(b.fecnac_ben, '-', '')) = 1
    THEN REPLACE(b.fecnac_ben, '-', '') END, 112) nacimiento,
    DATEADD(day, -1, CONVERT(date, :hasta, 23)) corte) f
  CROSS APPLY (SELECT DATEDIFF(year, f.nacimiento, f.corte) -
    CASE WHEN DATEADD(year, DATEDIFF(year, f.nacimiento, f.corte), f.nacimiento) > f.corte THEN 1 ELSE 0 END edad) edad
), tramos AS (
  SELECT *, CASE WHEN edad IS NULL THEN 'Sin información' WHEN edad < 50 THEN 'Menos de 50'
    WHEN edad < 60 THEN '50–59' WHEN edad < 65 THEN '60–64' WHEN edad < 70 THEN '65–69'
    WHEN edad < 80 THEN '70–79' ELSE '80 o más' END tramoEdad,
    CASE WHEN antiguedad IS NULL THEN 'Sin información' WHEN antiguedad < 1 THEN 'Menos de 1'
    WHEN antiguedad < 3 THEN '1–2' WHEN antiguedad < 6 THEN '3–5'
    WHEN antiguedad < 10 THEN '6–9' ELSE '10 o más' END tramoAntiguedad
  FROM perfil
), ejecutores AS (
  SELECT rut_eje, nom_eje, ROW_NUMBER() OVER (PARTITION BY rut_eje ORDER BY origen DESC) prioridad
  FROM (
    SELECT rut_eje, nom_eje, 0 origen FROM dbo.EJECUTORES
    UNION ALL SELECT rut_eje, nom_eje, 1 FROM dbo.ejecutores_proempleo
  ) e
), oficios AS (
  SELECT ord_ofi, fec_ofi, origen, ROW_NUMBER() OVER (PARTITION BY ord_ofi, origen ORDER BY fec_ofi DESC) prioridad
  FROM (
    SELECT ord_ofi, fec_ofi, 0 origen FROM dbo.ORDOFICOB
    UNION ALL SELECT ord_ofi, fec_ofi, 1 FROM dbo.ordOficob_proempleo
  ) o
), coberturas AS (
  SELECT c.*, DENSE_RANK() OVER (PARTITION BY c.mes, c.region, c.comuna
    ORDER BY o.fec_ofi DESC, c.ord_ofi DESC, c.origen DESC) prioridad
  FROM (
    SELECT ord_ofi, Mes_ofi mes, ben_ofi cupos, cod_reg region, cod_com comuna, 0 origen
    FROM dbo.OFICIOCOB WHERE ano_ofi = :anio
    UNION ALL SELECT ord_ofi, Mes_ofi, ben_ofi, cod_reg, cod_com, 1
    FROM dbo.oficiocob_proempleo WHERE ano_ofi = :anio
  ) c JOIN oficios o ON o.ord_ofi = c.ord_ofi AND o.origen = c.origen AND o.prioridad = 1
  WHERE c.mes BETWEEN 1 AND 12 AND (:region IS NULL OR c.region = :region)
    AND (:comuna IS NULL OR c.comuna = :comuna)
), comunas AS (
  SELECT TOP (15) a.com_pro, COUNT(DISTINCT a.rut_ben) personas
  FROM activos a GROUP BY a.com_pro ORDER BY personas DESC, a.com_pro
), entidades AS (
  SELECT TOP (15) e.rut_eje, e.nom_eje, COUNT(DISTINCT a.rut_ben) personas
  FROM activos a LEFT JOIN ejecutores e ON CONVERT(varchar(20), e.rut_eje) = LTRIM(a.ruteje_pro) AND e.prioridad = 1
  GROUP BY e.rut_eje, e.nom_eje ORDER BY personas DESC, e.rut_eje
), territorio AS (
  SELECT a.reg_pro, COUNT(DISTINCT a.rut_ben) personas FROM activos a GROUP BY a.reg_pro
), capacidad AS (
  SELECT reg_pro, SUM(CAST(capacidad AS BIGINT)) capacidad, SUM(CAST(ejecucion AS BIGINT)) ejecucion FROM cupos GROUP BY reg_pro
)
SELECT 'personas' grupo, 'Total' etiqueta, NULL region, CAST(NULL AS varchar(80)) serie,
  COUNT(*) valor, CAST(NULL AS decimal(20,2)) extra FROM personas
UNION ALL SELECT 'promedio', 'Edad', NULL, NULL, AVG(CAST(edad AS decimal(8,2))), COUNT(edad) FROM perfil HAVING COUNT(edad) > 0
UNION ALL SELECT 'promedio', 'Antigüedad', NULL, NULL, AVG(antiguedad), COUNT(antiguedad) FROM perfil HAVING COUNT(antiguedad) > 0
UNION ALL SELECT 'edad', tramoEdad, NULL, sexo, COUNT(*), NULL FROM tramos GROUP BY tramoEdad, sexo
UNION ALL SELECT 'antiguedad', tramoAntiguedad, NULL, NULL, COUNT(*), NULL FROM tramos GROUP BY tramoAntiguedad
UNION ALL SELECT 'sexo', sexo, NULL, NULL, COUNT(*), NULL FROM perfil GROUP BY sexo
UNION ALL SELECT 'sexoRegion', t.sexo, a.reg_pro, NULL, COUNT(DISTINCT a.rut_ben), NULL
  FROM activos a JOIN perfil t ON t.rut_ben = a.rut_ben GROUP BY a.reg_pro, t.sexo
UNION ALL SELECT 'sexoJornada', t.sexo, NULL, a.jornada, COUNT(DISTINCT a.rut_ben), NULL
  FROM activos a JOIN perfil t ON t.rut_ben = a.rut_ben GROUP BY a.jornada, t.sexo
UNION ALL SELECT 'jornada', a.jornada, a.reg_pro, NULL, COUNT(*), NULL FROM activos a GROUP BY a.jornada, a.reg_pro
UNION ALL SELECT 'region', COALESCE(RTRIM(r.Nom_region), 'Sin región'), c.reg_pro, NULL, COALESCE(t.personas, 0), c.capacidad
  FROM capacidad c LEFT JOIN territorio t ON t.reg_pro = c.reg_pro OR (t.reg_pro IS NULL AND c.reg_pro IS NULL)
  LEFT JOIN dbo.REGIONES r ON r.cod_region = c.reg_pro
UNION ALL SELECT 'ocupacion', '', reg_pro, NULL, ejecucion, capacidad FROM capacidad
UNION ALL SELECT 'comuna', COALESCE(RTRIM(c.nom_com), 'Sin comuna'), NULL, CAST(a.com_pro AS varchar(80)), a.personas, NULL
  FROM comunas a LEFT JOIN dbo.COMUNAS c ON c.cod_com = a.com_pro
UNION ALL SELECT 'ejecutor', COALESCE(RTRIM(nom_eje), 'Sin ejecutor identificado'), NULL, CAST(rut_eje AS varchar(80)), personas, NULL FROM entidades
UNION ALL SELECT 'tipoEjecutor', CASE WHEN UPPER(e.nom_eje) LIKE '%MUNICIPALIDAD%' THEN 'Municipalidad'
    WHEN UPPER(e.nom_eje) LIKE '%FUNDACI%' OR UPPER(e.nom_eje) LIKE '%CORPORACI%'
      OR UPPER(LTRIM(e.nom_eje)) LIKE 'ONG %' THEN 'ONG, fundación o corporación'
    ELSE 'Sin clasificación' END, NULL, NULL, COUNT(*), NULL
  FROM activos a LEFT JOIN ejecutores e ON CONVERT(varchar(20), e.rut_eje) = LTRIM(a.ruteje_pro) AND e.prioridad = 1
  GROUP BY CASE WHEN UPPER(e.nom_eje) LIKE '%MUNICIPALIDAD%' THEN 'Municipalidad'
    WHEN UPPER(e.nom_eje) LIKE '%FUNDACI%' OR UPPER(e.nom_eje) LIKE '%CORPORACI%'
      OR UPPER(LTRIM(e.nom_eje)) LIKE 'ONG %' THEN 'ONG, fundación o corporación'
    ELSE 'Sin clasificación' END
UNION ALL SELECT 'cobertura', CAST(mes AS varchar(2)), region, NULL, SUM(CAST(cupos AS BIGINT)), NULL
  FROM coberturas WHERE prioridad = 1 GROUP BY mes, region`;

export const finanzasDashboardSql = `, marcos AS (
  SELECT corr_mar, ano_mar, monto_mar, est_mar, ROW_NUMBER() OVER (PARTITION BY corr_mar ORDER BY origen DESC) prioridad
  FROM (
    SELECT corr_mar, ano_mar, monto_mar, est_mar, 0 origen FROM dbo.MARCO
    UNION ALL SELECT corr_mar, ano_mar, monto_mar, est_mar, 1 FROM dbo.marco_proempleo
  ) m WHERE :marco = 1
), hacienda AS (
  SELECT fol_dechac, fec_dechac, mon_dechac, est_dechac,
    ROW_NUMBER() OVER (PARTITION BY fol_dechac ORDER BY origen DESC) prioridad
  FROM (
    SELECT fol_dechac, fec_dechac, mon_dechac, est_dechac, 0 origen FROM dbo.DECHACIENDA
    UNION ALL SELECT fol_dechac, fec_dechac, mon_dechac, est_dechac, 1 FROM dbo.dechacienda_proempleo
  ) h WHERE :marco = 1
), presupuestoAnual AS (
  SELECT
    (SELECT SUM(CAST(monto_mar AS decimal(20,0)))
      FROM marcos WHERE prioridad = 1 AND ano_mar = :anio AND est_mar = 'ACTIVO') marcoBase,
    (SELECT SUM(CAST(mon_dechac AS decimal(20,0)))
      FROM hacienda WHERE prioridad = 1 AND YEAR(fec_dechac) = :anio
      AND ISNULL(est_dechac, '') <> 'ELIMINADO') montoHacienda
), decretosBase AS (
  SELECT fol_dec, ano_dec, fec_dec, reg_dec, rutint_dec, mon_dec, est_dec,
    ROW_NUMBER() OVER (PARTITION BY fol_dec ORDER BY origen DESC) prioridad
  FROM (
    SELECT fol_dec, ano_dec, fec_dec, reg_dec, rutint_dec, mon_dec, est_dec, 0 origen FROM dbo.DECRETOS
    UNION ALL SELECT fol_dec, ano_dec, fec_dec, reg_dec, CONVERT(varchar(50), rutint_dec), mon_dec, est_dec, 1 FROM dbo.decretos_proempleo
  ) d WHERE :decretos = 1
), decretos AS (
  SELECT * FROM decretosBase WHERE prioridad = 1 AND ano_dec = :anio
    AND fec_dec < :hasta AND ISNULL(est_dec, '') <> 'ELIMINADO' AND UPPER(fol_dec) NOT LIKE '%P%'
    AND (:region IS NULL OR reg_dec = :region)
), organismos AS (
  SELECT rut_int, nom_int, ROW_NUMBER() OVER (PARTITION BY rut_int ORDER BY origen DESC) prioridad
  FROM (
    SELECT rut_int, nom_int, 0 origen FROM dbo.INTERMEDIARIOS
    UNION ALL SELECT rut_int, nom_int, 1 FROM dbo.intermediarios_proempleo
  ) i WHERE :decretos = 1
), gastos AS (
  SELECT g.*, g.cod_region region
  FROM (
    SELECT fol_pro, fol_dec, cod_region, mon_detren, ano_detren, mes_detren, est_detren, corr_itemgas, 0 origen FROM dbo.DETRENDICION
    UNION ALL SELECT fol_pro, fol_dec, cod_region, mon_detren, ano_detren, mes_detren, est_detren, corr_itemgas, 1 FROM dbo.detrendicion_proempleo
  ) g LEFT JOIN proyectosOrdenados p ON p.fol_pro = g.fol_pro AND p.prioridad = 1
  WHERE :gastos = 1 AND g.ano_detren = :anio AND g.mes_detren BETWEEN 1 AND :mes
    AND g.fol_dec <> '00000000' AND ISNULL(g.est_detren, '') <> 'ELIMINADO'
    AND (:region IS NULL OR g.cod_region = :region)
    AND (:comuna IS NULL OR p.com_pro = :comuna)
), items AS (
  SELECT corr_itemgas, 0 origen FROM dbo.ITEMGASTOS WHERE categoria = 'Personal'
  UNION ALL SELECT corr_itemgas, 1 FROM dbo.itemgastos_proempleo WHERE categoria = 'Personal'
)
SELECT 'presupuesto' grupo, 'Marco vigente' etiqueta, NULL region, CAST(NULL AS varchar(80)) serie,
  COALESCE(marcoBase, 0) + COALESCE(montoHacienda, 0) valor, marcoBase extra
FROM presupuestoAnual WHERE marcoBase IS NOT NULL OR montoHacienda IS NOT NULL
UNION ALL SELECT 'decretoRegion', COALESCE(RTRIM(r.Nom_region), 'Sin región'), d.reg_dec, NULL,
  SUM(CAST(d.mon_dec AS decimal(20,0))), COUNT(*) FROM decretos d LEFT JOIN dbo.REGIONES r ON r.cod_region = d.reg_dec
  GROUP BY d.reg_dec, r.Nom_region
UNION ALL SELECT 'decretoMes', CAST(MONTH(fec_dec) AS varchar(2)), NULL, NULL, SUM(CAST(mon_dec AS decimal(20,0))), NULL
  FROM decretos GROUP BY MONTH(fec_dec)
UNION ALL SELECT 'decretoOrganismo', COALESCE(RTRIM(i.nom_int), 'Sin organismo identificado'), NULL, CAST(i.rut_int AS varchar(80)),
  SUM(CAST(d.mon_dec AS decimal(20,0))), NULL FROM decretos d
  LEFT JOIN organismos i ON CONVERT(varchar(20), i.rut_int) = LTRIM(d.rutint_dec) AND i.prioridad = 1 GROUP BY i.rut_int, i.nom_int
UNION ALL SELECT 'gasto', COALESCE(RTRIM(r.Nom_region), 'Sin región'), g.region, NULL, SUM(CAST(g.mon_detren AS decimal(20,0))), NULL
  FROM gastos g LEFT JOIN dbo.REGIONES r ON r.cod_region = g.region GROUP BY g.region, r.Nom_region
UNION ALL SELECT 'personal', '', g.region, NULL, SUM(CAST(g.mon_detren AS decimal(20,0))), NULL
  FROM gastos g WHERE EXISTS (SELECT 1 FROM items i WHERE i.corr_itemgas = g.corr_itemgas AND i.origen = g.origen)
  GROUP BY g.region`;
