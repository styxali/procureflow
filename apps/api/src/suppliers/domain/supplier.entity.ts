// ==============================================================================
// Supplier Domain Entity
// Framework-free representation of a Supplier domain entity.
// ==============================================================================

export interface SupplierProps {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly name: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export class Supplier {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly name: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  constructor(props: SupplierProps) {
    this.id = props.id;
    this.organizationId = props.organizationId;
    this.code = props.code;
    this.name = props.name;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }
}
