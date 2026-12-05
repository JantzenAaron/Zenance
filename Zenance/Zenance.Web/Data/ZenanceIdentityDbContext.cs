using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace Zenance.Web.Data;

public sealed class ZenanceIdentityDbContext(DbContextOptions<ZenanceIdentityDbContext> options)
    : IdentityDbContext<IdentityUser>(options)
{
    public DbSet<PayPeriod> PayPeriods => Set<PayPeriod>();

    public DbSet<Expense> Expenses => Set<Expense>();

    public DbSet<BankAccount> BankAccounts => Set<BankAccount>();

    public DbSet<BankTransaction> BankTransactions => Set<BankTransaction>();

    public DbSet<CreditTransaction> CreditTransactions => Set<CreditTransaction>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<PayPeriod>()
            .HasIndex(period => new { period.Year, period.Month, period.Half })
            .IsUnique();

        modelBuilder.Entity<PayPeriod>()
            .HasMany(period => period.Expenses)
            .WithOne(expense => expense.PayPeriod)
            .HasForeignKey(expense => expense.PayPeriodId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<PayPeriod>().Property(period => period.Earnings).HasPrecision(14, 2);
        modelBuilder.Entity<Expense>().Property(expense => expense.Amount).HasPrecision(14, 2);
        modelBuilder.Entity<BankAccount>().Property(account => account.OpeningBalance).HasPrecision(14, 2);
        modelBuilder.Entity<BankAccount>().Property(account => account.CreditLimit).HasPrecision(14, 2);
        modelBuilder.Entity<BankTransaction>().Property(transaction => transaction.Amount).HasPrecision(14, 2);
        modelBuilder.Entity<BankTransaction>().Property(transaction => transaction.Quantity).HasDefaultValue(1);
        modelBuilder.Entity<BankTransaction>().HasIndex(transaction => transaction.ExpenseId).IsUnique();
        modelBuilder.Entity<BankTransaction>()
            .HasOne(transaction => transaction.FromAccount)
            .WithMany()
            .HasForeignKey(transaction => transaction.FromAccountId)
            .OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<BankTransaction>()
            .HasOne(transaction => transaction.ToAccount)
            .WithMany()
            .HasForeignKey(transaction => transaction.ToAccountId)
            .OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<BankTransaction>()
            .HasOne(transaction => transaction.Expense)
            .WithMany()
            .HasForeignKey(transaction => transaction.ExpenseId)
            .OnDelete(DeleteBehavior.SetNull);
        modelBuilder.Entity<CreditTransaction>().Property(transaction => transaction.Amount).HasPrecision(14, 2);
        modelBuilder.Entity<CreditTransaction>()
            .HasOne(transaction => transaction.BankAccount)
            .WithMany()
            .HasForeignKey(transaction => transaction.BankAccountId)
            .OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<CreditTransaction>()
            .HasOne(transaction => transaction.PaidFromAccount)
            .WithMany()
            .HasForeignKey(transaction => transaction.PaidFromAccountId)
            .OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<CreditTransaction>()
            .HasOne(transaction => transaction.ChargeTransaction)
            .WithMany()
            .HasForeignKey(transaction => transaction.ChargeTransactionId)
            .OnDelete(DeleteBehavior.SetNull);
    }
}
