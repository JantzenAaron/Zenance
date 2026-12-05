using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Zenance.Web.Data.Migrations;

[DbContext(typeof(ZenanceIdentityDbContext))]
[Migration("20261205200500_AddPurchaseQuantity")]
public partial class AddPurchaseQuantity : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<int>(
            name: "Quantity",
            table: "BankTransactions",
            type: "INTEGER",
            nullable: false,
            defaultValue: 1);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(
            name: "Quantity",
            table: "BankTransactions");
    }

    protected override void BuildTargetModel(ModelBuilder modelBuilder)
    {
        ZenanceIdentityDbContextModelSnapshot.BuildCurrentModel(modelBuilder);
    }
}
