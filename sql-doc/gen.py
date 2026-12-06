import re, html, os, sys

SCHEMA = sys.argv[1]
OUT = sys.argv[2]
os.makedirs(OUT, exist_ok=True)

# Colors sampled from the reference screenshot (VS Code dark theme)
# Same hues as the reference screenshot, darkened so they read on the Doc's white page
FG = '#000000'; KW = '#9b30d9'; NAME = '#1a73e8'; NUM = '#0b8f7a'
STR = '#2e8b1e'; COM = '#a0a4a8'; BR = ['#b8860b', '#c026b8', '#0a6fe0']
FONT = "'Roboto Mono', 'Courier New', monospace"

KEYWORDS = set('''CREATE TABLE DATABASE DROP IF EXISTS USE INT VARCHAR CHAR DECIMAL DATETIME DATE TIME
BOOLEAN PRIMARY KEY NULL NOT DEFAULT CONSTRAINT CHECK IN FOREIGN REFERENCES ON DELETE UPDATE CASCADE
UNIQUE AND OR IS TRUE FALSE'''.split())
TYPES = {'INT', 'VARCHAR', 'CHAR', 'DECIMAL', 'DATETIME', 'DATE', 'TIME', 'BOOLEAN'}
TOKEN = re.compile(r"(--.*$)|('(?:\\.|[^'\\])*')|(\d+)|([A-Za-z_][A-Za-z0-9_]*)|([()])|(\s+)|(.)")


def span(text, color, extra=''):
    return f'<span style="color:{color};{extra}">{html.escape(text).replace(" ", "&nbsp;")}</span>'


def highlight_line(line, state):
    out = []; prev_words = state.setdefault('prev', [])
    toks = list(TOKEN.finditer(line))
    for i, m in enumerate(toks):
        com, s, num, word, br, ws, other = m.groups()
        if com:
            out.append(span(com, COM, 'font-style:italic;'))
        elif s:
            out.append(span(s, STR))
        elif num:
            out.append(span(num, NUM))
        elif word:
            nxt = next((t.group(0) for t in toks[i + 1:] if not t.group(6)), '')
            if prev_words[-2:] in (['CREATE', 'TABLE'], ['CREATE', 'DATABASE']) or prev_words[-1:] == ['USE']:
                out.append(span(word, NAME))
            elif word.upper() in KEYWORDS and not (nxt == '(' and word.upper() not in TYPES and word.upper() not in ('KEY', 'CHECK', 'UNIQUE', 'IN')):
                out.append(span(word, KW))
            elif nxt == '(' and word.upper() not in KEYWORDS and word.upper() == word and word.isalpha():
                out.append(span(word, NAME))  # functions like TRIM(, DATE(
            elif word == 'DATE' and nxt == '(':
                out.append(span(word, NAME))
            else:
                out.append(span(word, FG))
            prev_words.append(word.upper())
        elif br:
            d = state.get('depth', 0)
            if br == '(':
                out.append(span(br, BR[d % 3])); state['depth'] = d + 1
            else:
                d = max(d - 1, 0); state['depth'] = d; out.append(span(br, BR[d % 3]))
        elif ws:
            out.append(ws.replace(' ', '&nbsp;'))
        else:
            out.append(span(other, FG))
    return ''.join(out) or '&nbsp;'


def code_block(lines):
    state = {}
    paras = ''.join(
        f'<p style="margin:0;line-height:1.25;font-family:{FONT};font-size:10pt;color:{FG};">{highlight_line(l, state)}</p>'
        for l in lines)
    return paras


src = open(SCHEMA, encoding='utf-8').read().splitlines()

# Split schema into setup + tables
tables, setup, cur = [], [], None
for line in src:
    m = re.match(r'CREATE TABLE (\w+)', line)
    if m:
        cur = [m.group(1), [line]]; tables.append(cur); continue
    if cur:
        cur[1].append(line)
        if line.startswith(')'):
            cur = None
    elif not line.startswith('--'):
        setup.append(line)

# Comments: table -> (header lines, {line prefix: comment lines placed above that line})
C = {
 'USER_ACCOUNT': (['-- Login accounts for Admins and Franchisees. Passwords are stored hashed (scrypt), never plain text.',
                   '-- Back end: src/routes/auth.js (login), src/routes/admin.js (create account, reset password, close/reactivate).'],
  {'user_id': ['-- Columns'],
   'CONSTRAINT uq_user_email': ['-- One account per email address.'],
   'CONSTRAINT chk_user_name': ['-- Name cannot be blank, email must be lowercase name@domain.tld.'],
   'CONSTRAINT chk_user_role': ['-- Only two roles exist. Inactive accounts cannot log in.']}),
 'BRANCH': (['-- A Store or Food Truck. Each branch belongs to exactly one Franchisee account (1:1 with USER_ACCOUNT).',
             '-- Back end: src/routes/public.js (branch list for Order Now), admin.js (create/close branches), auth.js (login loads branch_id).'],
  {'branch_id': ['-- Columns'],
   'CONSTRAINT uq_branch_user': ['-- UNIQUE user_id makes the link one-to-one: one franchisee, one branch.'],
   'CONSTRAINT chk_branch_hours': ['-- Opening time must be before closing time (MySQL error 3819 if not).'],
   'CONSTRAINT fk_branch_user': ['-- The owner account. RESTRICT: an account with a branch cannot be deleted.']}),
 'SUPPLY_CATEGORY': (['-- Groups for commissary supplies (e.g. Meat, Bread, Sauces, Packaging).',
                      '-- Back end: src/routes/admin.js and franchisee.js (category chips on Order Supplies).'],
  {'supply_category_id': ['-- Columns'],
   'CONSTRAINT uq_supply_cat_name': ['-- Names are unique and cannot be blank.']}),
 'SUPPLY_ITEM': (['-- The commissary catalog franchisees order from.',
                  '-- Back end: src/routes/admin.js (add, edit price, toggle stock, remove), franchisee.js (catalog).'],
  {'supply_item_id': ['-- Columns'],
   'CONSTRAINT uq_supply_item_name': ['-- Unique non-blank name, price above zero.'],
   'CONSTRAINT fk_supply_item_cat': ['-- Every item must sit in an existing category (error 1452 if not).']}),
 'SUPPLY_ORDER': (['-- Transaction 1 header: a franchisee orders supplies, the admin reviews and delivers them.',
                   '-- Status flow (src/rules.js): Pending -> Approved -> Dispatched -> Delivered. No skipping, no going back.',
                   '-- Back end: src/routes/franchisee.js (POST /supply-orders), admin.js (status, packing).'],
  {'supply_order_id': ['-- Columns. reviewed_by stays NULL until an admin acts on the order.'],
   'CONSTRAINT chk_supply_order_status': ['-- Delivery date must be at least one day after the order date.'],
   'CONSTRAINT fk_supply_order_branch': ['-- Which branch ordered, and which admin reviewed it.']}),
 'SUPPLY_ORDER_ITEM': (['-- Transaction 1 lines: one row per supply item inside a supply order.',
                        '-- Back end: src/routes/franchisee.js (insert with the order), admin.js (is_packed toggle on the packing slip).'],
  {'supply_order_id': ['-- Columns. unit_price is copied from SUPPLY_ITEM when ordered, so later price edits do not change old orders.'],
   'PRIMARY KEY': ['-- Composite key: the same item appears once per order (duplicate cart lines are merged first in rules.js).'],
   'CONSTRAINT chk_soi_qty': ['-- At least 1 of each item, price above zero.'],
   'CONSTRAINT fk_soi_order': ['-- RESTRICT: an item that appears on past orders cannot be deleted (error 1451).']}),
 'MENU_CATEGORY': (['-- Groups for the public menu (the category rail on the Menu page).',
                    '-- Back end: src/routes/public.js (GET /menu), admin.js (menu category list).'],
  {'menu_category_id': ['-- Columns'],
   'CONSTRAINT uq_menu_cat_name': ['-- Names are unique and cannot be blank.']}),
 'MENU_ITEM': (['-- Food sold to customers on the website.',
                '-- Back end: src/routes/public.js (menu cards), admin.js (Public Menu tab: add, edit, toggles, remove).'],
  {'menu_item_id': ['-- Columns. The three flags drive the Available, Best Seller and New badges.'],
   'CONSTRAINT uq_menu_item_name': ['-- Unique non-blank name (error 1062 on duplicates), price above zero.'],
   'CONSTRAINT fk_menu_item_cat': ['-- Every item must sit in an existing category (error 1452 if not).']}),
 'CUSTOMER_ORDER': (['-- Transaction 2 header: a customer orders for pickup on the website, the admin prepares it.',
                     '-- Status flow (src/rules.js): Pending -> Preparing -> Ready -> Completed.',
                     '-- Back end: src/routes/public.js (POST /orders), customerOrders.js (list, proof image, status).'],
  {'customer_order_id': ['-- Columns. pickup_time is checked against the branch hours in public.js.'],
   'CONSTRAINT chk_co_name': ['-- Name not blank, PH mobile 09XXXXXXXXX, email optional but valid if given.'],
   'CONSTRAINT chk_co_payment': ['-- Only the two Data Dictionary payment values are allowed.'],
   'CONSTRAINT chk_co_proof': ['-- GCash / Maya / QRPh needs a proof image. Card payments must not have one.'],
   'CONSTRAINT fk_co_branch': ['-- The branch the customer picks up from.']}),
 'CUSTOMER_ORDER_ITEM': (['-- Transaction 2 lines: one row per menu item inside a customer order.',
                          '-- Back end: src/routes/public.js (inserted in the same transaction as the order), customerOrders.js (receipt).'],
  {'customer_order_id': ['-- Columns. unit_price comes from MENU_ITEM on the server, never from the browser.'],
   'PRIMARY KEY': ['-- Composite key: each menu item appears once per order.'],
   'CONSTRAINT chk_coi_qty': ['-- At least 1 of each item, price above zero.'],
   'CONSTRAINT fk_coi_order': ['-- RESTRICT: a menu item on past orders cannot be deleted (error 1451).']}),
 'FRANCHISE_INQUIRY': (['-- People who want to open a franchise. Submitted through the team\'s Google Form, managed by the admin.',
                        '-- Status flow (src/rules.js): New -> Contacted -> Under Review -> Approved or Declined.',
                        '-- Back end: src/routes/admin.js (GET /inquiries, PUT /inquiries/:id/status).'],
  {'inquiry_id': ['-- Columns. handled_by stays NULL until an admin takes the inquiry.'],
   'CONSTRAINT chk_inq_name': ['-- Name not blank, valid email, PH mobile 09XXXXXXXXX.'],
   'CONSTRAINT chk_inq_setup': ['-- Allowed setup and status values.'],
   'CONSTRAINT fk_inq_admin': ['-- The admin handling the inquiry.']}),
}


def commented(name, lines):
    head, notes = C[name]
    out = list(head) + ['']
    used = set()
    for l in lines:
        s = l.strip()
        for k, v in notes.items():
            if k not in used and s.startswith(k):
                used.add(k); out += ['    ' + c for c in v] if not l.startswith('CREATE') else v
        out.append(l)
    missing = set(notes) - used
    assert not missing, (name, missing)
    return out


def doc(body):
    return f'<html><body style="font-family:Arial;">{body}</body></html>'


for i, (name, lines) in enumerate(tables, 1):
    body = (f'<h2>{name}</h2><h3>With comments</h3>{code_block(commented(name, lines))}<p></p>'
            f'<h3>Without comments (copy and paste)</h3>{code_block(lines)}')
    open(os.path.join(OUT, f'{i:02d}_{name}.html'), 'w', encoding='utf-8').write(doc(body))

# Setup block for the guide
setup_lines = ['-- Run once at the top of schema.sql. It wipes and recreates the whole database.'] + [l for l in setup if l.strip()]
open(os.path.join(OUT, 'setup_block.html'), 'w', encoding='utf-8').write(code_block(setup_lines))
print([t[0] for t in tables])

# Plain .sql copies of each Doc tab (same comments), for the repo
os.makedirs(os.path.join(OUT, '..', 'sql'), exist_ok=True)
for i, (name, lines) in enumerate(tables, 1):
    open(os.path.join(OUT, '..', 'sql', f'{i:02d}_{name}.sql'), 'w', encoding='utf-8').write('\n'.join(commented(name, lines)) + '\n')

# Tab 13: the whole schema without comments, in the dark style of the reference screenshot
BG = '#191919'; FG = '#e4e6ea'; KW = '#c678dd'; NAME = '#61afef'; NUM = '#5ee0c8'
STR = '#98dc6a'; BR = ['#ffd700', '#da70d6', '#179fff']
full = [l for l in src if not l.lstrip().startswith('--')]
while full and not full[0].strip():
    full.pop(0)
dark = (f'<table style="border-collapse:collapse;width:100%;border:1px solid {BG};"><tr>'
        f'<td style="background-color:{BG};padding:10pt;border:1px solid {BG};">{code_block(full)}</td></tr></table>')
open(os.path.join(OUT, '12_FULL_SCHEMA.html'), 'w', encoding='utf-8').write(
    doc(f'<h2>Full schema (no comments)</h2><p>The whole <span style="font-family:\'Roboto Mono\',monospace;">db/schema.sql</span> in run order. Copy all of it into MySQL Workbench to build the database.</p>{dark}'))

# Full schema WITH comments, dark style like the FULL_SCHEMA tab
FG = '#e4e6ea'; KW = '#c678dd'; NAME = '#61afef'; NUM = '#5ee0c8'
STR = '#98dc6a'; COM = '#80858d'; BR = ['#ffd700', '#da70d6', '#179fff']
allc = ['-- Fatty\'s American Diner: the whole fattys_db schema, with comments.',
        '-- Run it top to bottom. It wipes and recreates the database, then creates the 11 tables',
        '-- in the order their foreign keys need (parents before children).', ''] + \
       [l for l in setup if l.strip()] + ['']
for name, lines in tables:
    allc += commented(name, lines) + ['']
open(os.path.join(OUT, '13_FULL_SCHEMA_COMMENTED.html'), 'w', encoding='utf-8').write(
    doc(f'<h2>Full schema (with comments)</h2><p>The whole <span style="font-family:\'Roboto Mono\',monospace;">db/schema.sql</span> in run order, with the same comments as the table tabs. MySQL skips the comment lines, so this also runs as is.</p>'
        f'<table style="border-collapse:collapse;width:100%;border:1px solid {BG};"><tr><td style="background-color:{BG};padding:10pt;border:1px solid {BG};">{code_block(allc)}</td></tr></table>'))
