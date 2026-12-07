export async function isSignupFunctionAvailable(supabaseUrl) {
  try {
    const response = await fetch(`${supabaseUrl}/functions/v1/waitlist-signup`, {
      method: 'GET',
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    return response.status !== 404 && response.status < 500;
  } catch {
    return false;
  }
}

export function isDuplicateSignup(error, status) {
  return error?.code === '23505' || status === 409 || error?.context?.status === 409;
}

export function isNewSignup({ data, error, status }, directInsert = false) {
  if (error) return false;
  // The function rejects duplicates with 409, so a successful response is always a new row.
  return directInsert ? status === 201 : data?.ok === true && data?.created !== false;
}