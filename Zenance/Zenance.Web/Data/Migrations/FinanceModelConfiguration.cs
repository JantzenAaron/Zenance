using Microsoft.EntityFrameworkCore;

namespace Zenance.Web.Data.Migrations;

internal static class FinanceModelConfiguration
{
    public static void Configure(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<PayPeriod>(entity =>
        {
            entity.ToTable("PayPeriods");
            entity.HasKey(period => period.Id);
            entity.Property(period => period.Id).ValueGeneratedOnAdd();
            entity.Property(period => period.Earnings).HasPrecision(14, 2);
            entity.HasIndex(period => new { period.Year, period.Month, period.Half })
                .IsUnique();
        });

        modelBuilder.Entity<Expense>(entity =>
        {
            entity.ToTable("Expenses");
            entity.HasKey(expense => expense.Id);
            entity.Property(expense => expense.Id).ValueGeneratedOnAdd();
            entity.Property(expense => expense.IsPaid).IsRequired();
            entity.Property(expense => expense.Name).IsRequired().HasMaxLength(100);
            entity.Property(expense => expense.Amount).HasPrecision(14, 2);
            entity.Property(expense => expense.DueDate).IsRequired();
            entity.HasIndex(expense => expense.PayPeriodId);
            entity.HasOne(expense => expense.PayPeriod)
                .WithMany(period => period.Expenses)
                .HasForeignKey(expense => expense.PayPeriodId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }
}
