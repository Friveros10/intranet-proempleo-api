export const ESTADOS_PROYECTO = {
  revision: "En revisión",
  revisado: "Revisado",
  aprobado: "Aprobado",
  autorizado: "Modificación autorizada",
} as const;

export type EstadoProyecto = typeof ESTADOS_PROYECTO[keyof typeof ESTADOS_PROYECTO];
