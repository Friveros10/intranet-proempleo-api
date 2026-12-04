import { z } from "zod";

export const estadosObservacion = [
  "ACEPTADO",
  "OBJETADO",
  "RECHAZADO",
] as const;
const idSql = z.coerce.number().int().positive().max(2147483647);
const referencia = z.object({
  origen: z.enum(["legacy", "proempleo"]),
  id: idSql,
});
const referenciaObservacion = referencia.extend({ observacionId: idSql });
const observacion = z
  .object({
    estado: z.enum(estadosObservacion),
    observacion: z.string().trim().max(500),
  })
  .strict();
const registro = observacion.extend({
  alcance: z.enum(["gasto", "egreso", "todos"]),
});

export const consultarRevisionSchema = z.object({ params: referencia });
export const guardarObservacionSchema = consultarRevisionSchema.extend({
  body: registro,
});
export const eliminarObservacionSchema = z.object({
  params: referenciaObservacion,
});
export const actualizarObservacionSchema = eliminarObservacionSchema.extend({
  body: observacion,
});

export type OrigenGasto = z.infer<typeof referencia>["origen"];
export type AlcanceRevision = z.infer<typeof registro>["alcance"];
export type DatosObservacion = z.infer<typeof observacion>;
