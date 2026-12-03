CREATE TABLE IF NOT EXISTS instrumentos (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    persona_carga VARCHAR(120) NOT NULL,
    nombre_instrumento VARCHAR(150) NOT NULL,
    numero_parte VARCHAR(100) NOT NULL,
    numero_serie VARCHAR(100) NOT NULL,
    foto_url TEXT NOT NULL
);
