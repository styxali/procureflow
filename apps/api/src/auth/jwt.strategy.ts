// ==============================================================================
// JwtStrategy
// Validates RS256 JWT access tokens against configured OIDC issuer and JWKS.
// Enforces required claims (iss, sub, aud, exp) and normalizes into AuthenticatedPrincipal.
// ==============================================================================

import { Injectable, Inject, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { passportJwtSecret } from "jwks-rsa";
import { OIDC_CONFIGURATION } from "./auth.tokens.js";
import { type ApiOidcConfig } from "./auth.config.js";
import { AuthenticatedPrincipal } from "./authenticated-principal.js";

export interface RawJwtPayload {
  iss?: unknown;
  sub?: unknown;
  aud?: unknown;
  exp?: unknown;
  email?: unknown;
  email_verified?: unknown;
  name?: unknown;
  preferred_username?: unknown;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, "jwt") {
  constructor(
    @Inject(OIDC_CONFIGURATION)
    private readonly oidcConfig: ApiOidcConfig,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKeyProvider: passportJwtSecret({
        cache: true,
        rateLimit: true,
        jwksRequestsPerMinute: 10,
        jwksUri: oidcConfig.jwksUrl,
      }),
      issuer: oidcConfig.issuer,
      audience: oidcConfig.audience,
      algorithms: ["RS256"],
    });
  }

  validate(payload: unknown): AuthenticatedPrincipal {
    if (!payload || typeof payload !== "object") {
      throw new UnauthorizedException("Invalid token payload");
    }

    const raw = payload as RawJwtPayload;

    if (typeof raw.iss !== "string" || raw.iss !== this.oidcConfig.issuer) {
      throw new UnauthorizedException("Invalid token issuer");
    }

    if (typeof raw.sub !== "string" || raw.sub.trim().length === 0) {
      throw new UnauthorizedException("Invalid token subject");
    }

    const audMatch = Array.isArray(raw.aud)
      ? raw.aud.includes(this.oidcConfig.audience)
      : raw.aud === this.oidcConfig.audience;

    if (!audMatch) {
      throw new UnauthorizedException("Invalid token audience");
    }

    if (typeof raw.exp !== "number" || raw.exp <= Math.floor(Date.now() / 1000)) {
      throw new UnauthorizedException("Token has expired");
    }

    const email =
      typeof raw.email === "string" && raw.email.trim().length > 0 ? raw.email.trim() : null;
    const displayName =
      typeof raw.name === "string" && raw.name.trim().length > 0 ? raw.name.trim() : null;
    const preferredUsername =
      typeof raw.preferred_username === "string" && raw.preferred_username.trim().length > 0
        ? raw.preferred_username.trim()
        : null;

    const emailVerified = raw.email_verified === true;

    return new AuthenticatedPrincipal({
      authIssuer: raw.iss,
      authSubject: raw.sub,
      email,
      emailVerified,
      displayName,
      preferredUsername,
    });
  }
}
