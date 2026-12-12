import { z } from "zod";
import { hasPhoneShape } from "@/lib/phone";

type ValidationMessages = {
  phoneRequired: string;
  phoneInvalid: string;
  passwordRequired: string;
};

export function createLoginSchema(messages: ValidationMessages) {
  return z.object({
    phone: z
      .string()
      .trim()
      .min(1, { message: messages.phoneRequired, abort: true })
      .refine(hasPhoneShape, messages.phoneInvalid),
    password: z.string().min(1, messages.passwordRequired),
    rememberMe: z.boolean(),
  });
}

export type LoginValues = z.infer<ReturnType<typeof createLoginSchema>>;

const CODE_PATTERN = /^\d{6}$/;

export function createCodeSchema(messages: { codeRequired: string; codeInvalid: string }) {
  return z.object({
    code: z
      .string()
      .trim()
      .min(1, { message: messages.codeRequired, abort: true })
      .regex(CODE_PATTERN, messages.codeInvalid),
  });
}

export type CodeValues = z.infer<ReturnType<typeof createCodeSchema>>;

export function createNewPasswordSchema(messages: {
  passwordRequired: string;
  confirmMismatch: string;
}) {
  return z
    .object({
      newPassword: z.string().min(1, messages.passwordRequired),
      confirmPassword: z.string().min(1, messages.passwordRequired),
    })
    .refine((values) => values.newPassword === values.confirmPassword, {
      message: messages.confirmMismatch,
      path: ["confirmPassword"],
    });
}

export type NewPasswordValues = z.infer<ReturnType<typeof createNewPasswordSchema>>;
