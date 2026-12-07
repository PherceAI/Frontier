'use client';

export default function ErrorGeneral({reset}: {error: Error; reset: () => void}) {
  return (
    <main className="mx-auto max-w-md px-6 py-24">
      <h1 className="text-2xl">No pudimos cargar esta pantalla</h1>
      <p className="mt-2 text-tinta-2">Revisa tu señal. Lo que ya estaba guardado sigue guardado.</p>
      <button className="boton mt-6" onClick={reset}>Intentar otra vez</button>
    </main>
  );
}
