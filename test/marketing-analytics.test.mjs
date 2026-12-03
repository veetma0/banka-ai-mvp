import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

test('D1/D7 use activated browsers, unique return days and only completed UTC windows', t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec('CREATE TABLE events(day TEXT,visitor TEXT,type TEXT,game TEXT,n INTEGER)');
  const date = delta => db.prepare("SELECT date('now',?) AS day").get(delta + ' days').day;
  const store = db.prepare('INSERT INTO events VALUES(?,?,?,?,?)');
  const event = (offset, visitor, type, n = 1) => store.run(date(offset),visitor,type,'',n);
  // Four first-time browsers. Two activate with meaningful results on the day of arrival.
  for (const visitor of ['one','two','three','four']) event(-9,visitor,'first_visit');
  event(-9,'one','guide_topic');
  event(-9,'two','recommendations',3);
  event(-9,'two','favorite_add',2);
  event(-9,'three','guide'); // An unverified answer still counts as a guide response.
  event(-9,'four','welcome_start'); // Opening a form is not completing activation.
  event(-8,'one','visit',4);
  event(-8,'three','visit',2);
  event(-8,'three','favorite_add'); // Later activation does not change the D0 cohort.
  event(-2,'two','visit',3);
  event(-2,'three','visit');
  event(-9,'legacy','visit'); // Session existed before the first-visit marker shipped.
  event(-9,'legacy','recommendations');
  event(-1,'recent','first_visit');
  event(-1,'recent','favorite_add');
  event(0,'recent','visit');
  event(0,'new','first_visit');
  const sql = readFileSync(new URL('../scripts/retention-cohorts.sql',import.meta.url),'utf8');
  const rows = db.prepare(sql).all().map(row => ({...row}));
  assert.deepEqual(rows,[
    {day:date(0),newBrowsers:1,activatedD0:0,d0Complete:0,returnedD1:null,returnedD7:null},
    {day:date(-1),newBrowsers:1,activatedD0:1,d0Complete:1,returnedD1:null,returnedD7:null},
    {day:date(-9),newBrowsers:4,activatedD0:2,d0Complete:1,returnedD1:1,returnedD7:1},
  ]);
});
