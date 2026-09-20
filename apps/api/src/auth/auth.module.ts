// ==============================================================================
// AuthModule
// Configures Passport, JwtStrategy, and JwtAuthGuard for OIDC bearer token authentication.
// ==============================================================================

import { Module, type DynamicModule, type Provider } from "@nestjs/common";
import { PassportModule } from "@nestjs/passport";
import { OIDC_CONFIGURATION } from "./auth.tokens.js";
import { readRequiredOidcConfig, type ApiOidcConfig } from "./auth.config.js";
import { JwtStrategy } from "./jwt.strategy.js";
import { JwtAuthenticationGuard } from "./jwt-auth.guard.js";

const defaultConfigProvider: Provider = {
  provide: OIDC_CONFIGURATION,
  useFactory: () => readRequiredOidcConfig(),
};

@Module({
  imports: [PassportModule.register({ defaultStrategy: "jwt" })],
  providers: [defaultConfigProvider, JwtStrategy, JwtAuthenticationGuard],
  exports: [OIDC_CONFIGURATION, JwtAuthenticationGuard, PassportModule],
})
export class AuthModule {
  static register(configOverride?: ApiOidcConfig): DynamicModule {
    const oidcConfigProvider: Provider = {
      provide: OIDC_CONFIGURATION,
      useFactory: () => configOverride ?? readRequiredOidcConfig(),
    };

    return {
      module: AuthModule,
      imports: [PassportModule.register({ defaultStrategy: "jwt" })],
      providers: [oidcConfigProvider, JwtStrategy, JwtAuthenticationGuard],
      exports: [OIDC_CONFIGURATION, JwtAuthenticationGuard, PassportModule],
    };
  }
}
