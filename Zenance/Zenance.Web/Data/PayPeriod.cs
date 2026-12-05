using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Zenance.Web.Data;

public enum PayPeriodHalf
{
    First = 1,
    Second = 2
}

public sealed class PayPeriod
{
    public int Id { get; set; }

    [Range(2000, 9999)]
    public int Year { get; set; }

    [Range(1, 12)]
    public int Month { get; set; }

    public PayPeriodHalf Half { get; set; }

    [Range(typeof(decimal), "0", "999999999999.99")]
    public decimal Earnings { get; set; }

    public ICollection<Expense> Expenses { get; set; } = new List<Expense>();

    [NotMapped]
    public string Name => $"{new DateTime(Year, Month, 1):MMMM} {(Half == PayPeriodHalf.First ? "First" : "Second")} Half";

    [NotMapped]
    public decimal Deductions => Expenses.Sum(expense => expense.Amount);

    [NotMapped]
    public decimal Remaining => Earnings - Deductions;

    [NotMapped]
    public DateOnly StartDate => new(Year, Month, Half == PayPeriodHalf.First ? 1 : 16);

    [NotMapped]
    public DateOnly EndDate => new(Year, Month, Half == PayPeriodHalf.First ? 15 : DateTime.DaysInMonth(Year, Month));
}
