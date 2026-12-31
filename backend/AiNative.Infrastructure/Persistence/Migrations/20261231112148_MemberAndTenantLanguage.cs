using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AiNative.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261231112148_MemberAndTenantLanguage : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>(
            name: "language",
            table: "users",
            type: "character varying(20)",
            maxLength: 20,
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "language",
            table: "tenants",
            type: "character varying(20)",
            maxLength: 20,
            nullable: false,
            defaultValue: "zh-CN");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(
            name: "language",
            table: "users");

        migrationBuilder.DropColumn(
            name: "language",
            table: "tenants");
    }
}
