const { test, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');

process.env.DOTENV_CONFIG_PATH = '__decretos_test_no_env__';
process.env.DB_HOST = '127.0.0.1';
process.env.DB_USER = 'decretos-test';
process.env.DB_PASSWORD = 'unused-test-value';
process.env.DB_NAME = 'decretos-test';

const { DecretosModel: Decreto } = require('../src/models/Decretos.model');
const { DecretosDetalleModel: Detalle } = require('../src/models/DecretosDetalle.model');
const { MarcoModel } = require('../src/models/Marco.model');
const { MarcoDetalleModel } = require('../src/models/MarcoDetalle.model');
const { decretosRepository: repo } = require('../src/repositories/decretos.repository');
const { decretosService: service } = require('../src/services/decretos.service');
const { listarDecretosSchema: listarSchema, obtenerDecretoSchema: obtenerSchema } = require('../src/validations/decretos.validation');

afterEach(() => mock.restoreAll());

test('intermediarios requieren una cuenta existente y consultan el catálogo completo', async () => {
  const { usuarioSicapRepository: usuarios } = require('../src/repositories/sicap/usuarioSicap.repository');
  const usuario = mock.method(usuarios, 'findByRut', async () => ({ reg_usu: 8 }));
  const catalogo = mock.method(repo, 'intermediarios', async () => [{ rut_int: 123, reg_int: 10 }]);
  assert.deepEqual(await service.intermediarios(123), [{ rut_int: 123, reg_int: 10 }]);
  assert.equal(usuario.mock.calls[0].arguments[0], 123);
  usuario.mock.mockImplementation(async () => null);
  await assert.rejects(service.intermediarios(123), { statusCode: 401 });
  assert.equal(catalogo.mock.callCount(), 1);
});

test('modelos usan DECRETOS y DECDET con campos exactos, sin columnas de Hacienda ni id ficticio', () => {
  assert.deepEqual(Object.keys(Decreto.getAttributes()).sort(), [
    'fol_dec', 'folprov_dec', 'ano_dec', 'reg_dec', 'fec_dec', 'obs_dec', 'mon_dec', 'cob_dec',
    'usu_cre', 'fec_cre', 'usu_mod', 'fec_mod', 'usu_eli', 'fec_eli', 'est_dec', 'rutint_dec', 'programaInt',
  ].sort());
  assert.deepEqual(Object.keys(Detalle.getAttributes()).sort(), [
    'fol_dec', 'corr_mar', 'corr_detmar', 'mon_decdet', 'sublinea',
  ].sort());
  assert.equal(Decreto.getTableName().tableName, 'DECRETOS');
  assert.equal(Detalle.getTableName().tableName, 'DECDET');
  assert.equal(Decreto.primaryKeyAttribute, 'fol_dec');
  assert.deepEqual(Detalle.primaryKeyAttributes, []);
  assert.equal(Decreto.options.timestamps, false);
  assert.equal(Detalle.options.timestamps, false);
});

test('asociaciones consultan por fol_dec sin agregar columnas ni constraints', () => {
  require('../src/database/sicapAssociations').registrarAsociaciones();
  assert.equal(Decreto.associations.detalles.foreignKey, 'fol_dec');
  assert.equal(Detalle.associations.decreto.targetKey, 'fol_dec');
  assert.equal(Decreto.associations.detalles.options.constraints, false);
  assert.equal(Detalle.getAttributes().id, undefined);
});

test('listado conserva los filtros y pagina por decreto aunque un folio tenga varios detalles', async () => {
  const meta = { total: 42, totalPages: 3, pagina: 3 };
  const decreto = { fol_dec: 'A26D0001', origen: 'legacy', rutint_dec: '12345678', dvIntermediario: '5', reg_dec: 8, nombreRegion: 'Biobío' };
  const detalles = [
    { nombreMarco: 'Inversión en la comunidad', nombreGlosa: null, montoDetalle: '15885291286' },
    { nombreMarco: 'Inversión en la comunidad', nombreGlosa: 'Gastos de administración', montoDetalle: '0' },
  ];
  const sinDetalle = { fol_dec: 'A26D0002', origen: 'proempleo' };
  const query = mock.method(Decreto.sequelize, 'query', async () => [
    ...detalles.map((detalle) => ({ ...meta, ...decreto, fila: 41, origenDetalle: 'legacy', ...detalle })),
    { ...meta, ...sinDetalle, fila: 42, origenDetalle: null, nombreMarco: null, nombreGlosa: null, montoDetalle: null },
  ]);
  const resultado = await repo.listar({ anio: 2026, folio: 'A%_[26]', estado: 'ACTIVO', reg_dec: 8, page: 99 });
  assert.deepEqual(resultado.pagination, { page: 3, limit: 20, total: 42, totalPages: 3 });
  assert.deepEqual(resultado.data, [{ ...decreto, detalles }, { ...sinDetalle, detalles: [] }]);
  const [sql, { replacements }] = query.mock.calls[0].arguments;
  assert.match(sql, /WHERE ano_dec = :anio AND fol_dec LIKE :folio AND est_dec = :estado AND reg_dec = :reg_dec/);
  assert.match(sql, /i\.dvIntermediario/);
  assert.match(sql, /FROM dbo\.DECDET\s+UNION ALL SELECT [^\n]+FROM dbo\.decretosDetalle_proempleo/);
  assert.match(sql, /dt\.fol_dec = d\.fol_dec AND dt\.origen = d\.origen/);
  assert.match(sql, /fuente = d\.origen/);
  assert.match(sql, /CONVERT\(VARCHAR\(50\), rut_int\) = LTRIM\(RTRIM\(CONVERT\(VARCHAR\(50\), d\.rutint_dec\)\)\)/);
  assert.doesNotMatch(sql, /\bTRY_(CONVERT|CAST)\b/i);
  assert.deepEqual(replacements, { anio: 2026, estado: 'ACTIVO', reg_dec: 8, folio: '%A[%][_][[]26[]]%', pagina: 99, limite: 20 });
});

test('listado sin filtros y sin resultados mantiene pagina 1', async () => {
  const query = mock.method(Decreto.sequelize, 'query', async () => [{ total: 0, totalPages: 1, pagina: 1, fila: null }]);
  assert.deepEqual(await repo.listar({ page: 8 }), {
    data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  });
  assert.doesNotMatch(query.mock.calls[0].arguments[0], /est_dec = :estado/);
});

test('catálogo devuelve estados de ambas tablas', async () => {
  const query = mock.method(Decreto.sequelize, 'query', async () => [{ estado: 'ACTIVO' }, { estado: 'INACTIVO' }]);
  assert.deepEqual(await repo.estados(), ['ACTIVO', 'INACTIVO']);
  assert.match(query.mock.calls[0].arguments[0], /FROM dbo\.DECRETOS[\s\S]+UNION[\s\S]+FROM dbo\.decretos_proempleo/);
});

test('catálogo agrupa años de ambas tablas sin depender de la fecha', async () => {
  const query = mock.method(Decreto.sequelize, 'query', async () => [{ ano_dec: 2026 }, { ano_dec: 2025 }]);
  assert.deepEqual(await repo.anios(), [2026, 2025]);
  assert.match(query.mock.calls[0].arguments[0], /FROM dbo\.DECRETOS[\s\S]+UNION[\s\S]+FROM dbo\.decretos_proempleo/);
});

test('programas usa el año solicitado y devuelve el catálogo activo completo', async () => {
  const anio = 2026;
  const data = Array.from({ length: 25 }, (_, index) => ({ corr_mar: index + 1, ano_mar: anio }));
  const query = mock.method(Decreto.sequelize, 'query', async () => data);
  assert.deepEqual(await service.programas(anio), { anio, data });
  const [sql, options] = query.mock.calls[0].arguments;
  assert.match(sql, /ano_mar = :anio AND est_mar = 'ACTIVO'/);
  assert.doesNotMatch(sql, /\bOFFSET\b/);
  assert.deepEqual(options.replacements, { anio });
});

test('detalle conserva sublíneas, referencias históricas y montos exactos', async () => {
  const folio = 'A26D0001';
  const monto = '9007199254740993.25';
  const query = mock.method(Decreto.sequelize, 'query', async (sql) => sql.includes('FROM dbo.[DECRETOS]')
    ? [{ fol_dec: folio, mon_dec: monto }]
    : [
        { corr_mar: 12, corr_detmar: 1, mon_decdet: monto, sublinea: 'DPR', programa_anio: 2020, glosa_nombre: 'EJECUCION' },
        { corr_mar: 12, corr_detmar: 1, mon_decdet: '10.25', sublinea: 'GORE-CONV', programa_anio: 2020, glosa_nombre: 'EJECUCION' },
        { corr_mar: 13, corr_detmar: 2, mon_decdet: null, sublinea: 'Regular', programa_anio: null, glosa_nombre: null },
      ]);
  const ficha = await service.obtener(folio);
  assert.equal(ficha.mon_dec, monto);
  assert.equal(ficha.detalles[0].mon_decdet, monto);
  assert.equal(ficha.detalles[0].programa.ano_mar, 2020);
  assert.equal(ficha.detalles[0].glosa.nom_detmar, 'EJECUCION');
  assert.equal(ficha.detalles[1].sublinea, 'GORE-CONV');
  assert.equal(ficha.detalles[2].programa, null);
  assert.equal(ficha.detalles[2].glosa, null);
  const [sql, options] = query.mock.calls[1].arguments;
  assert.match(sql, /g\.corr_mar = d\.corr_mar AND g\.corr_detmar = d\.corr_detmar/);
  assert.deepEqual(options.replacements, { folio });
});

test('ficha ausente responde 404 y ficha sin distribuciones no consulta referencias', async () => {
  const obtener = mock.method(repo, 'obtener', async () => null);
  const detalles = mock.method(repo, 'detalles', async () => []);
  await assert.rejects(service.obtener('NO-EXISTE'), (err) => err.statusCode === 404);
  assert.equal(detalles.mock.calls.length, 0);
  obtener.mock.mockImplementation(async () => Decreto.build({ fol_dec: 'A26D0001' }));
  const marcos = mock.method(MarcoModel, 'findAll', async () => { throw new Error('No consultar catalogo vacio'); });
  const glosas = mock.method(MarcoDetalleModel, 'findAll', async () => { throw new Error('No consultar catalogo vacio'); });
  assert.deepEqual((await service.obtener('A26D0001')).detalles, []);
  assert.equal(marcos.mock.calls.length, 0);
  assert.equal(glosas.mock.calls.length, 0);
});

test('validacion admite filtros numericos desde URL y rechaza filtros invalidos', () => {
  assert.deepEqual(listarSchema.parse({ query: { anio: '2026', folio: ' A26D ', page: '2' } }).query,
    { anio: 2026, folio: 'A26D', page: 2 });
  assert.equal(listarSchema.parse({ query: {} }).query.page, 1);
  for (const query of [{ anio: 'abc' }, { anio: 0 }, { anio: 9999 }, { page: 0 }, { page: 1.5 }, { folio: 'x'.repeat(151) }]) {
    assert.equal(listarSchema.safeParse({ query }).success, false);
  }
  for (const folio of ['', '  ', 'x'.repeat(151)]) {
    assert.equal(obtenerSchema.safeParse({ params: { folio } }).success, false);
  }
});

test('API permite solo consulta a perfiles con DEC_VER y expone errores', async () => {
  const express = require('express');
  const auth = require('../src/middlewares/auth.middleware');
  mock.method(auth, 'requireAuth', (req, _res, next) => {
    const role = req.headers['x-test-role'];
    if (!role) return next(Object.assign(new Error('No autenticado'), { statusCode: 401 }));
    const permisos = ['ADMIN', 'MINISTERIO'].includes(req.headers['x-test-role']) ? ["DEC_VER"] : [];
    req.user = { sub: '1', permisos };
    next();
  });
  mock.method(service, 'listar', async () => ({ data: [], pagination: { page: 1, totalPages: 1 } }));
  mock.method(service, 'anios', async () => [2026]);
  mock.method(service, 'programas', async () => ({ anio: 2026, data: [] }));
  const intermediarios = mock.method(service, 'intermediarios', async () => []);
  mock.method(service, 'obtener', async (folio) => ({ fol_dec: folio, detalles: [] }));
  const app = express();
  app.use('/decretos', require('../src/routes/decretos.routes').default);
  app.use((err, _req, res, _next) => res.status(err.statusCode ?? 400).json({ message: err.message }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/decretos`;
  try {
    assert.equal((await fetch(url)).status, 401);
    for (const path of ['', '/anios', '/programas?anio=2026', '/intermediarios', '/A26D0001']) {
      assert.equal((await fetch(url + path, { headers: { 'x-test-role': 'INTENDENCIA' } })).status, 403);
    }
    for (const role of ['ADMIN', 'MINISTERIO']) {
      const headers = { 'x-test-role': role };
      for (const path of ['', '/anios', '/programas?anio=2026', '/intermediarios?region=99', '/A26D0001']) {
        assert.equal((await fetch(url + path, { headers })).status, 200);
      }
      assert.deepEqual(intermediarios.mock.calls.at(-1).arguments, [1]);
      assert.equal((await (await fetch(url + '/A26%20D%2B1', { headers })).json()).fol_dec, 'A26 D+1');
      assert.equal((await fetch(url + '?anio=abc', { headers })).status, 400);
      for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
        for (const path of ['', '/A26D0001']) {
          assert.equal((await fetch(url + path, { method, headers })).status, method === 'POST' && path === '' ? 403 : 404);
        }
      }
    }
    service.programas.mock.mockImplementation(async () => { throw Object.assign(new Error('Catalogo no disponible'), { statusCode: 503 }); });
    assert.equal((await fetch(url + '/programas?anio=2026', { headers: { 'x-test-role': 'ADMIN' } })).status, 503);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
