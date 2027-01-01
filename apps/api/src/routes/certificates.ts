import { certificates } from "@sports/database";
import { and, eq } from "drizzle-orm";
import { hono, toId, zodValidator, type AppEnv } from "../lib/api";
import {
  certificateTypeSchema,
  issueCertificate,
  newCertGenSchema,
  type CertificateType,
} from "../lib/certificates";

type Db = AppEnv["Variables"]["db"];

const listCertificates = (
  db: Db,
  itemtype: "item" | "group-item",
  itemId: number,
  type: CertificateType
) =>
  db
    .select()
    .from(certificates)
    .where(
      and(
        eq(certificates.itemId, itemId),
        eq(certificates.itemtype, itemtype),
        eq(certificates.type, type)
      )
    )
    .all();

export const certificateRouter = hono()
  .get("/single/:type/:id", async (c) => {
    const type = certificateTypeSchema.safeParse(c.req.param("type"));
    if (!type.success) return c.json({ error: "Certificates not found" }, 404);
    const cert = await c
      .get("db")
      .select()
      .from(certificates)
      .where(
        and(
          eq(certificates.ref, toId(c.req.param("id"))),
          eq(certificates.type, type.data)
        )
      )
      .get();
    if (!cert) return c.json({ error: "Certificates not found" }, 404);
    return c.json(cert);
  })
  .get("/all/:itemId/:type", async (c) => {
    const type = certificateTypeSchema.safeParse(c.req.param("type"));
    if (!type.success) return c.json({ error: "Certificates not found" }, 404);
    return c.json(
      await listCertificates(
        c.get("db"),
        "item",
        toId(c.req.param("itemId")),
        type.data
      )
    );
  })
  .get("/allgroup/:itemId/:type", async (c) => {
    const type = certificateTypeSchema.safeParse(c.req.param("type"));
    if (!type.success) return c.json({ error: "Certificates not found" }, 404);
    return c.json(
      await listCertificates(
        c.get("db"),
        "group-item",
        toId(c.req.param("itemId")),
        type.data
      )
    );
  })
  .post("/new", zodValidator(newCertGenSchema), async (c) =>
    c.json(
      await issueCertificate(
        c.get("db"),
        c.env,
        c.get("user").organizationId,
        c.req.valid("json")
      )
    )
  );
