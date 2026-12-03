"use server";

import { del } from "@vercel/blob";
import { revalidatePath } from "next/cache";
import { clearAdminSession, createAdminSession, isAdminAuthenticated, verifyAdminPassword } from "@/lib/auth";
import { ensureInstrumentTable, getSql } from "@/lib/db";

type InstrumentFields = {
  personaCarga: string;
  nombreInstrumento: string;
  numeroParte: string;
  numeroSerie: string;
};

type ActionResult = { ok: true; warning?: string } | { ok: false; error: string };

function validateFields(input: unknown): { value?: InstrumentFields; error?: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { error: "Los datos del instrumento no son válidos." };
  }

  const fields = input as Record<string, unknown>;
  const limits: Array<[keyof InstrumentFields, number]> = [
    ["personaCarga", 120],
    ["nombreInstrumento", 150],
    ["numeroParte", 100],
    ["numeroSerie", 100],
  ];
  const value: InstrumentFields = {
    personaCarga: "",
    nombreInstrumento: "",
    numeroParte: "",
    numeroSerie: "",
  };

  for (const [field, limit] of limits) {
    const raw = fields[field];
    if (typeof raw !== "string" || raw.trim().length === 0) {
      return { error: "Completa todos los campos del instrumento." };
    }
    const normalized = raw.trim();
    if (normalized.length > limit) {
      return { error: `El campo ${field} supera el máximo de ${limit} caracteres.` };
    }
    value[field] = normalized;
  }

  return { value };
}

function isValidBlobUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      url.hostname.endsWith(".public.blob.vercel-storage.com") &&
      !url.username &&
      !url.password;
  } catch {
    return false;
  }
}

async function removeBlob(url: string) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    throw new Error("Falta configurar BLOB_READ_WRITE_TOKEN.");
  }
  await del(url);
}

export async function getAdminStatus() {
  return isAdminAuthenticated();
}

export async function loginAdmin(password: string): Promise<ActionResult> {
  if (typeof password !== "string") {
    return { ok: false, error: "La contraseña no es válida." };
  }

  try {
    if (!verifyAdminPassword(password)) {
      return { ok: false, error: "La contraseña es incorrecta." };
    }
    await createAdminSession();
    return { ok: true };
  } catch (error) {
    console.error("No se pudo iniciar la sesión de administración:", error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : "No se pudo iniciar sesión.",
    };
  }
}

export async function logoutAdmin(): Promise<ActionResult> {
  await clearAdminSession();
  return { ok: true };
}

export async function createInstrument(input: unknown, photoUrl: unknown): Promise<ActionResult> {
  if (!(await isAdminAuthenticated())) {
    return { ok: false, error: "Inicia sesión para registrar instrumentos." };
  }
  const validated = validateFields(input);
  if (!validated.value) return { ok: false, error: validated.error! };
  if (!isValidBlobUrl(photoUrl)) {
    return { ok: false, error: "Selecciona una fotografía válida de Vercel Blob." };
  }

  const sql = getSql();
  if (!sql) return { ok: false, error: "Falta configurar la conexión a PostgreSQL." };
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return { ok: false, error: "Falta configurar Vercel Blob." };
  }

  try {
    await ensureInstrumentTable(sql);
    await sql`
      INSERT INTO instrumentos
        (persona_carga, nombre_instrumento, numero_parte, numero_serie, foto_url)
      VALUES
        (${validated.value.personaCarga}, ${validated.value.nombreInstrumento},
         ${validated.value.numeroParte}, ${validated.value.numeroSerie}, ${photoUrl})
    `;
    revalidatePath("/");
    return { ok: true };
  } catch (error) {
    console.error("No se pudo registrar el instrumento:", error);
    return { ok: false, error: "No se pudo guardar el instrumento en PostgreSQL." };
  }
}

export async function updateInstrument(
  id: number,
  input: unknown,
  newPhotoUrl?: unknown,
): Promise<ActionResult> {
  if (!(await isAdminAuthenticated())) {
    return { ok: false, error: "Inicia sesión para editar instrumentos." };
  }
  if (!Number.isSafeInteger(id) || id < 1) {
    return { ok: false, error: "El identificador del instrumento no es válido." };
  }
  const validated = validateFields(input);
  if (!validated.value) return { ok: false, error: validated.error! };
  if (newPhotoUrl !== undefined && !isValidBlobUrl(newPhotoUrl)) {
    return { ok: false, error: "La fotografía nueva no es válida." };
  }
  if (newPhotoUrl !== undefined && !process.env.BLOB_READ_WRITE_TOKEN) {
    return { ok: false, error: "Falta configurar Vercel Blob." };
  }

  const sql = getSql();
  if (!sql) return { ok: false, error: "Falta configurar la conexión a PostgreSQL." };

  try {
    await ensureInstrumentTable(sql);
    const [existing] = await sql`
      SELECT foto_url AS "photoUrl" FROM instrumentos WHERE id = ${id}
    `;
    if (!existing) return { ok: false, error: "No se encontró el instrumento." };

    const [updated] = newPhotoUrl === undefined
      ? await sql`
          UPDATE instrumentos
          SET persona_carga = ${validated.value.personaCarga},
              nombre_instrumento = ${validated.value.nombreInstrumento},
              numero_parte = ${validated.value.numeroParte},
              numero_serie = ${validated.value.numeroSerie}
          WHERE id = ${id}
          RETURNING id
        `
      : await sql`
          UPDATE instrumentos
          SET persona_carga = ${validated.value.personaCarga},
              nombre_instrumento = ${validated.value.nombreInstrumento},
              numero_parte = ${validated.value.numeroParte},
              numero_serie = ${validated.value.numeroSerie},
              foto_url = ${newPhotoUrl}
          WHERE id = ${id}
          RETURNING id
        `;
    if (!updated) return { ok: false, error: "No se encontró el instrumento." };

    let warning: string | undefined;
    if (newPhotoUrl !== undefined && existing.photoUrl !== newPhotoUrl) {
      try {
        await removeBlob(existing.photoUrl);
      } catch (error) {
        console.error("El instrumento se actualizó, pero no se pudo quitar la foto anterior:", error);
        warning = "El instrumento se actualizó, pero no se pudo eliminar su fotografía anterior de Blob.";
      }
    }
    revalidatePath("/");
    return { ok: true, warning };
  } catch (error) {
    console.error("No se pudo actualizar el instrumento:", error);
    return { ok: false, error: "No se pudo actualizar el instrumento en PostgreSQL." };
  }
}

export async function deleteInstrument(id: number): Promise<ActionResult> {
  if (!(await isAdminAuthenticated())) {
    return { ok: false, error: "Inicia sesión para eliminar instrumentos." };
  }
  if (!Number.isSafeInteger(id) || id < 1) {
    return { ok: false, error: "El identificador del instrumento no es válido." };
  }

  const sql = getSql();
  if (!sql) return { ok: false, error: "Falta configurar la conexión a PostgreSQL." };

  try {
    await ensureInstrumentTable(sql);
    const [deleted] = await sql`
      DELETE FROM instrumentos WHERE id = ${id}
      RETURNING foto_url AS "photoUrl"
    `;
    if (!deleted) return { ok: false, error: "No se encontró el instrumento." };

    let warning: string | undefined;
    try {
      await removeBlob(deleted.photoUrl);
    } catch (error) {
      console.error("El instrumento se eliminó, pero no se pudo quitar la foto de Blob:", error);
      warning = "El registro se eliminó, pero no se pudo borrar su fotografía de Vercel Blob.";
    }
    revalidatePath("/");
    return { ok: true, warning };
  } catch (error) {
    console.error("No se pudo eliminar el instrumento:", error);
    return { ok: false, error: "No se pudo eliminar el instrumento de PostgreSQL." };
  }
}

export async function removeUploadedPhoto(photoUrl: string): Promise<ActionResult> {
  if (!(await isAdminAuthenticated())) {
    return { ok: false, error: "La sesión expiró; no se pudo limpiar la fotografía." };
  }
  if (!isValidBlobUrl(photoUrl)) {
    return { ok: false, error: "La dirección de la fotografía no es válida para eliminarla." };
  }

  try {
    await removeBlob(photoUrl);
    return { ok: true };
  } catch (error) {
    console.error("No se pudo limpiar una fotografía recién cargada:", error);
    return { ok: false, error: "No se pudo eliminar la fotografía recién cargada de Blob." };
  }
}
