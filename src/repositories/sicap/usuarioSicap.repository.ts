import { UsuarioSicapModel } from '../../models/UsuarioSicap.model';
import { RolSicapModel } from '../../models/RolSicap.model';
import { RolMenuModel } from '../../models/RolMenu.model';
import { MenuModel } from '../../models/Menu.model';
import { RegionModel } from '../../models/Region.model';
import { CiudadModel } from '../../models/Ciudad.model';
import { ComunaModel } from '../../models/Comuna.model';
import { sequelize } from '../../database/sequelize';

export type AlcanceUsuarios = { corr_rol: number; reg_usu: number };

export const usuarioSicapRepository = {
  async findAll(): Promise<UsuarioSicapModel[]> {
    return UsuarioSicapModel.findAll();
  },

  async listar(page = 1, where?: AlcanceUsuarios) {
    const limit = 20;
    const total = await UsuarioSicapModel.count({ where });
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const pagina = Math.min(page, totalPages);
    const data = await UsuarioSicapModel.findAll({
      where,
      include: [
        { model: RolSicapModel, as: 'rol', attributes: [], required: false },
        { model: RegionModel, as: 'region', attributes: [], required: false },
        { model: CiudadModel, as: 'ciudad', attributes: [], required: false },
        { model: ComunaModel, as: 'comuna', attributes: [], required: false },
      ],
      attributes: [
        'rut_usu', 'dig_usu', 'nom_usu', 'pat_usu', 'mat_usu', 'log_usu',
        'reg_usu', 'ciu_usu', 'com_usu', 'dir_usu', 'ema_usu', 'est_usu', 'corr_rol',
        [sequelize.col('region.Nom_region'), 'nombre_region'],
        [sequelize.col('ciudad.nom_ciu'), 'nombre_ciudad'],
        [sequelize.col('comuna.nom_com'), 'nombre_comuna'],
        [sequelize.col('rol.nom_rol'), 'nombre_rol'],
      ],
      order: [['reg_usu', 'DESC'], ['nom_usu', 'ASC'], ['rut_usu', 'ASC']],
      limit,
      offset: (pagina - 1) * limit,
      raw: true,
    });
    return { data, pagination: { page: pagina, limit, total, totalPages } };
  },

  async existeLogin(log_usu: string): Promise<boolean> {
    const usuario = await UsuarioSicapModel.findOne({ where: { log_usu }, attributes: ['rut_usu'] });
    return !!usuario;
  },

  async findByRut(rut_usu: number): Promise<UsuarioSicapModel | null> {
    return UsuarioSicapModel.findByPk(rut_usu, { include: [{ model: RolSicapModel, as: 'rol' }] });
  },

  async findByLogin(log_usu: string): Promise<UsuarioSicapModel | null> {
    return UsuarioSicapModel.findOne({ where: { log_usu }, include: [{ model: RolSicapModel, as: 'rol' }] });

  },

  async crear(data: {
    rut_usu: number;
    dig_usu: string;
    nom_usu: string;
    pat_usu: string;
    mat_usu: string;
    ema_usu: string;
    reg_usu: number;
    corr_rol: number;
    log_usu: string;
    cla_usu: string;
    usu_cre: string;
  }): Promise<UsuarioSicapModel> {
    return UsuarioSicapModel.create({
      ...data,
      est_usu: 'ACTIVO',
      fec_cre: sequelize.fn('GETDATE') as unknown as Date,
    });
  },

  async actualizarDatosPersonales(
    rut_usu: number,
    data: { dir_usu: string | null; ciu_usu: number | null; com_usu: number | null },
    correo?: { nuevo: string; anterior: string | null },
  ): Promise<boolean> {
    const { dir_usu, ciu_usu, com_usu } = data;
    const [total] = await UsuarioSicapModel.update(
      { dir_usu, ciu_usu, com_usu, ...(correo && { ema_usu: correo.nuevo }), fec_mod: sequelize.fn('GETDATE') as unknown as Date },
      { where: { rut_usu, ...(correo && { ema_usu: correo.anterior }) } },
    );
    return total > 0;
  },

  async cambiarClave(rut_usu: number, cla_usu: string, claveAnterior?: string, alcance?: AlcanceUsuarios): Promise<boolean> {
    const [total] = await UsuarioSicapModel.update(
      { cla_usu, fec_mod: sequelize.fn('GETDATE') as unknown as Date },
      { where: { rut_usu, ...alcance, ...(claveAnterior !== undefined && { cla_usu: claveAnterior, est_usu: 'ACTIVO' }) } },
    );
    return total > 0;
  },

  async desactivar(rut_usu: number, alcance?: AlcanceUsuarios): Promise<boolean> {
    const [total] = await UsuarioSicapModel.update(
      { est_usu: 'INACTIVO', fec_mod: sequelize.fn('GETDATE') as unknown as Date },
      { where: { rut_usu, ...alcance, est_usu: 'ACTIVO' } },
    );
    return total > 0;
  },

  async estaActivo(rut_usu: number): Promise<boolean> {
    const usuario = await UsuarioSicapModel.findByPk(rut_usu, { attributes: ['est_usu'] });
    return usuario?.est_usu === 'ACTIVO';
  },

  /** Permisos del usuario derivados de los menús habilitados para su rol (rol_menu + menus) */
  async getPermisosDeUsuario(rut_usu: number): Promise<string[]> {
    const usuario = await this.findByRut(rut_usu);
    if (usuario?.est_usu !== 'ACTIVO' || usuario.rol?.est_rol !== 'ACTIVO' || usuario.corr_rol == null) return [];
    return this.getPermisosDePerfil(usuario.corr_rol);
  },

  async getPermisosDePerfil(corr_rol: number): Promise<string[]> {
    const rolMenus = await RolMenuModel.findAll({
      where: { corr_rol, acc_RolMen: 'SI' },
      include: [{ model: MenuModel, as: 'menu' }],
    });

    const codigos = rolMenus
      .map((rm) => (rm as RolMenuModel & { menu?: MenuModel }).menu?.cod_men)
      .filter((cod): cod is string => Boolean(cod));

    return Array.from(new Set(codigos));
  },
};
