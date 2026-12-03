import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "InstrumentsData_7B | Registro de instrumentos",
  description: "Registro y administración de instrumentos aeronáuticos.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}