import { createHttpClient } from "@ably/pubsub-server";

const CLIENT_ID = /^[A-Za-z0-9_-]{1,64}$/;
/** appId.keyId:keySecret */
const API_KEY = /^[^.:\s]+\.[^.:\s]+:[^:\s]+$/;

function answer(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** Issues the temporary permission a screen needs to use the channels of the auction. */
export async function GET(request: Request): Promise<Response> {
  const clientId = new URL(request.url).searchParams.get("clientId");
  if (clientId === null || !CLIENT_ID.test(clientId)) {
    return answer({ error: "Informe um clientId válido." }, 400);
  }

  const key = process.env.ABLY_API_KEY;
  if (!key || !API_KEY.test(key)) {
    return answer({ error: "ABLY_API_KEY não está configurada corretamente no servidor." }, 500);
  }

  const tokenRequest = await createHttpClient({ key }).auth.createTokenRequest({
    clientId,
    capability: { "leilao:*": ["publish", "subscribe", "presence"] },
  });
  return answer(tokenRequest);
}
