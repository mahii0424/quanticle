export async function apiFetch(
  url: string,
  options: RequestInit = {},
  accessToken: string | null
): Promise<Response> {
  return fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { 'Authorization': `Bearer ${accessToken}` } : {}),
      ...(options.headers || {}),
    },
  });
}
