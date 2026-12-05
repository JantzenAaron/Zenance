using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Zenance.Web.Data.Migrations;

[DbContext(typeof(ZenanceIdentityDbContext))]
[Migration("20261205202000_AddCreditFacilities")]
public partial class AddCreditFacilities : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<decimal>(
            name: "CreditLimit",
            table: "BankAccounts",
            type: "TEXT",
            precision: 14,
            scale: 2,
            nullable: true);

        migrationBuilder.CreateTable(
            name: "CreditTransactions",
            columns: table => new
            {
                Id = table.Column<int>(type: "INTEGER", nullable: false)
                    .Annotation("Sqlite:Autoincrement", true),
                BankAccountId = table.Column<int>(type: "INTEGER", nullable: false),
                Type = table.Column<int>(type: "INTEGER", nullable: false),
                PaidFromAccountId = table.Column<int>(type: "INTEGER", nullable: true),
                Amount = table.Column<decimal>(type: "TEXT", precision: 14, scale: 2, nullable: false),
                TransactionDate = table.Column<DateOnly>(type: "TEXT", nullable: false),
                Description = table.Column<string>(type: "TEXT", maxLength: 200, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_CreditTransactions", x => x.Id);
                table.ForeignKey(
                    name: "FK_CreditTransactions_BankAccounts_BankAccountId",
                    column: x => x.BankAccountId,
                    principalTable: "BankAccounts",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
                table.ForeignKey(
                    name: "FK_CreditTransactions_BankAccounts_PaidFromAccountId",
                    column: x => x.PaidFromAccountId,
                    principalTable: "BankAccounts",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateIndex(
            name: "IX_CreditTransactions_BankAccountId",
            table: "CreditTransactions",
            column: "BankAccountId");

        migrationBuilder.CreateIndex(
            name: "IX_CreditTransactions_PaidFromAccountId",
            table: "CreditTransactions",
            column: "PaidFromAccountId");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(name: "CreditTransactions");
        migrationBuilder.DropColumn(name: "CreditLimit", table: "BankAccounts");
    }

    protected override void BuildTargetModel(ModelBuilder modelBuilder)
    {
        ZenanceIdentityDbContextModelSnapshot.BuildCurrentModel(modelBuilder);
    }
}
