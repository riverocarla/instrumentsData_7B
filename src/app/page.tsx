"use client";

import { upload } from "@vercel/blob/client";
import {
  ImagePlus,
  LoaderCircle,
  LogIn,
  LogOut,
  PackagePlus,
  Pencil,
  Search,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import Image from "next/image";
import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import {
  createInstrument,
  deleteInstrument,
  getAdminStatus,
  loginAdmin,
  logoutAdmin,
  removeUploadedPhoto,
  updateInstrument,
} from "./actions";

type Instrument = {
  id: number;
  personaCarga: string;
  nombreInstrumento: string;
  numeroParte: string;
  numeroSerie: string;
  fotoUrl: string;
};

type FormValues = Omit<Instrument, "id" | "fotoUrl">;
type ActionResult = { ok: true; warning?: string } | { ok: false; error: string };

const emptyForm: FormValues = {
  personaCarga: "",
  nombreInstrumento: "",
  numeroParte: "",
  numeroSerie: "",
};

function isInstrument(value: unknown): value is Instrument {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return Number.isSafeInteger(record.id) &&
    typeof record.personaCarga === "string" &&
    typeof record.nombreInstrumento === "string" &&
    typeof record.numeroParte === "string" &&
    typeof record.numeroSerie === "string" &&
    typeof record.fotoUrl === "string";
}

export default function Home() {
  const [instruments, setInstruments] = useState<Instrument[]>([]);
  const [values, setValues] = useState<FormValues>(emptyForm);
  const [selectedPhoto, setSelectedPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [currentPhotoUrl, setCurrentPhotoUrl] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [authLoading, setAuthLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const photoInput = useRef<HTMLInputElement>(null);

  async function loadInstruments() {
    try {
      const response = await fetch("/api/instruments", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo consultar el inventario.");
      if (!Array.isArray(data.instruments) || !data.instruments.every(isInstrument)) {
        throw new Error("La respuesta del inventario tiene un formato inesperado.");
      }
      setInstruments(data.instruments);
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "No se pudo cargar el inventario.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadInstruments();
    void getAdminStatus()
      .then(setIsAdmin)
      .catch(() => setError("No se pudo comprobar la sesión de administración."))
      .finally(() => setAuthLoading(false));
  }, []);

  function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setError("");
    setNotice("");
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Selecciona una imagen JPG, PNG o WEBP.");
      event.target.value = "";
      return;
    }
    if (file.size > 5_000_000) {
      setError("La foto debe pesar como máximo 5 MB.");
      event.target.value = "";
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    setSelectedPhoto(file);
    setPreview(URL.createObjectURL(file));
  }

  function clearNewPhoto() {
    if (preview) URL.revokeObjectURL(preview);
    setSelectedPhoto(null);
    setPreview("");
    if (photoInput.current) photoInput.current.value = "";
  }

  function resetForm() {
    clearNewPhoto();
    setValues(emptyForm);
    setCurrentPhotoUrl("");
    setEditingId(null);
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAdmin) {
      setError("Inicia sesión para registrar o editar instrumentos.");
      return;
    }
    if (editingId === null && !selectedPhoto) {
      setError("Agrega una fotografía del instrumento para continuar.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    let uploadedPhotoUrl: string | undefined;

    try {
      if (selectedPhoto) {
        const blob = await upload(selectedPhoto.name, selectedPhoto, {
          access: "public",
          handleUploadUrl: "/api/upload",
        });
        uploadedPhotoUrl = blob.url;
      }

      const result: ActionResult = editingId === null
        ? await createInstrument(values, uploadedPhotoUrl)
        : await updateInstrument(editingId, values, uploadedPhotoUrl);

      if (!result.ok) {
        if (uploadedPhotoUrl) {
          const cleanup = await removeUploadedPhoto(uploadedPhotoUrl);
          setError(cleanup.ok ? result.error : `${result.error} ${cleanup.error}`);
        } else {
          setError(result.error);
        }
        return;
      }

      const wasEditing = editingId !== null;
      resetForm();
      await loadInstruments();
      setNotice(result.warning || (wasEditing
        ? "Instrumento actualizado correctamente."
        : "Instrumento registrado correctamente."));
    } catch (saveError) {
      setError(saveError instanceof Error
        ? `${saveError.message} Si la foto llegó a subirse, puede quedar pendiente de limpieza en Blob.`
        : "No se pudo guardar el instrumento.");
    } finally {
      setSaving(false);
    }
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const result = await loginAdmin(password);
      if (result.ok) {
        setIsAdmin(true);
        setPassword("");
        setNotice("Sesión de administración iniciada.");
      } else {
        setError(result.error);
      }
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "No se pudo iniciar sesión.");
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    try {
      await logoutAdmin();
      resetForm();
      setIsAdmin(false);
      setNotice("Sesión cerrada.");
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : "No se pudo cerrar la sesión.");
    }
  }

  function beginEdit(instrument: Instrument) {
    if (!isAdmin) return;
    setError("");
    setNotice("");
    setValues({
      personaCarga: instrument.personaCarga,
      nombreInstrumento: instrument.nombreInstrumento,
      numeroParte: instrument.numeroParte,
      numeroSerie: instrument.numeroSerie,
    });
    clearNewPhoto();
    setCurrentPhotoUrl(instrument.fotoUrl);
    setEditingId(instrument.id);
    document.querySelector("#entry-title")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function handleDelete(instrument: Instrument) {
    if (!window.confirm(`¿Confirma que desea eliminar "${instrument.nombreInstrumento}"?`)) return;
    setError("");
    setNotice("");
    setDeletingId(instrument.id);
    try {
      const result = await deleteInstrument(instrument.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (editingId === instrument.id) resetForm();
      await loadInstruments();
      setNotice(result.warning || "Instrumento eliminado correctamente.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "No se pudo eliminar el instrumento.");
    } finally {
      setDeletingId(null);
    }
  }

  const visibleInstruments = instruments.filter((instrument) =>
    [
      instrument.nombreInstrumento,
      instrument.numeroParte,
      instrument.numeroSerie,
      instrument.personaCarga,
    ].join(" ").toLocaleLowerCase("es").includes(filter.toLocaleLowerCase("es")),
  );
  const displayedPhoto = preview || (editingId !== null ? currentPhotoUrl : "");

  return (
    <main className="workspace">
      <aside className="rail" aria-label="Navegación principal">
        <div className="brand-mark"><Wrench size={21} strokeWidth={2.2} /></div>
        <span className="rail-caption">ID7B</span>
        <div className="rail-rule" />
        <div className="rail-active" aria-label="Inventario"><PackagePlus size={19} /></div>
        <span className="rail-bottom">ID</span>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="wordmark"><span>INSTRUMENTS</span><span className="wordmark-light">DATA_7B</span></div>
          <div className="topbar-right">
            <span className="status-dot" />
            <span>{isAdmin ? "ADMINISTRACIÓN" : "INVENTARIO DE EQUIPOS"}</span>
            {isAdmin && <button className="session-button" type="button" onClick={handleLogout}><LogOut size={14} /> Salir</button>}
          </div>
        </header>

        <section className="page-heading">
          <div>
            <p className="eyebrow">CONTROL DE ACTIVOS <span> / </span> 01</p>
            <h1>InstrumentsData_<em>7B</em></h1>
            <p className="subheading">Registro técnico y trazabilidad de instrumentos aeronáuticos.</p>
          </div>
          <div className="asset-count"><strong>{String(instruments.length).padStart(2, "0")}</strong><span>REGISTROS<br />TOTALES</span></div>
        </section>

        <div className="content-grid">
          <section className="entry-panel" aria-labelledby="entry-title">
            {authLoading ? (
              <div className="empty-state"><LoaderCircle className="spin" size={22} /><span>Comprobando acceso...</span></div>
            ) : isAdmin ? (
              <>
                <div className="panel-heading">
                  <div className="panel-index">01</div>
                  <div><p className="eyebrow">{editingId === null ? "NUEVA ENTRADA" : `EDITANDO ID ${editingId}`}</p><h2 id="entry-title">{editingId === null ? "Registrar equipo" : "Editar equipo"}</h2></div>
                </div>
                <form onSubmit={submitForm}>
                  <label className="field-label" htmlFor="personaCarga">Persona que carga el dato</label>
                  <input id="personaCarga" autoComplete="name" maxLength={120} placeholder="Nombre y apellido" value={values.personaCarga} onChange={(event) => setValues({ ...values, personaCarga: event.target.value })} required />

                  <label className="field-label" htmlFor="nombreInstrumento">Nombre del instrumento</label>
                  <input id="nombreInstrumento" maxLength={150} placeholder="Ej. Multímetro digital" value={values.nombreInstrumento} onChange={(event) => setValues({ ...values, nombreInstrumento: event.target.value })} required />

                  <div className="field-row">
                    <div><label className="field-label" htmlFor="numeroParte">Nro. de parte</label><input id="numeroParte" maxLength={100} placeholder="P/N" value={values.numeroParte} onChange={(event) => setValues({ ...values, numeroParte: event.target.value })} required /></div>
                    <div><label className="field-label" htmlFor="numeroSerie">Nro. de serie</label><input id="numeroSerie" maxLength={100} placeholder="S/N" value={values.numeroSerie} onChange={(event) => setValues({ ...values, numeroSerie: event.target.value })} required /></div>
                  </div>

                  <span className="field-label">{editingId === null ? "Foto del instrumento" : "Foto (opcional para reemplazar)"}</span>
                  <label className={`photo-drop${displayedPhoto ? " has-photo" : ""}`} htmlFor="photo">
                    {displayedPhoto
                      ? <Image src={displayedPhoto} alt="Vista previa del instrumento" fill sizes="(max-width: 700px) 100vw, 360px" unoptimized />
                      : <><ImagePlus size={23} strokeWidth={1.5} /><span>Seleccionar foto</span><small>JPG, PNG o WEBP · máximo 5 MB</small></>}
                  </label>
                  <input ref={photoInput} className="visually-hidden" id="photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={choosePhoto} />
                  {selectedPhoto && <button className="remove-photo" type="button" onClick={clearNewPhoto}><X size={14} /> Quitar foto nueva</button>}

                  {error && <p className="message error-message" role="alert">{error}</p>}
                  {notice && <p className="message success-message" role="status">{notice}</p>}
                  <button className="submit-button" type="submit" disabled={saving}>
                    {saving ? <LoaderCircle className="spin" size={17} /> : <PackagePlus size={17} />}
                    {saving ? "Guardando registro..." : editingId === null ? "Guardar instrumento" : "Actualizar instrumento"}
                  </button>
                  {editingId !== null && <button className="cancel-button" type="button" onClick={resetForm}>Cancelar edición</button>}
                </form>
              </>
            ) : (
              <>
                <div className="panel-heading">
                  <div className="panel-index"><LogIn size={16} /></div>
                  <div><p className="eyebrow">ACCESO RESTRINGIDO</p><h2 id="entry-title">Administración</h2></div>
                </div>
                <p className="login-description">Inicia sesión con la clave de administrador para registrar, editar o eliminar instrumentos.</p>
                <form onSubmit={handleLogin}>
                  <label className="field-label" htmlFor="adminPassword">Clave de administrador</label>
                  <input id="adminPassword" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
                  {error && <p className="message error-message" role="alert">{error}</p>}
                  {notice && <p className="message success-message" role="status">{notice}</p>}
                  <button className="submit-button" type="submit" disabled={saving}>
                    {saving ? <LoaderCircle className="spin" size={17} /> : <LogIn size={17} />}
                    {saving ? "Verificando..." : "Iniciar sesión"}
                  </button>
                </form>
              </>
            )}
          </section>

          <section className="inventory-panel" aria-labelledby="inventory-title">
            <div className="inventory-header">
              <div className="panel-heading inventory-title-block">
                <div className="panel-index">02</div>
                <div><p className="eyebrow">BASE DE DATOS</p><h2 id="inventory-title">Instrumentos</h2></div>
              </div>
              <div className="search-box"><Search size={16} /><input aria-label="Buscar instrumentos" placeholder="Buscar equipo..." value={filter} onChange={(event) => setFilter(event.target.value)} /></div>
            </div>

            <div className="table-head"><span>EQUIPO / NÚMERO DE PARTE</span><span>NÚMERO DE SERIE</span><span>REGISTRADO POR</span><span>ACCIONES</span></div>
            {loading ? <div className="empty-state"><LoaderCircle className="spin" size={22} /><span>Cargando inventario...</span></div> : visibleInstruments.length === 0 ? (
              <div className="empty-state"><div className="empty-icon"><PackagePlus size={21} /></div><strong>{error ? "Base de datos sin conexión" : filter ? "Sin coincidencias" : "Aún no hay instrumentos"}</strong><span>{error || (filter ? "Prueba con otro número o nombre." : "Los nuevos registros aparecerán aquí.")}</span></div>
            ) : <div className="instrument-list">{visibleInstruments.map((instrument, index) => (
              <article className="instrument-row" key={instrument.id}>
                <div className="row-main"><div className="row-number">{String(index + 1).padStart(2, "0")}</div><Image className="instrument-photo" src={instrument.fotoUrl} alt={instrument.nombreInstrumento} width={54} height={54} unoptimized /><div className="instrument-name"><strong>{instrument.nombreInstrumento}</strong><span>P/N · {instrument.numeroParte}</span></div></div>
                <div className="serial-value">{instrument.numeroSerie}</div>
                <div className="uploader-value"><span className="avatar-initial">{instrument.personaCarga.trim().charAt(0).toUpperCase()}</span><span>{instrument.personaCarga}</span></div>
                <div className="row-actions">{isAdmin && <><button type="button" aria-label={`Editar ${instrument.nombreInstrumento}`} onClick={() => beginEdit(instrument)}><Pencil size={15} /></button><button type="button" aria-label={`Eliminar ${instrument.nombreInstrumento}`} disabled={deletingId === instrument.id} onClick={() => void handleDelete(instrument)}><Trash2 size={15} /></button></>}</div>
              </article>
            ))}</div>}
            <div className="inventory-foot"><span>MOSTRANDO {visibleInstruments.length} DE {instruments.length} REGISTROS</span><span>ORDEN · MÁS RECIENTES</span></div>
          </section>
        </div>

        <footer className="page-footer"><span>INSTRUMENTSDATA_7B <span className="footer-separator">/</span> CONTROL DE ACTIVOS</span><span>INVENTARIO DIGITAL</span></footer>
      </div>
    </main>
  );
}
