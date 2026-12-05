namespace Zenance.Client.Models;

public sealed record AccountDto(int Id, string Name, long OpeningBalanceCents, long? CreditLimitCents, long BalanceCents);

public sealed record TransactionDto(
    int Id,
    string Type,
    int? FromAccountId,
    string? FromAccountName,
    int? ToAccountId,
    string? ToAccountName,
    int? ExpenseId,
    long AmountCents,
    int Quantity,
    string TransactionDate,
    string Description,
    string? ExpenseName);

public sealed record CreditTransactionDto(
    int Id,
    int BankAccountId,
    string BankAccountName,
    string Type,
    int? ChargeTransactionId,
    int? PaidFromAccountId,
    long AmountCents,
    string TransactionDate,
    string Description);

public sealed record PayPeriodDto(
    int Id,
    int Year,
    int Month,
    int Half,
    long EarningsCents,
    long DeductionsCents,
    long RemainingCents,
    int ExpenseCount);

public sealed record ExpenseDto(int Id, int PayPeriodId, string Name, long AmountCents, string DueDate, bool IsPaid);

public sealed record PayPeriodDetailDto(int Id, int Year, int Month, int Half, long EarningsCents, List<ExpenseDto> Expenses);
