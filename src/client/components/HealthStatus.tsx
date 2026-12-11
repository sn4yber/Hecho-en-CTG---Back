"use client";

import { useHealth } from "@/client/hooks/useHealth";

export function HealthStatus() {
  const health = useHealth();

  return (
    <section className="w-full max-w-xl rounded-2xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-zinc-950">
      <p className="text-sm font-medium text-zinc-500">Cliente → servidor</p>
      {health.status === "loading" && <p className="mt-3 text-lg">Consultando /api/health…</p>}
      {health.status === "error" && (
        <p className="mt-3 text-lg text-red-600">{health.message}</p>
      )}
      {health.status === "ready" && (
        <dl className="mt-4 grid gap-3 text-sm">
          <div>
            <dt className="text-zinc-500">Estado</dt>
            <dd className="font-mono text-base">{health.data.status}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Arquitectura</dt>
            <dd className="font-mono text-base">{health.data.architecture}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Runtime</dt>
            <dd className="font-mono text-base">{health.data.runtime}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}
