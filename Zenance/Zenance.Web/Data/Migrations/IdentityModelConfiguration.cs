using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Zenance.Web.Data.Migrations;

internal static class IdentityModelConfiguration
{
    public static void Configure(ModelBuilder modelBuilder)
    {
        modelBuilder.HasAnnotation("ProductVersion", "10.0.0");

        modelBuilder.Entity<IdentityUser>(entity =>
        {
            entity.ToTable("AspNetUsers");
            entity.HasKey(user => user.Id);
            entity.HasIndex(user => user.NormalizedEmail).HasDatabaseName("EmailIndex");
            entity.HasIndex(user => user.NormalizedUserName).HasDatabaseName("UserNameIndex").IsUnique();
            entity.Property(user => user.Id);
            entity.Property(user => user.AccessFailedCount);
            entity.Property(user => user.ConcurrencyStamp).IsConcurrencyToken();
            entity.Property(user => user.Email).HasMaxLength(256);
            entity.Property(user => user.EmailConfirmed);
            entity.Property(user => user.LockoutEnabled);
            entity.Property(user => user.LockoutEnd);
            entity.Property(user => user.NormalizedEmail).HasMaxLength(256);
            entity.Property(user => user.NormalizedUserName).HasMaxLength(256);
            entity.Property(user => user.PasswordHash);
            entity.Property(user => user.PhoneNumber);
            entity.Property(user => user.PhoneNumberConfirmed);
            entity.Property(user => user.SecurityStamp);
            entity.Property(user => user.TwoFactorEnabled);
            entity.Property(user => user.UserName).HasMaxLength(256);
        });

        modelBuilder.Entity<IdentityRole>(entity =>
        {
            entity.ToTable("AspNetRoles");
            entity.HasKey(role => role.Id);
            entity.HasIndex(role => role.NormalizedName).HasDatabaseName("RoleNameIndex").IsUnique();
            entity.Property(role => role.Id);
            entity.Property(role => role.ConcurrencyStamp).IsConcurrencyToken();
            entity.Property(role => role.Name).HasMaxLength(256);
            entity.Property(role => role.NormalizedName).HasMaxLength(256);
        });

        modelBuilder.Entity<IdentityRoleClaim<string>>(entity =>
        {
            entity.ToTable("AspNetRoleClaims");
            entity.HasKey(claim => claim.Id);
            entity.Property(claim => claim.Id).ValueGeneratedOnAdd();
            entity.Property(claim => claim.RoleId).IsRequired();
            entity.Property(claim => claim.ClaimType);
            entity.Property(claim => claim.ClaimValue);
            entity.HasIndex(claim => claim.RoleId);
            entity.HasOne<IdentityRole>().WithMany().HasForeignKey(claim => claim.RoleId).IsRequired().OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<IdentityUserClaim<string>>(entity =>
        {
            entity.ToTable("AspNetUserClaims");
            entity.HasKey(claim => claim.Id);
            entity.Property(claim => claim.Id).ValueGeneratedOnAdd();
            entity.Property(claim => claim.UserId).IsRequired();
            entity.Property(claim => claim.ClaimType);
            entity.Property(claim => claim.ClaimValue);
            entity.HasIndex(claim => claim.UserId);
            entity.HasOne<IdentityUser>().WithMany().HasForeignKey(claim => claim.UserId).IsRequired().OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<IdentityUserLogin<string>>(entity =>
        {
            entity.ToTable("AspNetUserLogins");
            entity.HasKey(login => new { login.LoginProvider, login.ProviderKey });
            entity.Property(login => login.LoginProvider);
            entity.Property(login => login.ProviderKey);
            entity.Property(login => login.ProviderDisplayName);
            entity.Property(login => login.UserId).IsRequired();
            entity.HasIndex(login => login.UserId);
            entity.HasOne<IdentityUser>().WithMany().HasForeignKey(login => login.UserId).IsRequired().OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<IdentityUserRole<string>>(entity =>
        {
            entity.ToTable("AspNetUserRoles");
            entity.HasKey(role => new { role.UserId, role.RoleId });
            entity.Property(role => role.UserId).IsRequired();
            entity.Property(role => role.RoleId).IsRequired();
            entity.HasIndex(role => role.RoleId);
            entity.HasOne<IdentityUser>().WithMany().HasForeignKey(role => role.UserId).IsRequired().OnDelete(DeleteBehavior.Cascade);
            entity.HasOne<IdentityRole>().WithMany().HasForeignKey(role => role.RoleId).IsRequired().OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<IdentityUserToken<string>>(entity =>
        {
            entity.ToTable("AspNetUserTokens");
            entity.HasKey(token => new { token.UserId, token.LoginProvider, token.Name });
            entity.Property(token => token.UserId).IsRequired();
            entity.Property(token => token.LoginProvider);
            entity.Property(token => token.Name);
            entity.Property(token => token.Value);
            entity.HasOne<IdentityUser>().WithMany().HasForeignKey(token => token.UserId).IsRequired().OnDelete(DeleteBehavior.Cascade);
        });
    }
}
