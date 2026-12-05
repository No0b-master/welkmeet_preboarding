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