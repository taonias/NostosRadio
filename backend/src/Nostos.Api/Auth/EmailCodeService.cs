using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Nostos.Api.Data;
using Nostos.Api.Domain;
using Nostos.Api.Integrations;
using Nostos.Api.Options;

namespace Nostos.Api.Auth;

public sealed class EmailCodeService(
    NostosDbContext db,
    IEmailSender email,
    IOptionsMonitor<AuthOptions> auth,
    IOptionsMonitor<StationOptions> station,
    TimeProvider clock)
{
    public async Task StartAsync(string address, string language, CancellationToken ct)
    {
        var options = auth.CurrentValue.EmailCode;
        var normalized = Normalize(address);
        if (IsReviewAccount(normalized, out _)) return;

        var now = clock.GetUtcNow();
        var recent = await db.EmailLoginCodes.CountAsync(c => c.Email == normalized && c.CreatedAt > now.AddMinutes(-15), ct);
        if (recent >= 5) return;

        var code = RandomNumberGenerator.GetInt32(0, (int)Math.Pow(10, options.CodeLength)).ToString().PadLeft(options.CodeLength, '0');
        db.EmailLoginCodes.Add(new EmailLoginCode
        {
            Email = normalized,
            CodeHash = TokenService.Hash($"{normalized}:{code}"),
            CreatedAt = now,
            ExpiresAt = now.AddMinutes(options.ExpiryMinutes),
        });
        await db.SaveChangesAsync(ct);

        var name = station.CurrentValue.Name;
        var greek = language.StartsWith("el", StringComparison.OrdinalIgnoreCase);
        var subject = greek ? $"Ο κωδικός σύνδεσης για το {name}: {code}" : $"Your {name} sign-in code: {code}";
        var body = greek
            ? $"Ο κωδικός σας είναι {code}. Λήγει σε {options.ExpiryMinutes} λεπτά. Αν δεν το ζητήσατε εσείς, αγνοήστε αυτό το μήνυμα."
            : $"Your code is {code}. It expires in {options.ExpiryMinutes} minutes. If you didn't ask for it, you can ignore this e-mail.";
        await email.SendAsync(normalized, subject, body, ct);
    }

    /// <summary>Returns the verified, normalized e-mail address, or null.</summary>
    public async Task<string?> VerifyAsync(string address, string code, CancellationToken ct)
    {
        var options = auth.CurrentValue.EmailCode;
        var normalized = Normalize(address);
        code = code.Trim();

        if (IsReviewAccount(normalized, out var reviewCode))
            return CryptographicOperations.FixedTimeEquals(
                System.Text.Encoding.UTF8.GetBytes(reviewCode), System.Text.Encoding.UTF8.GetBytes(code)) ? normalized : null;

        var now = clock.GetUtcNow();
        var pending = await db.EmailLoginCodes
            .Where(c => c.Email == normalized && c.ConsumedAt == null && c.ExpiresAt > now)
            .OrderByDescending(c => c.CreatedAt)
            .FirstOrDefaultAsync(ct);
        if (pending is null || pending.Attempts >= options.MaxAttempts) return null;

        if (pending.CodeHash != TokenService.Hash($"{normalized}:{code}"))
        {
            pending.Attempts++;
            await db.SaveChangesAsync(ct);
            return null;
        }

        pending.ConsumedAt = now;
        await db.SaveChangesAsync(ct);
        return normalized;
    }

    public static string Normalize(string address) => address.Trim().ToLowerInvariant();

    private bool IsReviewAccount(string normalized, out string code)
    {
        var match = auth.CurrentValue.EmailCode.ReviewAccounts
            .FirstOrDefault(a => string.Equals(a.Email.Trim(), normalized, StringComparison.OrdinalIgnoreCase) && a.Code.Length > 0);
        code = match?.Code ?? "";
        return match is not null;
    }
}
