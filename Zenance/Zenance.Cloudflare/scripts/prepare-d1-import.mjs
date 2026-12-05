import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectDirectory = dirname(fileURLToPath(import.meta.url));
const webDirectory = resolve(projectDirectory, "..", "..", "Zenance.Web");
const sourcePath = resolve(webDirectory, "zenance.db");
const outputDirectory = resolve(webDirectory, "backups");
const maxCents = 99_999_999_999_999n;

const definitions = [
  {
    source: "BankAccounts",
    target: "bank_accounts",
    columns: ["id", "name", "opening_balance_cents", "credit_limit_cents"],
    select: "SELECT Id, Name, OpeningBalance, CreditLimit FROM BankAccounts ORDER BY Id",
    values: row => [id(row.Id, "BankAccounts.Id"), requiredText(row.Name, 100, "BankAccounts.Name"), money(row.OpeningBalance, "BankAccounts.OpeningBalance", true), nullableMoney(row.CreditLimit, "BankAccounts.CreditLimit")],
  },
  {
    source: "PayPeriods",
    target: "pay_periods",
    columns: ["id", "year", "month", "half", "earnings_cents"],
    select: "SELECT Id, Year, Month, Half, Earnings FROM PayPeriods ORDER BY Id",
    values: row => {
      const year = integer(row.Year, "PayPeriods.Year");
      const month = integer(row.Month, "PayPeriods.Month");
      const half = integer(row.Half, "PayPeriods.Half");
      if (year < 2000 || year > 9999 || month < 1 || month > 12 || ![1, 2].includes(half)) throw new Error(`Invalid pay period fields at PayPeriods.Id=${row.Id}.`);
      return [id(row.Id, "PayPeriods.Id"), year, month, half, money(row.Earnings, "PayPeriods.Earnings", true)];
    },
  },
  {
    source: "Expenses",
    target: "expenses",
    columns: ["id", "pay_period_id", "name", "amount_cents", "due_date", "is_paid"],
    select: "SELECT Id, PayPeriodId, Name, Amount, DueDate, IsPaid FROM Expenses ORDER BY Id",
    values: row => [id(row.Id, "Expenses.Id"), id(row.PayPeriodId, "Expenses.PayPeriodId"), requiredText(row.Name, 100, "Expenses.Name"), money(row.Amount, "Expenses.Amount"), isoDate(row.DueDate, "Expenses.DueDate"), booleanInteger(row.IsPaid, "Expenses.IsPaid")],
  },
  {
    source: "BankTransactions",
    target: "bank_transactions",
    columns: ["id", "type", "from_account_id", "to_account_id", "expense_id", "amount_cents", "quantity", "transaction_date", "description"],
    select: "SELECT Id, Type, FromAccountId, ToAccountId, ExpenseId, Amount, Quantity, TransactionDate, Description FROM BankTransactions ORDER BY Id",
    values: row => {
      const type = enumValue(row.Type, ["deposit", "withdrawal", "transfer", "purchase"], "BankTransactions.Type");
      const from = nullableId(row.FromAccountId, "BankTransactions.FromAccountId");
      const to = nullableId(row.ToAccountId, "BankTransactions.ToAccountId");
      const expense = nullableId(row.ExpenseId, "BankTransactions.ExpenseId");
      const quantity = integer(row.Quantity, "BankTransactions.Quantity");
      const shapeIsValid = type === "deposit" ? from === null && to !== null
        : type === "transfer" ? from !== null && to !== null && from !== to
          : from !== null && to === null;
      if (!shapeIsValid || quantity < 1 || quantity > 100000) throw new Error(`Invalid transaction shape at BankTransactions.Id=${row.Id}.`);
      return [id(row.Id, "BankTransactions.Id"), type, from, to, expense, money(row.Amount, "BankTransactions.Amount"), quantity, isoDate(row.TransactionDate, "BankTransactions.TransactionDate"), optionalText(row.Description, 200, "BankTransactions.Description")];
    },
  },
  {
    source: "CreditTransactions",
    target: "credit_transactions",
    columns: ["id", "bank_account_id", "type", "charge_transaction_id", "paid_from_account_id", "amount_cents", "transaction_date", "description"],
    select: "SELECT Id, BankAccountId, Type, ChargeTransactionId, PaidFromAccountId, Amount, TransactionDate, Description FROM CreditTransactions ORDER BY Id",
    values: row => {
      const type = enumValue(row.Type, ["charge", "payment"], "CreditTransactions.Type");
      const charge = nullableId(row.ChargeTransactionId, "CreditTransactions.ChargeTransactionId");
      const paidFrom = nullableId(row.PaidFromAccountId, "CreditTransactions.PaidFromAccountId");
      if ((type === "charge" && (charge !== null || paidFrom !== null)) || (type === "payment" && paidFrom === null)) {
        throw new Error(`Invalid credit transaction shape at CreditTransactions.Id=${row.Id}.`);
      }
      return [id(row.Id, "CreditTransactions.Id"), id(row.BankAccountId, "CreditTransactions.BankAccountId"), type, charge, paidFrom, money(row.Amount, "CreditTransactions.Amount"), isoDate(row.TransactionDate, "CreditTransactions.TransactionDate"), optionalText(row.Description, 200, "CreditTransactions.Description")];
    },
  },
];

function integer(value, label) {
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new Error(`Invalid integer in ${label}.`);
  return number;
}

function id(value, label) {
  const number = integer(value, label);
  if (number < 1) throw new Error(`Invalid ID in ${label}.`);
  return number;
}

function nullableId(value, label) {
  return value === null || value === undefined ? null : id(value, label);
}

function money(value, label, allowZero = false) {
  const text = String(value);
  const match = /^(0|[1-9]\d*)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) throw new Error(`Invalid decimal amount in ${label}.`);
  const amount = BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0") || "0");
  if (amount > maxCents || (!allowZero && amount === 0n)) throw new Error(`Amount is outside the D1 range in ${label}.`);
  return amount.toString();
}

function nullableMoney(value, label) {
  return value === null || value === undefined ? null : money(value, label);
}

function requiredText(value, maxLength, label) {
  if (typeof value !== "string" || value.trim().length === 0 || value.trim().length > maxLength) throw new Error(`Invalid text in ${label}.`);
  return value.trim();
}

function optionalText(value, maxLength, label) {
  if (value === null || value === undefined) return "";
  if (typeof value !== "string" || value.length > maxLength) throw new Error(`Invalid text in ${label}.`);
  return value;
}

function isoDate(value, label) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`Invalid ISO date in ${label}.`);
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) throw new Error(`Invalid calendar date in ${label}.`);
  return value;
}

function booleanInteger(value, label) {
  const number = integer(value, label);
  if (number !== 0 && number !== 1) throw new Error(`Invalid boolean in ${label}.`);
  return number;
}

function enumValue(value, allowed, label) {
  const number = integer(value, label);
  if (number < 0 || number >= allowed.length) throw new Error(`Unknown enum value in ${label}.`);
  return allowed[number];
}

function sqlLiteral(value) {
  if (value === null) return "NULL";
  if (typeof value === "number" || (typeof value === "string" && /^-?\d+$/.test(value))) return String(value);
  return `'${String(value).replaceAll("'", "''")}'`;
}

function assertRelationships(allRows) {
  const ids = table => new Set(allRows[table].map(row => row[0]));
  const accountIds = ids("bank_accounts");
  const periodIds = ids("pay_periods");
  const expenseIds = ids("expenses");
  const bankTransactionIds = ids("bank_transactions");
  const creditIds = ids("credit_transactions");
  const linkedExpenseIds = new Set();

  for (const [idValue, , from, to, expense] of allRows.bank_transactions) {
    if (from !== null && !accountIds.has(from)) throw new Error(`Missing source account referenced by BankTransactions.Id=${idValue}.`);
    if (to !== null && !accountIds.has(to)) throw new Error(`Missing destination account referenced by BankTransactions.Id=${idValue}.`);
    if (expense !== null && !expenseIds.has(expense)) throw new Error(`Missing expense referenced by BankTransactions.Id=${idValue}.`);
    if (expense !== null && linkedExpenseIds.has(expense)) throw new Error(`Multiple bank transactions reference the same expense (id ${expense}).`);
    if (expense !== null) linkedExpenseIds.add(expense);
  }

  for (const [idValue, periodId] of allRows.expenses) {
    if (!periodIds.has(periodId)) throw new Error(`Missing pay period referenced by Expenses.Id=${idValue}.`);
  }

  for (const [idValue, accountId, type, chargeId, paidFrom] of allRows.credit_transactions) {
    if (!accountIds.has(accountId)) throw new Error(`Missing credit account referenced by CreditTransactions.Id=${idValue}.`);
    if (paidFrom !== null && !accountIds.has(paidFrom)) throw new Error(`Missing payment account referenced by CreditTransactions.Id=${idValue}.`);
    if (chargeId !== null) {
      if (!creditIds.has(chargeId)) throw new Error(`Missing charge referenced by CreditTransactions.Id=${idValue}.`);
      const charge = allRows.credit_transactions.find(row => row[0] === chargeId);
      if (!charge || charge[2] !== "charge" || charge[1] !== accountId || type !== "payment") throw new Error(`Invalid charge-payment relationship at CreditTransactions.Id=${idValue}.`);
    }
  }
}

function escapeIdentifier(name) {
  return `"${name.replaceAll('"', '""')}"`;
}

function createInsert(table, columns, values) {
  return `INSERT INTO ${escapeIdentifier(table)} (${columns.map(escapeIdentifier).join(", ")}) VALUES (${values.map(sqlLiteral).join(", ")});`;
}

function getCounts(database) {
  return Object.fromEntries(definitions.map(definition => {
    const count = database.prepare(`SELECT COUNT(*) AS count FROM ${escapeIdentifier(definition.source)}`).get().count;
    return [definition.source, count];
  }));
}

function readAndValidate() {
  const database = new DatabaseSync(sourcePath, { readOnly: true });
  try {
    const integrity = database.prepare("PRAGMA integrity_check").get()?.integrity_check;
    if (integrity !== "ok") throw new Error(`SQLite integrity check failed: ${integrity}.`);
    const violations = database.prepare("PRAGMA foreign_key_check").all();
    if (violations.length) throw new Error(`SQLite has ${violations.length} foreign-key violation(s).`);

    const allRows = {};
    for (const definition of definitions) {
      allRows[definition.target] = database.prepare(definition.select).all().map(row => definition.values(row));
    }
    assertRelationships(allRows);
    return { allRows, tableCounts: getCounts(database) };
  } finally {
    database.close();
  }
}

const { allRows, tableCounts } = readAndValidate();
const insertStatements = definitions.flatMap(definition =>
  allRows[definition.target].map(values => createInsert(definition.target, definition.columns, values)));
const sql = [
  "-- Zenance SQLite to D1 data import.",
  "-- Generated locally; contains private finance records. Do not commit or share this file.",
  "-- Import only into the verified empty Zenance D1 database. Insert-only: no DROP, DELETE, UPDATE, or REPLACE.",
  ...insertStatements,
  "",
].join("\n");
const checksum = createHash("sha256").update(sql).digest("hex");

if (process.argv[2] === "--dry-run") {
  console.log(JSON.stringify({ validated: true, source: "zenance.db (opened read-only)", excluded: ["ASP.NET Identity tables"], tableCounts, insertCount: insertStatements.length, sqlSha256: checksum, uploaded: false }, null, 2));
} else if (process.argv[2] === "--prepare") {
  await mkdir(outputDirectory, { recursive: true });
  const outputPath = join(outputDirectory, `zenance-d1-import-${new Date().toISOString().replaceAll(":", "-").replaceAll(".", "-")}.sql`);
  await writeFile(outputPath, sql, { encoding: "utf8", flag: "wx" });
  console.log(JSON.stringify({ prepared: true, path: outputPath, source: "zenance.db (opened read-only)", excluded: ["ASP.NET Identity tables"], tableCounts, insertCount: insertStatements.length, sqlSha256: checksum, uploaded: false }, null, 2));
} else {
  throw new Error("Usage: node scripts/prepare-d1-import.mjs --dry-run | --prepare");
}
