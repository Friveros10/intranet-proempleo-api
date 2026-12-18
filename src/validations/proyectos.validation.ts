import { z } from "zod";

const id = z.coerce.number().int().positive().max(2147483647);
const monto = z
  .string()
  .trim()
  .regex(
    /^\d{1,18}$/,
    "El monto debe ser un entero no negativo de hasta 18 dígitos",
  );
export const asignarDecretoProyectoSchema = z.object({
  params: z.object({ folio: id }),
  body: z
    .object({
      decretos: z
        .array(
          z
            .string()
            .trim()
            .min(1)
            .max(8)
            .transform((v) => v.toUpperCase())
            .refine((v) => !v.includes("P"), "No se permiten folios con P"),
        )
        .min(1)
        .max(100)
        .refine(
          (valores) => new Set(valores).size === valores.length,
          "Hay decretos repetidos",
        ),
    })
    .strict(),
});
const fecha = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha debe tener formato YYYY-MM-DD")
  .refine((valor) => {
    const [anio, mes, dia] = valor.split("-").map(Number);
    const date = new Date(Date.UTC(anio, mes - 1, dia));
    return (
      date.getUTCFullYear() === anio &&
      date.getUTCMonth() === mes - 1 &&
      date.getUTCDate() === dia
    );
  }, "La fecha no es válida");

const folioDecreto = z
  .string()
  .trim()
  .min(1)
  .max(8)
  .transform((valor) => valor.toUpperCase());
export const buscarPostergacionesSchema = z.object({ folio: folioDecreto });
export const listarPostergacionesSchema = z.object({
  folio: folioDecreto.optional(),
  page: z.coerce.number().int().positive().max(2147483647).default(1),
});
export const idPostergacionSchema = z.object({ id });
export const guardarPostergacionSchema = z
  .object({
    folio: folioDecreto,
    mes: z.number().int().min(1).max(12),
    anio: z.number().int().min(1900).max(3000),
    fecha,
    observacion: z.string().trim().min(1).max(250),
  })
  .strict();

export const JORNADAS_PROYECTO = ["Completa", "Media", "Tres Cuartos"] as const;

export const listarProyectosSchema = z.object({
  query: z.object({
    folio: id.optional(),
    banco: id.optional(),
    anio: z.coerce.number().int().min(1900).max(3000).optional(),
    intermediario: id.optional(),
    ejecutor: id.optional(),
    region: id.optional(),
    comuna: id.optional(),
    page: z.coerce.number().int().positive().default(1),
  }),
});

export const obtenerProyectoSchema = z.object({
  params: z.object({ folio: id }),
  query: z
    .object({ origen: z.enum(["legacy", "proempleo"]).default("legacy") })
    .default({}),
});

export const eliminarProyectoSchema = z.object({
  params: z.object({ folio: id }),
});

export const cambiarEstadoProyectoSchema = z.object({
  params: z.object({ folio: id }),
  body: z
    .object({ accion: z.enum(["revisar", "aprobar", "autorizar"]) })
    .strict(),
});

export const listarBeneficiariosProyectoSchema = z.object({
  params: z.object({ folio: id }),
  query: z
    .object({
      origen: z.enum(["legacy", "proempleo"]).default("legacy"),
      anio: z.coerce.number().int().min(1900).max(3000).optional(),
      mes: z.coerce.number().int().min(1).max(12).optional(),
      rut: z
        .string()
        .trim()
        .max(20)
        .regex(/^[0-9.kK\-\s]*$/, "El RUT no es válido")
        .optional(),
      page: z.coerce.number().int().positive().default(1),
    })
    .default({}),
});

export const DIAS_HORARIO = ["LUN", "MAR", "MIE", "JUE", "VIE"] as const;
const hora = z
  .string()
  .regex(
    /^(?:[01]\d|2[0-3]):[0-5]\d$/,
    "Ingresa una hora válida en formato HH:mm",
  );
export const horarioSemanalSchema = z
  .array(
    z
      .object({
        dia: z.enum(DIAS_HORARIO),
        entrada: hora,
        salida: hora,
        colacion: z.object({ entrada: hora, salida: hora }).strict().optional(),
      })
      .strict()
      .refine(
        ({ entrada, salida, colacion }) =>
          !colacion ||
          (entrada < colacion.entrada &&
            colacion.entrada < colacion.salida &&
            colacion.salida < salida),
        {
          path: ["colacion"],
          message: "La colación debe empezar y terminar dentro de la jornada",
        },
      ),
  )
  .min(1, "Ingresa el horario de al menos un día")
  .max(DIAS_HORARIO.length)
  .refine(
    (horario) => new Set(horario.map(({ dia }) => dia)).size === horario.length,
    "Cada día puede tener un solo horario",
  );
export type HorarioSemanal = z.infer<typeof horarioSemanalSchema>;

export const agregarBeneficiarioProyectoSchema = z.object({
  params: z.object({ folio: id }),
  body: z
    .object({
      rut: z.string().trim().min(3).max(20),
      anio: z.number().int().min(1900).max(3000),
      mes: z.number().int().min(1).max(12),
      dir_benpro: z
        .string()
        .trim()
        .min(1, "La dirección de trabajo es obligatoria")
        .max(250),
      funcion_benpro: z.string().trim().max(250).optional(),
      lugar_benpro: z.string().trim().max(250).optional(),
      horario_benproJson: horarioSemanalSchema,
    })
    .strict(),
});

export const buscarBeneficiarioProyectoSchema = z.object({
  params: z.object({ folio: id }),
  query: z.object({
    rut: z.string().trim().min(3).max(20),
    anio: z.coerce.number().int().min(1900).max(3000),
    mes: z.coerce.number().int().min(1).max(12),
  }),
});

export const eliminarBeneficiarioProyectoSchema = z.object({
  params: z.object({ folio: id, rut: id }),
  query: z.object({
    anio: z.coerce.number().int().min(1900).max(3000),
    mes: z.coerce.number().int().min(1).max(12),
  }),
});

export const actualizarHorarioBeneficiarioSchema =
  eliminarBeneficiarioProyectoSchema.extend({
    body: z
      .object({
        dir_benpro: z
          .string()
          .trim()
          .min(1, "La dirección de trabajo es obligatoria")
          .max(250)
          .optional(),
        funcion_benpro: z.string().trim().max(250).optional(),
        lugar_benpro: z.string().trim().max(250).optional(),
        horario_benproJson: horarioSemanalSchema.optional(),
      })
      .strict()
      .refine(
        (data) =>
          data.dir_benpro !== undefined ||
          data.horario_benproJson !== undefined ||
          data.funcion_benpro !== undefined ||
          data.lugar_benpro !== undefined,
        "Ingresa al menos un dato de trabajo",
      ),
  });

const periodoVinculacion = buscarBeneficiarioProyectoSchema.shape.query.omit({
  rut: true,
});
export const previsualizarVinculacionSchema = z.object({
  params: z.object({ folio: id }),
  query: periodoVinculacion,
});
export const vincularBeneficiariosSchema = z.object({
  params: z.object({ folio: id }),
  body: periodoVinculacion
    .extend({
      confirmarSinCambios: z.boolean().default(false),
      beneficiarios: z
        .array(
          z
            .object({
              rut: z.number().int().positive(),
              dir_benpro: z.string().trim().min(1).max(250).optional(),
              funcion_benpro: z.string().trim().max(250).optional(),
              lugar_benpro: z.string().trim().max(250).optional(),
              horario_benproJson: horarioSemanalSchema.optional(),
            })
            .strict(),
        )
        .min(1)
        .refine(
          (filas) =>
            new Set(filas.map((fila) => fila.rut)).size === filas.length,
          "Hay beneficiarios repetidos",
        ),
    })
    .strict(),
});
export type VincularBeneficiariosInput = z.infer<
  typeof vincularBeneficiariosSchema
>["body"];

export const catalogoPorComunaSchema = z.object({
  query: z.object({ comuna: id.optional(), region: id.optional() }),
});

const gastoSchema = z
  .object({
    corr_itemGas: z.number().int().positive().max(2147483647),
    mon_proitemgas: monto,
    compaGas: monto.optional(),
  })
  .strict()
  .transform(({ corr_itemGas, mon_proitemgas }) => ({
    corr_itemGas,
    mon_proitemgas,
  }));

export const guardarProyectoSchema = z.object({
  body: z
    .object({
      fol_pro: z.number().int().positive().max(2147483647),
      banco_pro: z.number().int().positive().max(2147483647).nullable(),
      coberturaAdmin: z.boolean().default(false),
      ano_pro: z.number().int().min(1900).max(3000),
      rutint_pro: z.number().int().positive().max(2147483647),
      ruteje_pro: z.number().int().positive().max(2147483647),
      reg_pro: id,
      ciu_pro: id,
      com_pro: id,
      obj_pro: z.string().trim().min(1, "El objetivo es obligatorio").max(200),
      imp_pro: z.string().trim().max(200).nullable().default(null),
      mon_pro: monto,
      jor_pro: z.enum(JORNADAS_PROYECTO),
      emp_pro: z
        .number()
        .int()
        .min(0, "La cantidad de beneficiarios no puede ser negativa")
        .max(2147483647),
      fecini_pro: fecha,
      fecter_pro: fecha,
      rutres_pro: z.number().int().positive().max(2147483647),
      gastos: z.array(gastoSchema).default([]),
    })
    .strict()
    .refine((body) => body.coberturaAdmin === (body.banco_pro === null), {
      message:
        "Selecciona un proyecto del banco o la opción de gastos de personal y administración",
      path: ["banco_pro"],
    })
    .refine((body) => body.fecter_pro >= body.fecini_pro, {
      message: "La fecha hasta no puede ser anterior a la fecha desde",
      path: ["fecter_pro"],
    })
    .refine(
      (body) =>
        new Set(body.gastos.map((gasto) => gasto.corr_itemGas)).size ===
        body.gastos.length,
      {
        message: "No se puede repetir el mismo detalle de gasto",
        path: ["gastos"],
      },
    ),
});

export type ListarProyectosQuery = z.infer<
  typeof listarProyectosSchema
>["query"];
export type GuardarProyectoInput = z.infer<
  typeof guardarProyectoSchema
>["body"];
export type GastoProyectoInput = z.infer<typeof gastoSchema>;
