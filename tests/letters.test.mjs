// Government letters, from made-up files: what is read, no doubles, and what counts as paid.

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { createStore } from "../lib/db.mjs";
import * as lt from "../lib/letters.mjs";

const dir = mkdtempSync(join(tmpdir(), "letters-"));
const store = createStore(join(dir, "data"));
after(() => { store.close(); rmSync(dir, { recursive: true, force: true }); });

const root = join(dir, "box");
mkdirSync(join(root, "Archief"), { recursive: true });
const letter = (name, text) => writeFileSync(join(root, "Archief", name), text);
letter("a.txt", "Zie de bijlage.");
letter("a_1_aanslag.pdf", "%PDF-1.4");
letter("a_1_aanslag.pdftext.txt", "Als het bedrag lager is dan € 50,00 krijgt u niets\nTe betalen      € 1.234\nU moet uiterlijk 31 maart 2099 betalen.\nBetalingskenmerk 1234 5678 9012 3456\n");
letter("b.txt", "Totaalbedrag van het aanslagbiljet € 45,10\nUw bezwaar: uiterlijk 1 mei 2099.");
letter("c.txt", "U heeft een nieuw bericht.");
const head = "folder,date,sender,subject,was_unread,text_file,attachments,sizes,note,message_id";
writeFileSync(join(root, "index.csv"), "\uFEFF" + [head,
  'Archief,2099-02-01,Dienst,"Aanslag, voorlopig",no,Archief/a.txt,a_1_aanslag.pdf,8,,m1',
  "Archief,2099-03-01,Gemeente,'=Aanslag,no,Archief/b.txt,,,,m2",
  "Archief,2099-03-02,Dienst,Bericht,no,Archief/c.txt,,,,m3"].join("\r\n") + "\r\n");

test("amount, due day and reference are read", async () => {
  const [a, b, c] = await lt.readFolder(root);
  assert.deepEqual([a.kind, a.cents, a.due, a.reference, a.subject], ["pay", 123400, "2099-03-31", "1234567890123456", "Aanslag, voorlopig"]);
  assert.deepEqual([b.kind, b.cents, b.due, b.subject], ["pay", 4510, "", "=Aanslag"]);
  assert.equal(c.kind, "info");
});

test("a second import adds nothing; payments settle letters; bad values are refused", async () => {
  const db = store.db("main");
  assert.equal((await lt.commit(db, root)).added, 3);
  assert.deepEqual(await lt.commit(db, root), { added: 0, skipped: 3 });
  const tx = db.prepare(`INSERT INTO tx(account, seq, date, interestDate, amount, currency, counterIban, name, ultimateName, initiatorName, counterBic, code, batchId,
    txRef, mandateId, creditorId, paymentRef, description, returnReason, origCurrency, rate, search, importId) VALUES ('X', ?, ?, '', ?, 'EUR', '', 'Dienst', '', '', '', '', '', '', '', '', ?, '', '', '', '', '', 1)`);
  tx.run("1", "2099-02-10", -100000, "1234567890123456");
  let got = lt.list(db, {}, "2099-04-30");
  assert.deepEqual(got.items.map((l) => [l.status, l.paid, l.overdue]), [["open", 0, false], ["partly", 100000, true]]);
  tx.run("2", "2099-03-10", -23400, "1234 5678 9012 3456");
  tx.run("3", "2099-03-12", -4510, "");
  got = lt.list(db, {}, "2099-04-30");
  assert.deepEqual(got.items.map((l) => l.status), ["likely", "paid"]);
  assert.equal(got.openCount, 0);
  const id = got.items[0].id;
  lt.update(db, { id, handled: "ignored" });
  assert.equal(lt.list(db, {}).items[0].status, "ignored");
  assert.throws(() => lt.update(db, { id, cents: -1 }), /Bad value/);
});

test("a PDF comes only from inside the folder", async () => {
  const db = store.db("main");
  const { id } = db.prepare("SELECT id FROM letter WHERE messageId = 'm1'").get();
  assert.equal((await lt.pdf(db, root, { id, index: 0 })).name, "a_1_aanslag.pdf");
  db.prepare("UPDATE letter SET files = ? WHERE id = ?").run(JSON.stringify(["../x.pdf"]), id);
  await assert.rejects(lt.pdf(db, root, { id, index: 0 }), /Bad file/);
});

test("corrections from the preview are what gets stored; a bad one stores nothing", async () => {
  const db = store.db("edits");
  const seen = await lt.preview(db, root);
  assert.deepEqual(seen.items.map((i) => i.messageId), ["m3", "m2", "m1"]);
  const edit = { messageId: "m3", kind: "receive", cents: 1250, due: "2099-05-01", reference: "12345678" };
  await assert.rejects(lt.commit(db, root, [{ ...edit, reference: "abc" }]), /Bad value/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM letter").get().n, 0);
  assert.equal((await lt.commit(db, root, [edit])).added, 3);
  const row = db.prepare("SELECT kind, cents, due, reference, edited FROM letter WHERE messageId = 'm3'").get();
  assert.deepEqual({ ...row }, { kind: "receive", cents: 1250, due: "2099-05-01", reference: "12345678", edited: 1 });
  assert.equal(db.prepare("SELECT edited FROM letter WHERE messageId = 'm1'").get().edited, 0);
});

test("amounts after \"krijgt u nog\" or on the next line, and a date named before \"moet\"", () => {
  assert.deepEqual(lt.amountOf("Daarom krijgt u nog € 12. Wij maken dit over."), { kind: "receive", cents: 1200 });
  assert.deepEqual(lt.amountOf("Te betalen\n\n€ 34,50"), { kind: "pay", cents: 3450 });
  assert.equal(lt.dueOf("Op 9 juni 2099 moet het bedrag op onze rekening staan.", "2099-05-01"), "2099-06-09");
});

test("saved documents and messages are read as letters; messages never carry money", async () => {
  const base = join(dir, "saved"), docs = join(base, "x");
  mkdirSync(join(docs, "documents"), { recursive: true });
  mkdirSync(join(docs, "mail"), { recursive: true });
  writeFileSync(join(docs, "documents", "d.pdf"), "%PDF-1.4");
  writeFileSync(join(docs, "documents", "d.pdftext.txt"), "Te betalen € 10");
  writeFileSync(join(docs, "index.csv"), "date,title,file,document_id\n2099-01-01,Besluit,documents/d.pdf,d1\n");
  writeFileSync(join(docs, "mail", "m.txt"), "Te betalen € 10");
  writeFileSync(join(docs, "index_messages.csv"), "date,subject,text_file,attachments,id\n2099-01-02,Gesprek,mail/m.txt,,7\n");
  const got = await lt.readSaved(base);
  assert.deepEqual(got.map((l) => [l.messageId, l.kind, l.cents]), [["doc:d1", "pay", 1000], ["msg:7", "info", 0]]);
  const db = store.db("saved");
  assert.equal((await lt.commit(db, join(dir, "none"), [], base)).added, 2);
  assert.equal((await lt.commit(db, join(dir, "none"), [], base)).added, 0);
  const { id } = db.prepare("SELECT id FROM letter WHERE messageId = 'doc:d1'").get();
  assert.equal((await lt.pdf(db, join(dir, "none"), { id, index: 0 }, base)).name, "d.pdf");
});
