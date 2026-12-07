import * as z from "zod/mini";

import type { IAnnouncement, PublicationOperation } from "./mocks";

/**
 * Runtime schemas for everything the service returns. TypeScript types describe what the
 * service *should* send; these check what it actually sent, because a response crosses a
 * trust boundary (network, other team's code, stored data).
 */

const text = z.string().check(z.minLength(1));

/**
 * IDs are used as object keys throughout the app, so names that collide with
 * `Object.prototype` members (`__proto__`, `constructor`, …) are refused.
 */
export const idSchema = z.string().check(
  z.minLength(1),
  z.maxLength(500),
  z.refine((id) => !(id in Object.prototype), "Reserved identifier"),
);
const timestamp = z.iso.datetime({ offset: true });

export const announcementSchema = z.object({
  id: idSchema,
  title: z.string(),
  body: z.string(),
});

const identity = {
  operationId: idSchema,
  announcementId: idSchema,
  createdAt: timestamp,
};

export const operationSchema = z.discriminatedUnion("status", [
  z.object({ ...identity, status: z.literal("processing"), version: z.literal(1) }),
  z.object({
    ...identity,
    status: z.literal("published"),
    version: z.literal(2),
    publicationId: text,
    publishedAt: timestamp,
  }),
  z.object({
    ...identity,
    status: z.literal("rejected"),
    version: z.literal(2),
    reason: z.string(),
  }),
]);

export const announcementListSchema = z
  .array(announcementSchema)
  .check(
    z.refine(
      (items) => new Set(items.map((item) => item.id)).size === items.length,
      "Announcement IDs must be unique",
    ),
  );
export const operationListSchema = z.array(operationSchema);
export const statusSchema = z.nullable(operationSchema);

// Compile-time guard: each schema and its service contract must be assignable both ways,
// so neither can gain or lose a field, a status or a literal without the build failing.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const assertSame = <T extends true>(value: T) => value;
assertSame<Same<z.infer<typeof announcementSchema>, IAnnouncement>>(true);
assertSame<Same<z.infer<typeof operationSchema>, PublicationOperation>>(true);
