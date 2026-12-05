using System.ComponentModel.DataAnnotations;

namespace Zenance.Web.Data;

public sealed class BankAccount
{
    public int Id { get; set; }

    [Required]
    [StringLength(100)]
    public string Name { get; set; } = string.Empty;

    [Range(typeof(decimal), "0", "999999999999.99")]
    public decimal OpeningBalance { get; set; }

    [Range(typeof(decimal), "0.01", "999999999999.99")]
    public decimal? CreditLimit { get; set; }
}
