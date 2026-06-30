export type FetchResult<T> = 
  | { success: true; data: T; error?: never; userMessage?: never }
  | { success: false; data?: never; error: string; userMessage: string };

export async function fetchWithErrorHandling<T>(
  url: string,
  options?: RequestInit & { timeoutMs?: number; isAiCall?: boolean },
  accessToken?: string
): Promise<FetchResult<T>> {
  // Merge accessToken into headers
  const mergedHeaders: Record<string, string> = {
    ...(options?.headers as Record<string, string>),
  };
  if (accessToken) {
    mergedHeaders['Authorization'] = `Bearer ${accessToken}`;
  }
  const mergedOptions = options ? { ...options, headers: mergedHeaders } : { headers: mergedHeaders };

  const isAi = !!(
    options?.isAiCall ||
    url.includes("api.groq.com") ||
    url.includes("openrouter.ai") ||
    url.includes("api.siliconflow.cn") ||
    url.includes("/api/ai/")
  );

  const timeoutMs = options?.timeoutMs || 30000; // 30 seconds default

  const executeFetch = async (attemptUrl: string, attemptOptions: RequestInit): Promise<Response> => {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(attemptUrl, {
        ...attemptOptions,
        signal: controller.signal,
      });
      clearTimeout(id);
      return response;
    } catch (err) {
      clearTimeout(id);
      throw err;
    }
  };

  try {
    let response: Response;
    try {
      response = await executeFetch(url, mergedOptions);
    } catch (err: any) {
      console.error("[fetchWithErrorHandling] Network/Timeout error:", err);
      // Check if it's a timeout
      const isTimeout = err.name === "AbortError" || err.message?.toLowerCase().includes("timeout") || err.message?.toLowerCase().includes("aborted");
      if (isTimeout) {
        return {
          success: false,
          error: "TimeoutError",
          userMessage: isAi 
            ? "This is taking longer than usual. Please try again." 
            : "Request timed out. Try again."
        };
      }
      // Otherwise, it's a network failure
      return {
        success: false,
        error: err.message || "NetworkError",
        userMessage: isAi
          ? "No internet connection detected. Please check your connection and try again."
          : "No internet connection."
      };
    }

    // Handle HTTP status codes
    if (!response.ok) {
      const status = response.status;
      const statusText = response.statusText;
      let bodyText = "";
      try {
        bodyText = await response.text();
      } catch (_) {}

      console.error(`[fetchWithErrorHandling] HTTP Error ${status}: ${statusText}`, bodyText);

      if (status === 429) {
        if (isAi) {
          // AI 429
          // If we are calling SiliconFlow, show the specific message
          if (url.includes("api.siliconflow.cn")) {
            return {
              success: false,
              error: "HTTP 429 from SiliconFlow",
              userMessage: "Our AI is very busy right now. Please try again in a few minutes."
            };
          }
          // Otherwise, return error to let the caller (e.g. server-side callAI waterfall) handle the next retry
          return {
            success: false,
            error: `HTTP 429 from ${url}`,
            userMessage: "Our AI is very busy right now. Please try again in a few minutes."
          };
        } else {
          // Non-AI 429: wait 2 seconds, retry once
          console.warn("[fetchWithErrorHandling] Non-AI 429 encountered. Retrying in 2 seconds...");
          await new Promise((resolve) => setTimeout(resolve, 2000));
          try {
            response = await executeFetch(url, mergedOptions);
            if (response.ok) {
              let parsedRetry: any;
              const retryContentType = response.headers.get("content-type") || "";
              if (retryContentType.includes("application/json")) {
                parsedRetry = await response.json();
              } else {
                parsedRetry = await response.text();
              }
              return { success: true, data: parsedRetry };
            } else {
              console.error(`[fetchWithErrorHandling] Retry failed with HTTP ${response.status}`);
              return {
                success: false,
                error: `HTTP ${response.status} after retry`,
                userMessage: "Too many requests. Please wait a moment."
              };
            }
          } catch (retryErr: any) {
            console.error("[fetchWithErrorHandling] Retry network/timeout error:", retryErr);
            const isTimeout = retryErr.name === "AbortError" || retryErr.message?.toLowerCase().includes("timeout");
            return {
              success: false,
              error: retryErr.message || "RetryError",
              userMessage: isTimeout ? "Request timed out. Try again." : "No internet connection."
            };
          }
        }
      }

      if (status === 500) {
        return {
          success: false,
          error: "HTTP 500",
          userMessage: isAi
            ? "Service temporarily unavailable. Please try again."
            : "Service temporarily unavailable."
        };
      }

      // Any other non-ok HTTP status (e.g. 400, 404, etc.)
      return {
        success: false,
        error: `HTTP ${status}: ${statusText}`,
        userMessage: isAi
          ? "Service temporarily unavailable. Please try again."
          : "Service temporarily unavailable."
      };
    }

    // Success! Parse response
    let data: any;
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      data = await response.json();
    } else {
      data = await response.text();
    }

    // Check if the server returned { success: false, ... }
    if (data && typeof data === "object" && "success" in data && data.success === false) {
      return {
        success: false,
        error: data.error || "ServerError",
        userMessage: data.userMessage || "Service temporarily unavailable. Please try again."
      };
    }

    return { success: true, data: data as T };
  } catch (globalErr: any) {
    console.error("[fetchWithErrorHandling] Unexpected error:", globalErr);
    return {
      success: false,
      error: globalErr.message || "UnknownError",
      userMessage: isAi
        ? "Service temporarily unavailable. Please try again."
        : "Service temporarily unavailable."
    };
  }
}
