import { randomInt } from "node:crypto";
import { sequelize } from "../database/sequelize";
import { ESTADOS_PROYECTO as estados } from "../constants/EstadoProyecto";
import { coberturaProyectoService } from "./coberturaProyecto.service";
import { coberturaProyectoRepository } from "../repositories/coberturaProyecto.repository";
import { Transaction } from "sequelize";
import { AppError } from "../utils/AppError";
import { calcularDv, parseRut } from "../utils/rut";
import { bancoProyectosRepository } from "../repositories/bancoProyectos.repository";
import { DetalleDeGastos } from "../constants/DetalleDeGastos";
import { itemGastosRepository } from "../repositories/itemGastos.repository";
import { bloquearGastosProyecto } from "../repositories/montosProyecto.sql";
import { proyectosRepository as repository } from "../repositories/proyectos.repository";
import { postergacionListadoRepository } from "../repositories/postergacionListado.repository";
import { regionRepository } from "../repositories/sicap/region.repository";
import type { OrigenMarco } from "../validations/marco.validation";
import type { GuardarResponsableInput } from "../validations/intermediarios.validation";
import {
  DIAS_HORARIO,
  type GuardarProyectoInput,
  type HorarioSemanal,
  type ListarProyectosQuery,
  type VincularBeneficiariosInput,
} from "../validations/proyectos.validation";

function prepararHorario(horario: HorarioSemanal) {
  const horario_benproJson = [...horario].sort(
    (a, b) => DIAS_HORARIO.indexOf(a.dia) - DIAS_HORARIO.indexOf(b.dia),
  );
  const horario_benpro = horario_benproJson
    .map(({ dia, entrada, salida, colacion }) =>
      colacion
        ? `${dia} ${entrada} - ${colacion.entrada} y ${colacion.salida} - ${salida}`
        : `${dia} ${entrada} - ${salida}`,
    )
    .join("\n");
  return { horario_benpro, horario_benproJson };
}

type PeriodoBeneficiarios = { anio: number; mes: number };

async function validarPlazoBeneficiarios(
  folio: number,
  periodo: PeriodoBeneficiarios,
  transaction?: Transaction,
) {
  const plazo = await postergacionListadoRepository.plazo(
    folio,
    periodo,
    transaction,
  );
  if (!plazo.abierto)
    throw new AppError(
      `El plazo para modificar beneficiarios venció el ${plazo.fechaLimite}`,
      409,
    );
}

function mesAnterior({ anio, mes }: PeriodoBeneficiarios) {
  return mes === 1 ? { anio: anio - 1, mes: 12 } : { anio, mes: mes - 1 };
}

async function proyectoParaAsignar(
  folio: number,
  { anio, mes }: PeriodoBeneficiarios,
  transaction?: Transaction,
) {
  const proyecto = await repository.obtener(folio, "proempleo", transaction);
  if (!proyecto || proyecto.est_pro === "ELIMINADO")
    throw new AppError(
      "Solo se pueden modificar proyectos ProEmpleo activos",
      404,
    );
  const periodo = `${anio}-${String(mes).padStart(2, "0")}`;
  const inicio =
    proyecto.fecini_pro &&
    new Date(proyecto.fecini_pro).toISOString().slice(0, 7);
  const termino =
    proyecto.fecter_pro &&
    new Date(proyecto.fecter_pro).toISOString().slice(0, 7);
  if (!inicio || !termino || periodo < inicio || periodo > termino) {
    throw new AppError("El período no está dentro del plazo del proyecto", 400);
  }
  await validarPlazoBeneficiarios(folio, { anio, mes }, transaction);
  return proyecto;
}

const DIAS_POR_MES = 30.4375;

// Meses aproximados entre dos fechas YYYY-MM-DD (rango inclusivo), con la misma
// lógica que replica el formulario: días del período dividido por el promedio de
// días por mes, redondeado y nunca menor a 1.
export function mesesAproximados(desde: string, hasta: string): number {
  const [iniAnio, iniMes, iniDia] = desde.split("-").map(Number);
  const [terAnio, terMes, terDia] = hasta.split("-").map(Number);
  const inicio = Date.UTC(iniAnio, iniMes - 1, iniDia);
  const fin = Date.UTC(terAnio, terMes - 1, terDia);
  const dias = Math.round((fin - inicio) / 86400000) + 1;
  return Math.max(1, Math.round(dias / DIAS_POR_MES));
}

const NOMBRE_PROYECTO_ADMIN = "GASTOS DE PERSONAL Y DE ADMINISTRACIÓN";

async function nombreBanco(
  id: number,
  transaction: Transaction,
): Promise<string> {
  const banco = await bancoProyectosRepository.obtenerActivo(id, transaction);
  if (!banco) throw new AppError("El banco de proyectos no es válido", 400);
  return banco.nombre_proyecto;
}

function nombreDetalleGasto(id: number): string | null {
  return (
    DetalleDeGastos.find(
      (detalle) => detalle.id === id,
    )?.nombre_detalle.trim() ?? null
  );
}

async function catalogoGastosProyecto(
  proyecto: {
    fol_pro: number;
    corr_mar: number | null;
    gastos: { corr_itemGas: number; nombre: string | null }[];
  },
  montoAsignado: string | null,
  transaction?: Transaction,
) {
  if (montoAsignado === null) {
    return {
      marco: null,
      items: [],
      bloqueo: "Vincula un decreto al proyecto para ingresar el desglose.",
    };
  }
  const marcoRegistrado =
    proyecto.corr_mar && proyecto.corr_mar > 0 ? proyecto.corr_mar : null;
  const decretos = marcoRegistrado
    ? []
    : await repository.marcosDecretosGastos(proyecto.fol_pro, transaction);
  const marcos = decretos.flatMap(({ corr_mar }) =>
    corr_mar === null ? [] : [corr_mar],
  );
  const marco = marcoRegistrado ?? (marcos.length === 1 ? marcos[0] : null);
  if (!marco) {
    return {
      marco,
      items: [],
      bloqueo:
        marcos.length > 1
          ? "El proyecto aún no tiene un marco registrado y sus decretos apuntan a más de uno."
          : "El proyecto todavía no tiene un marco presupuestario definido.",
    };
  }
  const items = (await itemGastosRepository.listar(marco, transaction)).map(
    (item) => ({
      id: item.corr_itemGas,
      nombre_detalle: item.nom_itemGas,
      tipo: item.categoria ?? "",
    }),
  );
  const ids = new Set<number>(items.map((item) => item.id));
  for (const gasto of proyecto.gastos) {
    if (ids.has(gasto.corr_itemGas)) continue;
    const nombre = gasto.nombre ?? nombreDetalleGasto(gasto.corr_itemGas);
    if (nombre) {
      items.push({ id: gasto.corr_itemGas, nombre_detalle: nombre, tipo: "" });
      ids.add(gasto.corr_itemGas);
    }
  }
  return {
    marco,
    items,
    bloqueo: items.length
      ? null
      : "El marco del proyecto no tiene ítems de gasto configurados.",
  };
}

function validarItemsGasto(
  data: GuardarProyectoInput,
  items: readonly { id: number }[],
) {
  const ids = new Set(items.map((item) => item.id));
  if (data.gastos.some((gasto) => !ids.has(gasto.corr_itemGas))) {
    throw new AppError(
      "El desglose contiene ítems fuera del catálogo del proyecto.",
      400,
    );
  }
}

function guardarDesglose(
  data: GuardarProyectoInput,
  transaction: Transaction,
  montoAsignado: string,
) {
  return repository.reemplazarGastos(
    data.fol_pro,
    data.gastos,
    transaction,
    montoAsignado,
  );
}

function rutValidado(rutFormateado: string) {
  const rut = parseRut(rutFormateado);
  if (calcularDv(rut.cuerpo) !== rut.dv) {
    throw new AppError("El dígito verificador del RUT no es válido", 400);
  }
  return rut;
}

async function validarReferencias(data: GuardarProyectoInput) {
  if (
    !(await repository.comunaValida(data.reg_pro, data.ciu_pro, data.com_pro))
  ) {
    throw new AppError(
      "La comuna no pertenece a la provincia y región seleccionadas",
      400,
    );
  }
  const [intermediario, ejecutor, responsable, anios] = await Promise.all([
    repository
      .intermediarios()
      .then((rows) => rows.some((r) => Number(r.rut_int) === data.rutint_pro)),
    repository
      .ejecutores()
      .then((rows) => rows.some((r) => Number(r.rut_eje) === data.ruteje_pro)),
    repository
      .responsables(undefined, data.reg_pro)
      .then((rows) => rows.some((r) => Number(r.rut_res) === data.rutres_pro)),
    repository.aniosProgramas(),
  ]);
  if (!intermediario)
    throw new AppError("El intermediario seleccionado no existe", 400);
  if (!ejecutor) throw new AppError("El ejecutor seleccionado no existe", 400);
  if (!responsable)
    throw new AppError(
      "El responsable seleccionado no pertenece a la región del proyecto",
      400,
    );
  if (!anios.includes(data.ano_pro)) {
    throw new AppError(
      "El año no corresponde a los programas ingresados en el sistema",
      400,
    );
  }
}

export const proyectosService = {
  async cambiarEstado(
    folio: number,
    accion: "revisar" | "aprobar" | "autorizar",
    usuario: string,
    nivelCentral: boolean,
  ) {
    if (accion !== "revisar" && !nivelCentral) {
      throw new AppError("Esta acción está reservada al nivel central.", 403);
    }
    return sequelize.transaction(async (transaction) => {
      const proyecto = await repository.obtener(
        folio,
        "proempleo",
        transaction,
      );
      if (!proyecto || proyecto.est_pro === "ELIMINADO") {
        throw new AppError("Proyecto no encontrado", 404);
      }
      const anterior = proyecto.estado_proyecto;
      if (
        accion === "revisar" &&
        (anterior === estados.revision || anterior === estados.autorizado)
      ) {
        await repository.actualizarEstado(
          folio,
          estados.revisado,
          {},
          transaction,
        );
        return { ...proyecto, estado_proyecto: estados.revisado };
      }
      if (accion === "aprobar" && anterior === estados.revisado) {
        const codigo = codigoProyecto(proyecto.key_imp);
        await repository.actualizarEstado(
          folio,
          estados.aprobado,
          { usuario, codigo },
          transaction,
        );
        return {
          ...proyecto,
          estado_proyecto: estados.aprobado,
          usu_apr: usuario,
          key_imp: codigo,
        };
      }
      if (
        accion === "autorizar" &&
        (anterior === estados.revisado || anterior === estados.aprobado)
      ) {
        await repository.actualizarEstado(
          folio,
          estados.autorizado,
          {},
          transaction,
        );
        return { ...proyecto, estado_proyecto: estados.autorizado };
      }
      throw new AppError(
        "La acción no está disponible para el estado actual del proyecto.",
        409,
      );
    });
  },

  async decretosDisponibles(folio: number, origen: OrigenMarco) {
    const proyecto = await this.obtener(folio, origen);
    const [disponibles, asociados] = await Promise.all([
      repository.decretosDisponibles(proyecto.reg_pro, proyecto.ano_pro!),
      repository.decretos(folio),
    ]);
    return disponibles.filter(
      (d) =>
        !d.fol_dec.toUpperCase().includes("P") &&
        !asociados.some((a) => a.fol_dec === d.fol_dec),
    );
  },
  async asignarDecreto(
    folio: number,
    data: { decretos: string[] },
    usuario: string,
  ) {
    return sequelize.transaction(async (transaction) => {
      const proyecto = await repository.obtener(
        folio,
        "proempleo",
        transaction,
      );
      if (!proyecto || proyecto.est_pro === "ELIMINADO")
        throw new AppError("Proyecto no encontrado", 404);
      const asociados = await repository.decretos(folio, transaction);
      const pendientes: { folio: string; folprov: string }[] = [];
      for (const folioDecreto of data.decretos) {
        if (folioDecreto.toUpperCase().includes("P"))
          throw new AppError("No se permiten folios con P", 400);
        if (
          pendientes.some((d) => d.folio === folioDecreto) ||
          asociados.some((d) => d.fol_dec === folioDecreto)
        ) {
          throw new AppError(
            "El decreto ya está asociado al proyecto o está repetido",
            409,
          );
        }
        const decreto = await repository.decretoParaAsignar(
          folioDecreto,
          transaction,
        );
        if (!decreto) throw new AppError("Decreto no encontrado", 404);
        if (
          decreto.ano_dec !== proyecto.ano_pro ||
          !(await repository.intermediarioEnRegion(
            Number(decreto.rutint_dec),
            proyecto.reg_pro,
            transaction,
          ))
        ) {
          throw new AppError(
            "El decreto debe corresponder al año y región del proyecto",
            400,
          );
        }
        pendientes.push({
          folio: folioDecreto,
          folprov: decreto.folprov_dec ?? "",
        });
      }
      for (const decreto of pendientes) {
        await repository.asignarDecreto(
          folio,
          decreto.folio,
          "0",
          usuario,
          transaction,
          decreto.folprov,
        );
      }
      return { fol_pro: folio, decretos: data.decretos };
    });
  },
  async opcionesFiltros(anio?: number, region?: number) {
    const opciones = await repository.opcionesFiltros(anio);
    if (region !== undefined)
      opciones.regiones = (await regionRepository.findAll()).filter(
        (r) => r.cod_region === region,
      );
    return opciones;
  },

  listar(query: ListarProyectosQuery) {
    return repository.listar(query);
  },

  banco(incluirEliminados = false) {
    return bancoProyectosRepository.listar(incluirEliminados);
  },

  detalleGastos() {
    return DetalleDeGastos;
  },

  anios() {
    return repository.aniosProgramas();
  },

  regiones() {
    return regionRepository.findAll();
  },

  ciudades(region: number) {
    return repository.ciudades(region);
  },

  comunas(filtros: { region?: number; ciudad?: number }) {
    return repository.comunas(filtros);
  },

  intermediarios(comuna?: number, region?: number) {
    return repository.intermediarios(comuna, region);
  },

  ejecutores(comuna?: number, region?: number) {
    return repository.ejecutores(comuna, region);
  },

  responsables(comuna?: number, region?: number) {
    return repository.responsables(comuna, region);
  },

  async crearResponsable(data: GuardarResponsableInput, usuario: string) {
    const rut = rutValidado(data.rut);
    if (
      !(await repository.comunaValida(data.reg_res, data.ciu_res, data.com_res))
    ) {
      throw new AppError(
        "La comuna no pertenece a la provincia y región seleccionadas",
        400,
      );
    }
    return sequelize.transaction(async (transaction) => {
      if (
        await repository.existeResponsable(rut.cuerpo, undefined, transaction)
      ) {
        throw new AppError("Ya existe un responsable con ese RUT", 409);
      }
      await repository.crearResponsable(rut, data, usuario, transaction);
      return { rut_res: rut.cuerpo, dig_res: rut.dv };
    });
  },

  proximoFolio() {
    return repository.proximoFolio();
  },

  async gastos(folio: number, origen: OrigenMarco = "legacy") {
    return (await this.obtener(folio, origen)).gastos;
  },

  async obtener(
    folio: number,
    origen: OrigenMarco = "legacy",
    transaction?: Transaction,
  ) {
    const proyecto = await repository.obtener(folio, origen, transaction);
    if (!proyecto) throw new AppError("Proyecto no encontrado", 404);
    if (origen === "proempleo") {
      const montoAsignado = await repository.montoDecretosActivos(
        folio,
        transaction,
      );
      const detalleGastos = await catalogoGastosProyecto(
        proyecto,
        montoAsignado,
        transaction,
      );
      const nombres = new Map(
        detalleGastos.items.map((item) => [item.id, item.nombre_detalle]),
      );
      proyecto.gastos = proyecto.gastos.map((gasto) => ({
        ...gasto,
        nombre:
          gasto.nombre ??
          nombres.get(gasto.corr_itemGas) ??
          nombreDetalleGasto(gasto.corr_itemGas),
      }));
      return { ...proyecto, mon_pro: montoAsignado ?? "0", detalleGastos };
    }
    return proyecto;
  },

  async resumen(folio: number, origen: OrigenMarco = "legacy") {
    const proyecto = await this.obtener(folio, origen);
    const [periodos, decretos] = await Promise.all([
      repository.periodosBeneficiarios(folio),
      repository.decretos(folio),
    ]);
    return { proyecto, periodos, decretos };
  },

  async beneficiarios(
    folio: number,
    query: {
      origen: OrigenMarco;
      anio?: number;
      mes?: number;
      page: number;
      rut?: string;
    },
  ) {
    await this.obtener(folio, query.origen);
    const periodos = await repository.periodosBeneficiarios(folio);
    const periodo =
      query.anio !== undefined && query.mes !== undefined
        ? { anio: query.anio, mes: query.mes }
        : (periodos[0] ?? null);
    if (!periodo)
      return {
        data: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
        periodo: null,
        plazo: null,
      };
    const [listado, plazo] = await Promise.all([
      repository.beneficiarios(
        folio,
        periodo.anio,
        periodo.mes,
        query.page,
        query.rut,
      ),
      postergacionListadoRepository.plazo(folio, periodo),
    ]);
    return { ...listado, periodo, plazo };
  },

  async buscarBeneficiario(
    folio: number,
    data: { rut: string; anio: number; mes: number },
  ) {
    const rut = rutValidado(data.rut);
    await proyectoParaAsignar(folio, data);
    const beneficiario = await repository.buscarBeneficiario(rut.cuerpo);
    if (!beneficiario) throw new AppError("El beneficiario no existe", 404);
    const asignado = await repository.beneficiarioAsignado(
      rut.cuerpo,
      data.anio,
      data.mes,
    );
    return { ...beneficiario, disponible: !asignado };
  },

  async agregarBeneficiario(
    folio: number,
    data: {
      rut: string;
      anio: number;
      mes: number;
      dir_benpro: string;
      funcion_benpro?: string;
      lugar_benpro?: string;
      horario_benproJson: HorarioSemanal;
    },
    usuario: string,
  ) {
    const rut = rutValidado(data.rut);
    return sequelize.transaction(async (transaction) => {
      const proyecto = await proyectoParaAsignar(folio, data, transaction);
      if (!(await repository.existeBeneficiario(rut.cuerpo, transaction)))
        throw new AppError("El beneficiario no existe", 404);
      if (
        await repository.beneficiarioAsignado(
          rut.cuerpo,
          data.anio,
          data.mes,
          transaction,
        )
      ) {
        throw new AppError(
          "El beneficiario ya está asignado a un proyecto en este período",
          409,
        );
      }
      const horario = prepararHorario(data.horario_benproJson);
      await repository.agregarBeneficiario(
        folio,
        rut.cuerpo,
        { ...data, ...horario, com_ben: proyecto.com_pro },
        usuario,
        transaction,
      );
      return {
        region: proyecto.reg_pro,
        resultado: { fol_pro: folio, rut_ben: rut.cuerpo, ...data, ...horario },
      };
    });
  },

  async previsualizarVinculacion(folio: number, periodo: PeriodoBeneficiarios) {
    await proyectoParaAsignar(folio, periodo);
    const anterior = mesAnterior(periodo);
    const { data } = await repository.beneficiarios(
      folio,
      anterior.anio,
      anterior.mes,
      null,
    );
    return { periodo: anterior, beneficiarios: data };
  },

  async vincularBeneficiarios(
    folio: number,
    data: VincularBeneficiariosInput,
    usuario: string,
  ) {
    return sequelize.transaction(
      { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
      async (transaction) => {
        const proyecto = await proyectoParaAsignar(folio, data, transaction);
        const anterior = mesAnterior(data);
        const { data: originales } = await repository.beneficiarios(
          folio,
          anterior.anio,
          anterior.mes,
          null,
          undefined,
          transaction,
        );
        const porRut = new Map(originales.map((fila) => [fila.rut_ben, fila]));
        let huboCambios = false;
        const filas = data.beneficiarios.map((fila) => {
          const original = porRut.get(fila.rut);
          if (!original)
            throw new AppError(
              `El beneficiario ${fila.rut} ya no está en el mes anterior`,
              409,
            );
          const horario = fila.horario_benproJson
            ? prepararHorario(fila.horario_benproJson)
            : {
                horario_benpro: original.horario_benpro,
                horario_benproJson: original.horario_benproJson,
              };
          const dir_benpro = fila.dir_benpro ?? original.dir_benpro;
          const funcion_benpro = fila.funcion_benpro ?? original.funcion_benpro;
          const lugar_benpro = fila.lugar_benpro ?? original.lugar_benpro;
          huboCambios ||=
            dir_benpro?.trim() !== original.dir_benpro?.trim() ||
            horario.horario_benpro !== original.horario_benpro ||
            funcion_benpro !== original.funcion_benpro || lugar_benpro !== original.lugar_benpro;
          return { rut: fila.rut, dir_benpro, funcion_benpro, lugar_benpro, ...horario };
        });
        if (!huboCambios && !data.confirmarSinCambios) {
          throw new AppError(
            "Confirma la vinculación sin modificar datos de trabajo",
            409,
          );
        }
        for (const fila of filas) {
          if (!(await repository.existeBeneficiario(fila.rut, transaction))) {
            throw new AppError(
              `El beneficiario ${fila.rut} ya no está disponible`,
              409,
            );
          }
          if (
            await repository.beneficiarioAsignado(
              fila.rut,
              data.anio,
              data.mes,
              transaction,
            )
          ) {
            throw new AppError(
              `El beneficiario ${fila.rut} ya está asignado en el mes seleccionado. Quítalo de la lista para continuar.`,
              409,
            );
          }
          await repository.agregarBeneficiario(
            folio,
            fila.rut,
            {
              ...fila,
              anio: data.anio,
              mes: data.mes,
              com_ben: proyecto.com_pro,
            },
            usuario,
            transaction,
          );
        }
        return {
          region: proyecto.reg_pro,
          periodoAnterior: anterior,
          resultado: { total: filas.length },
        };
      },
    );
  },

  async actualizarHorarioBeneficiario(
    folio: number,
    rut: number,
    periodo: { anio: number; mes: number },
    data: { dir_benpro?: string; funcion_benpro?: string; lugar_benpro?: string; horario_benproJson?: HorarioSemanal },
    usuario: string,
  ) {
    return sequelize.transaction(async (transaction) => {
      const proyecto = await repository.obtener(
        folio,
        "proempleo",
        transaction,
      );
      if (!proyecto || proyecto.est_pro === "ELIMINADO")
        throw new AppError(
          "Solo se pueden modificar proyectos ProEmpleo activos",
          404,
        );
      await validarPlazoBeneficiarios(folio, periodo, transaction);
      const datos = {
        dir_benpro: data.dir_benpro,
        funcion_benpro: data.funcion_benpro,
        lugar_benpro: data.lugar_benpro,
        ...(data.horario_benproJson &&
          prepararHorario(data.horario_benproJson)),
      };
      const cambios = await repository.actualizarHorarioBeneficiario(
        folio,
        rut,
        periodo,
        datos,
        usuario,
        transaction,
      );
      if (!cambios.length) {
        throw new AppError("La asignación ProEmpleo no fue encontrada", 404);
      }
      return { region: proyecto.reg_pro, cambios, resultado: datos };
    });
  },

  async eliminarBeneficiario(
    folio: number,
    rut: number,
    periodo: { anio: number; mes: number },
    usuario: string,
  ) {
    return sequelize.transaction(async (transaction) => {
      const proyecto = await repository.obtener(
        folio,
        "proempleo",
        transaction,
      );
      if (!proyecto || proyecto.est_pro === "ELIMINADO")
        throw new AppError(
          "Solo se pueden modificar proyectos ProEmpleo activos",
          404,
        );
      await validarPlazoBeneficiarios(folio, periodo, transaction);
      const eliminado = await repository.eliminarBeneficiario(
        folio,
        rut,
        periodo.anio,
        periodo.mes,
        usuario,
        transaction,
      );
      if (!eliminado)
        throw new AppError("La asignación ProEmpleo no fue encontrada", 404);
      return {
        region: proyecto.reg_pro,
        resultado: { fol_pro: folio, rut_ben: rut, ...periodo },
      };
    });
  },

  async crear(data: GuardarProyectoInput, usuario: string) {
    if (data.gastos.length) {
      throw new AppError(
        "Vincula un decreto al proyecto para ingresar el desglose.",
        409,
      );
    }
    await validarReferencias(data);
    const meses = mesesAproximados(data.fecini_pro, data.fecter_pro);
    return sequelize.transaction(async (transaction) => {
      if (await repository.existeFolio(data.fol_pro, transaction)) {
        throw new AppError("Ya existe un proyecto con ese folio", 409);
      }
      const nombre = data.banco_pro === null
        ? NOMBRE_PROYECTO_ADMIN
        : await nombreBanco(data.banco_pro, transaction);
      const coberturas = await coberturaProyectoService.validar(
        data,
        transaction,
      );
      await repository.crear(
        { ...data, mon_pro: "0" },
        nombre,
        meses,
        usuario,
        transaction,
      );
      await coberturaProyectoRepository.reemplazar(
        data.fol_pro,
        "proempleo",
        coberturas,
        usuario,
        transaction,
      );
      return this.obtener(data.fol_pro, "proempleo", transaction);
    });
  },

  async actualizar(
    folioParam: number,
    data: GuardarProyectoInput,
    usuario: string,
    nivelCentral: boolean,
  ) {
    if (data.fol_pro !== folioParam)
      throw new AppError("El folio no se puede modificar", 400);
    await validarReferencias(data);
    const meses = mesesAproximados(data.fecini_pro, data.fecter_pro);
    return sequelize.transaction(
      { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
      async (transaction) => {
        if (
          data.gastos.length &&
          !(await bloquearGastosProyecto(folioParam, transaction))
        ) {
          throw new AppError(
            "El proyecto está siendo actualizado. Intenta nuevamente.",
            409,
          );
        }
        const actual = await repository.obtener(
          folioParam,
          "proempleo",
          transaction,
        );
        if (!actual || actual.est_pro === "ELIMINADO") {
          throw new AppError("Proyecto no encontrado para modificar", 404);
        }
        if (
          actual.estado_proyecto === estados.aprobado ||
          (actual.estado_proyecto === estados.revisado && !nivelCentral)
        ) {
          throw new AppError(
            "El proyecto requiere autorización del nivel central para modificarlo.",
            403,
          );
        }
        const montoAsignado = await repository.montoDecretosActivos(
          folioParam,
          transaction,
        );
        if (data.gastos.length) {
          const { marco, items, bloqueo } = await catalogoGastosProyecto(
            actual,
            montoAsignado,
            transaction,
          );
          if (bloqueo) throw new AppError(bloqueo, 409);
          validarItemsGasto(data, items);
          if (marco && (!actual.corr_mar || actual.corr_mar < 0)) {
            await repository.vincularMarcoGastos(
              folioParam,
              marco,
              transaction,
            );
          }
        }
        let nombre = NOMBRE_PROYECTO_ADMIN;
        if (data.banco_pro !== null) {
          nombre = actual.banco_pro === data.banco_pro
            ? actual.nom_pro
            : await nombreBanco(data.banco_pro, transaction);
        }
        const coberturas = await coberturaProyectoService.validar(
          data,
          transaction,
        );
        await repository.actualizar(
          folioParam,
          { ...data, mon_pro: montoAsignado ?? "0" },
          nombre,
          meses,
          usuario,
          transaction,
        );
        await coberturaProyectoRepository.reemplazar(
          folioParam,
          "proempleo",
          coberturas,
          usuario,
          transaction,
        );
        if (data.gastos.length && montoAsignado !== null) {
          await guardarDesglose(data, transaction, montoAsignado);
        }
        if (actual.estado_proyecto === estados.autorizado) {
          const codigo = actual.key_imp
            ? codigoProyecto(actual.key_imp)
            : undefined;
          await repository.actualizarEstado(
            folioParam,
            estados.revision,
            { codigo },
            transaction,
          );
        }
        return {
          anterior: actual,
          actualizado: await this.obtener(folioParam, "proempleo", transaction),
        };
      },
    );
  },

  async eliminar(folio: number, usuario: string) {
    return sequelize.transaction(async (transaction) => {
      const actual = await repository.obtener(folio, "proempleo", transaction);
      if (!actual || actual.est_pro === "ELIMINADO") {
        throw new AppError("Proyecto no encontrado para eliminar", 404);
      }
      await repository.eliminar(folio, usuario, transaction);
      return { anterior: actual, resultado: { fol_pro: folio } };
    });
  },
};

function codigoProyecto(anterior: string | null): string {
  const caracteres = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let codigo: string;
  do {
    codigo = Array.from(
      { length: 8 },
      () => caracteres[randomInt(caracteres.length)],
    ).join("");
  } while (
    codigo === anterior ||
    !/[A-Z]/.test(codigo) ||
    !/[0-9]/.test(codigo)
  );
  return codigo;
}
