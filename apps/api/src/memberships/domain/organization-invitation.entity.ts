// ==============================================================================
// OrganizationInvitation Domain Entity
// Represents a pending or resolved invitation to join an organization.
// ==============================================================================

export interface OrganizationInvitationProps {
  id: string;
  organizationId: string;
  invitedEmail: string;
  role: string;
  tokenHash: string;
  createdByUserId: string;
  acceptedByUserId?: string | null;
  expiresAt: Date;
  acceptedAt?: Date | null;
  revokedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export class OrganizationInvitation {
  readonly id: string;
  readonly organizationId: string;
  readonly invitedEmail: string;
  readonly role: string;
  readonly tokenHash: string;
  readonly createdByUserId: string;
  readonly acceptedByUserId: string | null;
  readonly expiresAt: Date;
  readonly acceptedAt: Date | null;
  readonly revokedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  constructor(props: OrganizationInvitationProps) {
    this.id = props.id;
    this.organizationId = props.organizationId;
    this.invitedEmail = props.invitedEmail;
    this.role = props.role;
    this.tokenHash = props.tokenHash;
    this.createdByUserId = props.createdByUserId;
    this.acceptedByUserId = props.acceptedByUserId ?? null;
    this.expiresAt = props.expiresAt;
    this.acceptedAt = props.acceptedAt ?? null;
    this.revokedAt = props.revokedAt ?? null;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }
}
