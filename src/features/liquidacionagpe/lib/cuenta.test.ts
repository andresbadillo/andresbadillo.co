import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
const insert = vi.fn();
let registros: unknown[] = [];

vi.mock("./cliente", () => {
  const consulta = {
    select: () => consulta,
    order: () => consulta,
    limit: async () => ({ data: registros, error: null }),
    insert: (filas: unknown) => insert(filas),
  };
  return { agpe: { rpc: (nombre: string) => rpc(nombre), from: () => consulta } };
});

const { eliminarMiCuenta } = await import("./cuenta");
const { asegurarAutorizacion, POLITICA_VERSION, recordarAutorizacion } =
  await import("./consentimiento");

const VIGENTE = { tipo: "tratamiento_datos", version_politica: POLITICA_VERSION, aceptado: true };

beforeEach(() => {
  const guardado = new Map<string, string>();
  vi.stubGlobal("sessionStorage", {
    getItem: (k: string) => guardado.get(k) ?? null,
    setItem: (k: string, v: string) => void guardado.set(k, v),
    removeItem: (k: string) => void guardado.delete(k),
  });
  registros = [];
  rpc.mockReset().mockResolvedValue({ error: null });
  insert.mockReset().mockResolvedValue({ error: null });
});

describe("eliminarMiCuenta", () => {
  it("llama a la función de la base", async () => {
    await eliminarMiCuenta();
    expect(rpc).toHaveBeenCalledWith("eliminar_mi_cuenta");
  });

  it("distingue la cuenta que no se puede eliminar de una falla", async () => {
    rpc.mockResolvedValueOnce({ error: { code: "42501" } });
    await expect(eliminarMiCuenta()).rejects.toThrow(/no se puede eliminar/);
    rpc.mockResolvedValueOnce({ error: { code: "500" } });
    await expect(eliminarMiCuenta()).rejects.toThrow(/Inténtalo de nuevo/);
  });
});

describe("asegurarAutorizacion", () => {
  it("registra la que se dio al ingresar, una sola vez", async () => {
    recordarAutorizacion();
    expect(await asegurarAutorizacion()).toBe(true);
    expect(insert).toHaveBeenCalledExactlyOnceWith([VIGENTE]);
    expect(await asegurarAutorizacion()).toBe(false); // sin nada pendiente y sin registro
    expect(insert).toHaveBeenCalledOnce();
  });

  it("no la repite si ya estaba vigente", async () => {
    registros = [VIGENTE];
    recordarAutorizacion();
    expect(await asegurarAutorizacion()).toBe(true);
    expect(insert).not.toHaveBeenCalled();
  });

  it("si no se dio, falta: nunca se registra por su cuenta", async () => {
    expect(await asegurarAutorizacion()).toBe(false);
    expect(insert).not.toHaveBeenCalled();
  });

  it("si falla al guardar, queda pendiente para reintentar", async () => {
    recordarAutorizacion();
    insert.mockResolvedValueOnce({ error: new Error("red") });
    await expect(asegurarAutorizacion()).rejects.toThrow("red");
    expect(await asegurarAutorizacion()).toBe(true);
  });
});
