// ==============================================================================
// JwtAuthenticationGuard
// NestJS Guard applying JwtStrategy and sanitizing authentication failure errors.
// Prevents secret, key, or internal stack trace leakage on 401 Unauthorized.
// ==============================================================================

import { Injectable, UnauthorizedException } from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";

@Injectable()
export class JwtAuthenticationGuard extends AuthGuard("jwt") {
  override handleRequest<TUser = unknown>(err: unknown, user: unknown): TUser {
    if (err || !user) {
      // Return clean generic 401 without leaking internal library exceptions or keys
      throw new UnauthorizedException("Authentication token is missing, invalid, or expired");
    }
    return user as TUser;
  }
}

export const JwtAuthGuard = JwtAuthenticationGuard;
