import { NextResponse } from "next/server";
import { ensureInstrumentTable, getSql } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ error: "Falta configurar la conexión a PostgreSQL." }, { status: 503 });
  }

  try {
    await ensureInstrumentTable(sql);
    const instruments = await sql`
      SELECT id, persona_carga AS "personaCarga", nombre_instrumento AS "nombreInstrumento",
        numero_parte AS "numeroParte", numero_serie AS "numeroSerie", foto_url AS "fotoUrl"
      FROM instrumentos ORDER BY id DESC
    `;
    return NextResponse.json({ instruments });
  } catch (error) {
    console.error("No se pudieron consultar los instrumentos:", error);
    return NextResponse.json({ error: "No se pudieron consultar los instrumentos." }, { status: 500 });
  }
}