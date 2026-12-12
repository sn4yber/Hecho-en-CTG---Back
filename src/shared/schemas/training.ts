import { z } from "zod";

export const trainingModuleCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[A-Za-z0-9_-]+$/, "Solo letras, números, guion y guion bajo"),
  position: z.coerce.number().int().min(1).max(100),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).optional(),
  pointsReward: z.coerce.number().int().min(0).max(100_000).default(0),
  active: z.boolean().default(true),
});

export const trainingModuleUpdateSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2)
      .max(50)
      .regex(/^[A-Za-z0-9_-]+$/, "Solo letras, números, guion y guion bajo")
      .optional(),
    position: z.coerce.number().int().min(1).max(100).optional(),
    title: z.string().trim().min(2).max(200).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    pointsReward: z.coerce.number().int().min(0).max(100_000).optional(),
    active: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.code !== undefined ||
      data.position !== undefined ||
      data.title !== undefined ||
      data.description !== undefined ||
      data.pointsReward !== undefined ||
      data.active !== undefined,
    { message: "Envía al menos un campo para actualizar" },
  );

export const trainingProgressSchema = z.object({
  status: z.enum(["NOT_STARTED", "IN_PROGRESS", "DONE"]),
  evidenceNote: z.string().trim().max(1000).optional(),
});

export type TrainingModuleCreateInput = z.infer<
  typeof trainingModuleCreateSchema
>;
export type TrainingModuleUpdateInput = z.infer<
  typeof trainingModuleUpdateSchema
>;
export type TrainingProgressInput = z.infer<typeof trainingProgressSchema>;
