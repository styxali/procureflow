// ==============================================================================
// Organization Domain Entity
// Framework-free representation of an Organization domain aggregate.
// ==============================================================================

export interface OrganizationProps {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export class Organization {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  constructor(props: OrganizationProps) {
    this.id = props.id;
    this.slug = props.slug;
    this.name = props.name;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }
}
