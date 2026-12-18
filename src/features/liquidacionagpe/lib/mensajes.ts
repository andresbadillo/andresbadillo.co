/**
 * Traduce los errores de Supabase Auth a mensajes para el usuario. Se decide por `code` (estable)
 * y, si no llega, por el texto del mensaje.
 */
interface ErrorAuth {
  code?: string;
  status?: number;
  message?: string;
}

export function mensajeErrorAuth(error: ErrorAuth | null | undefined): string {
  if (!error) return "";
  const code = error.code ?? "";
  const texto = (error.message ?? "").toLowerCase();

  if (
    code === "email_address_invalid" ||
    texto.includes("email address") ||
    texto.includes("invalid email")
  ) {
    return "Revisa el correo: no parece válido.";
  }
  if (code === "captcha_failed" || texto.includes("captcha")) {
    return "No pudimos verificar que no eres un robot. Recarga la página e inténtalo de nuevo.";
  }
  if (code === "otp_expired" || texto.includes("expired") || texto.includes("invalid")) {
    return "El código no es válido o ya venció. Pide uno nuevo.";
  }
  if (
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit" ||
    error.status === 429 ||
    texto.includes("security purposes") ||
    texto.includes("rate limit")
  ) {
    return "Pediste varios códigos seguidos. Espera un minuto y vuelve a intentarlo.";
  }
  if (
    code === "signup_disabled" ||
    code === "otp_disabled" ||
    texto.includes("signups not allowed")
  ) {
    return "Por ahora la herramienta no admite cuentas nuevas. Vuelve pronto.";
  }
  if (texto.includes("fetch") || texto.includes("network")) {
    return "No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.";
  }
  return "No pudimos completar el ingreso. Inténtalo de nuevo en unos minutos.";
}

/** Mensaje para los errores que Google, Microsoft o Supabase devuelven en la URL del callback. */
export function mensajeErrorCallback(codigo: string | null, descripcion: string | null): string {
  const texto = `${codigo ?? ""} ${descripcion ?? ""}`.toLowerCase();
  if (texto.includes("access_denied") || texto.includes("cancel")) {
    return "Cancelaste el ingreso. Puedes intentarlo otra vez cuando quieras.";
  }
  if (texto.includes("signup") || texto.includes("not allowed")) {
    return "Por ahora la herramienta no admite cuentas nuevas. Vuelve pronto.";
  }
  if (texto.includes("email")) {
    return "Tu cuenta no compartió un correo verificado. Prueba con otro método de ingreso.";
  }
  if (texto.includes("expired") || texto.includes("invalid")) {
    return "El enlace no es válido o ya venció. Pide un código nuevo.";
  }
  return "No pudimos completar el ingreso. Inténtalo de nuevo.";
}
