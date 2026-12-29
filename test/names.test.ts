import { expect, test } from "vitest";
import { openEmbedded } from "../src/server/db";
import { createStore } from "../src/server/store";

test("전부터 겹쳐 있던 이름은 먼저 가입한 사람만 그대로 두고 번호를 붙인다", async () => {
  const db = await openEmbedded();
  await createStore(db);
  await db.exec("drop index users_name");
  for (const [i, name] of ["민호", "민호", "민호 2", "Kim", "kim"].entries())
    await db.query(
      `insert into users (email, password_hash, name, color, role, created_at)
       values ($1, 'x', $2, 1, 'member', now() + $3::int * interval '1 second')`,
      [`${i}@example.com`, name, i],
    );
  await createStore(db);
  const rows = await db.query<{ name: string }>("select name from users order by created_at");
  expect(rows.map((r) => r.name)).toEqual(["민호", "민호 3", "민호 2", "Kim", "kim 2"]);
  await db.close();
});
