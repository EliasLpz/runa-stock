import { z } from "zod";

export const authCredentialsSchema = z.object({
  email: z.string().min(1, "El correo es requerido").email("Correo inválido"),
  password: z.string().min(6, "La contraseña debe tener al menos 6 caracteres"),
});

export type AuthCredentials = z.infer<typeof authCredentialsSchema>;

/**
 * Política de contraseña espejo de Firebase Auth (Authentication -> Password policy): mayúscula,
 * minúscula, número, carácter especial, 8-20 caracteres. Se valida aquí para dar feedback
 * inmediato en el formulario en vez de esperar el `auth/password-does-not-meet-requirements`
 * genérico de Firebase.
 */
export const registerCredentialsSchema = z
  .object({
    email: z.string().min(1, "El correo es requerido").email("Correo inválido"),
    password: z
      .string()
      .min(8, "Debe tener al menos 8 caracteres")
      .max(20, "Debe tener máximo 20 caracteres")
      .regex(/[a-z]/, "Debe incluir una minúscula")
      .regex(/[A-Z]/, "Debe incluir una mayúscula")
      .regex(/[0-9]/, "Debe incluir un número")
      .regex(/[^A-Za-z0-9]/, "Debe incluir un carácter especial"),
    confirmPassword: z.string().min(1, "Confirma tu contraseña"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  });

export type RegisterCredentials = z.infer<typeof registerCredentialsSchema>;

export const resetPasswordSchema = z.object({
  email: z.string().min(1, "El correo es requerido").email("Correo inválido"),
});

export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;
