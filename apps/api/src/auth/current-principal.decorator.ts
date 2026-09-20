// ==============================================================================
// CurrentPrincipal Decorator
// Parameter decorator extracting the verified AuthenticatedPrincipal from request.user.
// ==============================================================================

import { createParamDecorator, type ExecutionContext, UnauthorizedException } from "@nestjs/common";
import { AuthenticatedPrincipal } from "./authenticated-principal.js";

export function extractCurrentPrincipal(
  _data: unknown,
  ctx: ExecutionContext,
): AuthenticatedPrincipal {
  const request = ctx.switchToHttp().getRequest<{ user?: unknown }>();
  if (!request.user || !(request.user instanceof AuthenticatedPrincipal)) {
    throw new UnauthorizedException("Authenticated principal is not available on request");
  }
  return request.user;
}

export const CurrentPrincipal = createParamDecorator(extractCurrentPrincipal);
