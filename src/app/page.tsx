import { HealthStatus } from "@/client/components/HealthStatus";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-16">
      <header className="flex flex-col gap-2">
        <p className="text-sm font-medium tracking-wide text-zinc-500">Hecho en CTG</p>
        <h1 className="text-3xl font-semibold tracking-tight">Monolito cliente-servidor</h1>
        <p className="max-w-xl text-zinc-600 dark:text-zinc-400">
          Un solo proceso de Next.js sirve la interfaz y la API. El navegador llama a{" "}
          <code className="font-mono text-sm">/api/health</code> en el mismo origen.
        </p>
      </header>
      <HealthStatus />
    </main>
  );
}
