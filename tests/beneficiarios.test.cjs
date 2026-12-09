const { test, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');

process.env.DOTENV_CONFIG_PATH = '__beneficiarios_test_no_env__';
process.env.DB_HOST = '127.0.0.1';
process.env.DB_USER = 'beneficiarios-test';
process.env.DB_PASSWORD = 'unused-test-value';
process.env.DB_NAME = 'beneficiarios-test';

const { sequelize } = require('../src/database/sequelize');
const { BeneficiarioModel: legacy } = require('../src/models/Beneficiario.model');
const { BeneficiarioProempleoModel: proempleo } = require('../src/models/BeneficiarioProempleo.model');
const { BeneficiarioConsultaModel: consulta } = require('../src/models/BeneficiarioConsulta.model');
const { RegionModel } = require('../src/models/Region.model');
const { CiudadModel } = require('../src/models/Ciudad.model');
const { ComunaModel } = require('../src/models/Comuna.model');
const { BenProModel } = require('../src/models/BenPro.model');
const { ReemplazoBenProyectoModel } = require('../src/models/ReemplazoBenProyecto.model');
const { registrarAsociaciones } = require('../src/database/sicapAssociations');
const { Op } = require('sequelize');
const { beneficiarioRepository: repository } = require('../src/repositories/sicap/beneficiario.repository');
const { beneficiarioService: service } = require('../src/services/beneficiario.service');
const { usuarioSicapRepository: usuarios } = require('../src/repositories/sicap/usuarioSicap.repository');
const { auditLogRepository: audit } = require('../src/repositories/auditLog.repository');
const createMigration = require('../migrations/202610050001-create-beneficiarios-proempleo');
const viewMigration = require('../migrations/202610070002-create-beneficiarios-consulta-view');

registrarAsociaciones();

const rut = 12345678;
const ficha = { region: 8, ciudad: 101, comuna: 10101, direccion: 'Direccion', email_ben: 'test@example.com' };
afterEach(() => mock.restoreAll());

test('historial consulta participaciones y proyectos legacy y ProEmpleo conservando periodos', async () => {
  const query = mock.method(sequelize, 'query', async () => [
    { fol_pro: 10, ano_BenPro: 2026, mes_benpro: 5, est_benpro: 'ACTIVO', proyecto: { nom_pro: 'Legacy', region: { Nom_region: 'Region' }, ciudad: { nom_ciu: 'Ciudad' } } },
    { fol_pro: 10, ano_BenPro: 2026, mes_benpro: 3, est_benpro: 'ACTIVO', proyecto: { nom_pro: 'Legacy' } },
    { fol_pro: 20, ano_BenPro: 2026, mes_benpro: 6, est_benpro: 'ACTIVO', proyecto: { nom_pro: 'ProEmpleo' } },
  ]);
  const result = await repository.findProyectosByRut(rut);
  const [sql, options] = query.mock.calls[0].arguments;
  for (const table of ['BENPRO', 'benpro_proempleo', 'PROYECTOS', 'proyectos_proempleo']) {
    assert.ok(sql.includes(`dbo.${table}`));
  }
  assert.deepEqual(options.replacements, { rut });
  assert.equal(result.length, 2);
  assert.equal(result[0].mes_inicio, '03-2026');
  assert.equal(result[0].mes_termino, '05-2026');
  assert.equal(result[1].nom_pro, 'ProEmpleo');
});

function historico() {
  mock.method(proempleo, 'findOne', async () => null);
  mock.method(legacy, 'findByPk', async () => legacy.build({ rut_ben: rut, reg_ben: 8 }));
}

test('modelo historico no referencia campos eliminados y ProEmpleo los conserva', () => {
  for (const field of ['email', 'email_ben', 'status', 'statusFicha']) {
    assert.equal(legacy.getAttributes()[field], undefined);
  }
  for (const field of ['email', 'status', 'statusFicha']) {
    assert.ok(proempleo.getAttributes()[field]);
  }
});

function fila(overrides = {}) {
  const row = consulta.build({
    rut_ben: rut, dig_ben: '5', nom_ben: 'Ana', pat_ben: 'Perez', mat_ben: 'Soto',
    dir_ben: 'Direccion', reg_ben: 8, ciu_ben: 101, com_ben: 10101, civ_ben: 1,
    fecnac_ben: '1990-01-01', sex_ben: '2', est_ben: 'ACTIVO', etn_ben: null,
    tel_ben: null, cel_ben: null, email_ben: ' ', status: 1, statusFicha: 2,
    origen: 'historico', ...overrides,
  });
  row.region = RegionModel.build({ Nom_region: 'Region' });
  row.ciudad = CiudadModel.build({ nom_ciu: 'Ciudad' });
  row.comuna = ComunaModel.build({ nom_com: 'Comuna' });
  return row;
}

test('listado ORM pagina la vista y mantiene constantes, catalogos y filtros conjuntos', async () => {
  const spy = mock.method(consulta, 'findAll', async () => [
    fila(), fila({ rut_ben: 2, email_ben: 'test@example.com', statusFicha: 1, origen: 'proempleo' }),
  ]);
  const count = mock.method(consulta, 'count', async () => 102);
  const result = await repository.findAllListado({ page: 2, search: 'Ana' }, 8);
  const options = spy.mock.calls[0].arguments[0];
  assert.equal(options.offset, 50);
  assert.equal(options.limit, 50);
  assert.deepEqual(options.order, [['origen', 'DESC'], ['statusFicha', 'ASC'], ['rut_ben', 'ASC']]);
  assert.deepEqual(count.mock.calls[0].arguments[0].where, options.where);
  assert.deepEqual(options.where[Op.and][0], { statusFicha: { [Op.gt]: 0 }, status: { [Op.gt]: 0 } });
  assert.deepEqual(options.where[Op.and][1], { reg_ben: 8 });
  assert.equal(options.where[Op.and][2][Op.or][1].nom_ben[Op.like], '%Ana%');
  assert.equal(options.include.length, 3);
  assert.equal(options.include.every((include) => include.required === false), true);
  assert.deepEqual(options.include[1].where, { estado: 'ACTIVO' });
  assert.equal(result.data[0].email_ben, ' ');
  assert.equal(result.data[0].statusFicha, 2);
  assert.equal(result.data[0].nombre_region, 'Region');
  assert.equal(result.data[0].nombre_ciudad, 'Ciudad');
  assert.equal(result.data[0].nombre_comuna, 'Comuna');
  assert.equal(result.data[0].fecnac_ben, '1990-01-01');
  assert.equal(result.data[1].statusFicha, 1);
  assert.deepEqual(result.pagination, { page: 2, limit: 50, total: 102, totalPages: 3 });
});

test('detalle y resumenes usan ORM, conservan contrato y priorizan ProEmpleo para RUT duplicado', async () => {
  const detail = mock.method(consulta, 'findOne', async () => fila());
  const summaries = mock.method(consulta, 'findAll', async () => [
    fila(), fila({ origen: 'proempleo', nom_ben: 'Nombre actualizado' }),
  ]);
  assert.equal((await repository.findListadoByRut(rut)).origen, 'historico');
  assert.deepEqual((await repository.findResumenesPorRuts([rut])).get(rut), {
    rut_ben: rut, dig_ben: '5', nom_ben: 'Nombre actualizado',
    pat_ben: 'Perez', mat_ben: 'Soto', fecnac_ben: '1990-01-01',
  });
  assert.deepEqual(detail.mock.calls[0].arguments[0].where, { rut_ben: rut });
  assert.deepEqual(detail.mock.calls[0].arguments[0].order, [['origen', 'DESC']]);
  const options = summaries.mock.calls[0].arguments[0];
  assert.deepEqual(options.where, { rut_ben: { [Op.in]: [rut] } });
  assert.deepEqual(options.order, [['origen', 'ASC']]);
  assert.deepEqual(options.attributes, ['rut_ben', 'dig_ben', 'nom_ben', 'pat_ben', 'mat_ben', 'fecnac_ben']);
  assert.equal((await repository.findResumenesPorRuts([])).size, 0);
  assert.equal(summaries.mock.callCount(), 1);
});

test('filtros globales permiten territorio y regionales no pueden sustituir su region', async () => {
  const spy = mock.method(consulta, 'findAll', async () => []);
  mock.method(consulta, 'count', async () => 0);
  const filtros = { page: 1, region: 5, ciudad: 101, comuna: 10101 };
  assert.equal((await repository.findAllListado(filtros)).pagination.totalPages, 1);
  assert.deepEqual(spy.mock.calls[0].arguments[0].where[Op.and].slice(1), [
    { reg_ben: 5 }, { ciu_ben: 101 }, { com_ben: 10101 },
  ]);
  await repository.findAllListado(filtros, 8);
  assert.deepEqual(spy.mock.calls[1].arguments[0].where[Op.and].slice(1), [{ reg_ben: 8 }]);
});

test('ficha BenPro usa vista ORM con catalogos, campos propios y ultimo proyecto', async () => {
  const record = fila();
  record.ciudad = null;
  const detail = mock.method(consulta, 'findOne', async () => record);
  const project = mock.method(BenProModel, 'findOne', async () => ({ mes_benpro: 10, ano_BenPro: 2026, fol_pro: 123 }));
  mock.method(ReemplazoBenProyectoModel, 'count', async () => 2);
  const result = await repository.findByRutFromBenPro(rut);
  assert.equal(result.civ_ben, 1);
  assert.equal(result.sex_ben, '2');
  assert.equal(result.est_ben, 'ACTIVO');
  assert.equal(result.nombre_ciudad, null);
  assert.equal(result.nombre_region, 'Region');
  assert.equal(result.ultimo_mes_benpro, 10);
  assert.equal(result.ultimo_ano_benpro, 2026);
  assert.equal(result.folio_vigente, 123);
  assert.equal(result.tiene_reemplazo, 2);
  assert.deepEqual(detail.mock.calls[0].arguments[0].order, [['origen', 'DESC']]);
  assert.deepEqual(project.mock.calls[0].arguments[0].order, [['ano_BenPro', 'DESC'], ['mes_benpro', 'DESC']]);
});

test('detalle y ficha inexistentes devuelven null sin consultar proyectos', async () => {
  mock.method(consulta, 'findOne', async () => null);
  const project = mock.method(BenProModel, 'findOne', async () => assert.fail('Consulta innecesaria'));
  assert.equal(await repository.findListadoByRut(rut), null);
  assert.equal(await repository.findByRutFromBenPro(rut), null);
  assert.equal(project.mock.callCount(), 0);
});

test('Sequelize genera SELECT paginado y COUNT sobre vista sin consultas raw del repositorio', async () => {
  const spy = mock.method(sequelize, 'query', async (_sql, options) =>
    options.plain ? { count: 1 } : [fila()]);
  const result = await repository.findAllListado({ page: 3, search: "O'Hara" }, 8);
  assert.equal(result.pagination.total, 1);
  const sql = spy.mock.calls.map((call) => call.arguments[0]);
  const listado = sql.find((query) => query.includes('OFFSET'));
  const count = sql.find((query) => query.includes('count('));
  assert.ok(listado);
  assert.ok(count);
  for (const query of sql) {
    assert.match(query, /\[dbo\]\.\[beneficiarios_consulta\] AS \[BeneficiarioConsultaModel\]/);
    assert.match(query, /CAST\(\[BeneficiarioConsultaModel\]\.\[rut_ben\] AS VARCHAR\(20\)\)/);
    assert.match(query, /O''Hara/);
    assert.doesNotMatch(query, /UNION ALL|dbo\.BENEFICIARIOS/);
  }
  assert.match(listado, /LEFT OUTER JOIN \[dbo\]\.\[REGIONES\]/);
  assert.match(listado, /\[ciudad\]\.\[estado\] = N'ACTIVO'/);
  assert.match(listado, /OFFSET 100 ROWS FETCH NEXT 50 ROWS ONLY/);
  assert.match(listado, /ORDER BY \[BeneficiarioConsultaModel\]\.\[origen\] DESC, \[BeneficiarioConsultaModel\]\.\[statusFicha\] ASC, \[BeneficiarioConsultaModel\]\.\[rut_ben\] ASC OFFSET/);
});

test('modelo de vista usa clave compuesta y bloquea operaciones de escritura', async () => {
  assert.deepEqual(consulta.primaryKeyAttributes, ['rut_ben', 'origen']);
  assert.equal(consulta.getAttributes().id, undefined);
  const query = mock.method(sequelize, 'query', async () => assert.fail('Escritura de vista'));
  await assert.rejects(consulta.update({ nom_ben: 'Cambio' }, { where: { rut_ben: rut } }), /solo lectura/);
  await assert.rejects(consulta.destroy({ where: { rut_ben: rut } }), /solo lectura/);
  await assert.rejects(fila().save(), /solo lectura/);
  await assert.rejects(consulta.bulkCreate([fila().get()]), /solo lectura/);
  await assert.rejects(consulta.upsert(fila().get()), /solo lectura/);
  assert.equal(query.mock.callCount(), 0);
});

test('migracion crea UNION ALL con textos tipados sin conversion numerica de celulares', async () => {
  const queries = [];
  const qi = { sequelize: { query: async (sql) => {
    if (sql.includes("OBJECT_ID('dbo.BENEFICIARIOS'")) return [{ existe: 1 }];
    queries.push(sql);
    return [];
  } } };
  await viewMigration.up(qi);
  assert.match(queries[0], /DROP VIEW dbo\.beneficiarios_consulta/);
  assert.match(queries[1], /CREATE VIEW dbo\.beneficiarios_consulta AS/);
  assert.match(queries[1], /UNION ALL/);
  assert.match(queries[1], /CAST\(b\.cel_ben AS NVARCHAR\(255\)\) AS cel_ben/);
  assert.match(queries[1], /CAST\(p\.celular AS NVARCHAR\(255\)\) AS cel_ben/);
  assert.match(queries[1], /CAST\(' ' AS NVARCHAR\(255\)\) AS email_ben/);
  assert.match(queries[1], /1 AS status, 2 AS statusFicha/);
  assert.match(queries[1], /CONVERT\(VARCHAR\(10\), b\.fecnac_ben, 23\)/);
  assert.match(queries[1], /CONVERT\(VARCHAR\(10\), p\.fechaNacimiento, 23\)/);
  assert.doesNotMatch(queries[1], /b\.(?:email_ben|email|status|statusFicha)\b/);
  await viewMigration.down(qi);
  assert.match(queries[2], /DROP VIEW dbo\.beneficiarios_consulta/);
});

test('consulta por RUT mantiene lectura de historicos sin campos retirados', async () => {
  historico();
  assert.equal((await repository.findByRut(rut)).rut_ben, rut);
});

test('eliminacion y edicion historicas fallan sin escribir ni auditar exito', async () => {
  historico();
  mock.method(sequelize, 'transaction', async (callback) => callback({}));
  mock.method(usuarios, 'getPermisosDeUsuario', async () => ['BEN_COMPF']);
  const legacyUpdate = mock.method(legacy, 'update', async () => assert.fail('Escritura historica'));
  const newUpdate = mock.method(proempleo, 'update', async () => assert.fail('Escritura inesperada'));
  const log = mock.method(audit, 'registrar', async () => assert.fail('Auditoria de exito inesperada'));
  await assert.rejects(service.eliminar('12345678-5', 1, {}), { statusCode: 403 });
  await assert.rejects(service.completarFicha('12345678-5', ficha, 1, {}), { statusCode: 403 });
  assert.equal(legacyUpdate.mock.callCount(), 0);
  assert.equal(newUpdate.mock.callCount(), 0);
  assert.equal(log.mock.callCount(), 0);
});

test('completar ficha exige BEN_COMPF y no acepta permisos anteriores', async () => {
  const tx = {};
  mock.method(sequelize, 'transaction', async (callback) => callback(tx));
  const permissions = mock.method(usuarios, 'getPermisosDeUsuario', async () => ['BEN_CREAR']);
  const lookup = mock.method(repository, 'findProempleoEditable', async () => ({ rut_ben: rut }));
  const update = mock.method(repository, 'completarFicha', async () => {});
  const log = mock.method(audit, 'registrar', async () => {});
  const detail = mock.method(repository, 'findListadoByRut', async () => ({ rut_ben: rut }));
  await assert.rejects(service.completarFicha('12345678-5', ficha, 1, {}), { statusCode: 403 });
  assert.equal(lookup.mock.callCount(), 0);
  assert.equal(update.mock.callCount(), 0);
  assert.equal(log.mock.callCount(), 0);
  permissions.mock.mockImplementation(async () => ['BEN_COMPF']);
  assert.equal((await service.completarFicha('12345678-5', ficha, 1, {})).rut_ben, rut);
  assert.deepEqual(update.mock.calls[0].arguments, [rut, ficha, '1', tx]);
  assert.equal(log.mock.calls[0].arguments[0].accion, 'BENEFICIARIO_FICHA_COMPLETADA');
  assert.equal(detail.mock.callCount(), 1);
});

test('endpoint completar ficha usa los permisos asignados al perfil', async () => {
  const express = require('express');
  const auth = require('../src/middlewares/auth.middleware');
  let permisos = ['BEN_CREAR', 'REM_CREAR'];
  mock.method(auth, 'requireAuth', (req, _res, next) => {
    req.user = { sub: '1', permisos };
    next();
  });
  const complete = mock.method(service, 'completarFicha', async () => ({ rut_ben: rut }));
  const app = express();
  app.use(express.json());
  app.use('/beneficiarios', require('../src/routes/beneficiario.routes').default);
  app.use((err, _req, res, _next) => res.status(err.statusCode || 500).json({ message: err.message }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  try {
    const url = `http://127.0.0.1:${server.address().port}/beneficiarios/12345678-5/completar-ficha`;
    const send = () => fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ficha) });
    assert.equal((await send()).status, 403);
    assert.equal(complete.mock.callCount(), 0);
    permisos = ['BEN_COMPF'];
    assert.equal((await send()).status, 200);
    assert.equal(complete.mock.callCount(), 1);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('seeder asigna BEN_COMPF a ADMIN, MINISTERIO e INTENDENCIA sin conceder BEN_CREAR a INTENDENCIA', async () => {
  const { RolSicapModel } = require('../src/models/RolSicap.model');
  const { MenuModel } = require('../src/models/Menu.model');
  const { RolMenuModel } = require('../src/models/RolMenu.model');
  const seeder = require('../seeders/202609210001-reemplazo-roles-permisos');
  const menus = new Map();
  mock.method(RolSicapModel, 'upsert', async () => {});
  mock.method(MenuModel, 'findOne', async () => null);
  mock.method(MenuModel, 'create', async (data) => {
    const id = menus.size + 1;
    menus.set(data.cod_men, id);
    return { corr_men: id };
  });
  mock.method(RolMenuModel, 'findOne', async () => null);
  const assigned = mock.method(RolMenuModel, 'create', async (data) => data);
  await seeder.up();
  const links = assigned.mock.calls.map((call) => call.arguments[0]);
  assert.deepEqual(links.filter((link) => link.corr_men === menus.get('BEN_COMPF')).map((link) => link.corr_rol), [100, 101, 102]);
  assert.equal(links.some((link) => link.corr_rol === 102 && link.corr_men === menus.get('BEN_CREAR')), false);
});

test('seeder no duplica permisos ni asignaciones existentes', async () => {
  const { RolSicapModel } = require('../src/models/RolSicap.model');
  const { MenuModel } = require('../src/models/Menu.model');
  const { RolMenuModel } = require('../src/models/RolMenu.model');
  const seeder = require('../seeders/202609210001-reemplazo-roles-permisos');
  mock.method(RolSicapModel, 'upsert', async () => {});
  mock.method(MenuModel, 'findOne', async () => ({ corr_men: 1 }));
  mock.method(RolMenuModel, 'findOne', async () => ({ corr_RolMen: 1 }));
  const createMenu = mock.method(MenuModel, 'create', async () => assert.fail('Menu duplicado'));
  const createLink = mock.method(RolMenuModel, 'create', async () => assert.fail('Asignacion duplicada'));
  await seeder.up();
  assert.equal(createMenu.mock.callCount(), 0);
  assert.equal(createLink.mock.callCount(), 0);
});

test('RUT inexistente falla explicitamente al intentar escribir', async () => {
  mock.method(proempleo, 'findOne', async () => null);
  mock.method(legacy, 'findByPk', async () => null);
  mock.method(sequelize, 'transaction', async (callback) => callback({}));
  mock.method(usuarios, 'getPermisosDeUsuario', async () => ['BEN_COMPF']);
  await assert.rejects(service.eliminar('12345678-5', 1, {}), { statusCode: 404 });
  await assert.rejects(service.completarFicha('12345678-5', ficha, 1, {}), { statusCode: 404 });
});

test('edicion y eliminacion de ProEmpleo escriben exclusivamente en tabla propia', async () => {
  mock.method(proempleo, 'findOne', async () => proempleo.build({ rutBeneficiario: rut, status: 1 }));
  const oldRead = mock.method(legacy, 'findByPk', async () => assert.fail('Fallback historico'));
  const oldUpdate = mock.method(legacy, 'update', async () => assert.fail('Escritura historica'));
  const update = mock.method(proempleo, 'update', async () => [1]);
  await repository.completarFicha(rut, {
    ...ficha, etn_ben: 'Mapuche', nivedu_ben: 'Media completa', bne: true, discapacidad: false,
  }, '99');
  assert.equal(await repository.eliminar(rut, '99'), 1);
  const edited = update.mock.calls[0].arguments[0];
  assert.equal(edited.email, ficha.email_ben);
  assert.equal(edited.etnia, 'Mapuche');
  assert.equal(edited.nivelEducacional, 'Media completa');
  assert.equal(edited.bne, true);
  assert.equal(edited.discapacidad, false);
  assert.equal(edited.statusFicha, 2);
  assert.equal(edited.idRegion, 8);
  assert.equal(edited.usuarioModificacion, '99');
  assert.equal(update.mock.calls[1].arguments[0].status, -1);
  assert.equal(update.mock.calls[1].arguments[0].usuarioEliminacion, '99');
  assert.equal(oldRead.mock.callCount(), 0);
  assert.equal(oldUpdate.mock.callCount(), 0);
});

test('migracion de datos sociales expone booleanos de ProEmpleo y null en historicos', async () => {
  const { up, down } = require('../migrations/202612040001-datos-sociales-beneficiarios');
  const operaciones = [];
  const tx = {};
  const qi = {
    sequelize: {
      transaction: async (fn) => fn(tx),
      query: async (sql, opciones) => {
        assert.equal(opciones.transaction, tx);
        if (sql.includes('OBJECT_ID')) return [{ existe: 1 }];
        operaciones.push(sql);
      },
    },
    addColumn: async (tabla, campo, atributos, opciones) => {
      assert.equal(tabla.tableName, 'beneficiarios_proempleo');
      assert.equal(atributos.type.key, 'BOOLEAN');
      assert.equal(opciones.transaction, tx);
      operaciones.push(campo);
    },
    removeColumn: async (_, campo) => operaciones.push(campo),
  };
  await up(qi);
  assert.deepEqual(operaciones.slice(0, 2), ['bne', 'discapacidad']);
  assert.match(operaciones[2], /CAST\(NULL AS BIT\) AS bne, CAST\(NULL AS BIT\) AS discapacidad/);
  assert.match(operaciones[2], /p\.nivelEducacional.*p\.bne, p\.discapacidad/);
  await down(qi);
  assert.doesNotMatch(operaciones[3], / AS bne/);
  assert.deepEqual(operaciones.slice(4), ['discapacidad', 'bne']);
});

test('ProEmpleo eliminado no permite editar ni usa fallback historico', async () => {
  mock.method(proempleo, 'findOne', async () => proempleo.build({ rutBeneficiario: rut, status: -1 }));
  const oldRead = mock.method(legacy, 'findByPk', async () => assert.fail('Fallback historico'));
  const update = mock.method(proempleo, 'update', async () => [0]);
  await assert.rejects(repository.findProempleoEditable(rut, {}), { statusCode: 409 });
  assert.equal(update.mock.callCount(), 0);
  assert.equal(await repository.eliminar(rut, '1'), 0);
  assert.equal(oldRead.mock.callCount(), 0);
});

test('edicion concurrente sin filas afectadas no reporta exito', async () => {
  mock.method(proempleo, 'findOne', async () => proempleo.build({ rutBeneficiario: rut, status: 1 }));
  mock.method(proempleo, 'update', async () => [0]);
  await assert.rejects(repository.completarFicha(rut, ficha, '1'), { statusCode: 409 });
});

test('alta completa se mantiene exclusivamente en ProEmpleo', async () => {
  const oldCreate = mock.method(legacy, 'create', async () => assert.fail('Alta historica'));
  const create = mock.method(proempleo, 'create', async (data) => data);
  await repository.createCompleto({
    rut_ben: rut, dig_ben: '5', nombres: 'Ana', apellidoPaterno: 'Perez',
    apellidoMaterno: 'Soto', fechaNacimiento: '1990-01-01', ...ficha,
  }, '99');
  const data = create.mock.calls[0].arguments[0];
  assert.equal(data.rutBeneficiario, rut);
  assert.equal(data.status, 1);
  assert.equal(data.statusFicha, 2);
  assert.equal(oldCreate.mock.callCount(), 0);
});

test('migracion propia conserva los campos de estado y contacto', async () => {
  let fields;
  await createMigration.up({ createTable: async (table, columns) => {
    assert.equal(table.tableName, 'beneficiarios_proempleo');
    fields = columns;
  } });
  assert.ok(fields.email);
  assert.equal(fields.status.defaultValue, 1);
  assert.equal(fields.statusFicha.defaultValue, 2);
});

test('alta de reemplazo escribe exclusivamente en beneficiarios_proempleo', async () => {
  const oldCreate = mock.method(legacy, 'create', async () => assert.fail('Alta legacy'));
  const create = mock.method(proempleo, 'create', async (data) => data);
  await repository.createProempleo({
    rut_ben: rut,
    dig_ben: '5',
    nom_ben: 'Ana',
    pat_ben: 'Perez',
    mat_ben: 'Soto',
    dir_ben: 'Direccion',
    reg_ben: 8,
    fecnac_ben: '01-01-1990',
    sex_ben: '2',
    etn_ben: null,
    nivedu_ben: null,
    usu_cre: '99',
    fec_cre: new Date(),
    statusFicha: 1,
    status: 1,
  });
  const data = create.mock.calls[0].arguments[0];
  assert.equal(data.rutBeneficiario, rut);
  assert.equal(data.status, 1);
  assert.equal(data.statusFicha, 1);
  assert.equal(data.usuarioCreacion, '99');
  assert.equal(oldCreate.mock.callCount(), 0);
});

test('modelo legacy bloquea cualquier escritura antes de consultar SQL Server', async () => {
  const query = mock.method(sequelize, 'query', async () => assert.fail('Escritura legacy'));
  await assert.rejects(legacy.create({ rut_ben: rut }), /solo lectura/);
  await assert.rejects(legacy.update({ nom_ben: 'Cambio' }, { where: { rut_ben: rut } }), /solo lectura/);
  await assert.rejects(legacy.destroy({ where: { rut_ben: rut } }), /solo lectura/);
  assert.equal(query.mock.callCount(), 0);
});
