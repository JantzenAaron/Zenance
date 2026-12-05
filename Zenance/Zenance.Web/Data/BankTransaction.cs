using System.ComponentModel.DataAnnotations;

namespace Zenance.Web.Data;

public enum BankTransactionType
{
    Deposit,
    Withdrawal,
    Transfer,
    Purchase
}

public sealed class BankTransaction
{
    public int Id { get; set; }

    public BankTransactionType Type { get; set; }

    public int? FromAccountId { get; set; }

    public BankAccount? FromAccount { get; set; }

    public int? ToAccountId { get; set; }

    public BankAccount? ToAccount { get; set; }

    public int? ExpenseId { get; set; }

    public Expense? Expense { get; set; }

    [Range(typeof(decimal), "0.01", "999999999999.99")]
    public decimal Amount { get; set; }

    [Range(1, 100000)]
    public int Quantity { get; set; } = 1;

    public DateOnly TransactionDate { get; set; }

    [StringLength(200)]
    public string Description { get; set; } = string.Empty;
}
