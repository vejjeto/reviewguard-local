import { z } from "zod";
import { isSafeHttpUrl, isValidHexColor, sanitizePhoneDigits } from "./routing";

const safeHttpUrlSchema = z
  .string()
  .trim()
  .url("Debe ser una URL válida")
  .refine(isSafeHttpUrl, "Solo se permiten URLs http:// o https://");

const hexColorSchema = z
  .string()
  .trim()
  .refine(
    isValidHexColor,
    "El color debe estar en formato hexadecimal (#RRGGBB)",
  );

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(60)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug inválido (solo minúsculas, números y guiones)",
  );

const phoneSchema = z
  .string()
  .trim()
  .refine((val) => {
    const digits = sanitizePhoneDigits(val);
    return digits.length >= 7 && digits.length <= 15;
  }, "El teléfono debe incluir entre 7 y 15 dígitos");

export const createBusinessSchema = z.object({
  slug: slugSchema,
  name: z.string().trim().min(2).max(80),
  category: z.string().trim().min(2).max(60),
  accentColor: hexColorSchema.default("#10b981"),
  googleReviewUrl: safeHttpUrlSchema,
  whatsappNumber: phoneSchema,
});

export const updateBusinessSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    category: z.string().trim().min(2).max(60).optional(),
    accentColor: hexColorSchema.optional(),
    googleReviewUrl: safeHttpUrlSchema.optional(),
    whatsappNumber: phoneSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Debes enviar al menos un campo para actualizar",
  });

export const createFeedbackSchema = z
  .object({
    businessSlug: slugSchema.optional(),
    businessId: z.string().trim().min(1).optional(),
    rating: z.number().int().min(1).max(5),
    customerName: z.string().trim().min(1).max(80).default("Cliente anónimo"),
    customerContact: z.string().trim().max(120).nullable().optional(),
    comment: z.string().trim().max(1000).default(""),
    channel: z.enum(["qr", "whatsapp", "link"]).default("qr"),
  })
  .refine((data) => Boolean(data.businessSlug || data.businessId), {
    message: "Debes especificar businessSlug o businessId",
  });

export const resolveFeedbackSchema = z.object({
  resolutionNote: z
    .string()
    .trim()
    .min(3, "Incluye una nota breve de resolución")
    .max(500),
});

export const createCampaignSchema = z.object({
  businessSlug: slugSchema,
  customerName: z.string().trim().min(1).max(80),
  customerPhone: phoneSchema,
  channel: z.enum(["whatsapp", "email"]).default("whatsapp"),
  lang: z.enum(["es", "en"]).default("es"),
});
