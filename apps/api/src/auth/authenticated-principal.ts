// ==============================================================================
// AuthenticatedPrincipal
// Normalized security principal representing a cryptographically verified token caller.
// ==============================================================================

export interface AuthenticatedPrincipalProps {
  readonly authIssuer: string;
  readonly authSubject: string;
  readonly email?: string | null;
  readonly emailVerified?: boolean | null;
  readonly displayName?: string | null;
  readonly preferredUsername?: string | null;
}

export class AuthenticatedPrincipal {
  public readonly authIssuer: string;
  public readonly authSubject: string;
  public readonly email: string | null;
  public readonly emailVerified: boolean;
  public readonly displayName: string | null;
  public readonly preferredUsername: string | null;

  constructor(props: AuthenticatedPrincipalProps) {
    if (!props.authIssuer || props.authIssuer.trim().length === 0) {
      throw new Error("AuthenticatedPrincipal: authIssuer must be non-empty");
    }
    if (!props.authSubject || props.authSubject.trim().length === 0) {
      throw new Error("AuthenticatedPrincipal: authSubject must be non-empty");
    }

    this.authIssuer = props.authIssuer.trim();
    this.authSubject = props.authSubject.trim();
    this.email = props.email ?? null;
    this.emailVerified = props.emailVerified === true;
    this.displayName = props.displayName ?? null;
    this.preferredUsername = props.preferredUsername ?? null;
  }
}
