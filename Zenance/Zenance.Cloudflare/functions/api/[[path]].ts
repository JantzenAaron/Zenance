interface Env {
  DB: D1Database;
}

type ApiContext = EventContext<Env, string, unknown>;
type Row = Record<string, unknown>;

const MAX_CENTS = 99_999_999_999_999;
const json = (body: unknown, status = 200): Response =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const error = (message: string, status: number): Response => json({ error: message }, status);

function positiveId(value: string | null | undefined): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function cents(value: unknown, allowZero = false): number | null {
  if (!Number.isSafeInteger(value) || (value as number) > MAX_CENTS) return null;
  const amount = value as number;
  return amount >= (allowZero ? 0 : 1) ? amount : null;
}

function date(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value ? null : value;
}

function text(value: unknown, maxLength: number, required = false): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length <= maxLength && (!required || trimmed.length > 0) ? trimmed : null;
}

async function body(context: ApiContext): Promise<Record<string, unknown> | null> {
  const contentType = context.request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (contentType !== "application/json" || !context.request.body) return null;
  const reader = context.request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 16_384) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

async function rows<T extends Row>(db: D1Database, sql: string, ...values: unknown[]): Promise<T[]> {
  const result = await db.prepare(sql).bind(...values).all<T>();
  if (!result.success) throw new Error("D1 query failed.");
  return result.results;
}

async function accountExists(db: D1Database, id: number): Promise<boolean> {
  const result = await db.prepare("SELECT 1 AS found FROM bank_accounts WHERE id = ?").bind(id).first();
  return result !== null;
}

async function run(context: ApiContext): Promise<Response> {
  const { request, env } = context;
  const db = env.DB;
  const url = new URL(request.url);
  const parts = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  const method = request.method.toUpperCase();

  if (parts.length === 1 && parts[0] === "health" && method === "GET") {
    const result = await db.prepare("SELECT 1 AS available").first<{ available: number }>();
    if (result?.available !== 1) return error("D1 is unavailable.", 503);
    return json({ status: "ok", database: "D1" });
  }

  if (parts[0] === "accounts" && parts.length === 1) {
    if (method === "GET") {
      const accounts = await rows(db, `
        SELECT a.id, a.name, a.opening_balance_cents AS openingBalanceCents,
          a.credit_limit_cents AS creditLimitCents,
          a.opening_balance_cents + COALESCE(SUM(
            CASE
              WHEN t.type = 'deposit' AND t.to_account_id = a.id THEN t.amount_cents
              WHEN t.type IN ('withdrawal', 'purchase') AND t.from_account_id = a.id THEN -t.amount_cents
              WHEN t.type = 'transfer' AND t.to_account_id = a.id THEN t.amount_cents
              WHEN t.type = 'transfer' AND t.from_account_id = a.id THEN -t.amount_cents
              ELSE 0
            END
          ), 0) AS balanceCents
        FROM bank_accounts a LEFT JOIN bank_transactions t
          ON t.from_account_id = a.id OR t.to_account_id = a.id
        GROUP BY a.id ORDER BY a.name COLLATE NOCASE, a.id`);
      return json(accounts);
    }

    if (method === "POST") {
      const input = await body(context);
      if (!input) return error("A JSON request body is required.", 400);
      const name = text(input.name, 100, true);
      const openingBalanceCents = cents(input.openingBalanceCents, true);
      const creditLimitCents = input.creditLimitCents === null || input.creditLimitCents === undefined
        ? null : cents(input.creditLimitCents);
      if (name === null || openingBalanceCents === null || (input.creditLimitCents !== undefined && input.creditLimitCents !== null && creditLimitCents === null)) {
        return error("Enter a valid account name, opening balance, and optional credit limit.", 400);
      }
      const result = await db.prepare("INSERT INTO bank_accounts (name, opening_balance_cents, credit_limit_cents) VALUES (?, ?, ?)")
        .bind(name, openingBalanceCents, creditLimitCents).run();
      if (!result.success) throw new Error("Account creation failed.");
      return json({ id: result.meta.last_row_id, name, openingBalanceCents, creditLimitCents }, 201);
    }
  }

  if (parts[0] === "accounts" && parts.length === 2 && method === "PATCH") {
    const id = positiveId(parts[1]);
    const input = await body(context);
    if (!id || !input) return error("A valid account ID and JSON request body are required.", 400);
    const name = text(input.name, 100, true);
    const hasLimit = Object.prototype.hasOwnProperty.call(input, "creditLimitCents");
    const limit = input.creditLimitCents === null ? null : cents(input.creditLimitCents);
    if ((input.name !== undefined && name === null) || (hasLimit && input.creditLimitCents !== null && limit === null)) {
      return error("Enter a valid account name and optional credit limit.", 400);
    }
    const current = await db.prepare("SELECT name, credit_limit_cents FROM bank_accounts WHERE id = ?").bind(id).first<{ name: string; credit_limit_cents: number | null }>();
    if (!current) return error("Account not found.", 404);
    const nextLimit = hasLimit ? limit : current.credit_limit_cents;
    if (hasLimit) {
      const outstanding = await db.prepare(`
        SELECT COALESCE(SUM(CASE WHEN type = 'charge' THEN amount_cents ELSE -amount_cents END), 0) AS amount
        FROM credit_transactions WHERE bank_account_id = ?`).bind(id).first<{ amount: number }>();
      if ((nextLimit === null && (outstanding?.amount ?? 0) > 0) || (nextLimit !== null && nextLimit < (outstanding?.amount ?? 0))) {
        return error("The credit limit cannot be lower than the outstanding balance.", 409);
      }
    }
    const result = await db.prepare("UPDATE bank_accounts SET name = ?, credit_limit_cents = ? WHERE id = ?")
      .bind(name ?? current.name, nextLimit, id).run();
    if (!result.success) throw new Error("Account update failed.");
    return json({ id, name: name ?? current.name, creditLimitCents: nextLimit });
  }

  if (parts[0] === "transactions" && parts.length === 1) {
    if (method === "GET") {
      const accountId = url.searchParams.get("accountId");
      const id = accountId === null ? null : positiveId(accountId);
      if (accountId !== null && id === null) return error("Invalid account ID.", 400);
      const data = await rows(db, `
        SELECT t.id, t.type, t.from_account_id AS fromAccountId, fa.name AS fromAccountName,
          t.to_account_id AS toAccountId, ta.name AS toAccountName, t.expense_id AS expenseId,
          t.amount_cents AS amountCents, t.quantity, t.transaction_date AS transactionDate,
          t.description, e.name AS expenseName
        FROM bank_transactions t
        LEFT JOIN bank_accounts fa ON fa.id = t.from_account_id
        LEFT JOIN bank_accounts ta ON ta.id = t.to_account_id
        LEFT JOIN expenses e ON e.id = t.expense_id
        WHERE ? IS NULL OR t.from_account_id = ? OR t.to_account_id = ?
        ORDER BY t.transaction_date DESC, t.id DESC`, id, id, id);
      return json(data);
    }

    if (method === "POST") {
      const input = await body(context);
      if (!input) return error("A JSON request body is required.", 400);
      const type = input.type;
      if (type !== "deposit" && type !== "withdrawal" && type !== "transfer" && type !== "purchase") {
        return error("Transaction type must be deposit, withdrawal, transfer, or purchase.", 400);
      }
      const amountCents = cents(input.amountCents);
      const transactionDate = date(input.transactionDate);
      const description = text(input.description ?? "", 200);
      const quantity = input.quantity === undefined ? 1 : input.quantity;
      const fromAccountId = type === "deposit" ? null : positiveId(String(input.fromAccountId ?? ""));
      const toAccountId = type === "deposit" || type === "transfer" ? positiveId(String(input.toAccountId ?? "")) : null;
      if (amountCents === null || !transactionDate || description === null || !Number.isInteger(quantity) || (quantity as number) < 1 || (quantity as number) > 100000) {
        return error("Enter a valid amount, date, description, and quantity.", 400);
      }
      if ((type !== "deposit" && fromAccountId === null) || ((type === "deposit" || type === "transfer") && toAccountId === null) || (type === "transfer" && fromAccountId === toAccountId)) {
        return error("The transaction account selection is invalid.", 400);
      }
      if ((fromAccountId !== null && !await accountExists(db, fromAccountId)) || (toAccountId !== null && !await accountExists(db, toAccountId))) {
        return error("The selected account does not exist.", 404);
      }
      const result = await db.prepare(`
        INSERT INTO bank_transactions (type, from_account_id, to_account_id, amount_cents, quantity, transaction_date, description)
        SELECT ?, ?, ?, ?, ?, ?, ?
        WHERE ? IS NULL OR (
          SELECT a.opening_balance_cents + COALESCE(SUM(
            CASE
              WHEN t.type = 'deposit' AND t.to_account_id = a.id THEN t.amount_cents
              WHEN t.type IN ('withdrawal', 'purchase') AND t.from_account_id = a.id THEN -t.amount_cents
              WHEN t.type = 'transfer' AND t.to_account_id = a.id THEN t.amount_cents
              WHEN t.type = 'transfer' AND t.from_account_id = a.id THEN -t.amount_cents
              ELSE 0
            END
          ), 0)
          FROM bank_accounts a LEFT JOIN bank_transactions t ON t.from_account_id = a.id OR t.to_account_id = a.id
          WHERE a.id = ? GROUP BY a.id
        ) >= ?`).bind(type, fromAccountId, toAccountId, amountCents, type === "purchase" ? quantity : 1, transactionDate, description, type === "deposit" ? null : fromAccountId, fromAccountId, amountCents).run();
      if (!result.success) throw new Error("Transaction creation failed.");
      if (result.meta.changes === 0) return error("The transaction could not be recorded. Check that the account has sufficient funds.", 409);
      return json({ id: result.meta.last_row_id }, 201);
    }
  }

  if (parts[0] === "credit-transactions" && parts.length === 1) {
    if (method === "GET") {
      const accountId = url.searchParams.get("accountId");
      const id = accountId === null ? null : positiveId(accountId);
      if (accountId !== null && id === null) return error("Invalid account ID.", 400);
      return json(await rows(db, `
        SELECT c.id, c.bank_account_id AS bankAccountId, a.name AS bankAccountName,
          c.type, c.charge_transaction_id AS chargeTransactionId,
          c.paid_from_account_id AS paidFromAccountId, c.amount_cents AS amountCents,
          c.transaction_date AS transactionDate, c.description
        FROM credit_transactions c JOIN bank_accounts a ON a.id = c.bank_account_id
        WHERE ? IS NULL OR c.bank_account_id = ?
        ORDER BY c.transaction_date DESC, c.id DESC`, id, id));
    }

    if (method === "POST") {
      const input = await body(context);
      if (!input) return error("A JSON request body is required.", 400);
      const type = input.type;
      const bankAccountId = positiveId(String(input.bankAccountId ?? ""));
      const amountCents = cents(input.amountCents);
      const transactionDate = date(input.transactionDate);
      const description = text(input.description ?? "", 200);
      if ((type !== "charge" && type !== "payment") || !bankAccountId || amountCents === null || !transactionDate || description === null) {
        return error("Enter a valid credit transaction type, account, amount, date, and description.", 400);
      }
      const account = await db.prepare("SELECT credit_limit_cents FROM bank_accounts WHERE id = ?").bind(bankAccountId).first<{ credit_limit_cents: number | null }>();
      if (!account || account.credit_limit_cents === null) return error("A credit facility was not found for this account.", 404);

      if (type === "charge") {
        const result = await db.prepare(`
          INSERT INTO credit_transactions (bank_account_id, type, amount_cents, transaction_date, description)
          SELECT ?, 'charge', ?, ?, ?
          WHERE ? <= (
            SELECT a.credit_limit_cents - COALESCE(SUM(CASE WHEN c.type = 'charge' THEN c.amount_cents ELSE -c.amount_cents END), 0)
            FROM bank_accounts a LEFT JOIN credit_transactions c ON c.bank_account_id = a.id
            WHERE a.id = ? GROUP BY a.id
          )`).bind(bankAccountId, amountCents, transactionDate, description, amountCents, bankAccountId).run();
        if (!result.success) throw new Error("Credit charge creation failed.");
        if (result.meta.changes === 0) return error("The charge exceeds the available credit limit.", 409);
        return json({ id: result.meta.last_row_id }, 201);
      }

      const chargeTransactionId = input.chargeTransactionId === null || input.chargeTransactionId === undefined
        ? null : positiveId(String(input.chargeTransactionId));
      if (input.chargeTransactionId !== null && input.chargeTransactionId !== undefined && chargeTransactionId === null) {
        return error("Invalid charge transaction ID.", 400);
      }
      const debitAccountId = bankAccountId;
      const payment = db.prepare(`
        INSERT INTO credit_transactions (bank_account_id, type, charge_transaction_id, paid_from_account_id, amount_cents, transaction_date, description)
        SELECT ?, 'payment', ?, ?, ?, ?, ?
        WHERE (
          SELECT COALESCE(SUM(CASE WHEN type = 'charge' THEN amount_cents ELSE -amount_cents END), 0)
          FROM credit_transactions WHERE bank_account_id = ?
        ) >= ?
        AND (? IS NULL OR EXISTS (
          SELECT 1 FROM credit_transactions charge
          WHERE charge.id = ? AND charge.bank_account_id = ? AND charge.type = 'charge'
            AND charge.amount_cents - COALESCE((SELECT SUM(amount_cents) FROM credit_transactions p WHERE p.type = 'payment' AND p.charge_transaction_id = charge.id), 0) >= ?
        ))
        AND (
          SELECT a.opening_balance_cents + COALESCE(SUM(
            CASE
              WHEN t.type = 'deposit' AND t.to_account_id = a.id THEN t.amount_cents
              WHEN t.type IN ('withdrawal', 'purchase') AND t.from_account_id = a.id THEN -t.amount_cents
              WHEN t.type = 'transfer' AND t.to_account_id = a.id THEN t.amount_cents
              WHEN t.type = 'transfer' AND t.from_account_id = a.id THEN -t.amount_cents
              ELSE 0
            END
          ), 0)
          FROM bank_accounts a LEFT JOIN bank_transactions t ON t.from_account_id = a.id OR t.to_account_id = a.id
          WHERE a.id = ? GROUP BY a.id
        ) >= ?`)
        .bind(bankAccountId, chargeTransactionId, debitAccountId, amountCents, transactionDate, description, bankAccountId, amountCents, chargeTransactionId, chargeTransactionId, bankAccountId, amountCents, debitAccountId, amountCents);
      const withdrawal = db.prepare(`
        INSERT INTO bank_transactions (type, from_account_id, amount_cents, quantity, transaction_date, description)
        SELECT 'withdrawal', ?, ?, 1, ?, ?
        WHERE (
          SELECT a.opening_balance_cents + COALESCE(SUM(
            CASE
              WHEN t.type = 'deposit' AND t.to_account_id = a.id THEN t.amount_cents
              WHEN t.type IN ('withdrawal', 'purchase') AND t.from_account_id = a.id THEN -t.amount_cents
              WHEN t.type = 'transfer' AND t.to_account_id = a.id THEN t.amount_cents
              WHEN t.type = 'transfer' AND t.from_account_id = a.id THEN -t.amount_cents
              ELSE 0
            END
          ), 0)
          FROM bank_accounts a LEFT JOIN bank_transactions t ON t.from_account_id = a.id OR t.to_account_id = a.id
          WHERE a.id = ? GROUP BY a.id
        ) >= ?`).bind(debitAccountId, amountCents, transactionDate, `Credit payment: ${description || "payment"}`, debitAccountId, amountCents);
      const [paymentResult, withdrawalResult] = await db.batch([payment, withdrawal]);
      if (!paymentResult.success || !withdrawalResult.success) throw new Error("Credit payment failed.");
      if (paymentResult.meta.changes === 0 || withdrawalResult.meta.changes === 0) {
        return error("Payment exceeds the outstanding balance or available account funds.", 409);
      }
      return json({ id: paymentResult.meta.last_row_id }, 201);
    }
  }

  if (parts[0] === "pay-periods" && parts.length === 1) {
    if (method === "GET") {
      return json(await rows(db, `
        SELECT p.id, p.year, p.month, p.half, p.earnings_cents AS earningsCents,
          COALESCE(SUM(e.amount_cents), 0) AS deductionsCents,
          p.earnings_cents - COALESCE(SUM(e.amount_cents), 0) AS remainingCents,
          COUNT(e.id) AS expenseCount
        FROM pay_periods p LEFT JOIN expenses e ON e.pay_period_id = p.id
        GROUP BY p.id ORDER BY p.year DESC, p.month DESC, p.half DESC`));
    }
    if (method === "POST") {
      const input = await body(context);
      if (!input) return error("A JSON request body is required.", 400);
      const year = input.year;
      const month = input.month;
      const half = input.half;
      const earningsCents = cents(input.earningsCents, true);
      if (!Number.isInteger(year) || (year as number) < 2000 || (year as number) > 9999 || !Number.isInteger(month) || (month as number) < 1 || (month as number) > 12 || (half !== 1 && half !== 2) || earningsCents === null) {
        return error("Enter a valid year, month, half (1 or 2), and earnings.", 400);
      }
      const result = await db.prepare(`
        INSERT INTO pay_periods (year, month, half, earnings_cents) VALUES (?, ?, ?, ?)
        ON CONFLICT (year, month, half) DO NOTHING`).bind(year, month, half, earningsCents).run();
      if (!result.success) throw new Error("Pay period creation failed.");
      if (result.meta.changes === 0) return error("That pay period already exists.", 409);
      return json({ id: result.meta.last_row_id, year, month, half, earningsCents }, 201);
    }
  }

  if (parts[0] === "pay-periods" && parts.length === 2) {
    const id = positiveId(parts[1]);
    if (!id) return error("Invalid pay-period ID.", 400);
    if (method === "GET") {
      const period = await db.prepare(`
        SELECT id, year, month, half, earnings_cents AS earningsCents
        FROM pay_periods WHERE id = ?`).bind(id).first<Row>();
      if (!period) return error("Pay period not found.", 404);
      const expenses = await rows(db, `SELECT id, pay_period_id AS payPeriodId, name,
        amount_cents AS amountCents, due_date AS dueDate, is_paid AS isPaid
        FROM expenses WHERE pay_period_id = ? ORDER BY due_date, id`, id);
      return json({ ...period, expenses: expenses.map(expense => ({ ...expense, isPaid: expense.isPaid === 1 })) });
    }
    if (method === "PATCH") {
      const input = await body(context);
      const earningsCents = input ? cents(input.earningsCents, true) : null;
      if (earningsCents === null) return error("Enter valid earnings as integer cents.", 400);
      const result = await db.prepare("UPDATE pay_periods SET earnings_cents = ? WHERE id = ?").bind(earningsCents, id).run();
      if (!result.success) throw new Error("Pay period update failed.");
      if (result.meta.changes === 0) return error("Pay period not found.", 404);
      return json({ id, earningsCents });
    }
  }

  if (parts[0] === "pay-periods" && parts.length === 3 && parts[2] === "copy-previous" && method === "POST") {
    const id = positiveId(parts[1]);
    if (!id) return error("Invalid pay-period ID.", 400);
    const current = await db.prepare("SELECT year, month, half FROM pay_periods WHERE id = ?").bind(id).first<{ year: number; month: number; half: number }>();
    if (!current) return error("Pay period not found.", 404);
    const hasExpenses = await db.prepare("SELECT 1 AS found FROM expenses WHERE pay_period_id = ? LIMIT 1").bind(id).first();
    if (hasExpenses) return error("Expenses can only be copied into an empty pay period.", 409);
    const previousYear = current.half === 2 ? current.year : current.month === 1 ? current.year - 1 : current.year;
    const previousMonth = current.half === 2 ? current.month : current.month === 1 ? 12 : current.month - 1;
    const previousHalf = current.half === 2 ? 1 : 2;
    const previous = await db.prepare(`
      SELECT id, year, month, half FROM pay_periods WHERE year = ? AND month = ? AND half = ?`)
      .bind(previousYear, previousMonth, previousHalf).first<{ id: number; year: number; month: number; half: number }>();
    if (!previous) return error("The preceding pay period has no expenses to copy.", 404);
    const previousExpenses = await rows(db, "SELECT name, amount_cents, due_date FROM expenses WHERE pay_period_id = ? ORDER BY id", previous.id);
    if (previousExpenses.length === 0) return error("The preceding pay period has no expenses to copy.", 404);
    const startDay = current.half === 1 ? 1 : 16;
    const endDay = current.half === 1 ? 15 : new Date(Date.UTC(current.year, current.month, 0)).getUTCDate();
    const start = Date.UTC(current.year, current.month - 1, startDay);
    const end = Date.UTC(current.year, current.month - 1, endDay);
    const previousStartDay = previous.half === 1 ? 1 : 16;
    const statements = previousExpenses.map(expense => {
      const originalDueDate = new Date(`${String(expense.due_date)}T00:00:00.000Z`).valueOf();
      const offset = (originalDueDate - Date.UTC(previous.year, previous.month - 1, previousStartDay)) / 86_400_000;
      const copiedDueDate = new Date(Math.min(end, Math.max(start, start + offset * 86_400_000))).toISOString().slice(0, 10);
      return db.prepare("INSERT INTO expenses (pay_period_id, name, amount_cents, due_date, is_paid) VALUES (?, ?, ?, ?, 0)")
        .bind(id, expense.name, expense.amount_cents, copiedDueDate);
    });
    const results = await db.batch(statements);
    if (results.some(result => !result.success)) throw new Error("Expense copy failed.");
    return json({ copiedCount: results.length }, 201);
  }

  if (parts[0] === "pay-periods" && parts.length === 3 && parts[2] === "expenses" && method === "POST") {
    const payPeriodId = positiveId(parts[1]);
    const input = await body(context);
    if (!payPeriodId || !input) return error("A valid pay period and JSON body are required.", 400);
    const name = text(input.name, 100, true);
    const amountCents = cents(input.amountCents);
    const dueDate = date(input.dueDate);
    if (name === null || amountCents === null || !dueDate) return error("Enter a valid expense name, amount, and due date.", 400);
    const period = await db.prepare("SELECT year, month, half FROM pay_periods WHERE id = ?").bind(payPeriodId).first<{ year: number; month: number; half: number }>();
    if (!period) return error("Pay period not found.", 404);
    const startDay = period.half === 1 ? 1 : 16;
    const endDay = period.half === 1 ? 15 : new Date(Date.UTC(period.year, period.month, 0)).getUTCDate();
    const startDate = `${period.year}-${String(period.month).padStart(2, "0")}-${String(startDay).padStart(2, "0")}`;
    const endDate = `${period.year}-${String(period.month).padStart(2, "0")}-${String(endDay).padStart(2, "0")}`;
    if (dueDate < startDate || dueDate > endDate) return error("Expense due date must be within the pay period.", 400);
    const result = await db.prepare("INSERT INTO expenses (pay_period_id, name, amount_cents, due_date) VALUES (?, ?, ?, ?)")
      .bind(payPeriodId, name, amountCents, dueDate).run();
    if (!result.success) throw new Error("Expense creation failed.");
    return json({ id: result.meta.last_row_id, payPeriodId, name, amountCents, dueDate, isPaid: false }, 201);
  }

  if (parts[0] === "expenses" && parts.length === 2) {
    const id = positiveId(parts[1]);
    if (!id) return error("Invalid expense ID.", 400);
    if (method === "DELETE") {
      const result = await db.prepare("DELETE FROM expenses WHERE id = ?").bind(id).run();
      if (!result.success) throw new Error("Expense deletion failed.");
      if (result.meta.changes === 0) return error("Expense not found.", 404);
      return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }
    if (method === "PATCH") {
      const input = await body(context);
      if (!input) return error("A JSON request body is required.", 400);
      const current = await db.prepare(`
        SELECT e.pay_period_id, e.name, e.amount_cents, e.due_date, e.is_paid, p.year, p.month, p.half
        FROM expenses e JOIN pay_periods p ON p.id = e.pay_period_id WHERE e.id = ?`)
        .bind(id).first<{ pay_period_id: number; name: string; amount_cents: number; due_date: string; is_paid: number; year: number; month: number; half: number }>();
      if (!current) return error("Expense not found.", 404);
      const name = input.name === undefined ? current.name : text(input.name, 100, true);
      const amountCents = input.amountCents === undefined ? current.amount_cents : cents(input.amountCents);
      const dueDate = input.dueDate === undefined ? current.due_date : date(input.dueDate);
      const isPaid = input.isPaid === undefined ? current.is_paid === 1 : input.isPaid;
      if (name === null || amountCents === null || !dueDate || typeof isPaid !== "boolean") return error("Enter valid expense details.", 400);
      const startDay = current.half === 1 ? 1 : 16;
      const endDay = current.half === 1 ? 15 : new Date(Date.UTC(current.year, current.month, 0)).getUTCDate();
      const startDate = `${current.year}-${String(current.month).padStart(2, "0")}-${String(startDay).padStart(2, "0")}`;
      const endDate = `${current.year}-${String(current.month).padStart(2, "0")}-${String(endDay).padStart(2, "0")}`;
      if (dueDate < startDate || dueDate > endDate) return error("Expense due date must be within the pay period.", 400);
      const linked = await db.prepare("SELECT id, from_account_id FROM bank_transactions WHERE expense_id = ?").bind(id).first<{ id: number; from_account_id: number | null }>();
      const paymentAccountId = isPaid && !linked ? positiveId(String(input.paymentAccountId ?? "")) : null;
      if (isPaid && !linked && !paymentAccountId && current.is_paid === 0) return error("Select a payment account when marking an expense paid.", 400);
      if (paymentAccountId !== null && !await accountExists(db, paymentAccountId)) return error("Payment account not found.", 404);

      if (!isPaid) {
        const [updateResult] = await db.batch([
          db.prepare("UPDATE expenses SET name = ?, amount_cents = ?, due_date = ?, is_paid = 0 WHERE id = ?")
            .bind(name, amountCents, dueDate, id),
          db.prepare("DELETE FROM bank_transactions WHERE expense_id = ?").bind(id),
        ]);
        if (!updateResult.success) throw new Error("Expense update failed.");
        return json({ id, payPeriodId: current.pay_period_id, name, amountCents, dueDate, isPaid: false });
      }

      if (linked) {
        if (linked.from_account_id === null || (input.paymentAccountId !== undefined && positiveId(String(input.paymentAccountId)) !== linked.from_account_id)) {
          return error("A paid expense cannot be reassigned to another payment account.", 409);
        }
        const [transactionResult, expenseResult] = await db.batch([
          db.prepare(`
            UPDATE bank_transactions SET amount_cents = ?, description = ?
            WHERE id = ? AND EXISTS (
              SELECT 1 FROM bank_accounts a LEFT JOIN bank_transactions t
                ON (t.from_account_id = a.id OR t.to_account_id = a.id) AND t.id <> ?
              WHERE a.id = ? GROUP BY a.id
              HAVING a.opening_balance_cents + COALESCE(SUM(
                CASE
                  WHEN t.type = 'deposit' AND t.to_account_id = a.id THEN t.amount_cents
                  WHEN t.type IN ('withdrawal', 'purchase') AND t.from_account_id = a.id THEN -t.amount_cents
                  WHEN t.type = 'transfer' AND t.to_account_id = a.id THEN t.amount_cents
                  WHEN t.type = 'transfer' AND t.from_account_id = a.id THEN -t.amount_cents
                  ELSE 0
                END
              ), 0) >= ?
            )`).bind(amountCents, `Expense: ${name}`, linked.id, linked.id, linked.from_account_id, amountCents),
          db.prepare(`
            UPDATE expenses SET name = ?, amount_cents = ?, due_date = ?
            WHERE id = ? AND EXISTS (
              SELECT 1 FROM bank_transactions WHERE id = ? AND amount_cents = ? AND description = ?
            )`).bind(name, amountCents, dueDate, id, linked.id, amountCents, `Expense: ${name}`),
        ]);
        if (!transactionResult.success || !expenseResult.success) throw new Error("Paid expense update failed.");
        if (transactionResult.meta.changes === 0 || expenseResult.meta.changes === 0) {
          return error("The paid expense could not be updated because the account may not have enough funds.", 409);
        }
        return json({ id, payPeriodId: current.pay_period_id, name, amountCents, dueDate, isPaid: true });
      }

      if (current.is_paid === 1 && !paymentAccountId) {
        const result = await db.prepare("UPDATE expenses SET name = ?, amount_cents = ?, due_date = ? WHERE id = ?")
          .bind(name, amountCents, dueDate, id).run();
        if (!result.success) throw new Error("Expense update failed.");
        return json({ id, payPeriodId: current.pay_period_id, name, amountCents, dueDate, isPaid: true });
      }
      const accountId = paymentAccountId;
      const transaction = accountId === null ? null : db.prepare(`
        INSERT INTO bank_transactions (type, from_account_id, expense_id, amount_cents, quantity, transaction_date, description)
        SELECT 'withdrawal', ?, ?, ?, 1, ?, ?
        WHERE NOT EXISTS (SELECT 1 FROM bank_transactions WHERE expense_id = ?)
          AND EXISTS (
            SELECT 1 FROM bank_accounts a LEFT JOIN bank_transactions t
              ON t.from_account_id = a.id OR t.to_account_id = a.id
            WHERE a.id = ? GROUP BY a.id
            HAVING a.opening_balance_cents + COALESCE(SUM(
              CASE
                WHEN t.type = 'deposit' AND t.to_account_id = a.id THEN t.amount_cents
                WHEN t.type IN ('withdrawal', 'purchase') AND t.from_account_id = a.id THEN -t.amount_cents
                WHEN t.type = 'transfer' AND t.to_account_id = a.id THEN t.amount_cents
                WHEN t.type = 'transfer' AND t.from_account_id = a.id THEN -t.amount_cents
                ELSE 0
              END
            ), 0) >= ?
          )`).bind(accountId, id, amountCents, dueDate, `Expense: ${name}`, id, accountId, amountCents);
      const update = db.prepare(`
        UPDATE expenses SET name = ?, amount_cents = ?, due_date = ?, is_paid = 1
        WHERE id = ? AND (
          is_paid = 1 OR EXISTS (
            SELECT 1 FROM bank_accounts a LEFT JOIN bank_transactions t
              ON t.from_account_id = a.id OR t.to_account_id = a.id
            WHERE a.id = ? GROUP BY a.id
            HAVING a.opening_balance_cents + COALESCE(SUM(
              CASE
                WHEN t.type = 'deposit' AND t.to_account_id = a.id THEN t.amount_cents
                WHEN t.type IN ('withdrawal', 'purchase') AND t.from_account_id = a.id THEN -t.amount_cents
                WHEN t.type = 'transfer' AND t.to_account_id = a.id THEN t.amount_cents
                WHEN t.type = 'transfer' AND t.from_account_id = a.id THEN -t.amount_cents
                ELSE 0
              END
            ), 0) >= ?
          )
        )`).bind(name, amountCents, dueDate, id, accountId, amountCents);
      const statements = transaction ? [update, transaction] : [update];
      const results = await db.batch(statements);
      if (results.some(result => !result.success)) throw new Error("Expense payment failed.");
      const refreshed = await db.prepare("SELECT is_paid FROM expenses WHERE id = ?").bind(id).first<{ is_paid: number }>();
      if (!refreshed || refreshed.is_paid !== 1) return error("The payment could not be recorded because the account may not have enough funds.", 409);
      return json({ id, payPeriodId: current.pay_period_id, name, amountCents, dueDate, isPaid: true });
    }
  }

  return error("API route not found.", 404);
}

export const onRequest: PagesFunction<Env> = async (context) => {
  try {
    return await run(context);
  } catch (exception) {
    console.error("Zenance API request failed.", exception);
    return error("The request could not be completed.", 500);
  }
};
