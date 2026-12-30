export const callbackUrl = 'http://127.0.0.1:53682/callback';

// PKCE binds this code to the verifier on this computer. The callback never receives tokens.
export async function completeLogin(client, requestUrl, expectedEmail) {
  const url = new URL(requestUrl, callbackUrl);
  if (url.pathname !== '/callback') return { status: 404, text: 'Page unavailable.' };
  if (url.searchParams.has('error')) return { status: 400, text: 'The sign-in link failed. Request a new link in your terminal.' };
  const codes = url.searchParams.getAll('code');
  if (codes.length !== 1 || !codes[0] || codes[0].length > 4096) return { status: 400, text: 'The sign-in code is missing or invalid.' };
  const { error } = await client.auth.exchangeCodeForSession(codes[0]);
  if (error) return { status: 400, text: 'The sign-in link expired or belongs to another login. Request a new link.' };
  const { data, error: userError } = await client.auth.getUser();
  if (userError || !data?.user?.email || data.user.email.toLowerCase() !== expectedEmail.toLowerCase()) {
    await client.auth.signOut({ scope: 'local' });
    return { status: 400, text: 'The account does not match this login. Request a new link.' };
  }
  return { status: 200, text: 'Align is connected. You can close this tab and return to your AI agent.' };
}
