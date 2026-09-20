import { execSync } from "node:child_process";
import * as path from "node:path";
import { PostgreSqlContainer, StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import pg from "pg";
import {
  createDatabaseClient,
  DatabaseClient,
  Prisma,
  runInTenantTransaction,
} from "../src/index.js";

const { Client } = pg;

describe("PF-08 PostgreSQL Row-Level Security & Tenant Isolation Proof", () => {
  let container: StartedPostgreSqlContainer;
  let adminUri: string;
  let migratorUri: string;
  let appUri: string;
  let appClient: DatabaseClient;

  beforeAll(async () => {
    // 1. Start disposable real PostgreSQL 18.6 container (the current repository authority)
    container = await new PostgreSqlContainer("postgres:18.6-bookworm")
      .withDatabase("procureflow")
      .withUsername("postgres")
      .withPassword("rls_bootstrap_secret_123")
      .start();

    adminUri = container.getConnectionUri();

    // 2. Establish ProcureFlow roles and schema ownership via bootstrap superuser
    const adminClient = new Client({ connectionString: adminUri });
    await adminClient.connect();
    try {
      await adminClient.query(`
        DO $$
        BEGIN
          IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'procureflow_owner') THEN
            CREATE ROLE procureflow_owner NOLOGIN;
          END IF;
          IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'procureflow_migrator') THEN
            CREATE ROLE procureflow_migrator WITH LOGIN PASSWORD 'migrator_pass_123';
          END IF;
          IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'procureflow_app') THEN
            CREATE ROLE procureflow_app WITH LOGIN PASSWORD 'app_pass_123'
              NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
          END IF;
        END
        $$;

        GRANT procureflow_owner TO procureflow_migrator;
        ALTER SCHEMA public OWNER TO procureflow_owner;

        REVOKE ALL ON SCHEMA public FROM PUBLIC;
        REVOKE CREATE ON SCHEMA public FROM PUBLIC;

        GRANT USAGE, CREATE ON SCHEMA public TO procureflow_owner;
        GRANT USAGE, CREATE ON SCHEMA public TO procureflow_migrator;
        GRANT USAGE ON SCHEMA public TO procureflow_app;

        ALTER DEFAULT PRIVILEGES FOR ROLE procureflow_owner IN SCHEMA public
          GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO procureflow_app;
        ALTER DEFAULT PRIVILEGES FOR ROLE procureflow_owner IN SCHEMA public
          GRANT USAGE, SELECT ON SEQUENCES TO procureflow_app;

        ALTER DEFAULT PRIVILEGES FOR ROLE procureflow_migrator IN SCHEMA public
          GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO procureflow_app;
        ALTER DEFAULT PRIVILEGES FOR ROLE procureflow_migrator IN SCHEMA public
          GRANT USAGE, SELECT ON SEQUENCES TO procureflow_app;
      `);
    } finally {
      await adminClient.end();
    }

    const host = container.getHost();
    const port = container.getPort();
    migratorUri = `postgresql://procureflow_migrator:migrator_pass_123@${host}:${port}/procureflow`;
    appUri = `postgresql://procureflow_app:app_pass_123@${host}:${port}/procureflow`;

    // 3. Deploy committed migrations using the direct migrator connection
    const pkgRoot = path.resolve(__dirname, "..");
    execSync("pnpm prisma migrate deploy", {
      cwd: pkgRoot,
      env: {
        ...process.env,
        DIRECT_DATABASE_URL: migratorUri,
      },
      stdio: "pipe",
    });

    // 4. Initialize runtime client using the restricted runtime app role
    appClient = createDatabaseClient({ connectionString: appUri });
  }, 180000);

  afterAll(async () => {
    if (appClient) {
      await appClient.close();
    }
    if (container) {
      await container.stop();
    }
  }, 60000);

  describe("A. Role Metadata Proof", () => {
    it("proves procureflow_app is not superuser and has NOBYPASSRLS", async () => {
      const rawClient = new Client({ connectionString: appUri });
      await rawClient.connect();
      try {
        const res = await rawClient.query<{
          rolsuper: boolean;
          rolbypassrls: boolean;
        }>(`
          SELECT rolsuper, rolbypassrls
          FROM pg_roles
          WHERE rolname = 'procureflow_app';
        `);

        expect(res.rows).toHaveLength(1);
        expect(res.rows[0]?.rolsuper).toBe(false);
        expect(res.rows[0]?.rolbypassrls).toBe(false);
      } finally {
        await rawClient.end();
      }
    });

    it("proves suppliers table is owned by procureflow_owner, not runtime app role", async () => {
      const rawClient = new Client({ connectionString: appUri });
      await rawClient.connect();
      try {
        const res = await rawClient.query<{ tableowner: string }>(`
          SELECT tableowner
          FROM pg_tables
          WHERE schemaname = 'public' AND tablename = 'suppliers';
        `);

        expect(res.rows).toHaveLength(1);
        expect(res.rows[0]?.tableowner).toBe("procureflow_owner");
        expect(res.rows[0]?.tableowner).not.toBe("procureflow_app");
      } finally {
        await rawClient.end();
      }
    });
  });

  describe("B. Policy Metadata Proof", () => {
    it("proves suppliers has relrowsecurity = true and relforcerowsecurity = true", async () => {
      const rawClient = new Client({ connectionString: appUri });
      await rawClient.connect();
      try {
        const res = await rawClient.query<{
          relrowsecurity: boolean;
          relforcerowsecurity: boolean;
        }>(`
          SELECT relrowsecurity, relforcerowsecurity
          FROM pg_class
          WHERE relname = 'suppliers' AND relnamespace = 'public'::regnamespace;
        `);

        expect(res.rows).toHaveLength(1);
        expect(res.rows[0]?.relrowsecurity).toBe(true);
        expect(res.rows[0]?.relforcerowsecurity).toBe(true);
      } finally {
        await rawClient.end();
      }
    });

    it("proves tenant_isolation_policy exists for procureflow_app with USING and WITH CHECK", async () => {
      const rawClient = new Client({ connectionString: appUri });
      await rawClient.connect();
      try {
        const res = await rawClient.query<{
          policyname: string;
          roles: string[];
          cmd: string;
          qual: string;
          with_check: string;
        }>(`
          SELECT policyname, roles::text[] AS roles, cmd, qual, with_check
          FROM pg_policies
          WHERE tablename = 'suppliers' AND schemaname = 'public';
        `);

        expect(res.rows).toHaveLength(1);
        const policy = res.rows[0];
        expect(policy?.policyname).toBe("tenant_isolation_policy");
        expect(policy?.roles).toContain("procureflow_app");
        expect(policy?.cmd).toBe("ALL");
        expect(policy?.qual).toContain("app.current_organization_id");
        expect(policy?.with_check).toContain("app.current_organization_id");
      } finally {
        await rawClient.end();
      }
    });
  });

  describe("C. Missing Context Behavior", () => {
    let testOrgId: string;

    beforeAll(async () => {
      const org = await appClient.prisma.organization.create({
        data: {
          slug: "missing-context-org",
          name: "Missing Context Org",
        },
      });
      testOrgId = org.id;

      // Seed one supplier inside valid tenant transaction
      await runInTenantTransaction(appClient, testOrgId, async (tx) => {
        await tx.supplier.create({
          data: {
            organizationId: testOrgId,
            code: "SUP-MC-1",
            name: "Supplier Missing Context 1",
          },
        });
      });
    });

    it("returns zero rows when runtime role performs direct SELECT outside tenant transaction", async () => {
      const suppliers = await appClient.prisma.supplier.findMany();
      expect(suppliers).toEqual([]);

      const single = await appClient.prisma.supplier.findFirst({
        where: { code: "SUP-MC-1" },
      });
      expect(single).toBeNull();
    });

    it("rejects direct runtime INSERT without tenant context via PostgreSQL RLS violation", async () => {
      await expect(
        appClient.prisma.supplier.create({
          data: {
            organizationId: testOrgId,
            code: "SUP-UNAUTH",
            name: "Unauthorized Supplier",
          },
        }),
      ).rejects.toThrow(/row-level security|policy/i);
    });
  });

  describe("D. Tenant A / Tenant B Read Isolation", () => {
    let orgAId: string;
    let orgBId: string;

    beforeAll(async () => {
      const orgA = await appClient.prisma.organization.create({
        data: { slug: "tenant-read-a", name: "Tenant Read A" },
      });
      orgAId = orgA.id;

      const orgB = await appClient.prisma.organization.create({
        data: { slug: "tenant-read-b", name: "Tenant Read B" },
      });
      orgBId = orgB.id;

      // Seed supplier A
      await runInTenantTransaction(appClient, orgAId, async (tx) => {
        await tx.supplier.create({
          data: {
            organizationId: orgAId,
            code: "ALPHA",
            name: "Alpha Supplier",
          },
        });
      });

      // Seed supplier B
      await runInTenantTransaction(appClient, orgBId, async (tx) => {
        await tx.supplier.create({
          data: {
            organizationId: orgBId,
            code: "BETA",
            name: "Beta Supplier",
          },
        });
      });
    });

    it("allows Tenant A to see only Tenant A suppliers (intentionally omitting organizationId filter)", async () => {
      const result = await runInTenantTransaction(appClient, orgAId, async (tx) => {
        return await tx.supplier.findMany();
      });

      expect(result).toHaveLength(1);
      expect(result[0]?.code).toBe("ALPHA");
      expect(result[0]?.organizationId).toBe(orgAId);
    });

    it("allows Tenant B to see only Tenant B suppliers (intentionally omitting organizationId filter)", async () => {
      const result = await runInTenantTransaction(appClient, orgBId, async (tx) => {
        return await tx.supplier.findMany();
      });

      expect(result).toHaveLength(1);
      expect(result[0]?.code).toBe("BETA");
      expect(result[0]?.organizationId).toBe(orgBId);
    });
  });

  describe("E. Cross-Tenant Writes Prevention", () => {
    let orgAId: string;
    let orgBId: string;
    let supplierBId: string;

    beforeAll(async () => {
      const orgA = await appClient.prisma.organization.create({
        data: { slug: "tenant-write-a", name: "Tenant Write A" },
      });
      orgAId = orgA.id;

      const orgB = await appClient.prisma.organization.create({
        data: { slug: "tenant-write-b", name: "Tenant Write B" },
      });
      orgBId = orgB.id;

      // Seed supplier in Org B
      const sB = await runInTenantTransaction(appClient, orgBId, async (tx) => {
        return await tx.supplier.create({
          data: {
            organizationId: orgBId,
            code: "VICTIM-B",
            name: "Original Org B Supplier",
          },
        });
      });
      supplierBId = sB.id;
    });

    it("rejects INSERT with Tenant B organizationId while Tenant A context is active", async () => {
      await expect(
        runInTenantTransaction(appClient, orgAId, async (tx) => {
          return await tx.supplier.create({
            data: {
              organizationId: orgBId, // Attempt to forge Tenant B's organizationId
              code: "FORGED-B",
              name: "Forged Supplier",
            },
          });
        }),
      ).rejects.toThrow(/row-level security|policy/i);
    });

    it("prevents UPDATE of Tenant B row while Tenant A context is active", async () => {
      // updateMany across invisible row modifies 0 rows
      const updateManyRes = await runInTenantTransaction(appClient, orgAId, async (tx) => {
        return await tx.supplier.updateMany({
          where: { id: supplierBId },
          data: { name: "Attacker Modified" },
        });
      });
      expect(updateManyRes.count).toBe(0);

      // Targeted update throws RecordNotFound (P2025) because RLS makes the row invisible
      await expect(
        runInTenantTransaction(appClient, orgAId, async (tx) => {
          return await tx.supplier.update({
            where: { id: supplierBId },
            data: { name: "Attacker Modified Direct" },
          });
        }),
      ).rejects.toThrow(Prisma.PrismaClientKnownRequestError);

      // Verify Org B row remains unchanged
      const unaffected = await runInTenantTransaction(appClient, orgBId, async (tx) => {
        return await tx.supplier.findUniqueOrThrow({
          where: { id: supplierBId },
        });
      });
      expect(unaffected.name).toBe("Original Org B Supplier");
    });

    it("prevents DELETE of Tenant B row while Tenant A context is active", async () => {
      // deleteMany across invisible row modifies 0 rows
      const deleteManyRes = await runInTenantTransaction(appClient, orgAId, async (tx) => {
        return await tx.supplier.deleteMany({
          where: { id: supplierBId },
        });
      });
      expect(deleteManyRes.count).toBe(0);

      // Targeted delete throws RecordNotFound (P2025) because RLS makes the row invisible
      await expect(
        runInTenantTransaction(appClient, orgAId, async (tx) => {
          return await tx.supplier.delete({
            where: { id: supplierBId },
          });
        }),
      ).rejects.toThrow(Prisma.PrismaClientKnownRequestError);

      // Verify Org B row still exists
      const intact = await runInTenantTransaction(appClient, orgBId, async (tx) => {
        return await tx.supplier.findUniqueOrThrow({
          where: { id: supplierBId },
        });
      });
      expect(intact.id).toBe(supplierBId);
    });
  });

  describe("F. Organization-Scoped Uniqueness", () => {
    let orgAId: string;
    let orgBId: string;

    beforeAll(async () => {
      const orgA = await appClient.prisma.organization.create({
        data: { slug: "tenant-uniq-a", name: "Tenant Uniq A" },
      });
      orgAId = orgA.id;

      const orgB = await appClient.prisma.organization.create({
        data: { slug: "tenant-uniq-b", name: "Tenant Uniq B" },
      });
      orgBId = orgB.id;
    });

    it("allows the same supplier code across different organizations", async () => {
      const sA = await runInTenantTransaction(appClient, orgAId, async (tx) => {
        return await tx.supplier.create({
          data: {
            organizationId: orgAId,
            code: "SHARED-CODE",
            name: "Supplier In Org A",
          },
        });
      });

      const sB = await runInTenantTransaction(appClient, orgBId, async (tx) => {
        return await tx.supplier.create({
          data: {
            organizationId: orgBId,
            code: "SHARED-CODE",
            name: "Supplier In Org B",
          },
        });
      });

      expect(sA.code).toBe("SHARED-CODE");
      expect(sB.code).toBe("SHARED-CODE");
      expect(sA.id).not.toBe(sB.id);
      expect(sA.organizationId).not.toBe(sB.organizationId);
    });

    it("rejects duplicate supplier code within the same organization with P2002", async () => {
      await expect(
        runInTenantTransaction(appClient, orgAId, async (tx) => {
          return await tx.supplier.create({
            data: {
              organizationId: orgAId,
              code: "SHARED-CODE", // Duplicate in Org A
              name: "Duplicate Supplier In Org A",
            },
          });
        }),
      ).rejects.toThrow(Prisma.PrismaClientKnownRequestError);

      try {
        await runInTenantTransaction(appClient, orgAId, async (tx) => {
          return await tx.supplier.create({
            data: {
              organizationId: orgAId,
              code: "SHARED-CODE",
              name: "Duplicate Supplier In Org A",
            },
          });
        });
        fail("Expected P2002 error was not thrown");
      } catch (err) {
        expect(err).toBeInstanceOf(Prisma.PrismaClientKnownRequestError);
        const prismaErr = err as Prisma.PrismaClientKnownRequestError;
        expect(prismaErr.code).toBe("P2002");
      }
    });
  });

  describe("G. Connection-Pool Leakage Proof", () => {
    let poolClient: DatabaseClient;
    let orgAId: string;
    let orgBId: string;

    beforeAll(async () => {
      // Force exactly 1 physical connection in the pool to guarantee physical reuse
      poolClient = createDatabaseClient({
        connectionString: appUri,
        poolConfig: { max: 1, min: 1 },
      });

      const orgA = await poolClient.prisma.organization.create({
        data: { slug: "pool-leak-a", name: "Pool Leak Org A" },
      });
      orgAId = orgA.id;

      const orgB = await poolClient.prisma.organization.create({
        data: { slug: "pool-leak-b", name: "Pool Leak Org B" },
      });
      orgBId = orgB.id;

      // Seed suppliers
      await runInTenantTransaction(poolClient, orgAId, async (tx) => {
        await tx.supplier.create({
          data: { organizationId: orgAId, code: "POOL-A", name: "Pool Supplier A" },
        });
      });

      await runInTenantTransaction(poolClient, orgBId, async (tx) => {
        await tx.supplier.create({
          data: { organizationId: orgBId, code: "POOL-B", name: "Pool Supplier B" },
        });
      });
    });

    afterAll(async () => {
      if (poolClient) {
        await poolClient.close();
      }
    });

    it("proves transaction-local context does not survive pooled connection reuse", async () => {
      // Step 1: Tenant A transaction can see A
      const resultA = await runInTenantTransaction(poolClient, orgAId, async (tx) => {
        return await tx.supplier.findMany();
      });
      expect(resultA).toHaveLength(1);
      expect(resultA[0]?.code).toBe("POOL-A");

      // Step 2: Transaction committed. Subsequent work WITHOUT tenant context on the same connection sees zero rows
      const uncontexted = await poolClient.prisma.supplier.findMany();
      expect(uncontexted).toEqual([]);

      // Step 3: Raw verification that the setting was reset to empty/null on the connection
      const rawSetting = await poolClient.prisma.$queryRaw<Array<{ setting: string | null }>>(
        Prisma.sql`SELECT current_setting('app.current_organization_id', true) AS setting;`,
      );
      expect(rawSetting[0]?.setting === "" || rawSetting[0]?.setting === null).toBe(true);

      // Step 4: Subsequent Tenant B transaction sees Tenant B only
      const resultB = await runInTenantTransaction(poolClient, orgBId, async (tx) => {
        return await tx.supplier.findMany();
      });
      expect(resultB).toHaveLength(1);
      expect(resultB[0]?.code).toBe("POOL-B");
    });
  });

  describe("H. Concurrent Tenant Transactions Proof", () => {
    let orgAId: string;
    let orgBId: string;

    beforeAll(async () => {
      const orgA = await appClient.prisma.organization.create({
        data: { slug: "concurrent-a", name: "Concurrent A" },
      });
      orgAId = orgA.id;

      const orgB = await appClient.prisma.organization.create({
        data: { slug: "concurrent-b", name: "Concurrent B" },
      });
      orgBId = orgB.id;

      await runInTenantTransaction(appClient, orgAId, async (tx) => {
        await tx.supplier.create({
          data: { organizationId: orgAId, code: "CONC-A", name: "Concurrent Supplier A" },
        });
      });

      await runInTenantTransaction(appClient, orgBId, async (tx) => {
        await tx.supplier.create({
          data: { organizationId: orgBId, code: "CONC-B", name: "Concurrent Supplier B" },
        });
      });
    });

    it("executes concurrent tenant transactions without context crossing", async () => {
      const taskA = runInTenantTransaction(appClient, orgAId, async (tx) => {
        // Step 1: Initial read
        const initial = await tx.supplier.findMany();
        // Pause briefly to allow taskB to interleave
        await new Promise((r) => setTimeout(r, 60));
        // Step 2: Second read
        const second = await tx.supplier.findMany();
        return { initial, second };
      });

      const taskB = runInTenantTransaction(appClient, orgBId, async (tx) => {
        // Step 1: Initial read
        const initial = await tx.supplier.findMany();
        // Pause briefly to allow taskA to interleave
        await new Promise((r) => setTimeout(r, 60));
        // Step 2: Second read
        const second = await tx.supplier.findMany();
        return { initial, second };
      });

      const [resA, resB] = await Promise.all([taskA, taskB]);

      // Tenant A only saw A in both reads
      expect(resA.initial).toHaveLength(1);
      expect(resA.initial[0]?.code).toBe("CONC-A");
      expect(resA.second).toHaveLength(1);
      expect(resA.second[0]?.code).toBe("CONC-A");

      // Tenant B only saw B in both reads
      expect(resB.initial).toHaveLength(1);
      expect(resB.initial[0]?.code).toBe("CONC-B");
      expect(resB.second).toHaveLength(1);
      expect(resB.second[0]?.code).toBe("CONC-B");
    });
  });

  describe("I. Foreign Key Delete Semantics Proof (ON DELETE RESTRICT)", () => {
    let orgId: string;
    let supplierId: string;

    beforeAll(async () => {
      const org = await appClient.prisma.organization.create({
        data: { slug: "fk-restrict-org", name: "FK Restrict Org" },
      });
      orgId = org.id;

      const supplier = await runInTenantTransaction(appClient, orgId, async (tx) => {
        return await tx.supplier.create({
          data: {
            organizationId: orgId,
            code: "FK-SUPPLIER",
            name: "Protected Supplier",
          },
        });
      });
      supplierId = supplier.id;
    });

    it("rejects organization deletion when tenant-owned suppliers exist (ON DELETE RESTRICT)", async () => {
      // 1. Attempting to delete the Organization via Prisma fails with P2003
      await expect(
        appClient.prisma.organization.delete({
          where: { id: orgId },
        }),
      ).rejects.toThrow(Prisma.PrismaClientKnownRequestError);

      try {
        await appClient.prisma.organization.delete({
          where: { id: orgId },
        });
        fail("Expected PrismaClientKnownRequestError was not thrown");
      } catch (err) {
        expect(err).toBeInstanceOf(Prisma.PrismaClientKnownRequestError);
        const prismaErr = err as Prisma.PrismaClientKnownRequestError;
        expect(prismaErr.code).toBe("P2003");
      }

      // 2. Native PostgreSQL rejection via raw SQL (SQLSTATE 23503 foreign_key_violation)
      const rawClient = new Client({ connectionString: appUri });
      await rawClient.connect();
      try {
        await expect(
          rawClient.query("DELETE FROM organizations WHERE id = $1;", [orgId]),
        ).rejects.toMatchObject({
          code: "23001", // restrict_violation (SQLSTATE 23001 specifically for ON DELETE RESTRICT)
          table: "suppliers",
          constraint: "suppliers_organization_id_fkey",
        });
      } finally {
        await rawClient.end();
      }

      // 3. Prove Supplier remains intact after the rejected Organization delete
      const supplierStillExists = await runInTenantTransaction(appClient, orgId, async (tx) => {
        return await tx.supplier.findUniqueOrThrow({
          where: { id: supplierId },
        });
      });
      expect(supplierStillExists.id).toBe(supplierId);
      expect(supplierStillExists.code).toBe("FK-SUPPLIER");
      expect(supplierStillExists.name).toBe("Protected Supplier");

      // 4. Prove Organization still exists
      const orgStillExists = await appClient.prisma.organization.findUniqueOrThrow({
        where: { id: orgId },
      });
      expect(orgStillExists.id).toBe(orgId);
    });
  });

  describe("J. Database-Owned Contracts Proof (UUIDv7, Bounds, updated_at Trigger)", () => {
    let testOrgId: string;

    beforeAll(async () => {
      const org = await appClient.prisma.organization.create({
        data: {
          slug: "contracts-proof-org",
          name: "Contracts Proof Org",
        },
      });
      testOrgId = org.id;
    });

    it("proves generated Supplier IDs are PostgreSQL-native UUIDv7 under the current migration", async () => {
      const supplier = await runInTenantTransaction(appClient, testOrgId, async (tx) => {
        return await tx.supplier.create({
          data: {
            organizationId: testOrgId,
            code: "SUP-UUID7-CHECK",
            name: "UUIDv7 Contract Supplier",
          },
        });
      });

      // 1. Verify UUID format and version 7 indicator per RFC 9562
      expect(supplier.id).toBeDefined();
      expect(supplier.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
      // Nibble at position 14 must be '7'
      expect(supplier.id.charAt(14)).toBe("7");

      // 2. Query PostgreSQL schema catalog to verify default is uuidv7()
      const rawClient = new Client({ connectionString: appUri });
      await rawClient.connect();
      try {
        const res = await rawClient.query<{ column_default: string }>(`
          SELECT column_default
          FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'suppliers' AND column_name = 'id';
        `);
        expect(res.rows).toHaveLength(1);
        expect(res.rows[0]?.column_default).toContain("uuidv7()");
      } finally {
        await rawClient.end();
      }
    });

    it("proves code and name database bounds remain strictly 63 and 200", async () => {
      // 1. Inspect PostgreSQL information_schema column character maximum length
      const rawClient = new Client({ connectionString: appUri });
      await rawClient.connect();
      try {
        const res = await rawClient.query<{
          column_name: string;
          character_maximum_length: number;
        }>(`
          SELECT column_name, character_maximum_length
          FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name = 'suppliers'
            AND column_name IN ('code', 'name');
        `);
        const codeCol = res.rows.find((r) => r.column_name === "code");
        const nameCol = res.rows.find((r) => r.column_name === "name");

        expect(codeCol?.character_maximum_length).toBe(63);
        expect(nameCol?.character_maximum_length).toBe(200);
      } finally {
        await rawClient.end();
      }

      // 2. Inserting maximum valid length succeeds (63 for code, 200 for name)
      const maxCode = "C".repeat(63);
      const maxName = "N".repeat(200);

      const maxSupplier = await runInTenantTransaction(appClient, testOrgId, async (tx) => {
        return await tx.supplier.create({
          data: {
            organizationId: testOrgId,
            code: maxCode,
            name: maxName,
          },
        });
      });
      expect(maxSupplier.code).toHaveLength(63);
      expect(maxSupplier.name).toHaveLength(200);

      // 3. Inserting code with 64 characters is rejected by the database
      const excessCode = "C".repeat(64);
      await expect(
        runInTenantTransaction(appClient, testOrgId, async (tx) => {
          return await tx.supplier.create({
            data: {
              organizationId: testOrgId,
              code: excessCode,
              name: "Valid Name",
            },
          });
        }),
      ).rejects.toThrow();

      // 4. Inserting name with 201 characters is rejected by the database
      const excessName = "N".repeat(201);
      await expect(
        runInTenantTransaction(appClient, testOrgId, async (tx) => {
          return await tx.supplier.create({
            data: {
              organizationId: testOrgId,
              code: "VALID-CODE-BOUNDS",
              name: excessName,
            },
          });
        }),
      ).rejects.toThrow();
    });

    it("proves updated_at remains database-trigger-owned and changes on update without Prisma @updatedAt", async () => {
      const initialSupplier = await runInTenantTransaction(appClient, testOrgId, async (tx) => {
        return await tx.supplier.create({
          data: {
            organizationId: testOrgId,
            code: "SUP-TRIGGER-TEST",
            name: "Initial Name Before Trigger Update",
          },
        });
      });
      const initialUpdatedAt = initialSupplier.updatedAt;

      // Small delay to ensure timestamp progression
      await new Promise((resolve) => setTimeout(resolve, 50));

      // Update via Prisma WITHOUT passing updatedAt
      const updatedViaPrisma = await runInTenantTransaction(appClient, testOrgId, async (tx) => {
        return await tx.supplier.update({
          where: { id: initialSupplier.id },
          data: { name: "Updated Name Via Prisma Client" },
        });
      });

      expect(updatedViaPrisma.name).toBe("Updated Name Via Prisma Client");
      expect(updatedViaPrisma.updatedAt.getTime()).toBeGreaterThan(initialUpdatedAt.getTime());

      // Small delay to ensure timestamp progression
      await new Promise((resolve) => setTimeout(resolve, 50));

      // Update via raw SQL inside the tenant session to prove trigger ownership independent of Prisma
      const rawClient = new Client({ connectionString: appUri });
      await rawClient.connect();
      try {
        await rawClient.query("BEGIN;");
        await rawClient.query("SELECT set_config('app.current_organization_id', $1, true);", [
          testOrgId,
        ]);
        await rawClient.query(
          "UPDATE suppliers SET name = 'Updated Name Via Raw PostgreSQL' WHERE id = $1;",
          [initialSupplier.id],
        );
        await rawClient.query("COMMIT;");
      } catch (err) {
        await rawClient.query("ROLLBACK;");
        throw err;
      } finally {
        await rawClient.end();
      }

      const updatedViaRaw = await runInTenantTransaction(appClient, testOrgId, async (tx) => {
        return await tx.supplier.findUniqueOrThrow({
          where: { id: initialSupplier.id },
        });
      });

      expect(updatedViaRaw.name).toBe("Updated Name Via Raw PostgreSQL");
      expect(updatedViaRaw.updatedAt.getTime()).toBeGreaterThan(
        updatedViaPrisma.updatedAt.getTime(),
      );

      // Verify trigger and trigger function metadata in PostgreSQL catalog
      const metaClient = new Client({ connectionString: appUri });
      await metaClient.connect();
      try {
        const trigRes = await metaClient.query<{ tgname: string }>(`
          SELECT tgname
          FROM pg_trigger
          WHERE tgname = 'set_suppliers_updated_at';
        `);
        expect(trigRes.rows).toHaveLength(1);
        expect(trigRes.rows[0]?.tgname).toBe("set_suppliers_updated_at");

        const funcRes = await metaClient.query<{ proname: string; funcowner: string }>(`
          SELECT p.proname, r.rolname AS funcowner
          FROM pg_proc p
          JOIN pg_roles r ON p.proowner = r.oid
          WHERE p.proname = 'update_suppliers_updated_at';
        `);
        expect(funcRes.rows).toHaveLength(1);
        expect(funcRes.rows[0]?.funcowner).toBe("procureflow_owner");
      } finally {
        await metaClient.end();
      }
    });
  });
});
