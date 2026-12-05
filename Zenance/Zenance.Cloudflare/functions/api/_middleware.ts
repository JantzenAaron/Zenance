import { createRemoteJWKSet, jwtVerify } from "jose";
import type { PagesFunction } from "@cloudflare/workers-types";

interface Env {
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  ACCESS_ALLOWED_EMAIL?: string;
}

const jwksByIssuer = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function jsonError(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

export const onRequest: PagesFunction<Env> = async (context) => {
  if (new URL(context.request.url).pathname === "/api/health") {
    return context.next();
  }

  const issuer = context.env.ACCESS_TEAM_DOMAIN?.replace(/\/$/, "");
  const audience = context.env.ACCESS_AUD?.trim();
  const allowedEmail = context.env.ACCESS_ALLOWED_EMAIL?.trim().toLowerCase();
  if (!issuer || !audience || !allowedEmail) {
    return jsonError("Cloudflare Access is not configured for this API.", 503);
  }

  let issuerUrl: URL;
  try {
    issuerUrl = new URL(issuer);
  } catch {
    return jsonError("Cloudflare Access issuer configuration is invalid.", 503);
  }

  if (issuerUrl.protocol !== "https:" || !issuerUrl.hostname.endsWith(".cloudflareaccess.com") ||
      issuerUrl.pathname !== "/" || issuerUrl.search !== "" || issuerUrl.hash !== "") {
    return jsonError("Cloudflare Access issuer configuration is invalid.", 503);
  }

  const assertion = context.request.headers.get("Cf-Access-Jwt-Assertion");
  if (!assertion) {
    return jsonError("Authentication is required.", 401);
  }

  try {
    let jwks = jwksByIssuer.get(issuer);
    if (!jwks) {
      jwks = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
      jwksByIssuer.set(issuer, jwks);
    }

    const { payload } = await jwtVerify(assertion, jwks, { issuer, audience });
    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    if (!email || email !== allowedEmail) {
      return jsonError("This account is not authorized to use Zenance.", 403);
    }
  } catch {
    return jsonError("The Cloudflare Access assertion is invalid or expired.", 401);
  }

  return context.next();
};
