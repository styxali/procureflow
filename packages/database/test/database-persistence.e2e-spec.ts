import { execSync } from "node:child_process";
import * as path from "node:path";
import { PostgreSqlContainer, StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import pg from "pg";
import { createDatabaseClient, DatabaseClient, Prisma } from "../src/index.js";

const { Client } = pg;

describe("PF-05 PostgreSQL 18 Foundation & Persistence Integration Proof", () => {
  let container: StartedPostgreSqlContainer;
  let adminUri: string;
  let migratorUri: string;
  let appUri: string;
  let appClient: DatabaseClient;

  beforeAll(async () => {
    // 1. Start disposable real PostgreSQL 18.6 container
    container = await new PostgreSqlContainer("postgres:18.6-bookworm")
      .withDatabase("procureflow")
      .withUsername("postgres")
      .withPassword("super_secret_bootstrap_pass")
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
            CREATE ROLE procureflow_migrator WITH LOGIN PASSWORD 'migrator_secret_pass';
          END IF;
          IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'procureflow_app') THEN
            CREATE ROLE procureflow_app WITH LOGIN PASSWORD 'app_secret_pass'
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
    migratorUri = `postgresql://procureflow_migrator:migrator_secret_pass@${host}:${port}/procureflow`;
    appUri = `postgresql://procureflow_app:app_secret_pass@${host}:${port}/procureflow`;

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

    // 4. Initialize runtime client using the app role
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

  it("proves PostgreSQL 18.6 server version and data layout", async () => {
    const rawClient = new Client({ connectionString: appUri });
    await rawClient.connect();
    try {
      const versionRes = await rawClient.query<{ server_version: string }>("SHOW server_version;");
      expect(versionRes.rows[0]?.server_version).toMatch(/^18\./);

      // Non-superuser app role is denied permission to examine data_directory
      let queryErr: { message?: string } | undefined;
      try {
        await rawClient.query("SHOW data_directory;");
      } catch (err: unknown) {
        queryErr = err as { message?: string };
      }
      expect(queryErr).toBeDefined();
      expect(queryErr?.message).toContain('permission denied to examine "data_directory"');
    } finally {
      await rawClient.end();
    }

    // Superuser admin connection can inspect data_directory layout
    const adminClient = new Client({ connectionString: adminUri });
    await adminClient.connect();
    try {
      const layoutRes = await adminClient.query<{ data_directory: string }>("SHOW data_directory;");
      expect(layoutRes.rows[0]?.data_directory).toContain("/var/lib/postgresql/18/docker");
    } finally {
      await adminClient.end();
    }
  });

  it("creates and reads an Organization using runtime client with database-owned UUIDv7", async () => {
    const org = await appClient.prisma.organization.create({
      data: {
        slug: "acme-corp",
        name: "Acme Corporation",
      },
    });

    expect(org.id).toBeDefined();
    // Validate UUIDv7 format (RFC 9562 / 8-4-4-4-12 hex with version 7 indicator)
    expect(org.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(org.slug).toBe("acme-corp");
    expect(org.name).toBe("Acme Corporation");
    expect(org.createdAt).toBeInstanceOf(Date);
    expect(org.updatedAt).toBeInstanceOf(Date);

    const retrieved = await appClient.prisma.organization.findUnique({
      where: { slug: "acme-corp" },
    });

    expect(retrieved).not.toBeNull();
    expect(retrieved?.id).toBe(org.id);
    expect(retrieved?.name).toBe("Acme Corporation");
  });

  it("enforces uniqueness constraint via Prisma returning P2002 error", async () => {
    await expect(
      appClient.prisma.organization.create({
        data: {
          slug: "acme-corp",
          name: "Acme Duplicate Attempt",
        },
      }),
    ).rejects.toThrow(Prisma.PrismaClientKnownRequestError);

    try {
      await appClient.prisma.organization.create({
        data: {
          slug: "acme-corp",
          name: "Acme Duplicate Attempt",
        },
      });
      fail("Expected PrismaClientKnownRequestError was not thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(Prisma.PrismaClientKnownRequestError);
      const prismaError = error as Prisma.PrismaClientKnownRequestError;
      expect(prismaError.code).toBe("P2002");
    }
  });

  it("enforces uniqueness constraint natively in PostgreSQL returning SQLSTATE 23505", async () => {
    const rawClient = new Client({ connectionString: appUri });
    await rawClient.connect();

    try {
      await expect(
        rawClient.query(
          "INSERT INTO organizations (slug, name) VALUES ('acme-corp', 'Native Duplicate');",
        ),
      ).rejects.toMatchObject({
        code: "23505",
        table: "organizations",
        constraint: "organizations_slug_key",
      });
    } finally {
      await rawClient.end();
    }
  });

  it("proves database-owned updated_at trigger updates timestamp on update", async () => {
    const original = await appClient.prisma.organization.findUniqueOrThrow({
      where: { slug: "acme-corp" },
    });

    // Pause briefly to ensure timestamp progresses
    await new Promise((resolve) => setTimeout(resolve, 50));

    // Update via raw SQL to prove database trigger ownership independent of Prisma
    const rawClient = new Client({ connectionString: appUri });
    await rawClient.connect();
    try {
      await rawClient.query(
        "UPDATE organizations SET name = 'Acme Corp Renamed' WHERE slug = 'acme-corp';",
      );
    } finally {
      await rawClient.end();
    }

    const updated = await appClient.prisma.organization.findUniqueOrThrow({
      where: { slug: "acme-corp" },
    });

    expect(updated.name).toBe("Acme Corp Renamed");
    expect(updated.updatedAt.getTime()).toBeGreaterThan(original.updatedAt.getTime());
  });

  it("proves organizations table owner is procureflow_owner (not app or migrator)", async () => {
    const rawClient = new Client({ connectionString: appUri });
    await rawClient.connect();
    try {
      const res = await rawClient.query<{ tableowner: string }>(`
        SELECT tableowner
        FROM pg_tables
        WHERE schemaname = 'public' AND tablename = 'organizations';
      `);
      expect(res.rows).toHaveLength(1);
      expect(res.rows[0]?.tableowner).toBe("procureflow_owner");
      expect(res.rows[0]?.tableowner).not.toBe("procureflow_app");
      expect(res.rows[0]?.tableowner).not.toBe("procureflow_migrator");
    } finally {
      await rawClient.end();
    }
  });

  it("proves trigger function update_organizations_updated_at owner is procureflow_owner", async () => {
    const rawClient = new Client({ connectionString: appUri });
    await rawClient.connect();
    try {
      const res = await rawClient.query<{ funcowner: string }>(`
        SELECT r.rolname AS funcowner
        FROM pg_proc p
        JOIN pg_roles r ON p.proowner = r.oid
        WHERE p.proname = 'update_organizations_updated_at';
      `);
      expect(res.rows).toHaveLength(1);
      expect(res.rows[0]?.funcowner).toBe("procureflow_owner");
    } finally {
      await rawClient.end();
    }
  });

  it("denies DDL execution (CREATE / ALTER / DROP) to runtime role procureflow_app (SQLSTATE 42501)", async () => {
    const rawClient = new Client({ connectionString: appUri });
    await rawClient.connect();

    try {
      // 1. CREATE TABLE denial
      await expect(
        rawClient.query("CREATE TABLE forbidden_app_table (id INT);"),
      ).rejects.toMatchObject({
        code: "42501",
      });

      // 2. ALTER TABLE denial on organizations
      await expect(
        rawClient.query("ALTER TABLE organizations ADD COLUMN hacked TEXT;"),
      ).rejects.toMatchObject({
        code: "42501",
      });

      // 3. DROP TABLE denial on organizations
      await expect(rawClient.query("DROP TABLE organizations;")).rejects.toMatchObject({
        code: "42501",
      });
    } finally {
      await rawClient.end();
    }
  });

  it("allows direct migrator role procureflow_migrator to perform DDL and SET ROLE to procureflow_owner", async () => {
    const migratorClient = new Client({ connectionString: migratorUri });
    await migratorClient.connect();

    try {
      const res = await migratorClient.query(`
        SET ROLE procureflow_owner;
        CREATE TABLE test_migrator_ddl (id INT PRIMARY KEY);
        DROP TABLE test_migrator_ddl;
        RESET ROLE;
      `);
      expect(res).toBeDefined();
    } finally {
      await migratorClient.end();
    }
  });
});
