PRAGMA foreign_keys = ON;

CREATE TABLE bank_accounts (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
	opening_balance_cents INTEGER NOT NULL DEFAULT 0 CHECK (opening_balance_cents BETWEEN 0 AND 99999999999999),
	credit_limit_cents INTEGER CHECK (credit_limit_cents IS NULL OR credit_limit_cents BETWEEN 1 AND 99999999999999),
	created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE pay_periods (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	year INTEGER NOT NULL CHECK (year BETWEEN 2000 AND 9999),
	month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
	half INTEGER NOT NULL CHECK (half IN (1, 2)),
	earnings_cents INTEGER NOT NULL DEFAULT 0 CHECK (earnings_cents BETWEEN 0 AND 99999999999999),
	UNIQUE (year, month, half)
);

CREATE TABLE expenses (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	pay_period_id INTEGER NOT NULL REFERENCES pay_periods(id) ON DELETE CASCADE,
	name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
	amount_cents INTEGER NOT NULL CHECK (amount_cents BETWEEN 1 AND 99999999999999),
	due_date TEXT NOT NULL,
	is_paid INTEGER NOT NULL DEFAULT 0 CHECK (is_paid IN (0, 1))
);

CREATE TABLE bank_transactions (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	type TEXT NOT NULL CHECK (type IN ('deposit', 'withdrawal', 'transfer', 'purchase')),
	from_account_id INTEGER REFERENCES bank_accounts(id) ON DELETE RESTRICT,
	to_account_id INTEGER REFERENCES bank_accounts(id) ON DELETE RESTRICT,
	expense_id INTEGER UNIQUE REFERENCES expenses(id) ON DELETE SET NULL,
	amount_cents INTEGER NOT NULL CHECK (amount_cents BETWEEN 1 AND 99999999999999),
	quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 100000),
	transaction_date TEXT NOT NULL,
	description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 200),
	CHECK (
		(type = 'deposit' AND from_account_id IS NULL AND to_account_id IS NOT NULL) OR
		(type IN ('withdrawal', 'purchase') AND from_account_id IS NOT NULL AND to_account_id IS NULL) OR
		(type = 'transfer' AND from_account_id IS NOT NULL AND to_account_id IS NOT NULL AND from_account_id <> to_account_id)
	)
);

CREATE TABLE credit_transactions (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	bank_account_id INTEGER NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
	type TEXT NOT NULL CHECK (type IN ('charge', 'payment')),
	charge_transaction_id INTEGER REFERENCES credit_transactions(id) ON DELETE SET NULL,
	paid_from_account_id INTEGER REFERENCES bank_accounts(id) ON DELETE RESTRICT,
	amount_cents INTEGER NOT NULL CHECK (amount_cents BETWEEN 1 AND 99999999999999),
	transaction_date TEXT NOT NULL,
	description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 200),
	CHECK (
		(type = 'charge' AND charge_transaction_id IS NULL AND paid_from_account_id IS NULL) OR
		(type = 'payment' AND paid_from_account_id IS NOT NULL)
	)
);

CREATE INDEX ix_bank_transactions_from_date ON bank_transactions(from_account_id, transaction_date DESC, id DESC);
CREATE INDEX ix_bank_transactions_to_date ON bank_transactions(to_account_id, transaction_date DESC, id DESC);
CREATE INDEX ix_credit_transactions_account_date ON credit_transactions(bank_account_id, transaction_date DESC, id DESC);
CREATE INDEX ix_credit_transactions_charge ON credit_transactions(charge_transaction_id);
CREATE INDEX ix_expenses_period_due_date ON expenses(pay_period_id, due_date, id);
