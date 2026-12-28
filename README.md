# Finance

**Your Rabobank export as income, spending and fixed costs, on your own PC**

![Node 26](https://img.shields.io/badge/Node_26-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white) ![SQLite](https://img.shields.io/badge/SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white) ![no build step](https://img.shields.io/badge/no_build_step-555555?style=flat-square) [![Apache 2.0](https://img.shields.io/badge/licence-Apache_2.0-blue?style=flat-square)](LICENSE)

[What it does](#what-it-does) · [Features](#features) · [How it is built](#how-it-is-built) · [Run](#run) · [Security](#security) · [Credits](#credits-and-licence)

<img src="docs/screenshots/finance.jpg" width="900" alt="Finance overview with the made-up example profile">

## What it does

- Reads the CSV export of Rabo internet banking and shows what comes in and what goes out, per category, month and shop.
- Says why each payment got its category, and remembers your correction per shop.
- Finds subscriptions and fixed costs.
- Reads payslips and shows what the job pays back for travel.
- English and Dutch. No transaction data leaves the PC.

The screenshot shows the built-in example profile `jane-doe`, which is made up.

### More screenshots

<img src="docs/screenshots/f1-fixed-costs.png" width="900" alt="Fixed costs per category and month">

<img src="docs/screenshots/f2-paybacks.png" width="900" alt="Suggested paybacks">

## Features

| Feature | What you get |
| --- | --- |
| **Import** | Preview with a column check before anything is stored. UTF-8 or Windows-1252, Dutch decimals. Rows already stored are skipped, conflicting rows are reported, and an import can be undone. |
| **Several accounts** | Switch accounts on and off. Payments between your own accounts (imported, or marked as yours) are neither income nor spending. |
| **Refunds** | Money back from a shop lowers the spending in that category. |
| **Bank codes** | The Rabobank letter codes in plain words. Codes that are not in Rabobank's published list are said to be unknown. |
| **Paybacks** | Link money received to what you paid (part or all of it, never more). Suggestions with a confidence and reasons, rules for repeating group purchases, shared recurring costs with who has paid per month, and what is still owed. Totals, fixed costs and reports then show the net cost. Employer repayments you linked or refused before reorder later suggestions. |
| **Pay from your employer** | The monthly salary is told apart from the employer's other payments. A claim that repays work expenses is linked to them (same amount first, then up to four that add up), so both leave income and spending. Search, link, unlink, or keep it as income. Nothing is linked without your click. |
| **Categories** | Grouped, searchable and colour-coded, with government support (allowances, subsidies, refunds) apart. Fixed rules on public Dutch shop names, plus your own list of looked-up names in `data/merchants.json` (matched on the payee, or on the description when a payment processor is the payee). Unsure ones wait in a review queue. |
| **Periods** | Month, quarter, year, rolling months or between two dates, by clicking. |
| **Subscriptions** | Marked automatically; change the mark per payment or shop. |
| **Recurring** | Weekly to yearly payments with the yearly cost and the next expected date. |
| **Fixed costs** | Only payments that really repeat: what each is for (editable), how often, last and next, per month and per year, with price changes. Mark one as cancelled or not a fixed cost. |
| **Expected costs** | Rent, service costs, premiums, levies and energy as your letters state them, next to what was paid: matches, differs or no payment seen. Enter them, or confirm what is read from the Documents app; nothing is stored unconfirmed. |
| **Fronted for others** | Mark a payment, or part of it, as paid for someone else: it counts neither as your cost nor, when it comes back, as income. Per person what is paid back (also by hand) and still open, and a list of money received without a name to assign. |
| **Set aside** | What was paid this calendar year, per month, category and sub-category (garage, parking, health insurance, deductible, taxes and more), and what to put by each month so yearly and irregular costs are covered. |
| **PDF** | An A4 report of the chosen period and one of the fixed costs. |
| **Search and export** | Filter by period, account, category, type, amount and words; CSV export of the result. |
| **Payslips** | Reads PDF payslips (a "Loonstrook" and a "Salarisspecificatie" layout) from `finance/inbox` in the data folder, or files you pick. Preview first, no doubles, correction by hand, totals per year and employer for the income tax return. Name, BSN and account number are not stored. |
| **Letters** | Reads government letters saved from the MijnOverheid Berichtenbox (a folder with `index.csv`; default `berichtenbox` in the data root, or `FINANCE_LETTERS_DIR`). Preview first, no doubles. Shows amount, pay-by date and whether the bank export shows it as paid. Amounts and dates are read from the text where the wording is recognised: check them against the PDF. |
| **Employer and loans** | Mark a payee whose costs the employer pays: paid, reimbursed and own cost, with exact reimbursements linked. Travel and expense declarations from the employer are money back, not income. Money lent is not spending and stays open until paid back. |
| **Fuel** | Travel reimbursement against fuel paid from the bank, per month; you say which payments are fuel. |
| **Profiles** | Each profile has its own database. |

## How it is built

<img src="docs/diagrams/how-it-works.svg" width="900" alt="How Finance works">

| Layer | How |
| --- | --- |
| **Front end** | ES modules drawn with lit-html, strict Content-Security-Policy, shared UI library only |
| **Back end** | local Personal suite server, plain `node:http`, no packages |
| **Data** | One SQLite file per profile (`node:sqlite`) in the `userdata` folder next to the checkout; money as integer cents |
| **Speed** | Server-side totals and paged lists; about 10,000 synthetic rows import in under a second |
| **Safety** | Shared server guard and write check; search words and files travel in request bodies, never in an address; no outside requests |
| **Quality** | `node:test` with synthetic data only; type check, lint and secret scan |

### Coding notes

- **Duplicates** are told apart by account and sequence number (`lib/importer.mjs`). Without a number, a hash of date, amount, balance and text is used.
- **Rules** run in a fixed order: own account, your remembered choice, bank code, income words, looked-up names, shop names, refund words (`lib/classify.mjs`, `lib/merchants.mjs`). Rows you set one by one are never changed again. When the rules change, stored rows are sorted again on the next start after a copy of the database is kept in `backups/`.
- **Recurring** needs a steady gap between dates; card and iDEAL payments also need the same price (`lib/reports.mjs`).

## Your own settings

In the [MONO Backoffice](https://github.com/or1n/or1ns-web-mono-backoffice) business suite, payslips, letters, fuel and employer pay-backs are switched off and the data is kept apart.

Your employer and a few extra words go in `rules.json` in the Finance data folder, never in the code. Restart the suite after a change.

```json
{ "employer": { "name": "Example Company", "match": "\\bexample company\\b" },
  "benefitWords": "example fund", "senders": [["EXAMPLE", "Example Fund"]],
  "merchants": [["health", "example clinic"]] }
```

## Run

Needs **Node 26**, inside the [web apps checkout](https://github.com/or1n/or1ns-web-apps) (it provides `shared/`). The Personal suite must mount the app.

Double-click `Start Finance.cmd`, or start the Personal suite and open `http://localhost:<port>/finance/`:

```powershell
node personal/tray/server.mjs
```

## Security

Listens on this PC only; writes need the app's own header and a local origin. The database is not encrypted, so it is as safe as your Windows account and disk encryption; the optional server copy (Storage button) copies it too.

Report a problem privately through the repository's GitHub security advisories.

## Related

**Personal suite:** [Planner](https://github.com/or1n/or1ns-web-personal-planner) · [Expense Splitter](https://github.com/or1n/or1ns-web-personal-splitter)

[All repositories](https://github.com/or1n/or1ns-web-apps) · [Shared UI library](https://github.com/or1n/or1ns-web-shared)

## Credits and licence

Code and design by or1n, under the [Apache License 2.0](LICENSE) ([NOTICE](NOTICE)). Third-party material is listed in [CREDITS.md](CREDITS.md).

<!-- shared:begin -->
> [!NOTE]
> **How this is made.** I'm a software developer (or1n). I build and learn in the open and use AI coding assistants, mainly Claude (Anthropic), to draft, review and explain code. I design, test and decide every change myself.
<!-- shared:end -->
