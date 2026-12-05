using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Zenance.Web.Data;

#nullable disable

namespace Zenance.Web.Data.Migrations;

[DbContext(typeof(ZenanceIdentityDbContext))]
[Migration("20261205184500_AddPayPeriodsAndExpenses")]
public sealed class AddPayPeriodsAndExpenses : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "PayPeriods",
            columns: table => new
            {
                Id = table.Column<int>(type: "INTEGER", nullable: false)
                    .Annotation("Sqlite:Autoincrement", true),
                Year = table.Column<int>(type: "INTEGER", nullable: false),
                Month = table.Column<int>(type: "INTEGER", nullable: false),
                Half = table.Column<int>(type: "INTEGER", nullable: false),
                Earnings = table.Column<decimal>(type: "TEXT", precision: 14, scale: 2, nullable: false)
            },
            constraints: table => table.PrimaryKey("PK_PayPeriods", period => period.Id));

        migrationBuilder.CreateTable(
            name: "Expenses",
            columns: table => new
            {
                Id = table.Column<int>(type: "INTEGER", nullable: false)
                    .Annotation("Sqlite:Autoincrement", true),
                PayPeriodId = table.Column<int>(type: "INTEGER", nullable: false),
                Name = table.Column<string>(type: "TEXT", maxLength: 100, nullable: false),
                Amount = table.Column<decimal>(type: "TEXT", precision: 14, scale: 2, nullable: false),
                DueDate = table.Column<DateOnly>(type: "TEXT", nullable: false),
                IsPaid = table.Column<bool>(type: "INTEGER", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Expenses", expense => expense.Id);
                table.ForeignKey(
                    name: "FK_Expenses_PayPeriods_PayPeriodId",
                    column: expense => expense.PayPeriodId,
                    principalTable: "PayPeriods",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex(
            name: "IX_Expenses_PayPeriodId",
            table: "Expenses",
            column: "PayPeriodId");

        migrationBuilder.CreateIndex(
            name: "IX_PayPeriods_Year_Month_Half",
            table: "PayPeriods",
            columns: new[] { "Year", "Month", "Half" },
            unique: true);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(name: "Expenses");
        migrationBuilder.DropTable(name: "PayPeriods");
    }

    protected override void BuildTargetModel(ModelBuilder modelBuilder)
    {
        IdentityModelConfiguration.Configure(modelBuilder);
        FinanceModelConfiguration.Configure(modelBuilder);
    }
}
