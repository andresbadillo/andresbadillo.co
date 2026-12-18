import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sesion = { access_token: "token-de-prueba" as string | undefined };
vi.mock("./cliente", () => ({
  agpe: {
    auth: {
      getSession: () =>
        Promise.resolve({
          data: { session: sesion.access_token ? { access_token: sesion.access_token } : null },
        }),
    },
  },
}));

const {
  ErrorApiAgpe,
  errorDeRespuesta,
  leerSesionApi,
  liquidarMes,
  descargarPlantilla,
  nombreArchivo,
  precalentarApi,
  PRECALENTAR_CADA_MS,
} = await import("./api");

function json(estado: number, cuerpo: unknown, cabeceras: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { "Content-Type": "application/json", ...cabeceras },
  });
}

const fetchFalso = vi.fn<typeof fetch>();

beforeEach(() => {
  sesion.access_token = "token-de-prueba";
  fetchFalso.mockReset();
  vi.stubGlobal("fetch", fetchFalso);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("errorDeRespuesta", () => {
  it("usa el error JSON de la API", async () => {
    const error = await errorDeRespuesta(
      json(422, {
        error: {
          codigo: "tarifa_invalida",
          mensaje: "Revisa",
          detalle: ["CU no puede ser negativo."],
        },
      }),
    );
    expect(error).toBeInstanceOf(ErrorApiAgpe);
    expect([error.estado, error.codigo, error.message, error.detalle]).toEqual([
      422,
      "tarifa_invalida",
      "Revisa",
      ["CU no puede ser negativo."],
    ]);
  });

  it("conserva los problemas del archivo y el Retry-After", async () => {
    const problema = { codigo: "fecha_invalida", mensaje: "Fecha mala", detalle: ["fila 3"] };
    const error = await errorDeRespuesta(
      json(
        429,
        { error: { codigo: "demasiadas_liquidaciones", mensaje: "Espera", detalle: [problema] } },
        { "Retry-After": "600" },
      ),
    );
    expect(error.detalle).toEqual([problema]);
    expect(error.reintentarEn).toBe(600);
  });

  it.each([
    [413, "pesa más de 1 MB"],
    [504, "tardó demasiado"],
    [500, "Algo falló"],
  ])("sin JSON (%i) usa un mensaje por estado", async (estado, texto) => {
    const error = await errorDeRespuesta(
      new Response("Request Entity Too Large", { status: estado }),
    );
    expect(error.codigo).toBe(`http_${estado}`);
    expect(error.message).toContain(texto);
  });
});

describe("llamadas", () => {
  it("manda el JWT y no usa caché", async () => {
    fetchFalso.mockResolvedValue(json(200, { usuario_id: "u", correo: null, frontera: null }));
    await expect(leerSesionApi()).resolves.toEqual({
      usuario_id: "u",
      correo: null,
      frontera: null,
    });
    const [url, init] = fetchFalso.mock.calls[0];
    expect(url).toBe("/api/agpe/sesion");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer token-de-prueba");
    expect(init?.cache).toBe("no-store");
  });

  it("sin sesión no llama a la API", async () => {
    sesion.access_token = undefined;
    await expect(leerSesionApi()).rejects.toMatchObject({ estado: 401, codigo: "sin_sesion" });
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("sin red da un error claro", async () => {
    fetchFalso.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(leerSesionApi()).rejects.toMatchObject({ codigo: "sin_conexion" });
  });

  it("liquidar manda el formulario multipart con los nombres de la API", async () => {
    fetchFalso.mockResolvedValue(json(200, { id: 1 }));
    const archivo = new File(["x"], "energia.xlsx");
    await liquidarMes({
      periodo: "2026-11",
      archivo,
      cu: "850.5",
      cvm: "65",
      contribPct: "20",
      apPct: "0",
    });
    const [url, init] = fetchFalso.mock.calls[0];
    expect(url).toBe("/api/agpe/liquidar");
    expect(init?.method).toBe("POST");
    const formulario = init?.body as FormData;
    expect(Object.fromEntries([...formulario.entries()].filter(([k]) => k !== "archivo"))).toEqual({
      periodo: "2026-11",
      cu: "850.5",
      cvm: "65",
      contrib_pct: "20",
      ap_pct: "0",
    });
    expect((formulario.get("archivo") as File).name).toBe("energia.xlsx");
  });

  it("la plantilla trae el nombre del archivo", async () => {
    fetchFalso.mockResolvedValue(
      new Response("xlsx", {
        headers: { "Content-Disposition": 'attachment; filename="plantilla-agpe-2026-11.xlsx"' },
      }),
    );
    const { nombre } = await descargarPlantilla("2026-11");
    expect(nombre).toBe("plantilla-agpe-2026-11.xlsx");
    expect(fetchFalso.mock.calls[0][0]).toBe("/api/agpe/plantilla?periodo=2026-11");
  });
});

describe("nombreArchivo", () => {
  it("no acepta rutas ni nombres raros", () => {
    const con = (valor: string) => new Response("", { headers: { "Content-Disposition": valor } });
    expect(nombreArchivo(con('attachment; filename="../../x.xlsx"'), "base.xlsx")).toBe(
      "base.xlsx",
    );
    expect(nombreArchivo(con(""), "base.xlsx")).toBe("base.xlsx");
  });
});

describe("precalentarApi (8.2)", () => {
  it("despierta /salud sin sesión y no repite antes de cinco minutos", async () => {
    fetchFalso.mockResolvedValue(json(200, { estado: "ok" }));
    const t = 1_000_000_000;
    expect(precalentarApi(t)).toBe(true);
    expect(fetchFalso).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFalso.mock.calls[0];
    expect(url).toBe("/api/agpe/salud");
    expect(new Headers(init?.headers).has("Authorization")).toBe(false);
    expect(precalentarApi(t + PRECALENTAR_CADA_MS - 1)).toBe(false);
    expect(precalentarApi(t + PRECALENTAR_CADA_MS)).toBe(true);
    expect(fetchFalso).toHaveBeenCalledTimes(2);
  });

  it("si falla la red no lanza nada", async () => {
    fetchFalso.mockRejectedValue(new TypeError("sin red"));
    expect(precalentarApi(2_000_000_000)).toBe(true);
    await Promise.resolve();
  });
});
