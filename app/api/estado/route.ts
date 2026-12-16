import { getSupabasePublic } from "@/lib/supabase/public";

const TIEMPO_LIMITE_MS = 7_000;
// Cacheada en la CDN para que consultarla a menudo no despierte la base de datos.
const CABECERAS = { "Cache-Control": "public, s-maxage=3600" };

async function comprobarBd(): Promise<"ok" | "error"> {
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      consultar(),
      new Promise<never>((_, rechazar) => {
        temporizador = setTimeout(() => rechazar(new Error("tiempo agotado")), TIEMPO_LIMITE_MS);
      }),
    ]);
    return "ok";
  } catch {
    // Sin detalle en la respuesta ni en los logs: la ruta es pública.
    return "error";
  } finally {
    clearTimeout(temporizador);
  }
}

async function consultar(): Promise<void> {
  const { error } = await getSupabasePublic().from("retos").select("id", { head: true }).limit(1).abortSignal(AbortSignal.timeout(TIEMPO_LIMITE_MS));
  if (error) throw new Error("consulta fallida");
}

/** Estado público de la web, lo lee panel-webs. No requiere sesión. */
export async function GET(peticion: Request): Promise<Response> {
  // Cada query distinta es otra clave de caché en la CDN: se rechaza antes de tocar la base de datos.
  if (new URL(peticion.url).search !== "") return new Response(null, { status: 400, headers: CABECERAS });
  return Response.json({ bd: await comprobarBd(), tareas: [] }, { headers: CABECERAS });
}
