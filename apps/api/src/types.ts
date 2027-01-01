import * as schema from "@sports/database";

export type Participant = Omit<
  typeof schema.participants.$inferInsert,
  "oldChestNo"
> & { chestNo?: string | null };
export type Section = typeof schema.sections.$inferInsert;
export type Item = typeof schema.items.$inferInsert;
export type Category = typeof schema.events.$inferInsert;
export type Result = typeof schema.results.$inferInsert;
export type Registration = typeof schema.registrations.$inferInsert;
export type EventType = typeof schema.events.$inferInsert;
export type Admin = typeof schema.admins.$inferInsert;
export type Organization = typeof schema.organizations.$inferInsert;

export interface LeaderboardEntry {
  sectionId: number;
  sectionName: string;
  totalPoints: number;
  firstCount: number;
  secondCount: number;
  thirdCount: number;
}
