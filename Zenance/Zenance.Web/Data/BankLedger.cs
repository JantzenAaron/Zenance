namespace Zenance.Web.Data;

public static class BankLedger
{
    public static decimal Balance(BankAccount account, IEnumerable<BankTransaction> transactions)
    {
        return account.OpeningBalance + transactions.Sum(transaction => ChangeFor(account.Id, transaction));
    }

    public static decimal ChangeFor(int accountId, BankTransaction transaction)
    {
        return transaction.Type switch
        {
            BankTransactionType.Deposit when transaction.ToAccountId == accountId => transaction.Amount,
            BankTransactionType.Withdrawal when transaction.FromAccountId == accountId => -transaction.Amount,
            BankTransactionType.Purchase when transaction.FromAccountId == accountId => -transaction.Amount,
            BankTransactionType.Transfer when transaction.ToAccountId == accountId => transaction.Amount,
            BankTransactionType.Transfer when transaction.FromAccountId == accountId => -transaction.Amount,
            _ => 0m
        };
    }

    public static string DescriptionFor(int accountId, BankTransaction transaction)
    {
        return transaction.Type switch
        {
            BankTransactionType.Deposit => "Deposit",
            BankTransactionType.Withdrawal => transaction.Expense is null ? "Withdrawal" : $"Expense: {transaction.Expense.Name}",
            BankTransactionType.Purchase => $"Purchase: {transaction.Description}",
            BankTransactionType.Transfer when transaction.FromAccountId == accountId => $"Transfer to {transaction.ToAccount?.Name ?? "account"}",
            BankTransactionType.Transfer => $"Transfer from {transaction.FromAccount?.Name ?? "account"}",
            _ => transaction.Description
        };
    }
}
