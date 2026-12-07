import Link from 'next/link';

export default function NoExiste() {
  return (
    <main className="mx-auto max-w-md px-6 py-24">
      <h1 className="text-2xl">Esta página no existe</h1>
      <p className="mt-2 text-tinta-2">Puede que el enlace esté incompleto.</p>
      <Link className="boton mt-6" href="/">Ir al inicio</Link>
    </main>
  );
}
