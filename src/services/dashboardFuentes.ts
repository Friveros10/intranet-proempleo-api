const fuentesPorTema = [
  {
    indicador: 'Proyectos y filtros territoriales',
    tablas: 'PROYECTOS, proyectos_proempleo, REGIONES, CIUDADES y COMUNAS',
    cruce: 'Se unen las dos fuentes por fol_pro, con prioridad para ProEmpleo. Los filtros aplican a reg_pro y com_pro. La región se identifica con REGIONES.cod_region y la comuna con COMUNAS.cod_com. Para las opciones del filtro de comuna, COMUNAS.cod_ciu se cruza con CIUDADES.cod_ciu y CIUDADES.cod_reg determina la región.',
    calculos: [
      ['Proyectos vigentes', 'Cuenta los folios únicos cuya fecha de inicio es anterior al primer día del mes siguiente y cuya fecha de término es igual o posterior al primer día del mes seleccionado. Se excluyen los proyectos eliminados y cerrados.'],
    ],
  },
  {
    indicador: 'Beneficiarios, ocupación, edad y antigüedad',
    tablas: 'BENPRO, benpro_proempleo y vista beneficiarios_consulta',
    cruce: 'Se filtran las asignaciones por ano_BenPro y mes_benpro y se conserva una por fol_pro + rut_ben, con prioridad para ProEmpleo. Se enlazan al proyecto por fol_pro. Los cupos salen de emp_pro y la ocupación cuenta las asignaciones de los proyectos vigentes. Los desgloses cuentan personas por rut_ben dentro de cada grupo. sexo y nacimiento salen de sex_ben y fecnac_ben en la vista, cruzada por rut_ben. Para antigüedad se busca el primer año y mes de asignación por rut_ben en ambas tablas.',
    calculos: [
      ['Beneficiarios vigentes', 'Cuenta los RUT distintos con una asignación vigente en los proyectos del mes seleccionado.'],
      ['Ocupación de cupos de proyectos', 'Asignaciones activas del mes ÷ suma de emp_pro de los proyectos vigentes × 100. El numerador cuenta una asignación por combinación de folio y RUT, por lo que una persona en dos proyectos aporta dos asignaciones. Con cero cupos se muestra un guion.'],
      ['Ocupación de proyectos', 'El panel usa el mismo porcentaje de la tarjeta Ocupación de cupos de proyectos y muestra las asignaciones activas, los cupos y la cantidad de proyectos vigentes.'],
      ['Beneficiarios por región', 'Cuenta RUT distintos por región del proyecto. La misma persona puede aportar a varias regiones.'],
      ['Beneficiarios y cupos planificados', 'Muestra dos valores por región para el mes seleccionado. El primero cuenta RUT distintos y el segundo suma los cupos de los oficios de cobertura seleccionados.'],
      ['Top 15 comunas por beneficiarios', 'Cuenta RUT distintos por comuna del proyecto y ordena las 15 comunas con más beneficiarios.'],
      ['Edad promedio', 'Promedia la edad en años cumplidos al último día del mes entre beneficiarios con edad válida de 0 a 120 años.'],
      ['Beneficiarios por tramo de edad', 'Cuenta RUT distintos en cada tramo de edad. Las fechas de nacimiento ausentes o inválidas quedan en Sin información.'],
      ['Antigüedad promedio', 'Para cada persona, calcula la diferencia en meses entre el mes seleccionado y su primera asignación registrada y la divide por 12. Luego promedia esos valores. Los meses transcurridos incluyen posibles interrupciones.'],
      ['Antigüedad en el programa (años)', 'Agrupa el mismo cálculo individual en menos de 1 año, 1 a menos de 3, 3 a menos de 6, 6 a menos de 10 y 10 años o más.'],
      ['Distribución por sexo', 'Cuenta RUT distintos según sex_ben. F se contabiliza en Mujeres y M en Hombres. Los demás valores quedan en Sin información. Cada grupo se divide por el total de beneficiarios para obtener su porcentaje en el gráfico.'],
      ['Mujeres', 'Cuenta los RUT distintos de personas beneficiarias cuyo sex_ben es F.'],
      ['Hombres', 'Cuenta los RUT distintos de personas beneficiarias cuyo sex_ben es M.'],
      ['Participación de mujeres', 'Mujeres ÷ total de beneficiarios del período × 100. El total incluye las personas sin información de sexo.'],
      ['Brecha regional de participación femenina', 'Resta la participación femenina más baja de la más alta entre las regiones con beneficiarios. El resultado se expresa en puntos porcentuales y requiere al menos dos regiones.'],
      ['Mujeres de 60 años o más', 'Mujeres con 60 años cumplidos o más ÷ mujeres con edad válida × 100.'],
      ['Composición por sexo y región', 'En cada región, divide los RUT distintos de cada grupo de sexo por el total de RUT distintos de esa región y multiplica por 100.'],
      ['Composición por sexo y jornada', 'En cada jornada, divide los RUT distintos de cada grupo de sexo por el total de RUT distintos de esa jornada y multiplica por 100. Una persona puede figurar en más de una jornada.'],
      ['Sexo por tramo de edad', 'Cuenta los RUT distintos para cada combinación de tramo de edad y sexo, incluidas las categorías Sin información.'],
    ],
  },
  {
    indicador: 'Ejecutores y jornadas',
    tablas: 'EJECUTORES, ejecutores_proempleo, PROYECTOS y proyectos_proempleo',
    cruce: 'El campo ruteje_pro del proyecto se compara con rut_eje. Si el ejecutor existe en ambas fuentes, prevalece ProEmpleo. nom_eje alimenta el ranking y la clasificación por nombre. La jornada viene de jor_pro del proyecto.',
    calculos: [
      ['Top 15 ejecutores por beneficiarios', 'Cuenta RUT distintos por organismo ejecutor y muestra los 15 grupos con más beneficiarios. Los casos sin cruce se agrupan como Sin ejecutor identificado.'],
      ['Jornada por región', 'Asignaciones de cada jornada en la región ÷ total de asignaciones de esa región × 100. Los códigos numéricos históricos se muestran como códigos.'],
      ['Asignaciones por tipo de ejecutor', 'Cuenta asignaciones según el tipo inferido por el nombre del ejecutor. Se buscan Municipalidad, Fundación, Corporación u ONG y el resto queda sin clasificación. El porcentaje de cada grupo usa todas las asignaciones como denominador.'],
    ],
  },
  {
    indicador: 'Cupos planificados',
    tablas: 'OFICIOCOB, oficiocob_proempleo, ORDOFICOB y ordOficob_proempleo',
    cruce: 'Cada registro de cobertura se une a su oficio por ord_ofi y origen. Para cada mes, región y comuna se elige el oficio más reciente por fec_ofi, con desempate por folio y origen. Se suman los cupos ben_ofi del oficio seleccionado.',
    calculos: [
      ['Cupos planificados', 'Suma ben_ofi de las coberturas seleccionadas para el mes y territorio de los filtros.'],
      ['Evolución mensual de cupos planificados', 'Repite la suma de ben_ofi para cada uno de los 12 meses del año seleccionado con los mismos filtros territoriales. Los meses sin registros aparecen con un guion.'],
      ['Detalle por región', 'Combina RUT distintos por región, cupos por oficio del mes seleccionado, cupos de proyectos y porcentaje de ocupación. Si hay un mes de cobertura anterior, agrega el primer mes disponible del año. El gasto de personal y los decretos aparecen cuando hay datos autorizados. La fila Total cuenta personas únicas en todo el territorio y recalcula la ocupación sobre los cupos totales.'],
    ],
  },
  {
    indicador: 'Marco presupuestario vigente',
    tablas: 'MARCO, marco_proempleo, DECHACIENDA y dechacienda_proempleo',
    cruce: 'Primero se consolidan los registros de cada par de tablas, con prioridad para ProEmpleo cuando coincide corr_mar en el marco o fol_dechac en Hacienda. Se filtran los marcos activos por ano_mar y los decretos de Hacienda no eliminados por el año de fec_dechac. Se suman ambos subtotales del mismo año.',
    calculos: [
      ['Marco presupuestario vigente', 'Suma de monto_mar del marco activo del año seleccionado + suma de mon_dechac de los decretos de Hacienda de ese mismo año. Usa el año completo. Se consulta con alcance nacional y permiso MAR_VER.'],
    ],
  },
  {
    indicador: 'Marco y decretos',
    tablas: 'MARCO, marco_proempleo, DECRETOS, decretos_proempleo, INTERMEDIARIOS e intermediarios_proempleo',
    cruce: 'El marco suma monto_mar de registros activos del año, con prioridad para ProEmpleo por corr_mar. Los decretos se deduplican por fol_dec con la misma prioridad. Se suma mon_dec de los decretos del año emitidos hasta el corte, se excluyen los eliminados y los folios con P, y se agrupa por reg_dec, mes de fec_dec u organismo. Para el organismo se cruza rutint_dec con rut_int.',
    calculos: [
      ['Distribuido en decretos al corte', 'Suma mon_dec de los decretos válidos del año emitidos antes del primer día del mes siguiente. Requiere DEC_VER y se consulta a nivel nacional o regional.'],
      ['Decretos emitidos', 'Cuenta los folios únicos de los decretos incluidos en Distribuido en decretos al corte.'],
      ['Saldo por decretar al corte', 'Suma de monto_mar de las partidas activas del año − monto distribuido en decretos al corte. Se muestra cuando ambos valores están disponibles.'],
      ['Monto decretado por organismo', 'Suma mon_dec por organismo intermediario. Los decretos sin un intermediario identificado forman su propio grupo.'],
      ['Monto decretado por mes de emisión', 'Suma mon_dec por el mes de fec_dec desde enero hasta el mes seleccionado.'],
    ],
  },
  {
    indicador: 'Gasto y personal',
    tablas: 'DETRENDICION, detrendicion_proempleo, ITEMGASTOS e itemgastos_proempleo',
    cruce: 'Se unen las rendiciones de ambas fuentes y se suma mon_detren por cod_region hasta mes_detren del año seleccionado. Se excluyen los registros eliminados y el folio 00000000. El filtro comunal usa fol_pro para cruzar con el proyecto. Para gasto de personal, corr_itemgas y origen deben coincidir con un ítem de categoría Personal. El gasto y el monto decretado se comparan por código de región.',
    calculos: [
      ['Gasto de personal al corte', 'Suma mon_detren hasta el mes seleccionado para rendiciones con un ítem de categoría Personal.'],
      ['Ejecución financiera', 'Por región, muestra la suma decretada y el gasto registrado acumulado. Ejecución = gasto ÷ monto decretado × 100. Saldo por ejecutar = monto decretado − gasto. La fila Total aplica las fórmulas a los montos totales. Un denominador cero o ausente deja la ejecución sin dato.'],
      ['Porcentaje de ejecución por región', 'Grafica el porcentaje de la tabla financiera para cada región que tiene gasto registrado y un monto decretado distinto de cero.'],
    ],
  },
  {
    indicador: 'Reemplazos y fichas incompletas',
    tablas: 'Reemplazo_benpro, reemplazo_individual_proempleo y vista beneficiarios_consulta',
    cruce: 'Se unen ambos flujos y se enlaza idProyecto con fol_pro. El período se aplica a fechaSolicitudReemplazo y los conteos se agrupan por status. Para las fichas se obtiene la unión de rut_ben de las asignaciones e idBeneficiarioNuevo de las solicitudes. Se cruza con la vista por rut_ben y se cuentan las fichas activas con statusFicha = 1, excluyendo las eliminadas.',
    calculos: [
      ['Solicitudes resueltas', 'Cuenta las solicitudes ingresadas en el mes que tienen estado actual aprobado o rechazado.'],
      ['Solicitudes por resolver', 'Cuenta las solicitudes ingresadas en el mes con estado actual pendiente, enRevision, revisado o preAprobado.'],
      ['Reemplazos del período', 'Cada barra muestra el conteo de aprobadas, rechazadas o por resolver. El largo de la barra representa ese conteo dividido por el total de resueltas y por resolver.'],
      ['Fichas incompletas', 'Cuenta RUT distintos de personas asignadas en el mes o incluidas como candidatas en una solicitud del mes cuya ficha tiene status > 0 y statusFicha = 1.'],
    ],
  },
];

const ordenDashboard = [
  ['Tarjetas principales',
    'Beneficiarios vigentes', 'Cupos planificados', 'Ocupación de cupos de proyectos',
    'Edad promedio', 'Antigüedad promedio'],
  ['Tarjetas financieras',
    'Marco presupuestario vigente', 'Distribuido en decretos al corte', 'Decretos emitidos',
    'Saldo por decretar al corte', 'Gasto de personal al corte'],
  ['Ejecución territorial',
    'Beneficiarios por región', 'Beneficiarios y cupos planificados', 'Top 15 comunas por beneficiarios'],
  ['Perfil de las personas beneficiarias',
    'Distribución por sexo', 'Beneficiarios por tramo de edad', 'Antigüedad en el programa (años)'],
  ['Gestión y organismos ejecutores',
    'Top 15 ejecutores por beneficiarios', 'Jornada por región', 'Asignaciones por tipo de ejecutor'],
  ['Presupuesto y decretos',
    'Monto decretado por organismo', 'Monto decretado por mes de emisión', 'Evolución mensual de cupos planificados'],
  ['Detalle por región', 'Detalle por región'],
  ['Análisis de género',
    'Mujeres', 'Hombres', 'Participación de mujeres', 'Brecha regional de participación femenina',
    'Mujeres de 60 años o más', 'Composición por sexo y región', 'Composición por sexo y jornada', 'Sexo por tramo de edad'],
  ['Ejecución financiera', 'Ejecución financiera', 'Porcentaje de ejecución por región'],
  ['Gestión operativa',
    'Solicitudes resueltas', 'Solicitudes por resolver', 'Fichas incompletas',
    'Ocupación de proyectos', 'Proyectos vigentes', 'Reemplazos del período'],
];

const calculosPorNombre = new Map(fuentesPorTema.flatMap(({ tablas, cruce, calculos }) =>
  calculos.map(([nombre, formula]) => [nombre, { nombre, formula, tablas, cruce }] as const),
));

export const fuentesDashboard = ordenDashboard.map(([seccion, ...nombres]) => ({
  seccion,
  calculos: nombres.map((nombre) => {
    const calculo = calculosPorNombre.get(nombre);
    if (!calculo) throw new Error(`Falta el cálculo de ${nombre} en la metodología del dashboard`);
    return calculo;
  }),
}));
