import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { consulta } = vi.hoisted(() => ({ consulta: vi.fn() }));
const clienteFalso = {
  from: () => ({ select: () => ({ limit: () => ({ abortSignal: () => consulta() }) }) }),
};
vi.mock("@/lib/supabase/public", () => ({ getSupabasePublic: () => clienteFalso }));

import { GET } from "./route";

const pedir = (query = "") => GET(new Request(`https://web.test/api/estado${query}`));

beforeEach(() => {
  consulta.mockReset();
  consulta.mockResolvedValue({ error: null });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GET /api/estado", () => {
  it("responde bd ok, sin tareas y cacheable en la CDN", async () => {
    const respuesta = await pedir();
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get("cache-control")).toBe("public, s-maxage=3600");
    expect(await respuesta.json()).toEqual({ bd: "ok", tareas: [] });
  });

  it("responde bd error sin detalles si la consulta falla", async () => {
    consulta.mockRejectedValue(new Error("contraseña de postgres incorrecta"));
    expect(await (await pedir()).json()).toEqual({ bd: "error", tareas: [] });
  });

  it("responde bd error si Supabase devuelve un error", async () => {
    consulta.mockResolvedValue({ error: { message: "proyecto pausado" } });
    expect(await (await pedir()).json()).toEqual({ bd: "error", tareas: [] });
  });

  it("responde bd error si la consulta no contesta a tiempo", async () => {
    vi.useFakeTimers();
    consulta.mockReturnValue(new Promise(() => {}));
    const pendiente = pedir();
    await vi.advanceTimersByTimeAsync(8_000);
    expect(await (await pendiente).json()).toEqual({ bd: "error", tareas: [] });
  });

  it("rechaza los parámetros sin consultar la base de datos", async () => {
    expect((await pedir("?x=1")).status).toBe(400);
    expect(consulta).not.toHaveBeenCalled();
  });
});
