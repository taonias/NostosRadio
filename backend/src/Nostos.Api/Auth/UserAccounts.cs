using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Nostos.Api.Data;
using Nostos.Api.Domain;
using Nostos.Api.Options;

namespace Nostos.Api.Auth;

public static class ClaimsPrincipalExtensions
{
    public static Guid? UserId(this ClaimsPrincipal principal) =>
        Guid.TryParse(principal.FindFirstValue("sub"), out var id) ? id : null;

    public static Guid RequiredUserId(this ClaimsPrincipal principal) =>
        principal.UserId() ?? throw new UnauthorizedAccessException();
}

/// <summary>Finds or creates the account behind an external or e-mail identity.</summary>
public sealed class UserAccounts(NostosDbContext db, IOptionsMonitor<AuthOptions> auth, TimeProvider clock)
{
    public enum Provider { Apple, Google, Email }

    public async Task<AppUser> SignInAsync(Provider provider, string? subject, string? email, string? name, string? avatarUrl, string language, CancellationToken ct)
    {
        email = string.IsNullOrWhiteSpace(email) ? null : email.Trim().ToLowerInvariant();
        var now = clock.GetUtcNow();

        AppUser? user = provider switch
        {
            Provider.Apple => await db.Users.FirstOrDefaultAsync(u => u.AppleSubject == subject, ct),
            Provider.Google => await db.Users.FirstOrDefaultAsync(u => u.GoogleSubject == subject, ct),
            _ => null,
        };
        if (user is null && email is not null)
            user = await db.Users.FirstOrDefaultAsync(u => u.Email == email, ct);

        if (user is null)
        {
            user = new AppUser
            {
                Email = email,
                DisplayName = DefaultName(name, email),
                AvatarUrl = avatarUrl,
                Language = language.StartsWith("en", StringComparison.OrdinalIgnoreCase) ? "en" : "el",
                CreatedAt = now,
            };
            db.Users.Add(user);
        }

        if (provider == Provider.Apple) user.AppleSubject ??= subject;
        if (provider == Provider.Google) user.GoogleSubject ??= subject;
        user.Email ??= email;
        if (user.AvatarUrl is null && avatarUrl is not null) user.AvatarUrl = avatarUrl;
        user.LastSeenAt = now;

        if (user.Email is not null && auth.CurrentValue.AdminEmails.Any(a => string.Equals(a, user.Email, StringComparison.OrdinalIgnoreCase)))
            user.Role = UserRole.Admin;

        await db.SaveChangesAsync(ct);
        return user;
    }

    private static string DefaultName(string? name, string? email)
    {
        if (!string.IsNullOrWhiteSpace(name)) return name.Trim()[..Math.Min(60, name.Trim().Length)];
        if (email is not null && email.Contains('@')) return email[..email.IndexOf('@')][..Math.Min(60, email.IndexOf('@'))];
        return "Listener";
    }
}
