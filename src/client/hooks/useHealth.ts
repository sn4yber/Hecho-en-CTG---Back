"use client";

import { useEffect, useState } from "react";

import { apiGet } from "@/client/services/apiClient";
import type { HealthResponse } from "@/shared/schemas/health";

type HealthState =
  | { status: "loading" }
  | { status: "ready"; data: HealthResponse }
  | { status: "error"; message: string };

export function useHealth(): HealthState {
  const [state, setState] = useState<HealthState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;

    apiGet<HealthResponse>("/api/health")
      .then((data) => {
        if (!cancelled) setState({ status: "ready", data });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState({
            status: "error",
            message: error instanceof Error ? error.message : "No se pudo consultar el servidor",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
