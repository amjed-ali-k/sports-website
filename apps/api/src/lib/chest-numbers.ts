import { chestNumbers, participants } from "@sports/database";
import { sql, type SQL, type SQLWrapper } from "drizzle-orm";
import type { AppEnv } from "./api";

type Db = AppEnv["Variables"]["db"];

/** The number of the participant of the query in an event. */
export const chestNoIn = (eventId: number | SQLWrapper) => sql<string | null>`(
  select worn.chest_no from chest_numbers as worn
  where worn.event_id = ${eventId} and worn.participant_id = ${participants.id}
)`;

/**
 * Gives somebody the next free number of an event, unless they have one. It goes
 * on after the highest number of their department, or of everybody if they are its
 * first. One statement, so that people entered at the same time get different ones.
 */
const giveNumber = (eventId: number, participantId: number): SQL => sql`
  insert into ${chestNumbers} (event_id, participant_id, chest_no)
  with worn as (
    select cast(numbers.chest_no as integer) as no, person.section_id as section_id
    from ${chestNumbers} as numbers
    inner join ${participants} as person on person.id = numbers.participant_id
    where numbers.event_id = ${eventId} and numbers.chest_no not glob '*[^0-9]*'
  ),
  start as (
    select 1 + coalesce(
      (select max(no) from worn where section_id = (
        select person.section_id from ${participants} as person where person.id = ${participantId}
      )),
      (select max(no) from worn),
      0
    ) as no
  )
  select ${eventId}, ${participantId}, cast(min(free.no) as text)
  from (
    select no from start
    union select no + 1 from worn where no >= (select no from start)
  ) as free
  where free.no not in (select no from worn)
  on conflict (event_id, participant_id) do nothing`;

/** Everyone who takes part in an event has a number in it. */
export const giveNumbers = async (db: Db, eventId: number, participantIds: number[]) => {
  for (const id of participantIds) await db.run(giveNumber(eventId, id));
};

/** For people whose program moved to another event: their old number if it is free. */
export const moveNumbers = async (
  db: Db,
  from: number,
  to: number,
  participantIds: number[]
) => {
  const ids = JSON.stringify(participantIds);
  await db.run(sql`
    insert or ignore into ${chestNumbers} (event_id, participant_id, chest_no)
    select ${to}, old.participant_id, old.chest_no from ${chestNumbers} as old
    where old.event_id = ${from}
      and old.participant_id in (select value from json_each(${ids}))`);
  const without = await db.all<{ id: number }>(sql`
    select value as id from json_each(${ids}) where value not in (
      select participant_id from ${chestNumbers} where event_id = ${to}
    )`);
  await giveNumbers(db, to, without.map(({ id }) => id));
};
