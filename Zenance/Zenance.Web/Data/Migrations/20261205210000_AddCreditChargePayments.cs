using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Zenance.Web.Data.Migrations
{
    public partial class AddCreditChargePayments : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "ChargeTransactionId",
                table: "CreditTransactions",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_CreditTransactions_ChargeTransactionId",
                table: "CreditTransactions",
                column: "ChargeTransactionId");

            migrationBuilder.AddForeignKey(
                name: "FK_CreditTransactions_CreditTransactions_ChargeTransactionId",
                table: "CreditTransactions",
                column: "ChargeTransactionId",
                principalTable: "CreditTransactions",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_CreditTransactions_CreditTransactions_ChargeTransactionId",
                table: "CreditTransactions");

            migrationBuilder.DropIndex(
                name: "IX_CreditTransactions_ChargeTransactionId",
                table: "CreditTransactions");

            migrationBuilder.DropColumn(
                name: "ChargeTransactionId",
                table: "CreditTransactions");
        }
    }
}
