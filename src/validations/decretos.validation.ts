import { z } from 'zod';

export const proyectosDecretoSchema = z.object({
  params: z.object({ folio: z.string().trim().min(1).max(8) }),
  query: z.object({ origen: z.enum(['legacy', 'proempleo']).default('legacy'), page: z.coerce.number().int().positive().default(1), buscar: z.string().trim().max(100).default('') }),
});
export const asociarProyectoDecretoSchema = z.object({
  body: z.object({ fol_pro: z.number().int().positive().max(2147483647), origen: z.enum(['legacy', 'proempleo']), mon_decpro: z.string().trim().regex(/^\d{1,18}$/, 'Ingrese un monto entero válido').refine((v) => /^\d+$/.test(v) && BigInt(v) > 0n, 'El monto debe ser mayor a cero') }).strict(),
});
export const buscarProyectoDecretoSchema = z.object({
  params: z.object({ folio: z.string().trim().min(1).max(8) }),
  query: z.object({ origen: z.enum(['legacy', 'proempleo']).default('legacy'), fol_pro: z.coerce.number().int().positive().max(2147483647) }),
});
export const desvincularProyectoDecretoSchema = z.object({
  params: z.object({ folio: z.string().trim().min(1).max(8), proyecto: z.coerce.number().int().positive().max(2147483647) }),
  query: z.object({ origen: z.enum(['legacy', 'proempleo']).default('legacy'), origenProyecto: z.enum(['legacy', 'proempleo']) }),
});

export const listarDecretosSchema = z.object({
  query: z.object({
    anio: z.coerce.number().int().min(1900).max(9998).optional(),
    folio: z.string().trim().max(150).optional(),
    estado: z.string().min(1).max(50).optional(),
    reg_dec: z.coerce.number().int().positive().max(2147483647).optional(),
    page: z.coerce.number().int().positive().default(1),
  }),
});

export const obtenerDecretoSchema = z.object({
  params: z.object({ folio: z.string().trim().min(1).max(150) }),
  query: z.object({ origen: z.enum(['legacy', 'proempleo']).default('legacy') }).default({}),
});

export type ListarDecretosQuery = z.infer<typeof listarDecretosSchema>['query'];

export const programasIntermediario = [
  'Intendencia_InvC', 'Ejecutores_PSS', 'Ejecutores_PSS_CHS', 'Intendencia_Gore',
  'Artesanos_MEAT', 'Ejecutores_PROFES',
] as const;
export const coberturasDecreto = ['Regular', 'Administracion', 'Fueros'] as const;
const monto = z.string().regex(/^\d{1,18}$/, 'El monto debe ser un entero no negativo de hasta 18 dígitos');
const id = z.number().int().positive().max(2147483647);
const anioPresupuesto = z.coerce.number().int().min(1900).max(9998);
export const programasDecretoSchema = z.object({ query: z.object({ anio: anioPresupuesto }) });
export const glosasDecretoSchema = z.object({
  params: z.object({ id: z.coerce.number().int().positive().max(2147483647) }),
  query: z.object({ anio: anioPresupuesto }),
});
export const guardarDecretoSchema = z.object({
  body: z.object({
    fol_dec: z.string().regex(/^A\d{2}[DRESP]\d{1,4}$/, 'Número de decreto inválido'),
    folprov_dec: z.string().nullable(),
    ano_dec: z.number().int().min(1900).max(9998),
    fec_dec: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
      const date = new Date(`${value}T00:00:00Z`);
      return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value &&
        value >= '1900-01-01' && value <= '9998-12-31';
    }, 'Fecha inválida'),
    obs_dec: z.string().trim().max(250).nullable(),
    mon_dec: monto.optional(),
    cob_dec: z.enum(coberturasDecreto),
    rutint_dec: id,
    reg_dec: id,
    programaInt: z.enum(programasIntermediario),
    detalles: z.array(z.object({
      corr_mar: id, corr_detmar: z.number().int().nonnegative().max(2147483647), mon_decdet: monto,
      sublinea: z.enum(['DPR', 'GORE', 'GORE-CONV']),
    }).strict()).min(1).max(100),
  }).strict().superRefine((data, ctx) => {
    if ((data.fol_dec[3] === 'P' ? data.fol_dec : null) !== data.folprov_dec) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['folprov_dec'], message: 'El número de decreto provisorio debe coincidir con el número de tipo P' });
    }
  }).transform((data, ctx) => {
    const total = data.detalles.reduce((sum, detalle) => sum + BigInt(detalle.mon_decdet), 0n).toString();
    if (total.length > 18) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['mon_dec'], message: 'La suma de las glosas supera el máximo de 18 dígitos.' });
      return z.NEVER;
    }
    return { ...data, mon_dec: total };
  }),
});
export type GuardarDecretoInput = z.infer<typeof guardarDecretoSchema>['body'];
