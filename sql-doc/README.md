# SQL CODES FINAL INFOMAN (Google Doc source)

This folder builds the "SQL CODES FINAL INFOMAN" Google Doc: a Guide tab, then one tab per table. Each table tab shows the code with comments, then again without comments for copy and paste.

- `sql/`: each table's CREATE TABLE code with the same comments as the Doc. Open these to read the code outside Google Docs.
- `out/`: the HTML pasted into each Doc tab.
- `gen.py`, `guide.py`: build `out/` and `sql/` from `../db/schema.sql`.

To rebuild after changing `db/schema.sql`:

```powershell
cd sql-doc
python gen.py ..\db\schema.sql out
python guide.py out
```

`db/schema.sql` is the source of truth. If the Doc and that file differ, the file wins.
