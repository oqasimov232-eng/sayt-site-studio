import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const db = new PGlite();
const seller = "10000000-0000-4000-8000-000000000001";
const friend = "10000000-0000-4000-8000-000000000002";
const sword = "20000000-0000-4000-8000-000000000001";
const owned = "30000000-0000-4000-8000-000000000001";
const transfer = "40000000-0000-4000-8000-000000000001";
const notices = async (user: string) => (await db.query<{ body: string; event_kind: string }>(`SELECT body,event_kind FROM system_messages WHERE user_id='${user}' ORDER BY n`)).rows;

describe("ban, dükan satışı və qəbul edilən göndəriş bildirişləri", () => {
  beforeAll(async () => {
    await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
      CREATE FUNCTION assert_game_access() RETURNS void LANGUAGE sql AS $$ SELECT $$;
      CREATE TABLE profiles(id uuid PRIMARY KEY,login text,gold integer DEFAULT 0);
      CREATE TABLE game_items(id uuid PRIMARY KEY,name text);
      CREATE TABLE player_items(id uuid PRIMARY KEY,user_id uuid,item_id uuid,equipped boolean DEFAULT false,on_auction boolean DEFAULT false,price_paid integer,sell_percent integer);
      CREATE TABLE item_transfers(id uuid PRIMARY KEY,sender_id uuid,recipient_id uuid,name text,price integer,quantity integer DEFAULT 1,status text DEFAULT 'pending');
      CREATE TABLE system_messages(n serial,user_id uuid,body text,friend_from uuid,event_kind text NOT NULL DEFAULT 'other');
      CREATE FUNCTION system_notice_kind(_friend uuid,_body text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT 'other' $$;
      CREATE FUNCTION limit_system_notice() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.event_kind:=public.system_notice_kind(NEW.friend_from,NEW.body); IF NEW.event_kind='other' THEN RETURN NULL; END IF; RETURN NEW; END $$;
      CREATE TRIGGER limit_system_notice BEFORE INSERT ON system_messages FOR EACH ROW EXECUTE FUNCTION limit_system_notice();`);
    await db.exec(readFileSync("drizzle/migrations/0161_ban_shop_transfer_notices.sql", "utf8"));
    await db.exec(`INSERT INTO profiles VALUES('${seller}','Satici',0),('${friend}','Dost',0);
      INSERT INTO game_items VALUES('${sword}','Demir Qılınc');
      INSERT INTO player_items VALUES('${owned}','${seller}','${sword}',false,false,1000,50);
      INSERT INTO item_transfers VALUES('${transfer}','${seller}','${friend}','Hematit Kəmər',300,1,'pending');`);
  }, 30000);
  afterAll(async () => db.close());

  it("ban bildirişi saxlanır, tanınmayan bildiriş atılır", async () => {
    await db.exec(`INSERT INTO system_messages(user_id,body) VALUES('${friend}','Otaq Nəzarətçisi sizə 1 saat müddətinə çat banı verdi. Səbəb: söyüş'),('${friend}','Səviyyəniz artdı')`);
    expect(await notices(friend)).toEqual([{ body: "Otaq Nəzarətçisi sizə 1 saat müddətinə çat banı verdi. Səbəb: söyüş", event_kind: "ban" }]);
  });
  it("dükana satış Qızılı verir və bildiriş yazır", async () => {
    await db.exec(`SET test.uid='${seller}'; SELECT sell_item('${owned}')`);
    const gold = await db.query<{ gold: number }>(`SELECT gold FROM profiles WHERE id='${seller}'`);
    expect(gold.rows[0]?.gold).toBe(500);
    expect(await notices(seller)).toEqual([{ body: 'Siz "Demir Qılınc" əşyasını dükana 500 Qızıla satdınız.', event_kind: "shop" }]);
  });
  it("yalnız qəbul edilən göndəriş göndərənə bildiriş yazır", async () => {
    await db.exec(`UPDATE item_transfers SET status='declined' WHERE id='${transfer}'`);
    expect(await notices(seller)).toHaveLength(1);
    await db.exec(`UPDATE item_transfers SET status='pending' WHERE id='${transfer}'; UPDATE item_transfers SET status='accepted' WHERE id='${transfer}'`);
    expect((await notices(seller))[1]).toEqual({ body: 'Dost göndərdiyiniz "Hematit Kəmər" əşyasını qəbul etdi. Hesabınıza 300 Qızıl əlavə olundu.', event_kind: "transfer" });
  });
});
