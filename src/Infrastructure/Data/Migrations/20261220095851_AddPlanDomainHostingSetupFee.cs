using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RestRunPlatform.Infrastructure.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddPlanDomainHostingSetupFee : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "DomainHostingSetupFee",
                table: "SubscriptionPlans",
                type: "decimal(18,2)",
                precision: 18,
                scale: 2,
                nullable: false,
                defaultValue: 1500m);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "DomainHostingSetupFee",
                table: "SubscriptionPlans");
        }
    }
}
