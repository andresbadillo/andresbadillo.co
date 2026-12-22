import { describe, expect, it } from "vitest";
import {
  embudo,
  etapaDe,
  formatoFecha,
  formatoSemana,
  metodosIngreso,
  ordenar,
  porcentaje,
  principales,
  resumen,
  type AgpeUso,
  type UsuarioUso,
} from "./agpeUso";

const usuario = (cambios: Partial<UsuarioUso> = {}): UsuarioUso => ({
  id: "1",
  correo: "a@example.com",
  nombre: null,
  proveedor: "email",
  registrado_en: "2026-10-01T12:00:00Z",
  ultima_actividad: "2026-10-01T12:00:00Z",
  autorizo: false,
  tiene_cuenta: false,
  liquidaciones: 0,
  meses: 0,
  ...cambios,
});

const enCadaEtapa = [
  usuario(),
  usuario({ autorizo: true }),
  usuario({ autorizo: true, tiene_cuenta: true }),
  usuario({ autorizo: true, tiene_cuenta: true, liquidaciones: 3, meses: 1 }),
  usuario({ autorizo: true, tiene_cuenta: true, liquidaciones: 2, meses: 2 }),
];

describe("uso de AGPE en el admin", () => {
  it("ubica a cada usuario en su etapa; repetir un mes no cuenta como volver", () => {
    expect(enCadaEtapa.map(etapaDe)).toEqual([0, 1, 2, 3, 4]);
  });

  it("el embudo cuenta a quienes llegaron al menos a cada etapa", () => {
    expect(embudo(enCadaEtapa).map((e) => e.total)).toEqual([5, 4, 3, 2, 1]);
    expect(embudo([]).map((e) => e.total)).toEqual([0, 0, 0, 0, 0]);
  });

  it("resume los últimos 30 días desde la hora de la base", () => {
    const uso = {
      generado_en: "2026-12-22T12:00:00Z",
      usuarios: [
        usuario({ liquidaciones: 2 }),
        usuario({ ultima_actividad: "2026-12-01T12:00:00Z", liquidaciones: 1 }),
        usuario({ registrado_en: "2026-12-20T12:00:00Z", ultima_actividad: "2026-12-20T12:00:00Z" }),
      ],
    } as AgpeUso;
    expect(resumen(uso)).toEqual({ usuarios: 3, nuevos: 1, activos: 2, liquidaciones: 3 });
  });

  it("nombra los métodos de ingreso, del más usado al menos usado", () => {
    const usuarios = ["azure", "google", "google", null].map((proveedor) => usuario({ proveedor }));
    expect(metodosIngreso(usuarios)).toEqual([
      { nombre: "Google", total: 2 },
      { nombre: "Microsoft", total: 1 },
      { nombre: "Sin dato", total: 1 },
    ]);
  });

  it("agrupa el resto en «Otras» solo si hace falta", () => {
    const conteos = [5, 3, 2, 1].map((total) => ({ nombre: `E${total}`, total }));
    expect(principales(conteos, 4)).toEqual(conteos);
    expect(principales(conteos, 2).at(-1)).toEqual({ nombre: "Otras", total: 3 });
  });

  it("ordena por cualquier columna, en los dos sentidos y sin tocar la lista original", () => {
    const usuarios = [
      usuario({ id: "z", nombre: "Zoe", liquidaciones: 10, meses: 1, registrado_en: "2026-12-02T12:00:00Z", ultima_actividad: "2026-12-05T12:00:00Z" }),
      usuario({ id: "a", nombre: "Ángela", autorizo: true, registrado_en: "2026-11-30T12:00:00Z", ultima_actividad: "2026-12-20T12:00:00Z" }),
      usuario({ id: "b", correo: "beto@example.com", liquidaciones: 9, meses: 2, registrado_en: "2026-12-10T12:00:00Z", ultima_actividad: "2026-12-10T12:00:00Z" }),
    ];
    const ids = (columna: Parameters<typeof ordenar>[1]["columna"], ascendente = true) =>
      ordenar(usuarios, { columna, ascendente }).map((u) => u.id).join("");
    expect(ids("usuario")).toBe("abz");
    expect(ids("usuario", false)).toBe("zba");
    expect(ids("etapa")).toBe("azb");
    expect(ids("liquidaciones")).toBe("abz");
    expect(ids("registro")).toBe("azb");
    expect(ids("actividad", false)).toBe("abz");
    expect(usuarios.map((u) => u.id).join("")).toBe("zab");
  });

  it("los empates conservan el orden de llegada en los dos sentidos", () => {
    const usuarios = ["1", "2", "3"].map((id) => usuario({ id }));
    for (const ascendente of [true, false]) {
      expect(ordenar(usuarios, { columna: "liquidaciones", ascendente })).toEqual(usuarios);
    }
  });

  it("no divide por cero", () => {
    expect(porcentaje(0, 0)).toBe("—");
    expect(porcentaje(1, 3)).toBe("33 %");
  });

  it("usa la hora de Colombia y no corre de día las semanas", () => {
    expect(formatoFecha("2026-12-22T03:00:00Z")).toMatch(/^21/);
    expect(formatoSemana("2026-12-21")).toMatch(/^21/);
  });
});
