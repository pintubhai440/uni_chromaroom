export async function parseApiResponse<T = Record<string, unknown>>(res: Response): Promise<T> {
  const text = await res.text();
  if (!text) {
    if (!res.ok) throw new Error(`Request failed (${res.status}).`);
    return {} as T;
  }
  try {
    const parsed = JSON.parse(text) as T & { error?: string };
    if (!res.ok) {
      throw new Error(parsed.error || `Request failed (${res.status}).`);
    }
    return parsed;
  } catch (err) {
    if (err instanceof SyntaxError) {
      throw new Error(
        res.status >= 500
          ? 'Server is temporarily busy. Please click Refresh to try again.'
          : `Unexpected server response (${res.status}). Please refresh and retry.`,
      );
    }
    throw err;
  }
}
