using System.ComponentModel.DataAnnotations;

namespace Zenance.Web.Data;

public enum CreditTransactionType
{
    Charge,
    Payment
}

public sealed class CreditTransaction
{
    public int Id { get; set; }

    public int BankAccountId { get; set; }

    public BankAccount BankAccount { get; set; } = null!;

    public CreditTransactionType Type { get; set; }

    public int? ChargeTransactionId { get; set; }

    public CreditTransaction? ChargeTransaction { get; set; }

    public int? PaidFromAccountId { get; set; }

    public BankAccount? PaidFromAccount { get; set; }

    [Range(typeof(decimal), "0.01", "999999999999.99")]
    public decimal Amount { get; set; }

    public DateOnly TransactionDate { get; set; }

    [StringLength(200)]
    public string Description { get; set; } = string.Empty;
}
