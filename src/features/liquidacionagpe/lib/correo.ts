/** Resultado del envío del PDF por correo (6.2), tal como lo devuelve la API. */
export type EnvioCorreo =
  | { estado: "enviado"; para: string }
  | { estado: "limite"; motivo: "usuario" | "dia" }
  | { estado: "sin_correo" | "sin_configurar" | "fallo" };

export interface AvisoCorreo {
  tipo: "exito" | "nota";
  texto: string;
}

/** Qué decirle al usuario después de liquidar. `null`: nada que decir (correo apagado). */
export function avisoDeCorreo(envio: EnvioCorreo | null | undefined): AvisoCorreo | null {
  switch (envio?.estado) {
    case "enviado":
      return { tipo: "exito", texto: `Te enviamos el PDF a ${envio.para}.` };
    case "limite":
      return {
        tipo: "nota",
        texto:
          envio.motivo === "usuario"
            ? "Esta vez no te enviamos el PDF por correo: ya van 10 correos en las últimas 24 horas. Puedes descargarlo aquí."
            : "Esta vez no te enviamos el PDF por correo: hoy se alcanzó el límite de correos de la herramienta. Puedes descargarlo aquí.",
      };
    case "sin_correo":
      return {
        tipo: "nota",
        texto: "Tu cuenta no tiene un correo al que enviar el PDF. Puedes descargarlo aquí.",
      };
    case "fallo":
      return {
        tipo: "nota",
        texto:
          "No pudimos enviarte el PDF por correo. Descárgalo aquí o pide que te lo enviemos otra vez.",
      };
    default:
      return null;
  }
}

/** ¿Se llega al resultado justo después de «Liquidar»? (NuevaPage lo marca al navegar). */
export function recienLiquidada(estado: unknown): boolean {
  return (
    !!estado &&
    typeof estado === "object" &&
    (estado as { recienLiquidada?: unknown }).recienLiquidada === true
  );
}

/** Lee el envío que NuevaPage pasa en el estado de la navegación. */
export function envioDeEstado(estado: unknown): EnvioCorreo | null {
  if (!estado || typeof estado !== "object" || !("correo" in estado)) return null;
  const correo = (estado as { correo: unknown }).correo;
  if (!correo || typeof correo !== "object" || !("estado" in correo)) return null;
  return correo as EnvioCorreo;
}
