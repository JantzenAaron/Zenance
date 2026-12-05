using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Zenance.Web.Data;

public enum ExpenseStatus
{
    Unpaid,
    Paid,
    Overdue
}

public sealed class Expense
{
    public int Id { get; set; }

    public int PayPeriodId { get; set; }

    public PayPeriod PayPeriod { get; set; } = null!;

    [Required]
    [StringLength(100)]
    public string Name { get; set; } = string.Empty;

    [Range(typeof(decimal), "0.01", "999999999999.99")]
    public decimal Amount { get; set; }

    public DateOnly DueDate { get; set; }

    public bool IsPaid { get; set; }

    [NotMapped]
    public ExpenseStatus Status => IsPaid
        ? ExpenseStatus.Paid
        : DueDate < DateOnly.FromDateTime(DateTime.Today)
            ? ExpenseStatus.Overdue
            : ExpenseStatus.Unpaid;
}
