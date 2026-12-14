export type BugPilotSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface BugPilotConfig {
  apiKey: string;
  endpoint: string;
  environment?: string;
  releaseVersion?: string;
}

export interface BugPilotContext {
  route?: string;
  severity?: BugPilotSeverity;
  metadata?: Record<string, unknown>;
}

interface InternalConfig {
  apiKey: string;
  endpoint: string;
  environment: string;
  releaseVersion?: string;
}

let activeConfig: InternalConfig | null = null;
let previousWindowOnError: OnErrorEventHandler | null = null;
let browserRejectionHandler: ((event: PromiseRejectionEvent) => void) | null =
  null;
let nodeUncaughtHandler: ((error: Error) => void) | null = null;
let nodeRejectionHandler: ((reason: unknown) => void) | null = null;

function normalizeEndpoint(endpoint: string): string {
  return endpoint.replace(/\/+$/, "");
}

function normalizeUnknownError(input: unknown): {
  errorType: string;
  message: string;
  stackTrace?: string;
} {
  if (input instanceof Error) {
    return {
      errorType: input.name || "Error",
      message: input.message || "Unknown error",
      stackTrace: input.stack,
    };
  }

  if (typeof input === "string") {
    return {
      errorType: "Error",
      message: input,
    };
  }

  return {
    errorType: "UnknownError",
    message: "Non-error value thrown",
  };
}

async function sendPayload(payload: Record<string, unknown>): Promise<void> {
  if (!activeConfig || typeof fetch !== "function") {
    return;
  }

  try {
    await fetch(activeConfig.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-BugPilot-Key": activeConfig.apiKey,
      },
      body: JSON.stringify(payload),
      keepalive: true,
    });
  } catch {
    // Fail-safe: SDK transport errors must never crash the host application.
  }
}

function attachBrowserHooks(): void {
  if (typeof window === "undefined") return;

  previousWindowOnError = window.onerror;
  window.onerror = (
    message,
    source,
    lineno,
    colno,
    error,
  ): boolean => {
    try {
      const normalized = error
        ? normalizeUnknownError(error)
        : {
            errorType: "WindowError",
            message: typeof message === "string" ? message : "Script error",
            stackTrace: source
              ? `at ${source}:${lineno ?? 0}:${colno ?? 0}`
              : undefined,
          };

      void sendPayload({
        ...normalized,
        environment: activeConfig?.environment,
        releaseVersion: activeConfig?.releaseVersion,
        route: window.location?.pathname,
        severity: "HIGH",
        occurredAt: new Date().toISOString(),
      });
    } catch {
      // Fail-safe
    }

    if (typeof previousWindowOnError === "function") {
      return Boolean(
        previousWindowOnError.call(window, message, source, lineno, colno, error),
      );
    }
    return false;
  };

  browserRejectionHandler = (event: PromiseRejectionEvent) => {
    try {
      const normalized = normalizeUnknownError(event.reason);
      void sendPayload({
        ...normalized,
        environment: activeConfig?.environment,
        releaseVersion: activeConfig?.releaseVersion,
        route: window.location?.pathname,
        severity: "HIGH",
        occurredAt: new Date().toISOString(),
      });
    } catch {
      // Fail-safe
    }
  };

  window.addEventListener("unhandledrejection", browserRejectionHandler);
}

function attachNodeHooks(): void {
  if (typeof process === "undefined" || typeof process.on !== "function") {
    return;
  }

  nodeUncaughtHandler = (error: Error) => {
    void BugPilot.captureException(error, { severity: "CRITICAL" });
  };

  nodeRejectionHandler = (reason: unknown) => {
    void BugPilot.captureException(reason, { severity: "HIGH" });
  };

  process.on("uncaughtException", nodeUncaughtHandler);
  process.on("unhandledRejection", nodeRejectionHandler);
}

export const BugPilot = {
  init(config: BugPilotConfig): void {
    try {
      BugPilot.teardown();
      activeConfig = {
        apiKey: config.apiKey,
        endpoint: normalizeEndpoint(config.endpoint),
        environment: config.environment ?? "production",
        releaseVersion: config.releaseVersion,
      };
      attachBrowserHooks();
      attachNodeHooks();
    } catch {
      // Fail-safe
    }
  },

  async captureException(
    error: unknown,
    context?: BugPilotContext,
  ): Promise<void> {
    if (!activeConfig) return;

    try {
      const normalized = normalizeUnknownError(error);
      const route =
        context?.route ??
        (typeof window !== "undefined" ? window.location?.pathname : undefined);

      await sendPayload({
        ...normalized,
        environment: activeConfig.environment,
        releaseVersion: activeConfig.releaseVersion,
        route,
        severity: context?.severity ?? "HIGH",
        metadata: context?.metadata ?? {},
        occurredAt: new Date().toISOString(),
      });
    } catch {
      // Fail-safe
    }
  },

  async captureMessage(
    message: string,
    severity: BugPilotSeverity = "MEDIUM",
    context?: Omit<BugPilotContext, "severity">,
  ): Promise<void> {
    if (!activeConfig) return;

    try {
      const route =
        context?.route ??
        (typeof window !== "undefined" ? window.location?.pathname : undefined);

      await sendPayload({
        errorType: "Message",
        message,
        stackTrace: [],
        environment: activeConfig.environment,
        releaseVersion: activeConfig.releaseVersion,
        route,
        severity,
        metadata: context?.metadata ?? {},
        occurredAt: new Date().toISOString(),
      });
    } catch {
      // Fail-safe
    }
  },

  teardown(): void {
    try {
      if (typeof window !== "undefined") {
        if (previousWindowOnError !== null) {
          window.onerror = previousWindowOnError;
          previousWindowOnError = null;
        }
        if (browserRejectionHandler) {
          window.removeEventListener(
            "unhandledrejection",
            browserRejectionHandler,
          );
          browserRejectionHandler = null;
        }
      }

      if (typeof process !== "undefined" && typeof process.off === "function") {
        if (nodeUncaughtHandler) {
          process.off("uncaughtException", nodeUncaughtHandler);
          nodeUncaughtHandler = null;
        }
        if (nodeRejectionHandler) {
          process.off("unhandledRejection", nodeRejectionHandler);
          nodeRejectionHandler = null;
        }
      }

      activeConfig = null;
    } catch {
      // Fail-safe
    }
  },
};
