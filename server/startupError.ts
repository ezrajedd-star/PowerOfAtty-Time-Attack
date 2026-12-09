// If a function's server code fails to load (a missing module, a bad build, a
// runtime mismatch), Vercel would answer with a bare FUNCTION_INVOCATION_FAILED
// page and the app could only say "Request failed (500)". The api/ entry files
// load the handlers inside a try and answer with this JSON instead, so the reason
// shows in the app and in Vercel's logs.
export function startupError(err: unknown): Response {
  const reason = err instanceof Error ? err.message : String(err);
  console.error('Function failed to start:', err);
  return new Response(
    JSON.stringify({ error: 'STARTUP', message: `Server failed to start: ${reason.split('\n')[0].slice(0, 300)}` }),
    { status: 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } },
  );
}
