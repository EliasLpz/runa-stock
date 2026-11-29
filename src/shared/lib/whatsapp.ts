/** Genera un enlace `https://wa.me/` seguro: solo dígitos en el teléfono, mensaje URL-encoded. */
export function buildWhatsAppLink(phone: string, message: string): string {
  const digitsOnly = phone.replace(/\D/g, "");
  return `https://wa.me/${digitsOnly}?text=${encodeURIComponent(message)}`;
}
