import { describe, expect, it, vi } from "vitest";

vi.mock("./cliente", () => ({ agpe: {} }));

const { errorDeNombre, fotoDelProveedor, iniciales, nombreDelProveedor, primerNombre } =
  await import("./perfil");

const usuario = (datos: Record<string, unknown>) => ({ user_metadata: datos });

describe("perfil", () => {
  it("toma el nombre de Google o Microsoft", () => {
    expect(nombreDelProveedor(usuario({ full_name: " Ana Pérez " }))).toBe("Ana Pérez");
    expect(nombreDelProveedor(usuario({ name: "Luis Gómez" }))).toBe("Luis Gómez");
    expect(nombreDelProveedor(usuario({}))).toBeNull();
    expect(nombreDelProveedor(null)).toBeNull();
  });

  it("la foto solo si es https", () => {
    expect(fotoDelProveedor(usuario({ avatar_url: "https://lh3.example/a.jpg" }))).toBe(
      "https://lh3.example/a.jpg",
    );
    expect(fotoDelProveedor(usuario({ picture: "https://lh3.example/b.jpg" }))).toBe(
      "https://lh3.example/b.jpg",
    );
    expect(fotoDelProveedor(usuario({ avatar_url: "http://x/a.jpg" }))).toBeNull();
    expect(fotoDelProveedor(usuario({ avatar_url: "javascript:alert(1)" }))).toBeNull();
    expect(fotoDelProveedor(usuario({}))).toBeNull();
  });

  it("primer nombre e iniciales", () => {
    expect(primerNombre("  Andrés Felipe Badillo ")).toBe("Andrés");
    expect(iniciales("Andrés Felipe Badillo", "a@b.co")).toBe("AB");
    expect(iniciales("ana", "a@b.co")).toBe("A");
    expect(iniciales(null, "zoe@b.co")).toBe("Z");
    expect(iniciales(null, null)).toBe("?");
  });

  it("valida el nombre escrito", () => {
    expect(errorDeNombre("  ")).toMatch(/Escribe/);
    expect(errorDeNombre("x".repeat(121))).toMatch(/120/);
    expect(errorDeNombre("Ana")).toBeNull();
  });
});
